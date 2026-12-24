import React, { useState } from "react";
import { Download, Share, PlusSquare, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";
import { useBackStackLayer } from "../hooks/useBackStack";

interface PWAInstallButtonProps {
  variant?: "header" | "pill";
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = "header",
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  useBackStackLayer(showIOSGuide, "pwa-install-guide", () => setShowIOSGuide(false));

  // Suppress button when already installed / running in standalone mode
  if (isInstalled) {
    return null;
  }

  // Chromium / Android / Desktop direct install prompt
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        aria-label="Install Dadu Food App"
        className={
          variant === "header"
            ? "min-h-[40px] px-3 py-1.5 rounded-full bg-white text-[#D70F64] hover:bg-pink-50 font-black text-xs shadow-sm flex items-center gap-1.5 transition-all duration-180 active:scale-[0.97] cursor-pointer shrink-0"
            : "flex items-center gap-2 rounded-xl bg-[#E21B70] px-4 py-2 text-xs font-black text-white shadow-sm hover:bg-[#C2145E] transition cursor-pointer"
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  // iOS Safari guided Add-to-Home-Screen modal
  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Install Dadu Food on iPhone or iPad"
          className={
            variant === "header"
              ? "min-h-[40px] px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/25 font-bold text-xs flex items-center gap-1.5 transition-all duration-180 active:scale-[0.97] cursor-pointer shrink-0"
              : "flex items-center gap-2 rounded-xl border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-bold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
          }
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Install</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[10200] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#14141A] p-6 shadow-2xl border border-zinc-200 dark:border-zinc-800 text-left space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black text-zinc-900 dark:text-white">
                  Install Dadu Food on iPhone
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close iOS install guide"
                  className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-sm text-zinc-600 dark:text-zinc-300">
                <div className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-xl bg-pink-50 dark:bg-pink-950/50 text-[#E21B70] flex items-center justify-center shrink-0">
                    <Share className="w-4 h-4" />
                  </span>
                  <p className="font-medium">
                    1. Safari ke neeche toolbar mein <strong>Share</strong> button tap karein.
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-xl bg-pink-50 dark:bg-pink-950/50 text-[#E21B70] flex items-center justify-center shrink-0">
                    <PlusSquare className="w-4 h-4" />
                  </span>
                  <p className="font-medium">
                    2. Neeche scroll karein aur <strong>Add to Home Screen</strong> par tap karein.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-3 rounded-2xl bg-[#E21B70] hover:bg-[#C2145E] text-white font-black text-sm cursor-pointer"
              >
                Samajh Gaya
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export default PWAInstallButton;
