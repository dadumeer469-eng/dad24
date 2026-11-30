// customOtp.ts — Dadu Food custom phone-OTP (Firestore-backed, NO Firebase
// Phone Auth, NO SMS sent from here).
//
// Replaces the broken Firebase Phone Auth flow (Identity Platform API cannot
// be enabled for this project). Google sign-in is untouched — OTP is an
// ADDITIONAL phone path on the same login screen.
//
// ── Confirmed Firestore data model — ADMIN-PANEL HUB (verified empirically
// against the live hardened rules, 29 Nov 2026 — do NOT invent another
// store) ───────────────────────────────────────────────────────────────────
//   ONE reserved queue doc holds ALL pending OTP requests:
//     users/03000000000
//       { name: "OTP queue (reserved — not a user)",
//         phone: "03000000000",
//         pendingRequests: { "p03000000099": { ...request... }, ... } }
//   The map key is "p" + phone. A bare phone CANNOT be a dotted field-path
//   segment (it must start with a letter) — unprefixed keys return HTTP 400.
//   This was proven live; always use the "p" prefix.
//
//   Request object (all times are ms-epoch numbers):
//     { phone, name, status, code, codeIssuedAt, expiresAt,
//       attempts, resendCount, lastSentAt, requestedAt }
//   Statuses:
//     "pending"    — requested, no code yet (admin panel / cron must issue one)
//     "code_ready" — admin panel generated a code (SMS not sent yet)
//     "sent"       — cron sent the SMS
//     "verified"   — code was correct, user doc created (entry pruned after)
//     "locked"     — 5 wrong attempts
//     "expired"    — 12 hours passed without a correct code
//   The site accepts a live code in "code_ready" OR "sent".
//
//   Writes: ONE map entry at a time via updateDoc with a nested field path,
//     e.g. updateDoc(queueRef, { ["pendingRequests.p"+phone]: entry })
//     for a full entry, or
//     { ["pendingRequests.p"+phone+".status"]: "sent" } for one field.
//   Removal: deleteField() on ["pendingRequests.p"+phone].
//
//   NEVER write a users/{phone} doc before verification — that is the whole
//   point of this redesign. Only AFTER a correct code does the site create
//   users/{phone} in ONE write:
//     { name, phone, status: "verified", verified: true, createdAt: <ms> }
//   (PATCH the same fields if the doc already exists — a race. NO role field,
//   ever.) This is the "automatically approved" step: the user can use the
//   app immediately (status "verified", not "locked"). It does NOT grant any
//   admin role, and the Raza Khan admin-approval rule is unchanged.
//
//   Code rules (mirror watcher/otpEngine.mjs): 6 digits, unique among all
//   currently-live codes in the map, 12-hour expiry, max 5 wrong attempts
//   then locked, max 1 resend (initial send + 1 resend = max 2 SMS per
//   login request) with a 60-second cooldown. A fresh code resets
//   attempts to 0. Resend = the site sets the entry back to status "pending"
//   (resendCount+1, attempts 0) so the admin panel / cron fallback generates
//   a FRESH code; locked is unblocked only by a new code (same as before).
//
// ── Who does what ──────────────────────────────────────────────────────────
//   THIS module (site): writes the pending request into the queue map,
//     waits until the admin panel / cron has written a live code, and
//     VERIFIES what the user typed by reading the queue entry back. On a
//     match it creates the approved users/{phone} doc and removes the queue
//     entry. It NEVER generates or displays a code and NEVER sends an SMS.
//   THE ADMIN PANEL (separate): generates the unique 6-digit code
//     (generateUniqueCode below, same algorithm as watcher/otpEngine.mjs)
//     and sets the entry to "code_ready".
//   THE CRON (separate): sends the SMS from the owner's phone and sets the
//     entry to "sent"; prunes "verified"/"expired"/stale entries. See
//     INTEGRATION.md for the exact contracts.
//
// ── Security / approval ────────────────────────────────────────────────────
//   OTP verifies the PHONE only. A verified user is created with status
//   "verified" and NO role — this does NOT grant admin and does NOT bypass
//   the admin approval gate (the unlock whitelist is still admin-only:
//   only Raza Khan 03277004427, on the owner's word).

import {
  deleteField,
  doc,
  getDoc,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import type { Timestamp } from "firebase/firestore";
import { db } from "../firebase";

// ── Constants (must stay in sync with watcher/otpEngine.mjs) ──────────────

export const OTP_CODE_LENGTH = 6;
export const OTP_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours (owner 30 Nov 2026)
export const OTP_MAX_ATTEMPTS = 5; // wrong codes -> locked
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds between sends
export const OTP_MAX_RESENDS = 1; // resends per request: initial send + 1 resend = max 2 SMS (owner 30 Nov 2026)
/** PIN login (owner-approved 30 Nov 2026): 4-digit PIN, see the PIN section
 *  at the bottom of this file. The PIN itself is never stored — only a
 *  SHA-256 hash of "phone:pin" (see hashPin). */
export const PIN_LENGTH = 4;
export const PIN_MAX_ATTEMPTS = 5; // wrong PINs -> PIN entry locked for this login
/** How long the UI waits (via a live listener) for a code to be issued. */
export const OTP_WAIT_FOR_CODE_TIMEOUT_MS = 90 * 1000; // 90s (cron ticks each minute)

/** Reserved doc inside `users` that holds the pending-requests map. */
export const OTP_QUEUE_DOC_ID = "03000000000";
export const OTP_QUEUE_FIELD = "pendingRequests";

export type OtpStatus =
  | "pending"
  | "code_ready"
  | "sent"
  | "verified"
  | "locked"
  | "expired";

/** One entry of users/03000000000.pendingRequests (key = "p" + phone). */
export interface OtpRequestEntry {
  phone: string;
  name: string;
  status: OtpStatus;
  /** 6-digit code once issued; "" while status is "pending". */
  code: string;
  /** ms epoch the code was issued (0 while no code yet). */
  codeIssuedAt: number;
  /** ms epoch the code expires (0 while no code yet). */
  expiresAt: number;
  attempts: number;
  resendCount: number;
  /** ms epoch of the last request/send. */
  lastSentAt: number;
  /** ms epoch the request was (re-)created. */
  requestedAt: number;
  [key: string]: unknown;
}

/** The user doc, read back only (for a returning user's name prefill and
 *  for the PIN state check). `pinHash` is the SHA-256 hash of "phone:pin"
 *  (see hashPin) — the plaintext PIN is never stored anywhere. */
export interface VerifiedUserDoc {
  name?: string;
  phone?: string;
  status?: string;
  verified?: boolean;
  pinHash?: string;
  [key: string]: unknown;
}

export type OtpErrorCode =
  | "invalid-phone"
  | "invalid-code"
  | "not-found"
  | "not-ready"
  | "expired"
  | "wrong-code"
  | "locked"
  | "already-verified"
  | "resend-limit"
  | "cooldown"
  | "send-timeout"
  | "network"
  | "permission"
  | "wrong-pin"
  | "no-pin"
  | "invalid-pin"
  | "pin-unavailable";

/** Error with a machine-readable code so the UI can show the right message
 *  (and the right recovery action) instead of a generic failure. */
export class OtpError extends Error {
  code: OtpErrorCode;
  attemptsLeft?: number;
  retryAfterSec?: number;

  constructor(
    code: OtpErrorCode,
    message: string,
    opts?: { attemptsLeft?: number; retryAfterSec?: number }
  ) {
    super(message);
    this.name = "OtpError";
    this.code = code;
    this.attemptsLeft = opts?.attemptsLeft;
    this.retryAfterSec = opts?.retryAfterSec;
  }
}

// ── Normalisation ──────────────────────────────────────────────────────────

/**
 * Normalise any pasted/typed Pakistani number to local form `03XXXXXXXXX`.
 * Accepts `03XX-XXXXXXX`, `+92 3XX-XXXXXXX`, `92 3XX...`. Returns null when
 * the result is not exactly 11 digits starting with `03`.
 */
export function normalizePhone(raw: string): string | null {
  let digits = (raw || "").replace(/\D/g, "");
  if (digits.startsWith("92") && digits.length === 12) {
    digits = "0" + digits.slice(2);
  }
  return /^03\d{9}$/.test(digits) ? digits : null;
}

/** True when the value looks like a complete 6-digit code. */
export function isSixDigitCode(value: string): boolean {
  return /^\d{6}$/.test((value || "").replace(/\D/g, ""));
}

/**
 * Convert an expiry/last-sent value to ms epoch. The hub stores ms epoch
 * numbers, but accept Firestore Timestamps, Dates and numeric strings too so
 * a writer change of representation cannot silently break verification.
 * Returns null when the value is missing/unparseable.
 */
export function otpTimeToMillis(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    return Number(value.trim());
  }
  if (value instanceof Date) return value.getTime();
  const maybeTimestamp = value as { toMillis?: unknown };
  if (typeof maybeTimestamp.toMillis === "function") {
    try {
      const ms = (maybeTimestamp as Timestamp).toMillis();
      return typeof ms === "number" ? ms : null;
    } catch {
      return null;
    }
  }
  return null;
}

/** "HH:MM:SS" countdown text for the expiry display (e.g. 11:59:41).
 *  Codes are valid 12 hours (owner 30 Nov 2026), so mm:ss is not enough. */
export function formatCountdown(msLeft: number): string {
  const totalSec = Math.max(0, Math.ceil(msLeft / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

// ── Code generation (admin-panel import — same algorithm as otpEngine.mjs) ─

/** Collision-retry cap, exactly as in watcher/otpEngine.mjs. */
const MAX_GENERATE_ATTEMPTS = 100;

/**
 * Generate a 6-digit code that is not in `activeCodes` (the set of all
 * currently-live codes in the queue map). Regenerates on collision, up to
 * 100 attempts, then throws. The admin-panel component imports this from
 * here — keep the algorithm identical to watcher/otpEngine.mjs.
 */
export function generateUniqueCode(activeCodes: Set<string>): string {
  const active = activeCodes instanceof Set ? activeCodes : new Set<string>();
  for (let attempt = 0; attempt < MAX_GENERATE_ATTEMPTS; attempt++) {
    const code = String(Math.floor(Math.random() * 1_000_000)).padStart(
      OTP_CODE_LENGTH,
      "0"
    );
    if (!active.has(code)) return code;
  }
  throw new Error(
    `customOtp: could not generate a unique code after ${MAX_GENERATE_ATTEMPTS} attempts`
  );
}

// ── Firestore access (JS SDK, same pattern App.tsx uses for user docs) ─────

const queueRef = () => doc(db, "users", OTP_QUEUE_DOC_ID);
const userRef = (phone: string) => doc(db, "users", phone);

/** Map key for a phone: "p" + phone (a bare phone cannot be a field path). */
export function otpRequestKey(phone: string): string {
  return "p" + phone;
}

function isPermissionError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code || "";
  return code === "permission-denied";
}

function isNetworkError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code || "";
  return code === "unavailable" || code === "deadline-exceeded";
}

function toOtpError(err: unknown): OtpError {
  if (err instanceof OtpError) return err;
  if (isPermissionError(err)) {
    return new OtpError(
      "permission",
      "Database permission nahi mili. Dobara try karein — masla barqarar rahe to Dadu Food se rabta karein (03277004471)."
    );
  }
  if (isNetworkError(err)) {
    return new OtpError(
      "network",
      "Internet connection ka masla hai. Connection check karke dobara try karein."
    );
  }
  return new OtpError(
    "network",
    "Server busy hai, thodi der baad dobara try karein."
  );
}

/**
 * Read this phone's entry from the queue map (users/03000000000).
 * Returns null when the queue doc or the entry does not exist.
 */
export async function getOtpRequest(
  phone: string
): Promise<OtpRequestEntry | null> {
  try {
    const snap = await getDoc(queueRef());
    if (!snap.exists()) return null;
    const data = snap.data() as { pendingRequests?: Record<string, unknown> };
    const map = data.pendingRequests;
    if (!map || typeof map !== "object") return null;
    const entry = map[otpRequestKey(phone)];
    if (!entry || typeof entry !== "object") return null;
    return entry as OtpRequestEntry;
  } catch (err) {
    throw toOtpError(err);
  }
}

/**
 * Read users/{phone} — for a RETURNING user's name prefill only. The site
 * never creates this doc before verification; a missing doc here simply
 * means a new user (null, not an error).
 */
export async function getVerifiedUserDoc(
  phone: string
): Promise<VerifiedUserDoc | null> {
  try {
    const snap = await getDoc(userRef(phone));
    return snap.exists() ? (snap.data() as VerifiedUserDoc) : null;
  } catch (err) {
    throw toOtpError(err);
  }
}

/**
 * Make sure the queue doc exists (merge-create with the reserved name/phone
 * and an empty map), then write one full entry into the map. The merge of an
 * empty map leaves any existing entries untouched; the entry write that
 * follows is what carries the request.
 */
async function writeOtpRequestEntry(entry: OtpRequestEntry): Promise<void> {
  try {
    await setDoc(
      queueRef(),
      {
        name: "OTP queue (reserved — not a user)",
        phone: OTP_QUEUE_DOC_ID,
        [OTP_QUEUE_FIELD]: {},
      },
      { merge: true }
    );
  } catch (err) {
    throw toOtpError(err);
  }
  try {
    await updateDoc(queueRef(), {
      [`${OTP_QUEUE_FIELD}.${otpRequestKey(entry.phone)}`]: entry,
    });
  } catch (err) {
    throw toOtpError(err);
  }
}

/** Patch one field of this phone's queue entry (nested field path). */
async function patchOtpRequestEntry(
  phone: string,
  patch: Record<string, unknown>
): Promise<void> {
  const key = otpRequestKey(phone);
  const nested: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(patch)) {
    nested[`${OTP_QUEUE_FIELD}.${key}.${field}`] = value;
  }
  await updateDoc(queueRef(), nested);
}

// ── Request a code ─────────────────────────────────────────────────────────

export interface RequestOtpResult {
  /** True when no verified users/{phone} doc exists yet (new user). */
  isNewUser: boolean;
  /** Name on the request (typed name for new users, stored name for returning). */
  storedName: string;
  /** Resends used so far for this request (0 on a fresh request). */
  resendsUsed: number;
  /** ms epoch when the issued code expires (null until a code is issued). */
  expiresAtMillis: number | null;
}

/**
 * Request a code: write the pending entry into the queue map, then wait
 * until the admin panel / cron has written a live code (see waitForCodeSent).
 * No code is generated here and no SMS is sent from the site. NO users/{phone}
 * doc is written at this step — the user doc is created only after a correct
 * code (see verifyOtpCode).
 *
 * Entry written by the site (status "pending", no code yet):
 *   { phone, name, status: "pending", code: "", codeIssuedAt: 0,
 *     expiresAt: 0, attempts: 0, resendCount, lastSentAt: now,
 *     requestedAt: now }
 * `lastSentAt` here means *request* time; the cron overwrites it with the
 * real send time when it sends.
 *
 * Resend-count ownership (agreed with the admin panel / cron — see
 * INTEGRATION.md): the SITE increments resendCount when the user asks for a
 * resend; the admin panel / cron must NOT increment it again when it issues
 * or sends, it only enforces the max of 1 resend (2 SMS total). A fresh (non-resend) request
 * resets the count to 0.
 *
 * A locked request (5 wrong attempts) is NOT unblocked by this call on its
 * own — requesting a NEW code is the unlock path, and it still consumes one
 * of the 1 resend and the 60s cooldown, so guessing cannot be retried for
 * free. The fresh code resets attempts to 0.
 */
export async function requestOtpCode(
  rawPhone: string,
  name: string,
  opts?: { isResend?: boolean }
): Promise<RequestOtpResult> {
  const phone = normalizePhone(rawPhone);
  if (!phone) {
    throw new OtpError(
      "invalid-phone",
      "Sahi 11-digit Pakistani mobile number likhein jo 03 se shuru ho (masalan 03XX-XXXXXXX)."
    );
  }
  const isResend = opts?.isResend === true;

  // Name is optional now (owner 30 Nov 2026 — login is phone-only; the
  // name is asked once at the first order, at checkout). A returning
  // user's saved name is still carried into the queue entry when one
  // exists; otherwise the entry carries "" and the approve step falls
  // back to "Dadu Customer" (see verifyOtpCode).
  const verifiedDoc = await getVerifiedUserDoc(phone).catch(() => null);
  const existing = await getOtpRequest(phone).catch(() => null);
  const storedName =
    (name || "").trim() ||
    (typeof existing?.name === "string" && existing.name.trim()) ||
    (typeof verifiedDoc?.name === "string" && verifiedDoc.name.trim()) ||
    "";

  const currentResends =
    typeof existing?.resendCount === "number" ? existing.resendCount : 0;
  const lastSentAtMs = otpTimeToMillis(existing?.lastSentAt);

  if (isResend) {
    if (currentResends >= OTP_MAX_RESENDS) {
      throw new OtpError(
        "resend-limit",
        "Code 2 dafa bhej diya gaya hai. Number check karke dobara try karein ya thodi der baad dobara koshish karein."
      );
    }
    if (lastSentAtMs != null && Date.now() - lastSentAtMs < OTP_RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil(
        (OTP_RESEND_COOLDOWN_MS - (Date.now() - lastSentAtMs)) / 1000
      );
      throw new OtpError(
        "cooldown",
        `Thoda wait karein — dobara code ${waitSec} second baad mangwa sakte hain.`,
        { retryAfterSec: waitSec }
      );
    }
  }

  const now = Date.now();
  const entry: OtpRequestEntry = {
    phone,
    name: storedName,
    status: "pending",
    code: "",
    codeIssuedAt: 0,
    expiresAt: 0,
    attempts: 0,
    resendCount: isResend ? currentResends + 1 : 0,
    lastSentAt: now,
    requestedAt: now,
  };
  await writeOtpRequestEntry(entry);

  const { expiresAtMillis } = await waitForCodeSent(phone);
  return {
    isNewUser: verifiedDoc == null,
    storedName,
    resendsUsed: entry.resendCount,
    expiresAtMillis,
  };
}

/**
 * Wait until the admin panel / cron has written a live code for this phone
 * in the QUEUE doc users/03000000000: entry status "code_ready" or "sent",
 * with a 6-digit code and a future expiresAt. Rejects on timeout, on a
 * locked entry, or on an entry marked expired.
 *
 * POLLING (getDoc every 2s), NOT onSnapshot — the live listener never fires
 * on this site (code arrives in Firestore but the modal keeps spinning),
 * while one-time getDoc reads work fine. Polling picks the code up within
 * 2 seconds of it being ready — the 2–5s behaviour the owner asked for
 * (fixed 29 Nov 2026).
 */
export function waitForCodeSent(
  phone: string,
  timeoutMs: number = OTP_WAIT_FOR_CODE_TIMEOUT_MS
): Promise<{ expiresAtMillis: number | null }> {
  const POLL_MS = 2000; // 2s — code is picked up within 2s of being ready
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (fn: () => void) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      fn();
    };
    const timer = window.setTimeout(() => {
      finish(() =>
        reject(
          new OtpError(
            "send-timeout",
            "SMS code abhi tak nahi pahuncha — bhejne mein 1 minute tak lag sakta hai. Thoda wait karke 'Status Check Karein' dabayein."
          )
        )
      );
    }, timeoutMs);

    const checkOnce = async () => {
      if (done) return;
      try {
        const entry = await getOtpRequest(phone);
        if (done) return;
        if (entry) {
          if (entry.status === "locked") {
            finish(() =>
              reject(
                new OtpError(
                  "locked",
                  "5 ghalat koshishain — code lock ho gaya hai. Naya code mangwayen."
                )
              )
            );
            return;
          }
          if (entry.status === "expired") {
            finish(() =>
              reject(
                new OtpError(
                  "expired",
                  "Code ki muddat khatam ho gayi hai. Naya code mangwayen."
                )
              )
            );
            return;
          }
          const code = typeof entry.code === "string" ? entry.code.trim() : "";
          const expiresAtMillis = otpTimeToMillis(entry.expiresAt);
          const codeLive =
            isSixDigitCode(code) &&
            expiresAtMillis != null &&
            expiresAtMillis > Date.now();
          if (
            (entry.status === "code_ready" || entry.status === "sent") &&
            codeLive
          ) {
            finish(() => resolve({ expiresAtMillis }));
            return;
          }
        }
        // No entry yet, or no live code yet — keep polling.
      } catch {
        // A single failed read (offline etc.) must not kill the wait —
        // keep polling until the timeout. Stay silent.
      }
      if (!done) {
        window.setTimeout(() => {
          void checkOnce();
        }, POLL_MS);
      }
    };
    void checkOnce();
  });
}

// ── Verify a typed code ────────────────────────────────────────────────────

export interface VerifyOtpResult {
  name: string;
  phone: string;
}

/**
 * Verify what the user typed by reading the queue entry fresh and comparing:
 *   1. no entry -> no code was ever requested (not-found);
 *   2. entry status "locked" -> locked (5 wrong attempts already used);
 *   3. entry status "verified" -> already verified (a FRESH code is
 *      required — never log in on a stale verified flag without a code);
 *   4. status "pending" / no code yet -> not-ready (no code issued yet);
 *   5. expiresAt missing or past -> expired (entry marked "expired"
 *      best-effort);
 *   6. mismatch -> attempts +1 IN THE ENTRY (and status "locked" at 5);
 *   7. match -> CREATE users/{phone}
 *        { name, phone, status: "verified", verified: true, createdAt }
 *      in ONE write (PATCH the same fields if the doc already exists —
 *      a race; NEVER a role field), then remove the queue entry with
 *      deleteField() (best-effort — if removal fails the entry stays with
 *      status "verified" and the admin/cron prunes it; never fail the login
 *      over it).
 *
 * The code is compared as a string (leading zeros are possible) and is
 * never displayed or logged anywhere in this module.
 */
export async function verifyOtpCode(
  rawPhone: string,
  typedCode: string
): Promise<VerifyOtpResult> {
  const phone = normalizePhone(rawPhone);
  if (!phone) {
    throw new OtpError("invalid-phone", "Number ghalat hai. Dobara check karein.");
  }
  const cleanCode = (typedCode || "").replace(/\D/g, "").slice(0, OTP_CODE_LENGTH);
  if (!isSixDigitCode(cleanCode)) {
    throw new OtpError("invalid-code", "6-digit code poora likhein.");
  }

  const entry = await getOtpRequest(phone);
  if (!entry) {
    throw new OtpError(
      "not-found",
      "Is number ke liye code request nahi mila. Pehle 'SMS Code Bhejein' dabayein."
    );
  }
  if (entry.status === "locked") {
    throw new OtpError(
      "locked",
      "5 ghalat koshishain — code lock ho gaya hai. Naya code mangwayen."
    );
  }
  if (entry.status === "verified") {
    throw new OtpError(
      "already-verified",
      "Ye number pehle se verify hai — naya code mangwa kar dobara verify karein."
    );
  }

  const storedCode =
    typeof entry.code === "string" ? entry.code.replace(/\D/g, "") : "";
  if (entry.status === "pending" || !isSixDigitCode(storedCode)) {
    throw new OtpError(
      "not-ready",
      "Code abhi tayyar nahi hua — SMS bheja ja raha hai, thoda wait karke dobara try karein."
    );
  }

  const expiresAtMillis = otpTimeToMillis(entry.expiresAt);
  if (expiresAtMillis == null || Date.now() >= expiresAtMillis) {
    // Best-effort: mark it expired so the admin/cron stops treating it as live.
    patchOtpRequestEntry(phone, { status: "expired" }).catch(() => {});
    throw new OtpError(
      "expired",
      "Code ki muddat (12 ghante) khatam ho gayi hai. Naya code mangwayen."
    );
  }

  if (cleanCode !== storedCode) {
    const attempts = (typeof entry.attempts === "number" ? entry.attempts : 0) + 1;
    const nowLocked = attempts >= OTP_MAX_ATTEMPTS;
    try {
      await patchOtpRequestEntry(
        phone,
        nowLocked
          ? { attempts, status: "locked" }
          : { attempts }
      );
    } catch (err) {
      throw toOtpError(err);
    }
    if (nowLocked) {
      throw new OtpError(
        "locked",
        "5 ghalat koshishain — code lock ho gaya hai. Naya code mangwayen.",
        { attemptsLeft: 0 }
      );
    }
    throw new OtpError(
      "wrong-code",
      `Ghalat code hai. ${OTP_MAX_ATTEMPTS - attempts} koshish baqi hain — SMS wala code dobara check karein.`,
      { attemptsLeft: OTP_MAX_ATTEMPTS - attempts }
    );
  }

  // Match — approve + save: create the user doc already approved.
  // 29 Nov 2026 (login data-preserve fix): a REPEAT login must NOT
  // overwrite the account's original data — keep the original createdAt,
  // and keep the saved name when the entry carries no new name (never
  // overwrite a real name with "Dadu Customer"). Other fields (orders,
  // coins, address) are already preserved by updateDoc. The read stays
  // inside the try on purpose: if it throws, the login fails safely
  // instead of falling through to setDoc, which would overwrite a
  // whole existing doc.
  const entryName =
    (typeof entry.name === "string" && entry.name.trim()) || null;
  let resolvedName = "Dadu Customer";
  try {
    const existing = await getVerifiedUserDoc(phone);
    const existingName =
      (existing && typeof existing.name === "string" && existing.name.trim()) ||
      null;
    resolvedName = entryName || existingName || "Dadu Customer";
    const baseFields = {
      name: resolvedName,
      phone,
      status: "verified",
      verified: true,
    };
    // createdAt only on FIRST creation — a repeat login leaves the
    // original account date untouched.
    const approvedFields = existing
      ? baseFields
      : { ...baseFields, createdAt: Date.now() };
    if (existing) {
      await updateDoc(userRef(phone), approvedFields);
    } else {
      try {
        await setDoc(userRef(phone), approvedFields);
      } catch (err) {
        // Race: the doc appeared between the read and the create — PATCH
        // the same fields instead of failing the login (and still keep
        // the raced doc's name/createdAt, same as a repeat login).
        const raced = await getVerifiedUserDoc(phone).catch(() => null);
        if (raced) {
          const racedName =
            (typeof raced.name === "string" && raced.name.trim()) || null;
          resolvedName = entryName || racedName || "Dadu Customer";
          await updateDoc(userRef(phone), {
            ...baseFields,
            name: resolvedName,
          });
        } else {
          throw err;
        }
      }
    }
  } catch (err) {
    throw toOtpError(err);
  }

  // Best-effort queue cleanup: never fail the login over it. If removal
  // fails the entry stays with status "verified" and the admin/cron prunes it.
  patchOtpRequestEntry(phone, { status: "verified" })
    .then(() =>
      updateDoc(queueRef(), {
        [`${OTP_QUEUE_FIELD}.${otpRequestKey(phone)}`]: deleteField(),
      }).catch(() => {})
    )
    .catch(() => {});

  return { name: resolvedName, phone };
}

/**
 * True when the account has a REAL saved name — a non-blank string that
 * is not the "Dadu Customer" placeholder written when no name is known
 * yet. Login is phone-only (owner 30 Nov 2026); the name is asked once
 * at the first order, at checkout — the drawers and App.tsx use this one
 * rule to decide whether to ask for a name and whether an order may
 * overwrite the saved name.
 */
export function hasRealName(name: unknown): boolean {
  return (
    typeof name === "string" &&
    name.trim() !== "" &&
    name.trim() !== "Dadu Customer"
  );
}

// ── PIN login (30 Nov 2026 — owner-approved) ───────────────────────────────
//   NEW user: OTP once -> SET PIN screen -> users/{phone} gets `pinHash`.
//   EXISTING user WITH pinHash: number -> PIN screen, NO OTP/SMS, verify
//   client-side against the stored hash -> direct login.
//   LEGACY user WITHOUT pinHash: OTP once -> SET PIN screen -> PATCH pinHash.
//   FORGOT PIN: OTP flow -> set a NEW PIN.
//   The PIN itself is NEVER stored, logged or sent anywhere — only a
//   SHA-256 hash of "phone:pin" (WebCrypto). The phone is part of the hash
//   input so the same PIN on two numbers gives different hashes.
//   Honest limit (see PIN-FLOW-README.md): users/{phone} is readable
//   unauthenticated under the live rules (phone-ID GET), so a 4-digit PIN
//   hash is brute-forceable offline by anyone who reads the doc — the PIN
//   is a convenience lock (no more SMS codes), not bank-grade security.
//   Real server-side PIN verification would need a Cloud Function.

/** True when the value is a complete 4-digit PIN. */
export function isFourDigitPin(value: string): boolean {
  return /^\d{4}$/.test((value || "").replace(/\D/g, ""));
}

/**
 * SHA-256 hex of "phone:pin" via WebCrypto. Returns null when WebCrypto is
 * unavailable (non-secure context / old browser) — the caller must fall
 * back to the OTP path instead of failing the login.
 */
export async function hashPin(phone: string, pin: string): Promise<string | null> {
  try {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) return null;
    const data = new TextEncoder().encode(`${phone}:${pin}`);
    const digest = await subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}

/** Compare two hashes without an early-exit timing leak. */
function hashEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/** PIN state of a phone's user doc: has a PIN / account exists without a
 *  PIN (legacy) / no account yet (new user). Throws OtpError on
 *  permission/network failure — the caller treats that as "unknown" and
 *  falls back to the OTP flow. */
export type PinState = "has-pin" | "no-pin" | "no-user";

export async function getUserPinState(phone: string): Promise<PinState> {
  const doc = await getVerifiedUserDoc(phone);
  if (!doc) return "no-user";
  const stored = doc.pinHash;
  return typeof stored === "string" && stored.length > 0 ? "has-pin" : "no-pin";
}

export interface VerifyPinResult {
  name: string;
  phone: string;
}

/**
 * Verify a typed 4-digit PIN against the stored hash. No Firestore write,
 * no SMS, no OTP. Wrong-PIN counting/lock lives in the modal (client-side,
 * per login) — this function only reports match vs mismatch.
 */
export async function verifyPin(
  rawPhone: string,
  pin: string
): Promise<VerifyPinResult> {
  const phone = normalizePhone(rawPhone);
  if (!phone) {
    throw new OtpError("invalid-phone", "Number ghalat hai. Dobara check karein.");
  }
  const cleanPin = (pin || "").replace(/\D/g, "").slice(0, PIN_LENGTH);
  if (!isFourDigitPin(cleanPin)) {
    throw new OtpError("invalid-pin", "4-digit PIN poora likhein.");
  }
  const doc = await getVerifiedUserDoc(phone);
  if (!doc) {
    throw new OtpError(
      "not-found",
      "Is number par koi account nahi hai — pehle OTP se verify karein."
    );
  }
  const stored = typeof doc.pinHash === "string" ? doc.pinHash : "";
  if (!stored) {
    throw new OtpError(
      "no-pin",
      "Is account par PIN set nahi hai — OTP se login karein."
    );
  }
  const hash = await hashPin(phone, cleanPin);
  if (!hash) {
    throw new OtpError(
      "pin-unavailable",
      "Is browser mein PIN check nahi ho sakta — OTP se login karein."
    );
  }
  if (!hashEquals(hash, stored)) {
    throw new OtpError("wrong-pin", "Ghalat PIN hai.");
  }
  const name =
    (typeof doc.name === "string" && doc.name.trim()) || "Dadu Customer";
  return { name, phone };
}

/**
 * Save a PIN hash onto users/{phone}. Existing doc: PATCH only `pinHash`
 * (updateDoc — createdAt, name, orders, coins untouched). No doc yet:
 * create the approved doc with pinHash in one write (merge, so a doc that
 * appeared in between is never overwritten). The plaintext PIN is never
 * written anywhere — only the hash leaves this function.
 */
export async function savePinHash(
  rawPhone: string,
  pin: string,
  opts?: { name?: string }
): Promise<void> {
  const phone = normalizePhone(rawPhone);
  if (!phone) {
    throw new OtpError("invalid-phone", "Number ghalat hai. Dobara check karein.");
  }
  const cleanPin = (pin || "").replace(/\D/g, "").slice(0, PIN_LENGTH);
  if (!isFourDigitPin(cleanPin)) {
    throw new OtpError("invalid-pin", "4-digit PIN poora likhein.");
  }
  const hash = await hashPin(phone, cleanPin);
  if (!hash) {
    throw new OtpError(
      "pin-unavailable",
      "Is browser mein PIN save nahi ho sakta — dobara try karein ya PIN ke baghair login karein."
    );
  }
  try {
    const existing = await getVerifiedUserDoc(phone);
    if (existing) {
      // PATCH pinHash only — repeat-login data (createdAt, saved name,
      // orders, coins) is preserved by updateDoc.
      await updateDoc(userRef(phone), { pinHash: hash });
    } else {
      await setDoc(
        userRef(phone),
        {
          name: (opts?.name || "").trim() || "Dadu Customer",
          phone,
          status: "verified",
          verified: true,
          createdAt: Date.now(),
          pinHash: hash,
        },
        { merge: true }
      );
    }
  } catch (err) {
    throw toOtpError(err);
  }
}
