import React, { useEffect, useState } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

type ToastTone = "success" | "error" | "info";

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

const TOAST_EVENT = "dadu-app-toast";
let nextToastId = 1;

function inferTone(message: string): ToastTone {
  const lower = message.toLowerCase();
  if (
    message.includes("✅") ||
    lower.includes("success") ||
    lower.includes("mubarak") ||
    lower.includes("verify ho gaya") ||
    lower.includes("saved") ||
    lower.includes("unlocked") ||
    lower.includes("updated")
  ) {
    return "success";
  }
  if (
    message.includes("❌") ||
    lower.includes("failed") ||
    lower.includes("error") ||
    lower.includes("denied") ||
    lower.includes("invalid") ||
    lower.includes("required") ||
    lower.includes("nahi") ||
    lower.includes("cannot") ||
    lower.includes("blocked")
  ) {
    return "error";
  }
  return "info";
}

export function showAppToast(message: string, tone?: ToastTone) {
  if (typeof window === "undefined") return;
  const text = String(message ?? "").trim();
  if (!text) return;
  window.dispatchEvent(
    new CustomEvent(TOAST_EVENT, {
      detail: {
        message: text,
        tone: tone || inferTone(text),
      },
    }),
  );
}

/**
 * Installs a non-blocking toast replacement for native window.alert so
 * notifications work reliably inside sandboxed preview iframes and mobile WebViews
 * without blocking the main thread.
 */
export function installAlertToastBridge() {
  if (typeof window === "undefined") return;
  const w = window as Window & { __daduAlertBridgeInstalled?: boolean };
  if (w.__daduAlertBridgeInstalled) return;
  w.__daduAlertBridgeInstalled = true;
  window.alert = (msg?: unknown) => {
    showAppToast(String(msg ?? ""));
  };
}

export default function AppToastBridge() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    installAlertToastBridge();
    const timers = new Map<number, number>();

    const onToast = (e: Event) => {
      const detail = (e as CustomEvent<{ message: string; tone: ToastTone }>).detail;
      if (!detail?.message) return;
      const id = nextToastId++;
      setToasts((prev) => [...prev.slice(-3), { id, message: detail.message, tone: detail.tone || "info" }]);
      const duration = detail.tone === "error" ? 5500 : 4000;
      const timer = window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
        timers.delete(id);
      }, duration);
      timers.set(id, timer);
    };

    window.addEventListener(TOAST_EVENT, onToast);
    return () => {
      window.removeEventListener(TOAST_EVENT, onToast);
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-[100000] flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-md pointer-events-none"
    >
      {toasts.map((toast) => {
        const toneStyles =
          toast.tone === "success"
            ? "bg-[#FDFBF7] dark:bg-[#111827] text-[#1F1B16] dark:text-white border-emerald-300 dark:border-emerald-500/40"
            : toast.tone === "error"
              ? "bg-[#FDFBF7] dark:bg-[#1F1218] text-[#1F1B16] dark:text-white border-rose-300 dark:border-rose-500/50"
              : "bg-[#FDFBF7] dark:bg-[#14141A] text-[#1F1B16] dark:text-white border-[#E8E2D6] dark:border-[#D70F64]/40";

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-2xl border shadow-lg text-xs sm:text-sm font-semibold leading-snug animate-fade-in ${toneStyles}`}
          >
            {toast.tone === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
            ) : toast.tone === "error" ? (
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <Info className="w-4 h-4 text-[#D70F64] dark:text-[#FF5C9E] shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span className="flex-1 break-words">{toast.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              aria-label="Dismiss notification"
              className="text-[#5E554A] hover:text-[#1F1B16] dark:text-white/60 dark:hover:text-white p-0.5 shrink-0 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
