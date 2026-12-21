import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";
import { getLoginDeviceName } from "./deviceName";

export const PIN_LENGTH = 4;
export const PIN_MAX_ATTEMPTS = 5;
export const PIN_LOCKOUT_MS = 5 * 60 * 1000; // 5 minutes
const PBKDF2_ITERATIONS = 100_000;

export type PinAuthErrorCode =
  | "invalid-phone"
  | "invalid-pin"
  | "pin-mismatch"
  | "name-required"
  | "blacklisted"
  | "blocked"
  | "staff-account"
  | "wrong-pin"
  | "locked"
  | "no-pin"
  | "network"
  | "permission";

export class PinAuthError extends Error {
  code: PinAuthErrorCode;
  attemptsLeft?: number;
  retryAfterSec?: number;

  constructor(
    code: PinAuthErrorCode,
    message: string,
    opts?: { attemptsLeft?: number; retryAfterSec?: number }
  ) {
    super(message);
    this.name = "PinAuthError";
    this.code = code;
    this.attemptsLeft = opts?.attemptsLeft;
    this.retryAfterSec = opts?.retryAfterSec;
  }
}

export function normalizePakistaniPhone(raw: string): string | null {
  let digits = (raw || "").replace(/\D/g, "");
  if (digits.startsWith("92") && digits.length === 12) {
    digits = "0" + digits.slice(2);
  }
  return /^03\d{9}$/.test(digits) ? digits : null;
}

export function isValidPin(raw: string): boolean {
  return /^\d{4}$/.test((raw || "").trim());
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function generateSaltHex(byteLength = 16): string {
  const arr = new Uint8Array(byteLength);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < byteLength; i++) {
      arr[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(arr);
}

/** Constant-time string comparison to avoid timing side-channels. */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/** Derive a salted PBKDF2-SHA256 hash of the user's 4-digit PIN (never stored in plaintext). */
async function hashPin(pin: string, saltHex: string, phone: string): Promise<string> {
  const subtle = typeof crypto !== "undefined" ? crypto.subtle : undefined;
  if (!subtle) {
    throw new PinAuthError(
      "network",
      "Aapka browser secure login support nahi karta. HTTPS browser (Chrome/Safari) use karein."
    );
  }
  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    "raw",
    encoder.encode(`${phone}:${pin}`),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const derived = await subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: encoder.encode(`dadu-pin-v1:${saltHex}`),
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derived));
}

function mapFirestoreError(err: unknown): PinAuthError {
  if (err instanceof PinAuthError) return err;
  const code = (err as { code?: string } | null)?.code || "";
  if (code === "permission-denied") {
    return new PinAuthError(
      "permission",
      "Database permission nahi mili. Dobara try karein ya Contact page se rabta karein."
    );
  }
  return new PinAuthError(
    "network",
    "Internet connection ka masla hai ya server busy hai. Dobara try karein."
  );
}

export interface PhoneLookupResult {
  phone: string;
  isExistingAccount: boolean;
  hasPin: boolean;
  existingName: string;
}

/**
 * Step 1: Look up whether this phone number already has a PIN-protected account.
 * Rejects blacklisted, blocked, or staff/rider numbers immediately.
 */
export async function lookupPhoneAccount(rawPhone: string): Promise<PhoneLookupResult> {
  const phone = normalizePakistaniPhone(rawPhone);
  if (!phone) {
    throw new PinAuthError(
      "invalid-phone",
      "Sahi 11-digit Pakistani mobile number likhein jo 03 se shuru ho (masalan 03XX-XXXXXXX)."
    );
  }

  try {
    const blacklistSnap = await getDoc(doc(db, "blacklist", phone));
    if (blacklistSnap.exists()) {
      throw new PinAuthError(
        "blacklisted",
        "Yeh mobile number register nahi ho sakta. Contact page se rabta karein."
      );
    }

    const userSnap = await getDoc(doc(db, "users", phone));
    if (!userSnap.exists()) {
      return {
        phone,
        isExistingAccount: false,
        hasPin: false,
        existingName: "",
      };
    }

    const data = userSnap.data() as Record<string, any>;
    if (data.status === "blocked" || data.isBlacklisted) {
      throw new PinAuthError(
        "blocked",
        "Aapka account restrict hai. Madad ke liye Contact page se rabta karein."
      );
    }
    if (data.role === "admin" || data.role === "staff" || data.role === "rider") {
      throw new PinAuthError(
        "staff-account",
        "Staff aur Rider accounts ke liye upar Staff Login icon tap karein."
      );
    }

    const hasPin =
      typeof data.pinHash === "string" &&
      data.pinHash.length >= 32 &&
      typeof data.pinSalt === "string" &&
      data.pinSalt.length >= 16;

    return {
      phone,
      isExistingAccount: true,
      hasPin,
      existingName: typeof data.name === "string" ? data.name.trim() : "",
    };
  } catch (err) {
    throw mapFirestoreError(err);
  }
}

/**
 * Step 2A (New User or legacy user without PIN): Create a salted PIN hash,
 * save/update users/{phone}, and return immediately for direct login (no SMS).
 */
export async function createPhonePinAccount(params: {
  rawPhone: string;
  name: string;
  pin: string;
  confirmPin: string;
}): Promise<{ phone: string; name: string }> {
  const phone = normalizePakistaniPhone(params.rawPhone);
  if (!phone) {
    throw new PinAuthError("invalid-phone", "Mobile number sahi nahi hai.");
  }
  const cleanName = (params.name || "").trim();
  if (cleanName.length < 2) {
    throw new PinAuthError("name-required", "Apna naam likhein (kam az kam 2 haroof).");
  }
  const cleanPin = (params.pin || "").replace(/\D/g, "");
  const cleanConfirm = (params.confirmPin || "").replace(/\D/g, "");
  if (!isValidPin(cleanPin)) {
    throw new PinAuthError("invalid-pin", "4-digit ka numeric PIN banayein (masalan 4829).");
  }
  if (cleanPin !== cleanConfirm) {
    throw new PinAuthError("pin-mismatch", "Dono PIN match nahi kar rahe. Dobara check karein.");
  }

  try {
    const blacklistSnap = await getDoc(doc(db, "blacklist", phone));
    if (blacklistSnap.exists()) {
      throw new PinAuthError("blacklisted", "Yeh mobile number register nahi ho sakta.");
    }

    const userRef = doc(db, "users", phone);
    const existingSnap = await getDoc(userRef);

    if (existingSnap.exists()) {
      const existing = existingSnap.data() as Record<string, any>;
      if (existing.status === "blocked" || existing.isBlacklisted) {
        throw new PinAuthError(
          "blocked",
          "Aapka account restrict hai. Madad ke liye Contact page se rabta karein."
        );
      }
      if (existing.role === "admin" || existing.role === "staff" || existing.role === "rider") {
        throw new PinAuthError(
          "staff-account",
          "Staff aur Rider accounts ke liye upar Staff Login icon tap karein."
        );
      }
      if (
        typeof existing.pinHash === "string" &&
        existing.pinHash.length >= 32 &&
        typeof existing.pinSalt === "string" &&
        existing.pinSalt.length >= 16
      ) {
        throw new PinAuthError(
          "wrong-pin",
          "Is number par PIN pehle se set hai. Apna PIN daal kar login karein."
        );
      }

      const saltHex = generateSaltHex();
      const pinHash = await hashPin(cleanPin, saltHex, phone);
      const resolvedName = cleanName || existing.name || "Dadu Customer";

      await updateDoc(userRef, {
        name: resolvedName,
        phone,
        pinHash,
        pinSalt: saltHex,
        pinSetAt: Date.now(),
        pinFailedAttempts: 0,
        pinLockedUntil: 0,
        status: existing.status === "locked" ? "locked" : "verified",
        verified: true,
        lastLoginAt: Date.now(),
        lastLoginDevice: getLoginDeviceName(),
      });

      return { phone, name: resolvedName };
    }

    const saltHex = generateSaltHex();
    const pinHash = await hashPin(cleanPin, saltHex, phone);

    await setDoc(userRef, {
      uid: phone,
      name: cleanName,
      phone,
      address: "",
      role: "buyer",
      status: "verified",
      verified: true,
      ordersCount: 0,
      totalOrders: 0,
      isBlacklisted: false,
      pinHash,
      pinSalt: saltHex,
      pinSetAt: Date.now(),
      pinFailedAttempts: 0,
      pinLockedUntil: 0,
      createdAt: Date.now(),
      lastLoginAt: Date.now(),
      lastLoginDevice: getLoginDeviceName(),
    });

    return { phone, name: cleanName };
  } catch (err) {
    throw mapFirestoreError(err);
  }
}

/**
 * Step 2B (Returning User): Verify the entered 4-digit PIN against the stored
 * PBKDF2-SHA256 hash with brute-force lockout protection.
 */
export async function verifyPhonePinLogin(
  rawPhone: string,
  rawPin: string
): Promise<{ phone: string; name: string }> {
  const phone = normalizePakistaniPhone(rawPhone);
  if (!phone) {
    throw new PinAuthError("invalid-phone", "Mobile number sahi nahi hai.");
  }
  const cleanPin = (rawPin || "").replace(/\D/g, "");
  if (!isValidPin(cleanPin)) {
    throw new PinAuthError("invalid-pin", "Apna 4-digit PIN poora likhein.");
  }

  try {
    const userRef = doc(db, "users", phone);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      throw new PinAuthError(
        "no-pin",
        "Is number ka account nahi mila. Naya account aur PIN banayein."
      );
    }

    const data = snap.data() as Record<string, any>;
    if (data.status === "blocked" || data.isBlacklisted) {
      throw new PinAuthError(
        "blocked",
        "Aapka account restrict hai. Madad ke liye Contact page se rabta karein."
      );
    }
    if (data.role === "admin" || data.role === "staff" || data.role === "rider") {
      throw new PinAuthError(
        "staff-account",
        "Staff aur Rider accounts ke liye upar Staff Login icon tap karein."
      );
    }

    const lockedUntil = Number(data.pinLockedUntil || 0);
    if (lockedUntil > Date.now()) {
      const waitSec = Math.ceil((lockedUntil - Date.now()) / 1000);
      const mins = Math.ceil(waitSec / 60);
      throw new PinAuthError(
        "locked",
        `Bohat dafa ghalat PIN likha gaya. ${mins} minute baad dobara koshish karein.`,
        { attemptsLeft: 0, retryAfterSec: waitSec }
      );
    }

    const storedHash = typeof data.pinHash === "string" ? data.pinHash : "";
    const storedSalt = typeof data.pinSalt === "string" ? data.pinSalt : "";
    if (!storedHash || !storedSalt) {
      throw new PinAuthError(
        "no-pin",
        "Is account par abhi PIN set nahi hai. Pehle apna 4-digit PIN banayein."
      );
    }

    const computedHash = await hashPin(cleanPin, storedSalt, phone);
    if (!timingSafeEqual(computedHash, storedHash)) {
      const nextAttempts = Number(data.pinFailedAttempts || 0) + 1;
      const shouldLock = nextAttempts >= PIN_MAX_ATTEMPTS;
      await updateDoc(userRef, {
        pinFailedAttempts: shouldLock ? 0 : nextAttempts,
        pinLockedUntil: shouldLock ? Date.now() + PIN_LOCKOUT_MS : 0,
      }).catch(() => {});

      if (shouldLock) {
        throw new PinAuthError(
          "locked",
          "5 dafa ghalat PIN likha gaya. Security ke liye 5 minute baad dobara try karein.",
          { attemptsLeft: 0, retryAfterSec: Math.ceil(PIN_LOCKOUT_MS / 1000) }
        );
      }

      const left = PIN_MAX_ATTEMPTS - nextAttempts;
      throw new PinAuthError(
        "wrong-pin",
        `Ghalat PIN hai. Dobara check karein (${left} koshish baqi).`,
        { attemptsLeft: left }
      );
    }

    // PIN matched — reset failed attempts and record login time
    await updateDoc(userRef, {
      pinFailedAttempts: 0,
      pinLockedUntil: 0,
      lastLoginAt: Date.now(),
      lastLoginDevice: getLoginDeviceName(),
    }).catch(() => {});

    return {
      phone,
      name: typeof data.name === "string" && data.name.trim() ? data.name.trim() : "Dadu Customer",
    };
  } catch (err) {
    throw mapFirestoreError(err);
  }
}
