import React, { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { springSmooth } from "../utils/motion";
import {
  X,
  Phone,
  ArrowRight,
  UserCog,
  Key,
  ShieldCheck,
  ArrowLeft,
  Loader2,
  User,
  Lock,
  Eye,
  EyeOff,
} from "lucide-react";
import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signInWithCredential,
} from "firebase/auth";
import { auth } from "../firebase";
import daduLogo from "../assets/images/dadu_food_logo_new_1782333467889.jpg";
import { useBodyScrollLock } from "../utils/useBodyScrollLock";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { useBackStackLayer } from "../hooks/useBackStack";
import {
  PIN_LENGTH,
  PinAuthError,
  createPhonePinAccount,
  lookupPhoneAccount,
  normalizePakistaniPhone,
  verifyPhonePinLogin,
} from "../utils/phonePinAuth";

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
    customOtpVerified?: boolean
  ) => Promise<void> | void;
  onGoogleAuthSuccess?: (googleUser: GoogleAuthPayload) => Promise<void> | void;
  // /admin route ya footer Admin Login se khule to seedha staff mode me khule.
  initialStaffMode?: boolean;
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

type PhoneAuthStep = "phone" | "create_pin" | "enter_pin";

export default function AuthModal({
  isOpen,
  onClose,
  onAuthSuccess,
  onGoogleAuthSuccess,
  initialStaffMode = false,
}: AuthModalProps) {
  const [step, setStep] = useState<PhoneAuthStep>("phone");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [userName, setUserName] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [returningName, setReturningName] = useState("");
  const [isLegacyMigration, setIsLegacyMigration] = useState(false);

  // Staff mode
  const [isStaffMode, setIsStaffMode] = useState(initialStaffMode);
  const [password, setPassword] = useState("");

  // Shared UI state
  const [error, setError] = useState("");
  const [infoMsg, setInfoMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showAltGoogleOption, setShowAltGoogleOption] = useState(false);
  const [gisReady, setGisReady] = useState(false);
  useBackStackLayer(step !== "phone", "auth-flow-step", () => { setStep("phone"); setIsLegacyMigration(false); });
  useBackStackLayer(isStaffMode && !initialStaffMode, "auth-staff-mode", () => setIsStaffMode(false));
  useBackStackLayer(showAltGoogleOption, "auth-google-options", () => setShowAltGoogleOption(false));

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const gisButtonRef = useRef<HTMLDivElement | null>(null);
  const googleInFlightRef = useRef(false);

  useFocusTrap(dialogRef, isOpen, onClose);
  useBodyScrollLock(isOpen);

  useEffect(() => {
    if (isOpen) {
      setIsStaffMode(initialStaffMode);
    }
    if (!isOpen) {
      googleInFlightRef.current = false;
      setStep("phone");
      setPin("");
      setConfirmPin("");
      setShowPin(false);
      setReturningName("");
      setIsLegacyMigration(false);
      setError("");
      setInfoMsg("");
      setLoading(false);
      setGoogleLoading(false);
      setShowAltGoogleOption(false);
    }
  }, [isOpen, initialStaffMode]);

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

  const resetForStaffToggle = () => {
    setStep("phone");
    setPhoneNumber("");
    setUserName("");
    setPin("");
    setConfirmPin("");
    setShowPin(false);
    setReturningName("");
    setIsLegacyMigration(false);
    setPassword("");
    setError("");
    setInfoMsg("");
    setLoading(false);
  };

  // Step 1: Check whether phone belongs to an existing PIN user or a new user
  const handleContinuePhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfoMsg("");

    const cleanPhone = normalizePakistaniPhone(phoneNumber);
    if (!cleanPhone) {
      setError("Sahi 11-digit Pakistani mobile number likhein jo 03 se shuru ho (masalan 03XX-XXXXXXX).");
      return;
    }

    setLoading(true);
    try {
      const lookup = await lookupPhoneAccount(cleanPhone);
      setPhoneNumber(lookup.phone);
      setPin("");
      setConfirmPin("");

      if (lookup.isExistingAccount && lookup.hasPin) {
        setReturningName(lookup.existingName);
        setIsLegacyMigration(false);
        setStep("enter_pin");
      } else {
        setReturningName(lookup.existingName);
        if (lookup.existingName) {
          setUserName(lookup.existingName);
        }
        setIsLegacyMigration(lookup.isExistingAccount && !lookup.hasPin);
        setStep("create_pin");
        if (lookup.isExistingAccount && !lookup.hasPin) {
          setInfoMsg("Apna 4-digit PIN set karein taake agli dafa sirf number aur PIN se sidha login ho sakein.");
        }
      }
    } catch (err: any) {
      if (err instanceof PinAuthError) {
        setError(err.message);
      } else {
        setError("Server busy hai, thodi der baad dobara try karein.");
      }
    } finally {
      setLoading(false);
    }
  };

  // Step 2A: New user creates 4-digit PIN -> instant direct login (no SMS)
  const handleCreatePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfoMsg("");

    const cleanPhone = normalizePakistaniPhone(phoneNumber);
    if (!cleanPhone) {
      setStep("phone");
      setError("Mobile number dobara likhein.");
      return;
    }
    if (userName.trim().length < 2) {
      setError("Apna naam likhein (kam az kam 2 haroof).");
      return;
    }
    if (pin.length !== PIN_LENGTH) {
      setError("4-digit ka PIN banayein.");
      return;
    }
    if (pin !== confirmPin) {
      setError("Dono PIN match nahi kar rahe. Dobara check karein.");
      return;
    }

    setLoading(true);
    try {
      const result = await createPhonePinAccount({
        rawPhone: cleanPhone,
        name: userName.trim(),
        pin,
        confirmPin,
      });
      await onAuthSuccess(result.phone, false, undefined, `pin-auth:${result.phone}`, true);
    } catch (err: any) {
      if (err instanceof PinAuthError) {
        setError(err.message);
      } else {
        setError(err?.message || "Account create nahi ho saka. Dobara try karein.");
      }
    } finally {
      setLoading(false);
    }
  };

  // Step 2B: Returning user enters 4-digit PIN -> instant login
  const handleVerifyPinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfoMsg("");

    const cleanPhone = normalizePakistaniPhone(phoneNumber);
    if (!cleanPhone) {
      setStep("phone");
      setError("Mobile number dobara likhein.");
      return;
    }
    if (pin.length !== PIN_LENGTH) {
      setError("Apna 4-digit PIN poora likhein.");
      return;
    }

    setLoading(true);
    try {
      const result = await verifyPhonePinLogin(cleanPhone, pin);
      await onAuthSuccess(result.phone, false, undefined, `pin-auth:${result.phone}`, true);
    } catch (err: any) {
      if (err instanceof PinAuthError) {
        if (err.code === "no-pin") {
          setStep("create_pin");
        }
        setError(err.message);
      } else {
        setError(err?.message || "Login fail ho gaya. Dobara try karein.");
      }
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
        setError("Yeh Gmail pehle kisi aur tareeqe se register hai. Phone PIN ya Staff Login try karein.");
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

  const headingText = isStaffMode
    ? "Restaurant Login"
    : step === "create_pin"
    ? isLegacyMigration
      ? "Apna PIN Set Karein"
      : "Naya Account & PIN Banayein"
    : step === "enter_pin"
    ? returningName
      ? `Khush Amdeed, ${returningName}`
      : "Apna PIN Likhein"
    : "Welcome to Dadu Food";

  const subHeadingText = isStaffMode
    ? "Apni email aur password likhein — admin, staff aur rider bhi yehi se aayein"
    : step === "create_pin"
    ? `Number ${phoneNumber} ke liye 4-digit PIN banayein — koi SMS nahi`
    : step === "enter_pin"
    ? `Number ${phoneNumber} par login karne ke liye apna 4-digit PIN likhein`
    : "Mobile Number + PIN ya Google se foran login karein";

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
        className="relative w-full sm:max-w-sm max-h-[94dvh] overflow-y-auto bg-white dark:bg-[#14141A] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-[#E6E6EE] dark:border-[#272733]"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className={`absolute top-3 right-3 min-h-[40px] min-w-[40px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 rounded-full z-10 transition-all duration-180 active:scale-[0.97] cursor-pointer ${
            isStaffMode
              ? "bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-600 dark:text-zinc-300 focus-visible:ring-zinc-400/50"
              : "bg-black/20 hover:bg-black/35 text-white focus-visible:ring-white/70 active:brightness-110"
          }`}
        >
          <X className="w-[18px] h-[18px]" />
        </button>

        {isStaffMode ? (
          <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center gap-3 pr-14">
            <img
              src={daduLogo}
              alt="Dadu Food Logo"
              className="w-10 h-10 rounded-xl object-cover shrink-0 border border-zinc-200 dark:border-zinc-700"
            />
            <div className="min-w-0">
              <h2
                id="auth-modal-heading"
                className="text-[17px] font-bold text-zinc-900 dark:text-white tracking-tight leading-tight"
              >
                {headingText}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 font-medium leading-snug">
                {subHeadingText}
              </p>
            </div>
          </div>
        ) : (
          <div className="bg-[#E21B70] p-6 text-center">
            <img
              src={daduLogo}
              alt="Dadu Food Logo"
              className="w-16 h-16 rounded-2xl mx-auto shadow-xl border-2 border-white/25 mb-3 object-cover"
            />
            <h2 id="auth-modal-heading" className="text-xl font-black text-white tracking-tight">
              {headingText}
            </h2>
            <p className="text-xs text-white/90 mt-1 font-medium">{subHeadingText}</p>
          </div>
        )}

        <div className="p-6 sm:p-7 space-y-4">
          {error && (
            <div
              role="alert"
              className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs p-3 rounded-xl font-semibold text-center leading-relaxed animate-fade-in"
            >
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
                <label className="block">
                  <span className="text-[13px] font-semibold text-zinc-600 dark:text-zinc-300">
                    Email
                  </span>
                  <span className="relative block mt-1">
                    <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-zinc-400" />
                    <input
                      type="text"
                      required
                      placeholder="Email likhein (restaurant / staff)"
                      aria-label="Staff email or phone number"
                      autoComplete="username"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      className="w-full min-h-[52px] pl-11 pr-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 outline-none focus:border-[#E21B70] focus:ring-2 focus:ring-[#E21B70]/15 transition bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-semibold text-[15px] placeholder:font-medium placeholder:text-zinc-400"
                    />
                  </span>
                </label>
                <label className="block">
                  <span className="text-[13px] font-semibold text-zinc-600 dark:text-zinc-300">
                    Password
                  </span>
                  <span className="relative block mt-1">
                    <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-zinc-400" />
                    <input
                      type="password"
                      required
                      placeholder="Password likhein"
                      aria-label="Staff password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full min-h-[52px] pl-11 pr-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 outline-none focus:border-[#E21B70] focus:ring-2 focus:ring-[#E21B70]/15 transition bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-semibold text-[15px] placeholder:font-medium placeholder:text-zinc-400"
                    />
                  </span>
                </label>
              </div>

              <button
                type="submit"
                disabled={loading || !phoneNumber.trim() || password.length < 4}
                className="w-full min-h-[52px] bg-[#E21B70] hover:bg-[#C2145E] text-white font-bold transition active:scale-[0.98] flex items-center justify-center gap-2 rounded-xl text-[15px] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                ) : (
                  <>
                    Login Karein <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          ) : step === "phone" ? (
            <div className="space-y-4">
              <form onSubmit={handleContinuePhone} className="space-y-3.5">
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
                      if (val.startsWith("92") && val.length >= 12) {
                        val = "0" + val.slice(2);
                      }
                      setPhoneNumber(val.slice(0, 11));
                      setError("");
                    }}
                    className="w-full pl-12 pr-4 py-3.5 rounded-2xl border border-zinc-300 dark:border-zinc-700 outline-none focus:border-[#E21B70] focus:ring-2 focus:ring-[#E21B70]/20 transition-all duration-300 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-bold text-lg tracking-wide"
                  />
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 text-center leading-relaxed">
                  Naye user apna 4-digit PIN bana kar sidha login karein. Purane users apna number aur PIN daal kar login karein — koi SMS code nahi.
                </p>
                <button
                  type="submit"
                  disabled={loading || googleLoading || phoneNumber.length < 11}
                  className="w-full min-h-[48px] bg-[#E21B70] hover:bg-[#C2145E] text-white font-black tracking-wide shadow-md transition-all duration-180 active:scale-[0.97] active:brightness-110 flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm uppercase disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {loading ? (
                    <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <>
                      Aage Barhein <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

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
          ) : step === "create_pin" ? (
            <form onSubmit={handleCreatePinSubmit} className="space-y-3.5">
              <div className="relative">
                <User className="absolute left-4 top-3.5 w-5 h-5 text-zinc-400" />
                <input
                  type="text"
                  required
                  placeholder="Apna Naam Likhein"
                  aria-label="Your name"
                  autoComplete="name"
                  value={userName}
                  onChange={(e) => {
                    setUserName(e.target.value);
                    setError("");
                  }}
                  className="w-full pl-12 pr-4 py-3.5 rounded-2xl border border-zinc-300 dark:border-zinc-700 outline-none focus:border-[#E21B70] focus:ring-2 focus:ring-[#E21B70]/20 transition-all duration-300 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-bold text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block px-1">
                  4-Digit PIN Banayein
                </label>
                <div className="relative">
                  <Lock className="absolute left-4 top-3.5 w-5 h-5 text-zinc-400" />
                  <input
                    type={showPin ? "text" : "password"}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={PIN_LENGTH}
                    required
                    placeholder="••••"
                    aria-label="Create 4-digit PIN"
                    autoComplete="new-password"
                    value={pin}
                    onChange={(e) => {
                      setPin(e.target.value.replace(/\D/g, "").slice(0, PIN_LENGTH));
                      setError("");
                    }}
                    className="w-full pl-12 pr-12 py-3.5 rounded-2xl border border-zinc-300 dark:border-zinc-700 outline-none focus:border-[#E21B70] focus:ring-2 focus:ring-[#E21B70]/20 transition-all duration-300 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-black text-xl tracking-[0.55em] text-center"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((s) => !s)}
                    aria-label={showPin ? "Hide PIN" : "Show PIN"}
                    className="absolute right-3.5 top-3.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 p-0.5 cursor-pointer"
                  >
                    {showPin ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block px-1">
                  PIN Confirm Karein
                </label>
                <div className="relative">
                  <ShieldCheck className="absolute left-4 top-3.5 w-5 h-5 text-zinc-400" />
                  <input
                    type={showPin ? "text" : "password"}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={PIN_LENGTH}
                    required
                    placeholder="••••"
                    aria-label="Confirm 4-digit PIN"
                    autoComplete="new-password"
                    value={confirmPin}
                    onChange={(e) => {
                      setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, PIN_LENGTH));
                      setError("");
                    }}
                    className="w-full pl-12 pr-4 py-3.5 rounded-2xl border border-zinc-300 dark:border-zinc-700 outline-none focus:border-[#E21B70] focus:ring-2 focus:ring-[#E21B70]/20 transition-all duration-300 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-black text-xl tracking-[0.55em] text-center"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={
                  loading ||
                  userName.trim().length < 2 ||
                  pin.length < PIN_LENGTH ||
                  confirmPin.length < PIN_LENGTH
                }
                className="w-full min-h-[48px] bg-[#E21B70] hover:bg-[#C2145E] text-white font-black tracking-wide shadow-md transition-all duration-180 active:scale-[0.97] active:brightness-110 flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm uppercase disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                ) : (
                  <>
                    PIN Banayein &amp; Login <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep("phone");
                  setPin("");
                  setConfirmPin("");
                  setError("");
                  setInfoMsg("");
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 min-h-[40px] text-xs font-bold text-zinc-600 dark:text-zinc-300 hover:text-[#E21B70] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Number Badlein
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyPinSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block text-center">
                  Apna 4-Digit PIN Likhein
                </label>
                <div className="relative">
                  <Lock className="absolute left-4 top-3.5 w-5 h-5 text-zinc-400" />
                  <input
                    type={showPin ? "text" : "password"}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={PIN_LENGTH}
                    required
                    autoFocus
                    placeholder="••••"
                    aria-label="Enter 4-digit PIN"
                    autoComplete="current-password"
                    value={pin}
                    onChange={(e) => {
                      setPin(e.target.value.replace(/\D/g, "").slice(0, PIN_LENGTH));
                      setError("");
                    }}
                    className="w-full pl-12 pr-12 py-3.5 rounded-2xl border border-zinc-300 dark:border-zinc-700 outline-none focus:border-[#E21B70] focus:ring-2 focus:ring-[#E21B70]/20 transition-all duration-300 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-black text-2xl tracking-[0.6em] text-center"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((s) => !s)}
                    aria-label={showPin ? "Hide PIN" : "Show PIN"}
                    className="absolute right-3.5 top-3.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 p-0.5 cursor-pointer"
                  >
                    {showPin ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || pin.length < PIN_LENGTH}
                className="w-full min-h-[48px] bg-[#E21B70] hover:bg-[#C2145E] text-white font-black tracking-wide shadow-md transition-all duration-180 active:scale-[0.97] active:brightness-110 flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm uppercase disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                ) : (
                  <>
                    Login Karein <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 text-center">
                PIN bhool gaye? Google se login karein ya Contact page se rabta karein.
              </p>

              <button
                type="button"
                onClick={() => {
                  setStep("phone");
                  setPin("");
                  setError("");
                  setInfoMsg("");
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 min-h-[40px] text-xs font-bold text-zinc-600 dark:text-zinc-300 hover:text-[#E21B70] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Number Badlein
              </button>
            </form>
          )}

          {/* Admin / Staff Login — saaf likha hua bara button (pehle sirf
              chhota bina-label icon tha jo nazar nahi aata tha). Staff mode
              me yehi button customer login par wapas le jata hai. */}
          <div className="pt-1">
            <div className="relative flex items-center justify-center py-1">
              <div className="w-full border-t border-zinc-200 dark:border-zinc-800" />
            </div>
            <button
              type="button"
              onClick={() => {
                setIsStaffMode(!isStaffMode);
                resetForStaffToggle();
              }}
              aria-label={isStaffMode ? "Switch to customer login" : "Restaurant / Admin / Staff Login"}
              className={`w-full min-h-[48px] mt-2 border text-sm rounded-xl px-4 py-3 flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer ${
                isStaffMode
                  ? "bg-white dark:bg-transparent border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-semibold"
                  : "bg-[#E21B70]/[0.06] dark:bg-[#E21B70]/10 hover:bg-[#E21B70]/10 dark:hover:bg-[#E21B70]/15 border-[#E21B70]/40 hover:border-[#E21B70] text-[#C40E5C] dark:text-[#FF4D94] font-bold"
              }`}
            >
              {isStaffMode ? (
                <User className="w-4 h-4 shrink-0" />
              ) : (
                <UserCog className="w-4 h-4 shrink-0" />
              )}
              <span>{isStaffMode ? "Customer Login" : "Restaurant / Admin / Staff Login"}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
