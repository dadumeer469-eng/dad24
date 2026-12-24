import React, { useEffect, useState } from "react";
import { Download, Smartphone, X } from "lucide-react";
import { useBackStackLayer } from "../hooks/useBackStack";

// Zavii restaurant panel Android browser (Chrome/Firefox) me khule to
// APK download ka popup. Popup NAHI aayega jab:
//  - panel khud APK ke andar khula ho (APK apne User-Agent me
//    "ZaviiPanel" likhta hai),
//  - APK phone me pehle se install ho (getInstalledRelatedApps se
//    pata chale, jahan browser ye sahulat de),
//  - restaurant pehle hi APK download kar chuka ho, "mere paas pehle
//    se hai" keh chuka ho, ya popup band kar chuka ho
//    (localStorage me yaad rehta hai, dobara tang nahi karta).
// ?v=9: nayi APK par purani cached file na mile.
const APK_URL = "/downloads/Zavii-Cafe-Panel.apk?v=9";
const STORAGE_KEY = "zavii-apk-popup-done";

export default function ApkDownloadPopup({
  restaurantName,
}: {
  restaurantName: string;
}) {
  const [visible, setVisible] = useState(false);
  useBackStackLayer(visible, "apk-download-popup", () => setVisible(false));

  useEffect(() => {
    // Ye APK sirf Zavii ki hai — dusre restaurant ko nahi dikhani.
    if (!/zavii/i.test(restaurantName || "")) return;
    const ua = navigator.userAgent || "";
    if (!/Android/i.test(ua)) return; // sirf Android phone
    if (/ZaviiPanel/i.test(ua)) return; // APK ke andar hi hain
    try {
      if (window.localStorage.getItem(STORAGE_KEY)) return;
    } catch {
      /* storage band ho to bhi popup ek dafa dikha do */
    }

    let cancelled = false;
    const show = () => {
      if (!cancelled) setVisible(true);
    };

    // APK pehle se install hai to popup bilkul na aaye.
    const nav = navigator as any;
    if (typeof nav.getInstalledRelatedApps === "function") {
      nav
        .getInstalledRelatedApps()
        .then((apps: any[]) => {
          const installed = (apps || []).some(
            (a) => a && a.id === "com.dadufood.zavii.panel",
          );
          if (!installed) window.setTimeout(show, 1200);
        })
        .catch(() => window.setTimeout(show, 1200));
    } else {
      window.setTimeout(show, 1200);
    }
    return () => {
      cancelled = true;
    };
  }, [restaurantName]);

  const remember = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/50 p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Zavii app download karein"
      onClick={remember}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#2b1608] text-amber-400">
            <Smartphone className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[16px] font-bold tracking-tight text-zinc-900">
              Zavii ki App Download Karein
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-zinc-600">
              Naya order aate hi ghanti bajegi aur sirf PIN dalne se panel
              khul jayega. Browser se zyada asaan hai.
            </p>
          </div>
          <button
            type="button"
            aria-label="Band karein"
            onClick={remember}
            className="shrink-0 rounded-full p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <a
          href={APK_URL}
          download="Zavii-Cafe-Panel.apk"
          onClick={remember}
          className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#D70F64] text-[15px] font-bold text-white transition hover:bg-[#B80C54] active:scale-[0.98]"
        >
          <Download className="h-5 w-5" />
          App Download Karein
        </a>
        <button
          type="button"
          onClick={remember}
          className="mt-2 min-h-[44px] w-full rounded-xl text-[13px] font-semibold text-zinc-500 transition hover:bg-zinc-50 cursor-pointer"
        >
          Mere paas pehle se hai
        </button>
      </div>
    </div>
  );
}
