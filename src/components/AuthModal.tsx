import React, { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { springSmooth } from "../utils/motion";
import { X, Phone, ArrowRight, UserCog, Key, ShieldCheck, RefreshCw, ArrowLeft, Loader2, User, Lock, Timer } from "lucide-react";
import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signInWithCredential,
} from "firebase/auth";
import { auth } from "../firebase";
import daduLogo from "../assets/images/dadu_food_logo_new_1782333467889.jpg";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { useFocusTrap } from "../hooks/useFocusTrap";
import {
  OTP_MAX_ATTEMPTS,
  OTP_MAX_RESENDS,
  OTP_TTL_MS,
  PIN_LENGTH,
  PIN_MAX_ATTEMPTS,
  formatCountdown,
  getUserPinState,
  getVerifiedUserDoc,
  normalizePhone,
  requestOtpCode,
  savePinHash,
  verifyOtpCode,
  verifyPin,
  waitForCodeSent,
  OtpError,
} from "../utils/customOtp";

export interface GoogleAuthPayload {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: (
    phoneNumber: string,
    isStaffMode?: boolean,
    password?: string,
    verifiedFirebaseUid?: string,
    // Custom-OTP path: true when the phone was verified by the Firestore
    // OTP flow (customOtp.ts) instead of Firebase Phone Auth. App.tsx uses
    // this (plus the `custom-otp:<phone>` marker in verifiedFirebaseUid) to
    // skip the Firebase-UID requirement and to NOT store a fake UID or
    // force a role/status on the new user doc — see INTEGRATION.md.
    customOtpVerified?: boolean
  ) => Promise<void> | void;
  onGoogleAuthSuccess?: (googleUser: GoogleAuthPayload) => Promise<void> | void;
}

declare global {
  interface Window {
    google?: any;
  }
}

// Firebase Auth web OAuth client ID (used only as a last-resort GIS fallback
// if Firebase popup/redirect fails in an embedded WebView).
const FIREBASE_GOOGLE_OAUTH_CLIENT_ID =
  "1050097353065-k9ng1neh7le8thf2k6g3lf2jjteu3mcf.apps.googleusercontent.com";

// ── Custom OTP ─────────────────────────────────────────────────────────────
// Firebase Phone Auth is BROKEN for this project (Identity Platform API
// cannot be enabled), so phone sign-in now runs on the custom Firestore OTP
// flow (src/utils/customOtp.ts) — the ADMIN-PANEL HUB model: the site writes
// the request into the pendingRequests map of the reserved queue doc
// users/03000000000 (key "p" + phone), the admin panel generates the 6-digit
// code and the cron sends the SMS from the Dadu Food number, and this modal
// verifies the typed code by reading the queue entry back. NO users/{phone}
// doc is written before verification — only after a correct code does the
// modal create it, already approved (status "verified", no role).
// Google sign-in below is UNCHANGED — OTP is an additional phone path, not
// a replacement. OTP verifies the PHONE only: it never assigns a role and
// never bypasses the admin approval gate.

export default function AuthModal({
  isOpen,
  onClose,
  onAuthSuccess,
  onGoogleAuthSuccess,
}: AuthModalProps) {
  const [userName, setUserName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpStep, setOtpStep] = useState<"details" | "verify" | "pin" | "setpin">("details");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [error, setError] = useState("");
  const [infoMsg, setInfoMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showAltGoogleOption, setShowAltGoogleOption] = useState(false);
  const [gisReady, setGisReady] = useState(false);
  const [isStaffMode, setIsStaffMode] = useState(false);
  // Custom-OTP state
  const [isWaitingForSms, setIsWaitingForSms] = useState(false);
  const [sendTimedOut, setSendTimedOut] = useState(false);
  const [codeExpiresAtMs, setCodeExpiresAtMs] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [attemptsLeft, setAttemptsLeft] = useState(OTP_MAX_ATTEMPTS);
  const [resendsUsed, setResendsUsed] = useState(0);
  const [isLocked, setIsLocked] = useState(false);
  const [storedName, setStoredName] = useState("");
  // PIN-login state (30 Nov 2026, owner-approved): an account WITH a PIN
  // logs in with a 4-digit PIN — no OTP, no SMS. New / legacy users set
  // their PIN right after OTP verification (step "setpin").
  const [pinCode, setPinCode] = useState("");
  const [pinCodeConfirm, setPinCodeConfirm] = useState("");
  const [pinAttemptsLeft, setPinAttemptsLeft] = useState(PIN_MAX_ATTEMPTS);
  const [pinLocked, setPinLocked] = useState(false);
  const [isPinReset, setIsPinReset] = useState(false);
  const [pinSaveFailed, setPinSaveFailed] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const gisButtonRef = useRef<HTMLDivElement | null>(null);
  const googleInFlightRef = useRef(false);
  // Guards async OTP continuations so a closed modal (or a newer request)
  // never writes state or fires onAuthSuccess afterwards.
  const flowIdRef = useRef(0);
  const lastPrefillPhoneRef = useRef("");

  // Focus trap + ESC to close (a11y fix 27 Nov 2026). Must sit above the
  // `if (!isOpen) return null` below so the hook order never changes.
  useFocusTrap(dialogRef, isOpen, onClose);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  // Live expiry countdown while a code is active.
  useEffect(() => {
    if (!codeExpiresAtMs) {
      setSecondsLeft(0);
      return;
    }
    const tick = () =>
      setSecondsLeft(Math.max(0, Math.ceil((codeExpiresAtMs - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [codeExpiresAtMs]);

  useEffect(() => {
    if (!isOpen) {
      flowIdRef.current += 1;
      lastPrefillPhoneRef.current = "";
      googleInFlightRef.current = false;
      setOtpStep("details");
      setOtpCode("");
      setError("");
      setInfoMsg("");
      setGoogleLoading(false);
      setShowAltGoogleOption(false);
      setIsWaitingForSms(false);
      setSendTimedOut(false);
      setCodeExpiresAtMs(null);
      setSecondsLeft(0);
      setAttemptsLeft(OTP_MAX_ATTEMPTS);
      setResendsUsed(0);
      setIsLocked(false);
      setStoredName("");
      setNameTouched(false);
      setPinCode("");
      setPinCodeConfirm("");
      setPinAttemptsLeft(PIN_MAX_ATTEMPTS);
      setPinLocked(false);
      setIsPinReset(false);
      setPinSaveFailed(false);
    }
  }, [isOpen]);

  // Ensure Google Identity Services script is ready for seamless ID-token fallback
  useEffect(() => {
    if (!isOpen || isStaffMode) return;
    if ((window as any).google?.accounts) {
      setGisReady(true);
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    const onLoad = () => {
      if ((window as any).google?.accounts) setGisReady(true);
    };
    if (existing) {
      existing.addEventListener("load", onLoad);
      const poll = window.setInterval(() => {
        if ((window as any).google?.accounts) {
          setGisReady(true);
          window.clearInterval(poll);
        }
      }, 350);
      const stop = window.setTimeout(() => window.clearInterval(poll), 5000);
      return () => {
        existing.removeEventListener("load", onLoad);
        window.clearInterval(poll);
        window.clearTimeout(stop);
      };
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = onLoad;
    document.head.appendChild(script);
    return () => {
      script.onload = null;
    };
  }, [isOpen, isStaffMode]);

  // Render Google's native ID-token button inside the fallback panel when popup fails
  useEffect(() => {
    if (!isOpen || isStaffMode || !showAltGoogleOption || !gisReady) return;
    const container = gisButtonRef.current;
    const g = (window as any).google;
    if (!container || !g?.accounts?.id) return;

    try {
      container.innerHTML = "";
      g.accounts.id.initialize({
        client_id: FIREBASE_GOOGLE_OAUTH_CLIENT_ID,
        ux_mode: "popup",
        callback: async (resp: { credential?: string }) => {
          if (!resp?.credential) {
            setError("Google sign-in mukammal nahi hua. Dobara try karein.");
            return;
          }
          setError("");
          setGoogleLoading(true);
          googleInFlightRef.current = true;
          try {
            const cred = GoogleAuthProvider.credential(resp.credential);
            const result = await signInWithCredential(auth, cred);
            const u = result.user;
            if (onGoogleAuthSuccess) {
              await onGoogleAuthSuccess({
                uid: u.uid,
                displayName: u.displayName,
                email: u.email,
                photoURL: u.photoURL,
              });
            }
          } catch (e: any) {
            console.warn("[google-login] GIS ID-token signInWithCredential failed:", e?.code || e);
            setError(
              e?.message && /restricted/i.test(e.message)
                ? e.message
                : "Google sign-in verify nahi ho saka. Dobara try karein."
            );
          } finally {
            googleInFlightRef.current = false;
            setGoogleLoading(false);
          }
        },
      });
      g.accounts.id.renderButton(container, {
        theme: "outline",
        size: "large",
        shape: "pill",
        width: Math.min(320, Math.max(240, container.clientWidth || 280)),
        text: "continue_with",
      });
    } catch (e) {
      console.warn("[google-login] GIS button render skipped:", e);
    }
  }, [isOpen, isStaffMode, showAltGoogleOption, gisReady, onGoogleAuthSuccess]);

  if (!isOpen) return null;

  const resetOtpStateForStaffToggle = () => {
    flowIdRef.current += 1;
    setOtpStep("details");
    setOtpCode("");
    setUserName("");
    setNameTouched(false);
    setPhoneNumber("");
    setPassword("");
    setError("");
    setInfoMsg("");
    setIsWaitingForSms(false);
    setSendTimedOut(false);
    setCodeExpiresAtMs(null);
    setSecondsLeft(0);
    setAttemptsLeft(OTP_MAX_ATTEMPTS);
    setResendsUsed(0);
    setIsLocked(false);
    setStoredName("");
    setPinCode("");
    setPinCodeConfirm("");
    setPinAttemptsLeft(PIN_MAX_ATTEMPTS);
    setPinLocked(false);
    setIsPinReset(false);
    setPinSaveFailed(false);
  };

  /** Returning user? Prefill the stored name once the phone is complete
   *  (one silent read of users/{phone}, best-effort — a failure just leaves
   *  the field blank). No doc is created by this read. */
  const maybePrefillName = (digits: string) => {
    if (digits.length !== 11 || nameTouched) return;
    if (lastPrefillPhoneRef.current === digits) return;
    lastPrefillPhoneRef.current = digits;
    getVerifiedUserDoc(digits)
      .then((d) => {
        if (d && typeof d.name === "string" && d.name.trim()) {
          setUserName(d.name.trim());
          setStoredName(d.name.trim());
        }
      })
      .catch(() => {});
  };

  /** Shared OTP-send body (fast path + awaited path) — used by the
   *  details-form submit (after the PIN check) and by the forgot-PIN /
   *  PIN-locked path. OTP behaviour itself is UNCHANGED; only the caller
   *  decides whether a code is sent at all. */
  const sendOtpFlow = async (cleanPhone: string) => {
    const flowId = ++flowIdRef.current;
    const typedName = userName.trim();
    const knownName = typedName || storedName;

    // FAST PATH (owner 29 Nov 2026: "click sidha OTP pe jaye, ye loading
    // na ho"): when the name is already known, jump STRAIGHT to the OTP
    // code screen on tap — no spinner wait. The code request runs in the
    // background; the SMS arrives in seconds and the 10-minute countdown
    // runs from the tap. If the name is blank we keep the old awaited path
    // below so the name-required error still shows on the details step.
    if (knownName) {
      setStoredName(knownName);
      setCodeExpiresAtMs(Date.now() + OTP_TTL_MS);
      setAttemptsLeft(OTP_MAX_ATTEMPTS);
      setResendsUsed(0);
      setIsLocked(false);
      setOtpStep("verify");
      setResendCooldown(60);
      setInfoMsg("6-digit code SMS par aa raha hai — aate hi yahan likhein.");
      setLoading(false);
      setIsWaitingForSms(false);
      requestOtpCode(cleanPhone, knownName, { isResend: false })
        .then((result) => {
          if (flowIdRef.current !== flowId) return;
          setStoredName(result.storedName);
          setCodeExpiresAtMs(result.expiresAtMillis);
          setResendsUsed(result.resendsUsed);
          setInfoMsg(
            `6-digit code Dadu Food ke number se SMS par ${cleanPhone} ko bhej diya gaya hai. Code 10 minute ke liye valid hai.`
          );
        })
        .catch((err: any) => {
          if (flowIdRef.current !== flowId) return;
          if (err instanceof OtpError && err.code === "send-timeout") {
            setSendTimedOut(true);
            setError(err.message);
          } else if (err instanceof OtpError) {
            setError(err.message);
          } else {
            setError("Server busy hai, thodi der baad dobara try karein.");
          }
        });
      return;
    }

    // Name blank → old awaited path (validates fast).
    setLoading(true);
    setIsWaitingForSms(true);
    setInfoMsg("Code bheja ja raha hai — Dadu Food ke number se SMS aayega, 1 minute tak lag sakta hai.");
    try {
      const result = await requestOtpCode(cleanPhone, typedName, {
        isResend: false,
      });
      if (flowIdRef.current !== flowId) return;
      setStoredName(result.storedName);
      setCodeExpiresAtMs(result.expiresAtMillis);
      setAttemptsLeft(OTP_MAX_ATTEMPTS);
      setResendsUsed(result.resendsUsed);
      setIsLocked(false);
      setOtpStep("verify");
      setResendCooldown(60);
      setInfoMsg(
        `6-digit code Dadu Food ke number se SMS par ${cleanPhone} ko bhej diya gaya hai. Code 10 minute ke liye valid hai.`
      );
    } catch (err: any) {
      if (flowIdRef.current !== flowId) return;
      if (err instanceof OtpError && err.code === "send-timeout") {
        // Request is queued and the admin panel / cron may still send — let the user
        // re-check status without spending a resend.
        setSendTimedOut(true);
        setError(err.message);
      } else if (err instanceof OtpError) {
        setError(err.message);
      } else {
        setError("Server busy hai, thodi der baad dobara try karein.");
      }
    } finally {
      if (flowIdRef.current === flowId) {
        setLoading(false);
        setIsWaitingForSms(false);
      }
    }
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError("");
    setInfoMsg("");
    setSendTimedOut(false);

    const cleanPhone = normalizePhone(phoneNumber);
    if (!cleanPhone) {
      setError("Sahi 11-digit Pakistani mobile number likhein jo 03 se shuru ho (masalan 03XX-XXXXXXX).");
      return;
    }

    // PIN branch (owner 30 Nov 2026): an account WITH a PIN logs in with
    // the PIN — no OTP, no SMS. One silent doc read; a failed read falls
    // through to the OTP flow below so a flaky read never blocks login.
    setLoading(true);
    const pinState = await getUserPinState(cleanPhone).catch(() => null);
    setLoading(false);
    if (pinState === "has-pin") {
      setIsPinReset(false);
      setPinAttemptsLeft(PIN_MAX_ATTEMPTS);
      setPinLocked(false);
      setPinCode("");
      setPinCodeConfirm("");
      setPinSaveFailed(false);
      setOtpStep("pin");
      setInfoMsg("Is number par PIN set hai — PIN likh kar seedha login karein, koi SMS nahi aayega.");
      return;
    }

    // No PIN on this account (new or legacy user) — OTP flow as before.
    // After a correct code the user sets their PIN (step "setpin").
    setIsPinReset(false);
    await sendOtpFlow(cleanPhone);
  };

  /** After a send timeout, re-check whether the admin panel / cron has
   *  written the code yet — costs no resend and no new request. */
  const handleRecheckStatus = async () => {
    const cleanPhone = normalizePhone(phoneNumber);
    if (!cleanPhone) return;
    setError("");
    setInfoMsg("Code ka status check ho raha hai...");
    setLoading(true);
    try {
      const { expiresAtMillis } = await waitForCodeSent(cleanPhone);
      setSendTimedOut(false);
      setCodeExpiresAtMs(expiresAtMillis);
      setAttemptsLeft(OTP_MAX_ATTEMPTS);
      setIsLocked(false);
      setOtpStep("verify");
      setResendCooldown(60);
      setInfoMsg(
        `6-digit code Dadu Food ke number se SMS par ${cleanPhone} ko bhej diya gaya hai. Code 10 minute ke liye valid hai.`
      );
    } catch (err: any) {
      setError(
        err instanceof OtpError
          ? err.message
          : "Code abhi tak nahi aaya. Thoda wait karke dobara check karein."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || loading) return;
    if (resendsUsed >= OTP_MAX_RESENDS) {
      setError("Code 3 dafa bhej diya gaya hai. Number check karke dobara try karein ya thodi der baad dobara koshish karein.");
      return;
    }
    const cleanPhone = normalizePhone(phoneNumber);
    if (!cleanPhone) return;
    setError("");
    setInfoMsg("Naya code bheja ja raha hai...");
    const flowId = ++flowIdRef.current;
    setLoading(true);
    try {
      const result = await requestOtpCode(cleanPhone, storedName || userName.trim(), {
        isResend: true,
      });
      if (flowIdRef.current !== flowId) return;
      setCodeExpiresAtMs(result.expiresAtMillis);
      setAttemptsLeft(OTP_MAX_ATTEMPTS);
      setResendsUsed(result.resendsUsed);
      setIsLocked(false);
      setOtpCode("");
      setResendCooldown(60);
      setInfoMsg(
        `Naya 6-digit code Dadu Food ke number se SMS par ${cleanPhone} ko bhej diya gaya hai.`
      );
    } catch (err: any) {
      if (flowIdRef.current !== flowId) return;
      if (err instanceof OtpError && err.code === "send-timeout") {
        setSendTimedOut(true);
        setError(err.message);
      } else if (err instanceof OtpError) {
        setError(err.message);
      } else {
        setError("Server busy hai, thodi der baad dobara try karein.");
      }
    } finally {
      if (flowIdRef.current === flowId) setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const cleanCode = otpCode.replace(/\D/g, "").trim();
    if (cleanCode.length !== 6) {
      setError("6-digit code poora likhein jo SMS par aaya hai.");
      return;
    }
    const cleanPhone = normalizePhone(phoneNumber);
    if (!cleanPhone) {
      setError("Number ghalat hai. Dobara check karein.");
      setOtpStep("details");
      return;
    }

    setLoading(true);
    try {
      const verified = await verifyOtpCode(cleanPhone, cleanCode);
      // OTP verified — now the PIN step (owner 30 Nov 2026): a new user
      // creates their 4-digit PIN, a legacy / forgot-PIN user creates a
      // NEW one. Login completes from the set-PIN step (handleSavePin);
      // the `custom-otp:<phone>` marker + customOtpVerified=true are
      // passed there, exactly as this handler used to do directly.
      setOtpCode("");
      setPinCode("");
      setPinCodeConfirm("");
      setPinSaveFailed(false);
      setOtpStep("setpin");
      setInfoMsg(`Number verify ho gaya! Khush amdeed, ${verified.name}. Ab apna 4-digit PIN banayein.`);
    } catch (err: any) {
      if (err instanceof OtpError) {
        if (err.code === "wrong-code" && typeof err.attemptsLeft === "number") {
          setAttemptsLeft(err.attemptsLeft);
        }
        if (err.code === "locked") {
          setIsLocked(true);
          setAttemptsLeft(0);
        }
        setError(err.message);
      } else {
        setError("Server busy hai, thodi der baad dobara try karein.");
      }
    } finally {
      setLoading(false);
    }
  };

  /** PIN login (existing user WITH a PIN): verify the 4-digit PIN against
   *  the stored hash — no OTP, no SMS. 5 wrong PINs lock PIN entry for
   *  this login; the user must then use OTP (forgot-PIN path). */
  const handleVerifyPin = async (e?: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const cleanPin = pinCode.replace(/\D/g, "").slice(0, PIN_LENGTH);
    if (cleanPin.length !== PIN_LENGTH) {
      setError("4-digit PIN poora likhein.");
      return;
    }
    const cleanPhone = normalizePhone(phoneNumber);
    if (!cleanPhone) {
      setError("Number ghalat hai. Dobara check karein.");
      setOtpStep("details");
      return;
    }

    setLoading(true);
    try {
      const result = await verifyPin(cleanPhone, cleanPin);
      // Same handoff to App.tsx as the OTP path: the `custom-otp:<phone>`
      // marker + customOtpVerified=true (see handleVerifyOtp comment).
      await onAuthSuccess(cleanPhone, false, undefined, `custom-otp:${cleanPhone}`, true);
      setInfoMsg(`PIN se login ho gaya! Khush amdeed, ${result.name}.`);
    } catch (err: any) {
      if (err instanceof OtpError) {
        if (err.code === "wrong-pin") {
          const left = pinAttemptsLeft - 1;
          setPinAttemptsLeft(left);
          if (left <= 0) {
            setPinLocked(true);
            setError("5 ghalat PIN — PIN lock ho gaya hai. OTP se login karein.");
          } else {
            setError(`Ghalat PIN hai. ${left} koshish baqi hain.`);
          }
        } else if (err.code === "no-pin") {
          // PIN was cleared elsewhere — fall back to the OTP flow.
          setError(err.message);
          setOtpStep("details");
        } else {
          setError(err.message);
        }
      } else {
        setError("Server busy hai, thodi der baad dobara try karein.");
      }
    } finally {
      setLoading(false);
    }
  };

  /** Forgot PIN / PIN locked: go back through the OTP flow. After a
   *  correct code the user lands on the set-PIN step with a "Naya PIN"
   *  heading (isPinReset). */
  const handleForgotPin = async () => {
    setError("");
    setInfoMsg("");
    setSendTimedOut(false);
    const cleanPhone = normalizePhone(phoneNumber);
    if (!cleanPhone) {
      setError("Sahi 11-digit Pakistani mobile number likhein jo 03 se shuru ho (masalan 03XX-XXXXXXX).");
      setOtpStep("details");
      return;
    }
    setIsPinReset(true);
    setPinLocked(false);
    setPinAttemptsLeft(PIN_MAX_ATTEMPTS);
    await sendOtpFlow(cleanPhone);
  };

  /** Save the 4-digit PIN (after OTP) and complete the login. */
  const handleSavePin = async (e?: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const cleanPin = pinCode.replace(/\D/g, "").slice(0, PIN_LENGTH);
    const cleanConfirm = pinCodeConfirm.replace(/\D/g, "").slice(0, PIN_LENGTH);
    if (cleanPin.length !== PIN_LENGTH || cleanConfirm.length !== PIN_LENGTH) {
      setError("4-digit PIN dono khano mein poora likhein.");
      return;
    }
    if (cleanPin !== cleanConfirm) {
      setError("Dono PIN aik jaise nahi hain — dobara likhein.");
      return;
    }
    const cleanPhone = normalizePhone(phoneNumber);
    if (!cleanPhone) {
      setError("Number ghalat hai. Dobara check karein.");
      setOtpStep("details");
      return;
    }

    setLoading(true);
    try {
      await savePinHash(cleanPhone, cleanPin, {
        name: storedName || userName.trim(),
      });
      await onAuthSuccess(cleanPhone, false, undefined, `custom-otp:${cleanPhone}`, true);
      setInfoMsg("PIN save ho gaya! Khush amdeed.");
    } catch (err: any) {
      // The user is already OTP-verified — a failed PIN save must not
      // block login. Offer the continue-without-PIN path below.
      setPinSaveFailed(true);
      if (err instanceof OtpError) {
        setError(err.message);
      } else {
        setError("PIN save nahi ho saka. Aap phir bhi login kar sakte hain — neeche 'Login Jaari Rakhein' dabayein.");
      }
    } finally {
      setLoading(false);
    }
  };

  /** PIN save failed (e.g. no WebCrypto) — the user is already
   *  OTP-verified, so let them log in without a PIN this time. */
  const handleContinueWithoutPin = async () => {
    const cleanPhone = normalizePhone(phoneNumber);
    if (!cleanPhone) return;
    setLoading(true);
    try {
      await onAuthSuccess(cleanPhone, false, undefined, `custom-otp:${cleanPhone}`, true);
    } finally {
      setLoading(false);
    }
  };

  const isTopLevelWindow = (): boolean => {
    try {
      return window.top === window.self;
    } catch {
      return false;
    }
  };

  const tryGisFallback = (): boolean => {
    const g = (window as any).google;
    if (!g?.accounts?.oauth2?.initTokenClient) return false;

    setError("");
    setInfoMsg("");
    setGoogleLoading(true);
    googleInFlightRef.current = true;

    const tokenClient = g.accounts.oauth2.initTokenClient({
      client_id: FIREBASE_GOOGLE_OAUTH_CLIENT_ID,
      scope: "openid email profile",
      error_callback: (err: any) => {
        const type = err?.type || "";
        if (type === "popup_closed") {
          setError("Google sign-in cancel ho gaya. Dobara try karein.");
        } else if (type === "popup_failed_to_open") {
          setError("Popup block ho gaya hai. Browser mein popup allow karke dobara try karein.");
        } else {
          setError("Google sign-in mukammal nahi hua. Dobara try karein.");
        }
        googleInFlightRef.current = false;
        setGoogleLoading(false);
      },
      callback: async (resp: any) => {
        try {
          if (!resp?.access_token) {
            setError("Google sign-in mukammal nahi hua. Dobara try karein.");
            return;
          }

          // Sign into Firebase Auth with the Google access token first so
          // Firestore security rules receive a valid request.auth session.
          try {
            const cred = GoogleAuthProvider.credential(null, resp.access_token);
            const result = await signInWithCredential(auth, cred);
            const u = result.user;
            if (onGoogleAuthSuccess) {
              await onGoogleAuthSuccess({
                uid: u.uid,
                displayName: u.displayName,
                email: u.email,
                photoURL: u.photoURL,
              });
            }
            return;
          } catch (credErr: any) {
            if (credErr?.message && /restricted/i.test(credErr.message)) {
              setError(credErr.message);
              return;
            }
            console.warn("[google-login] GIS access-token Firebase exchange failed:", credErr?.code || credErr);
          }

          const me = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
            headers: { Authorization: `Bearer ${resp.access_token}` },
          }).then((r) => r.json());
          if (!me?.email) {
            setError("Google se email nahi mili. Dobara try karein.");
            return;
          }
          if (onGoogleAuthSuccess) {
            await onGoogleAuthSuccess({
              uid: String(me.sub || me.email),
              displayName: me.name || null,
              email: me.email,
              photoURL: me.picture || null,
            });
          }
        } catch (err: any) {
          setError(
            err?.message && /restricted/i.test(err.message)
              ? err.message
              : "Google sign-in ke baad profile nahi mili. Dobara try karein."
          );
        } finally {
          googleInFlightRef.current = false;
          setGoogleLoading(false);
        }
      },
    });

    tokenClient.requestAccessToken({ prompt: "select_account" });
    return true;
  };

  const handleGoogleRedirectLogin = async () => {
    if (googleInFlightRef.current) return;
    setError("");
    setInfoMsg("Google login page khul raha hai...");
    setGoogleLoading(true);
    googleInFlightRef.current = true;
    try {
      const provider = new GoogleAuthProvider();
      provider.addScope("email");
      provider.addScope("profile");
      provider.setCustomParameters({ prompt: "select_account" });
      try {
        sessionStorage.setItem("dadu_google_redirect_pending", String(Date.now()));
      } catch {
        // ignore storage errors
      }
      await signInWithRedirect(auth, provider);
    } catch (err: any) {
      console.warn("[google-login] signInWithRedirect failed:", err?.code || err);
      try {
        sessionStorage.removeItem("dadu_google_redirect_pending");
      } catch {
        // ignore
      }
      setError("Redirect login shuru nahi ho saka. Upar wala Google button try karein.");
      googleInFlightRef.current = false;
      setGoogleLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (googleInFlightRef.current) return;
    googleInFlightRef.current = true;
    setError("");
    setInfoMsg("");
    setGoogleLoading(true);

    const provider = new GoogleAuthProvider();
    provider.addScope("email");
    provider.addScope("profile");
    provider.setCustomParameters({ prompt: "select_account" });

    try {
      // Primary path: Firebase Auth signInWithPopup (invoked synchronously
      // inside click handler to preserve browser user activation).
      const result = await signInWithPopup(auth, provider);
      const u = result.user;
      if (onGoogleAuthSuccess) {
        await onGoogleAuthSuccess({
          uid: u.uid,
          displayName: u.displayName,
          email: u.email,
          photoURL: u.photoURL,
        });
      }
      setShowAltGoogleOption(false);
      googleInFlightRef.current = false;
      setGoogleLoading(false);
      return;
    } catch (err: any) {
      const code = err?.code || "";
      console.warn("[google-login] signInWithPopup failed:", code, err?.message);

      // Surface custom domain errors thrown by onGoogleAuthSuccess (e.g. restricted account)
      if (!code && err?.message && /restricted|blocked/i.test(err.message)) {
        setError(err.message);
        googleInFlightRef.current = false;
        setGoogleLoading(false);
        return;
      }

      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        setShowAltGoogleOption(true);
        setError("Google popup band ho gaya. Dobara try karein ya neeche Alternate Google Login use karein.");
        googleInFlightRef.current = false;
        setGoogleLoading(false);
        return;
      }

      if (code === "auth/popup-blocked") {
        setShowAltGoogleOption(true);
        setError("Browser ne popup block kar diya hai. Neeche Alternate Google Login ya Redirect button tap karein.");
        googleInFlightRef.current = false;
        setGoogleLoading(false);
        return;
      }

      if (code === "auth/unauthorized-domain") {
        setShowAltGoogleOption(true);
        const host = typeof window !== "undefined" ? window.location.hostname : "";
        setError(
          `Is domain (${host}) par popup authorize nahi hai. Neeche Alternate Google Login try karein ya Firebase Authorized Domains check karein.`
        );
        googleInFlightRef.current = false;
        setGoogleLoading(false);
        return;
      }

      if (code === "auth/operation-not-allowed") {
        setError("Firebase Console mein Google Sign-In provider enable nahi hai.");
        googleInFlightRef.current = false;
        setGoogleLoading(false);
        return;
      }

      if (code === "auth/network-request-failed") {
        setError("Internet connection ka masla hai. Connection check karke dobara try karein.");
        googleInFlightRef.current = false;
        setGoogleLoading(false);
        return;
      }

      if (code === "auth/account-exists-with-different-credential") {
        setError("Yeh Gmail pehle kisi aur tareeqe se register hai. Phone OTP ya Staff Login try karein.");
        googleInFlightRef.current = false;
        setGoogleLoading(false);
        return;
      }

      if (
        code === "auth/internal-error" ||
        code === "auth/operation-not-supported-in-this-environment" ||
        code === "auth/web-storage-unsupported"
      ) {
        setShowAltGoogleOption(true);
        setError("Standard Google popup is browser mein nahi khul saka. Neeche Alternate Google Login tap karein.");
        googleInFlightRef.current = false;
        setGoogleLoading(false);
        return;
      }

      setShowAltGoogleOption(true);
      const codeSuffix = code ? ` (${code})` : "";
      setError(`Google sign-in fail ho gaya. Dobara try karein ya neeche Alternate Login use karein.${codeSuffix}`);
      googleInFlightRef.current = false;
      setGoogleLoading(false);
    }
  };

  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const cleanIdentifier = phoneNumber.trim();
    if (!cleanIdentifier) {
      setError("Please enter your staff email or registered staff phone number.");
      return;
    }
    if (password.length < 4) {
      setError("Please enter your staff password.");
      return;
    }

    setLoading(true);
    try {
      await onAuthSuccess(cleanIdentifier, true, password);
    } catch (err: any) {
      const code = err?.code || "";
      if (code === "resource-exhausted" || /quota/i.test(err?.message || "")) {
        setError("Dadu Food's daily limit is reached. Please try again after 1:00 PM tomorrow.");
      } else {
        setError("Staff authentication failed. Please check your details and try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div ref={dialogRef} className="fixed inset-0 z-[999] flex items-end sm:items-center justify-center sm:p-6">
      <div
        className="absolute inset-0 bg-black/75 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-heading"
        tabIndex={-1}
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={springSmooth}
        className="relative w-full sm:max-w-sm bg-white dark:bg-[#14141A] rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl border border-[#E6E6EE] dark:border-[#272733]"
      >
        <button
          type="button"
          onClick={() => {
            setIsStaffMode(!isStaffMode);
            resetOtpStateForStaffToggle();
          }}
          className="absolute top-4 left-4 min-h-[48px] min-w-[48px] flex items-center justify-center bg-black/20 hover:bg-black/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 text-white rounded-full z-10 transition-all duration-180 active:scale-[0.97] active:brightness-110 cursor-pointer"
          title={isStaffMode ? "Back to Customer Sign-In" : "Staff / Admin Login"}
          aria-label={isStaffMode ? "Switch to customer login" : "Switch to staff login"}
        >
          <UserCog className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute top-4 right-4 min-h-[48px] min-w-[48px] flex items-center justify-center bg-black/20 hover:bg-black/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 text-white rounded-full z-10 transition-all duration-180 active:scale-[0.97] active:brightness-110 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="bg-[#E21B70] p-6 text-center">
          <img
            src={daduLogo}
            alt="Dadu Food Logo"
            className="w-16 h-16 rounded-2xl mx-auto shadow-xl border-2 border-white/25 mb-3 object-cover"
          />
          <h2 id="auth-modal-heading" className="text-xl font-black text-white tracking-tight">
            {isStaffMode
              ? "Staff & Admin Login"
              : otpStep === "verify"
              ? "Verify SMS Code"
              : otpStep === "pin"
              ? "PIN se Login"
              : otpStep === "setpin"
              ? isPinReset
                ? "Naya PIN Banayein"
                : "Apna PIN Banayein"
              : "Welcome to Dadu Food"}
          </h2>
          <p className="text-xs text-white/90 mt-1 font-medium">
            {isStaffMode
              ? "Authorized Dadu Food staff & riders only"
              : otpStep === "verify"
              ? "Dadu Food ke number se SMS par 6-digit code bheja gaya hai"
              : otpStep === "pin"
              ? "Apna 4-digit PIN likhein — koi SMS nahi aayega"
              : otpStep === "setpin"
              ? "4-digit PIN do dafa likhein — agli dafa isi PIN se seedha login hoga"
              : "Phone OTP ya Google se sign in karein"}
          </p>
        </div>

        <div className="p-6 sm:p-7 space-y-4">
          {error && (
            <div role="alert" className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs p-3 rounded-xl font-semibold text-center leading-relaxed animate-fade-in">
              {error}
            </div>
          )}

          {infoMsg && !error && (
            <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs p-3 rounded-xl font-semibold text-center flex items-center justify-center gap-1.5 animate-fade-in">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{infoMsg}</span>
            </div>
          )}

          {isStaffMode ? (
            <form onSubmit={handleStaffSubmit} className="space-y-4">
              <div className="space-y-3">
                <div className="relative">
                  <Phone className="absolute left-4 top-3.5 w-5 h-5 text-zinc-400" />
                  <input
                    type="text"
                    required
                    placeholder="Staff Email or Phone"
                    aria-label="Staff email or phone number"
                    autoComplete="username"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    className="w-full pl-12 pr-4 py-3.5 rounded-2xl border border-zinc-300 dark:border-zinc-700 outline-none focus:border-[#E21B70] focus:ring-2 focus:ring-[#E21B70]/20 transition-all duration-300 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-bold text-sm"
                  />
                </div>
                <div className="relative">
                  <Key className="absolute left-4 top-3.5 w-5 h-5 text-zinc-400" />
                  <input
                    type="password"
                    required
                    placeholder="Staff Password"
                    aria-label="Staff password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-12 pr-4 py-3.5 rounded-2xl border border-zinc-300 dark:border-zinc-700 outline-none focus:border-[#E21B70] focus:ring-2 focus:ring-[#E21B70]/20 transition-all duration-300 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-bold text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !phoneNumber.trim() || password.length < 4}
                className="w-full min-h-[48px] bg-[#E21B70] hover:bg-[#C2145E] text-white font-black tracking-wide shadow-md transition-all duration-180 active:scale-[0.97] active:brightness-110 flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm uppercase disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer relative overflow-hidden after:content-[''] after:absolute after:inset-0 after:rounded-[inherit] after:bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.45)_0%,rgba(255,255,255,0)_65%)] after:opacity-0 after:scale-50 after:transition-all after:duration-300 after:pointer-events-none active:after:opacity-100 active:after:scale-125 active:after:duration-100"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <>Verify &amp; Login <ArrowRight className="w-4 h-4" /></>}
              </button>
            </form>
          ) : otpStep === "details" ? (
            <div className="space-y-4">
              <form onSubmit={handleSendOtp} className="space-y-3.5">
                <div className="relative">
                  <User className="absolute left-4 top-3.5 w-5 h-5 text-zinc-400" />
                  <input
                    type="text"
                    placeholder="Apna naam likhein"
                    aria-label="Your name"
                    autoComplete="name"
                    value={userName}
                    onChange={(e) => {
                      setNameTouched(true);
                      setUserName(e.target.value);
                    }}
                    className="w-full pl-12 pr-4 py-3.5 rounded-2xl border border-zinc-300 dark:border-zinc-700 outline-none focus:border-[#E21B70] focus:ring-2 focus:ring-[#E21B70]/20 transition-all duration-300 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-bold text-sm"
                  />
                </div>
                <div className="relative">
                  <Phone className="absolute left-4 top-3.5 w-5 h-5 text-zinc-400" />
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    placeholder="03XX-XXXXXXX"
                    aria-label="Mobile number"
                    autoComplete="tel-national"
                    value={phoneNumber}
                    onChange={(e) => {
                      let val = e.target.value.replace(/\D/g, "");
                      // Pasting "+92 3XX-XXXXXXX" (12 digits) used to get
                      // sliced to "923..." and then rejected by the 03...
                      // check with no hint why — normalise it to local form.
                      if (val.startsWith("92") && val.length >= 12) {
                        val = "0" + val.slice(2);
                      }
                      const next = val.slice(0, 11);
                      setPhoneNumber(next);
                      maybePrefillName(next);
                    }}
                    className="w-full pl-12 pr-4 py-3.5 rounded-2xl border border-zinc-300 dark:border-zinc-700 outline-none focus:border-[#E21B70] focus:ring-2 focus:ring-[#E21B70]/20 transition-all duration-300 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-bold text-lg tracking-wide"
                  />
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 text-center">
                  PIN set hai to seedha PIN se login hoga, warna SMS par 6-digit code aayega. Code 10 minute ke liye valid hoga.
                </p>
                <button
                  type="submit"
                  disabled={loading || googleLoading || phoneNumber.length < 11}
                  className="w-full min-h-[48px] bg-[#E21B70] hover:bg-[#C2145E] text-white font-black tracking-wide shadow-md transition-all duration-180 active:scale-[0.97] active:brightness-110 flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm uppercase disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer relative overflow-hidden after:content-[''] after:absolute after:inset-0 after:rounded-[inherit] after:bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.45)_0%,rgba(255,255,255,0)_65%)] after:opacity-0 after:scale-50 after:transition-all after:duration-300 after:pointer-events-none active:after:opacity-100 active:after:scale-125 active:after:duration-100"
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <>Aage Barhein <ArrowRight className="w-4 h-4" /></>}
                </button>
              </form>

              {sendTimedOut && (
                <button
                  type="button"
                  disabled={loading || googleLoading}
                  onClick={handleRecheckStatus}
                  className="w-full min-h-[48px] bg-white dark:bg-[#1D1D26] text-[#E21B70] border border-[#E21B70]/40 font-extrabold text-sm rounded-2xl py-3 px-4 flex items-center justify-center gap-2 shadow-2xs transition-all duration-180 active:scale-[0.97] cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Status Dobara Check Karein</span>
                </button>
              )}

              <div className="relative flex items-center justify-center py-0.5">
                <div className="w-full border-t border-zinc-200 dark:border-zinc-800" />
                <span className="px-3 bg-white dark:bg-[#14141A] text-[11px] font-bold text-zinc-400 uppercase tracking-wider shrink-0">
                  ya
                </span>
                <div className="w-full border-t border-zinc-200 dark:border-zinc-800" />
              </div>

              <button
                type="button"
                disabled={loading || googleLoading}
                onClick={handleGoogleSignIn}
                className="w-full min-h-[48px] bg-white dark:bg-[#1D1D26] hover:bg-zinc-50 dark:hover:bg-[#252530] text-[#14141A] dark:text-white border border-zinc-300 dark:border-zinc-700 font-extrabold text-sm rounded-2xl py-3 px-4 flex items-center justify-center gap-2.5 shadow-2xs transition-all duration-180 active:scale-[0.97] active:brightness-110 cursor-pointer disabled:opacity-50"
              >
                {googleLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                ) : (
                  <>
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v2.98h3.88c2.27-2.09 3.54-5.17 3.54-8.8z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-2.98c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.29v3.08C3.27 21.31 7.31 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.3c-.24-.72-.38-1.49-.38-2.3s.14-1.58.38-2.3V6.62H1.29C.47 8.24 0 10.07 0 12s.47 3.76 1.29 5.38l3.99-3.08z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.74c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.27 2.69 1.29 6.62l3.99 3.08c.95-2.85 3.6-4.96 6.72-4.96z"
                      />
                    </svg>
                    <span>Continue with Google</span>
                  </>
                )}
              </button>

              {showAltGoogleOption && (
                <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-3 space-y-2.5 animate-fade-in">
                  <p className="text-[11px] font-bold text-zinc-600 dark:text-zinc-300 text-center">
                    Alternate Gmail Login Options
                  </p>
                  <div ref={gisButtonRef} className="flex justify-center min-h-[40px]" />
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {gisReady && (
                      <button
                        type="button"
                        disabled={loading || googleLoading}
                        onClick={() => {
                          if (!tryGisFallback()) {
                            setError("Google service abhi load ho rahi hai, 2 second baad dobara tap karein.");
                          }
                        }}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#1D1D26] border border-zinc-300 dark:border-zinc-700 text-xs font-extrabold text-zinc-800 dark:text-zinc-100 hover:border-[#E21B70] transition cursor-pointer disabled:opacity-50"
                      >
                        Direct Gmail Popup
                      </button>
                    )}
                    {isTopLevelWindow() && (
                      <button
                        type="button"
                        disabled={loading || googleLoading}
                        onClick={handleGoogleRedirectLogin}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#E21B70]/10 border border-[#E21B70]/30 text-xs font-extrabold text-[#E21B70] hover:bg-[#E21B70]/15 transition cursor-pointer disabled:opacity-50"
                      >
                        Full-Page Google Redirect
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : otpStep === "verify" ? (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="flex flex-col items-center gap-2.5">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-zinc-700 dark:text-zinc-200">
                  <ShieldCheck className="w-5 h-5 text-[#E21B70]" />
                  6-digit code likhein
                </span>
                <InputOTP
                  maxLength={6}
                  value={otpCode}
                  onChange={(value) => setOtpCode(value.replace(/\D/g, "").slice(0, 6))}
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  aria-label="6-digit OTP code"
                  containerClassName="justify-center"
                >
                  <InputOTPGroup className="gap-2">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <InputOTPSlot
                        key={i}
                        index={i}
                        className="size-11 sm:size-12 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-lg font-black text-zinc-900 dark:text-zinc-100 first:rounded-xl last:rounded-xl data-[active=true]:border-[#E21B70] data-[active=true]:ring-2 data-[active=true]:ring-[#E21B70]/20"
                      />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 text-center">
                  Dadu Food ke number se SMS par {phoneNumber} ko code bheja gaya hai
                  {storedName ? ` (${storedName})` : ""}
                </p>
                {codeExpiresAtMs != null && secondsLeft > 0 && !isLocked && (
                  <p className={`inline-flex items-center gap-1 text-[11px] font-bold ${secondsLeft <= 60 ? "text-red-600 dark:text-red-400" : "text-zinc-500 dark:text-zinc-400"}`}>
                    <Timer className="w-3.5 h-3.5" />
                    Code {formatCountdown(secondsLeft * 1000)} mein khatam hoga
                  </p>
                )}
                {codeExpiresAtMs != null && secondsLeft <= 0 && !isLocked && (
                  <p className="text-[11px] font-bold text-red-600 dark:text-red-400">
                    Code ki muddat khatam ho gayi — naya code mangwayen.
                  </p>
                )}
                {attemptsLeft < OTP_MAX_ATTEMPTS && !isLocked && (
                  <p className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                    Ghalat code — {attemptsLeft} koshish baqi hain
                  </p>
                )}
              </div>

              {isLocked && (
                <div role="alert" className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs p-3 rounded-xl font-semibold text-center leading-relaxed flex flex-col items-center gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="w-4 h-4 shrink-0" />
                    5 ghalat koshishain — code lock ho gaya hai.
                  </span>
                  <span>Naya code mangwayen (ye aap ki resend limit mein se aik istemal hoga).</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || otpCode.length < 6 || isLocked}
                className="w-full min-h-[48px] bg-[#E21B70] hover:bg-[#C2145E] text-white font-black tracking-wide shadow-md transition-all duration-180 active:scale-[0.97] active:brightness-110 flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm uppercase disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer relative overflow-hidden after:content-[''] after:absolute after:inset-0 after:rounded-[inherit] after:bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.45)_0%,rgba(255,255,255,0)_65%)] after:opacity-0 after:scale-50 after:transition-all after:duration-300 after:pointer-events-none active:after:opacity-100 active:after:scale-125 active:after:duration-100"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <>Verify Karein &amp; Login <ArrowRight className="w-4 h-4" /></>}
              </button>

              {sendTimedOut && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleRecheckStatus}
                  className="w-full min-h-[48px] bg-white dark:bg-[#1D1D26] text-[#E21B70] border border-[#E21B70]/40 font-extrabold text-sm rounded-2xl py-3 px-4 flex items-center justify-center gap-2 shadow-2xs transition-all duration-180 active:scale-[0.97] cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Status Dobara Check Karein</span>
                </button>
              )}

              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    flowIdRef.current += 1;
                    setOtpStep("details");
                    setOtpCode("");
                    setError("");
                    setInfoMsg("");
                    setIsLocked(false);
                    setCodeExpiresAtMs(null);
                  }}
                  className="inline-flex items-center gap-1 min-h-[44px] px-2 py-1 font-bold text-zinc-600 dark:text-zinc-300 hover:text-[#E21B70] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E21B70]/50 rounded-lg transition-transform duration-180 active:scale-[0.97] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Number Badlein
                </button>
                <button
                  type="button"
                  disabled={resendCooldown > 0 || loading || resendsUsed >= OTP_MAX_RESENDS}
                  onClick={handleResendOtp}
                  className="inline-flex items-center gap-1 min-h-[44px] px-2 py-1 font-bold text-[#E21B70] disabled:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E21B70]/50 rounded-lg transition-transform duration-180 active:scale-[0.97] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {resendCooldown > 0
                    ? `Dobara ${resendCooldown}s mein`
                    : resendsUsed >= OTP_MAX_RESENDS
                    ? "Resend Limit Khatam"
                    : isLocked
                    ? "Naya Code Mangwayen"
                    : "Dobara Code Bhejein"}
                </button>
              </div>
            </form>
          ) : otpStep === "pin" ? (
            <form onSubmit={handleVerifyPin} className="space-y-4">
              <div className="flex flex-col items-center gap-2.5">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-zinc-700 dark:text-zinc-200">
                  <Lock className="w-5 h-5 text-[#E21B70]" />
                  4-digit PIN likhein
                </span>
                <div className="relative w-full">
                  <Lock className="absolute left-4 top-3.5 w-5 h-5 text-zinc-400" />
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="current-password"
                    placeholder="••••"
                    aria-label="4-digit PIN"
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value.replace(/\D/g, "").slice(0, PIN_LENGTH))}
                    className="w-full pl-12 pr-4 py-3.5 rounded-2xl border border-zinc-300 dark:border-zinc-700 outline-none focus:border-[#E21B70] focus:ring-2 focus:ring-[#E21B70]/20 transition-all duration-300 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-bold text-lg tracking-[0.5em] text-center"
                  />
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 text-center">
                  {phoneNumber} par PIN se login ho raha hai
                  {storedName ? ` (${storedName})` : ""} — koi SMS nahi aayega
                </p>
                {pinAttemptsLeft < PIN_MAX_ATTEMPTS && !pinLocked && (
                  <p className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                    Ghalat PIN — {pinAttemptsLeft} koshish baqi hain
                  </p>
                )}
              </div>

              {pinLocked && (
                <div role="alert" className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs p-3 rounded-xl font-semibold text-center leading-relaxed flex flex-col items-center gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="w-4 h-4 shrink-0" />
                    5 ghalat PIN — PIN lock ho gaya hai.
                  </span>
                  <span>OTP se login karein — OTP verify ke baad naya PIN bana sakte hain.</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || pinCode.length < PIN_LENGTH || pinLocked}
                className="w-full min-h-[48px] bg-[#E21B70] hover:bg-[#C2145E] text-white font-black tracking-wide shadow-md transition-all duration-180 active:scale-[0.97] active:brightness-110 flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm uppercase disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer relative overflow-hidden after:content-[''] after:absolute after:inset-0 after:rounded-[inherit] after:bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.45)_0%,rgba(255,255,255,0)_65%)] after:opacity-0 after:scale-50 after:transition-all after:duration-300 after:pointer-events-none active:after:opacity-100 active:after:scale-125 active:after:duration-100"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <>PIN se Login <ArrowRight className="w-4 h-4" /></>}
              </button>

              {pinLocked && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleForgotPin}
                  className="w-full min-h-[48px] bg-white dark:bg-[#1D1D26] text-[#E21B70] border border-[#E21B70]/40 font-extrabold text-sm rounded-2xl py-3 px-4 flex items-center justify-center gap-2 shadow-2xs transition-all duration-180 active:scale-[0.97] cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>OTP se Login Karein</span>
                </button>
              )}

              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    flowIdRef.current += 1;
                    setOtpStep("details");
                    setPinCode("");
                    setError("");
                    setInfoMsg("");
                    setPinLocked(false);
                    setPinAttemptsLeft(PIN_MAX_ATTEMPTS);
                  }}
                  className="inline-flex items-center gap-1 min-h-[44px] px-2 py-1 font-bold text-zinc-600 dark:text-zinc-300 hover:text-[#E21B70] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E21B70]/50 rounded-lg transition-transform duration-180 active:scale-[0.97] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Number Badlein
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleForgotPin}
                  className="inline-flex items-center gap-1 min-h-[44px] px-2 py-1 font-bold text-[#E21B70] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E21B70]/50 rounded-lg transition-transform duration-180 active:scale-[0.97] cursor-pointer"
                >
                  PIN Bhool Gaye?
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSavePin} className="space-y-4">
              <div className="flex flex-col items-center gap-2.5">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-zinc-700 dark:text-zinc-200">
                  <Lock className="w-5 h-5 text-[#E21B70]" />
                  {isPinReset ? "Naya 4-digit PIN banayein" : "Apna 4-digit PIN banayein"}
                </span>
                <div className="relative w-full">
                  <Lock className="absolute left-4 top-3.5 w-5 h-5 text-zinc-400" />
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="new-password"
                    placeholder="4-digit PIN"
                    aria-label="4-digit PIN"
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value.replace(/\D/g, "").slice(0, PIN_LENGTH))}
                    className="w-full pl-12 pr-4 py-3.5 rounded-2xl border border-zinc-300 dark:border-zinc-700 outline-none focus:border-[#E21B70] focus:ring-2 focus:ring-[#E21B70]/20 transition-all duration-300 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-bold text-lg tracking-[0.5em] text-center"
                  />
                </div>
                <div className="relative w-full">
                  <Lock className="absolute left-4 top-3.5 w-5 h-5 text-zinc-400" />
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="new-password"
                    placeholder="PIN dobara likhein"
                    aria-label="PIN dobara likhein"
                    value={pinCodeConfirm}
                    onChange={(e) => setPinCodeConfirm(e.target.value.replace(/\D/g, "").slice(0, PIN_LENGTH))}
                    className="w-full pl-12 pr-4 py-3.5 rounded-2xl border border-zinc-300 dark:border-zinc-700 outline-none focus:border-[#E21B70] focus:ring-2 focus:ring-[#E21B70]/20 transition-all duration-300 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-bold text-lg tracking-[0.5em] text-center"
                  />
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 text-center">
                  Agli dafa isi PIN se seedha login hoga — koi SMS nahi aayega. PIN kisi ko na batayein.
                </p>
              </div>

              <button
                type="submit"
                disabled={loading || pinCode.length < PIN_LENGTH || pinCodeConfirm.length < PIN_LENGTH}
                className="w-full min-h-[48px] bg-[#E21B70] hover:bg-[#C2145E] text-white font-black tracking-wide shadow-md transition-all duration-180 active:scale-[0.97] active:brightness-110 flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm uppercase disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer relative overflow-hidden after:content-[''] after:absolute after:inset-0 after:rounded-[inherit] after:bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.45)_0%,rgba(255,255,255,0)_65%)] after:opacity-0 after:scale-50 after:transition-all after:duration-300 after:pointer-events-none active:after:opacity-100 active:after:scale-125 active:after:duration-100"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <>PIN Save Karein &amp; Login <ArrowRight className="w-4 h-4" /></>}
              </button>

              {pinSaveFailed && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleContinueWithoutPin}
                  className="w-full min-h-[48px] bg-white dark:bg-[#1D1D26] text-[#E21B70] border border-[#E21B70]/40 font-extrabold text-sm rounded-2xl py-3 px-4 flex items-center justify-center gap-2 shadow-2xs transition-all duration-180 active:scale-[0.97] cursor-pointer disabled:opacity-50"
                >
                  <span>Login Jaari Rakhein (PIN ke baghair)</span>
                </button>
              )}
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}
