import React, { useEffect, useState } from "react";
import { MapPin, Navigation, Map, Check, X, PenLine, Loader2, RefreshCw, ShieldAlert } from "lucide-react";
import { useBackStackLayer } from "../hooks/useBackStack";

export type LocationPermissionState = "prompt" | "denied" | "unsupported";

interface LocationPermissionModalProps {
  onAllow: () => Promise<boolean> | boolean | void;
  onLater: () => void;
  onManualAddressSave: (area: string, street: string) => void;
  onPickOnMap: () => void;
  requireForOrder?: boolean;
  permissionState?: LocationPermissionState;
}

const DADU_AREAS = [
  "Station Road",
  "Katchery Road",
  "New Bus Stand",
  "Moro Road",
  "Civil Hospital Road",
  "Shahi Bazar",
  "Gulistan-e-Sajjad",
  "Wapda Colony",
  "Gharibabad",
  "College Road",
  "Bypass Road",
  "Other Area (Dadu)",
];

const LocationPermissionModal: React.FC<LocationPermissionModalProps> = ({
  onAllow,
  onLater,
  onManualAddressSave,
  onPickOnMap,
  requireForOrder = false,
  permissionState = "prompt",
}) => {
  const [showManual, setShowManual] = useState(false);
  useBackStackLayer(showManual, "location-manual-step", () => setShowManual(false));
  const [area, setArea] = useState(DADU_AREAS[0]);
  const [street, setStreet] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsFailed, setGpsFailed] = useState(false);

  const isDenied = permissionState === "denied";
  const isUnsupported = permissionState === "unsupported";

  useEffect(() => {
    if (isDenied) {
      setGpsFailed(true);
    }
  }, [isDenied]);

  const handleGps = async () => {
    if (gpsBusy) return;
    setGpsBusy(true);
    setGpsFailed(false);
    let ok = false;
    try {
      ok = await Promise.race([
        Promise.resolve(onAllow()).then((r) => r === true),
        new Promise<boolean>((resolve) =>
          setTimeout(() => resolve(false), 12000),
        ),
      ]);
    } catch {
      ok = false;
    }
    setGpsBusy(false);
    if (!ok) {
      setGpsFailed(true);
    }
  };

  const handleSaveManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!area.trim() || !street.trim()) {
      setError("Gali, ghar ya dukaan ki tafseel zaroor likhein.");
      return;
    }
    setError(null);
    onManualAddressSave(area.trim(), street.trim());
  };

  return (
    <div className="fixed inset-0 z-[10050] bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-[#FDFBF7] dark:bg-[#14141A] border border-[#E8E2D6] dark:border-[#272733] w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden">
        <div className="p-5 pb-4 bg-gradient-to-br from-[#D70F64] to-[#E21B70] text-white relative">
          {!requireForOrder && (
            <button
              type="button"
              onClick={onLater}
              aria-label="Close"
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center mb-3">
            <MapPin className="w-6 h-6 text-white" />
          </div>
          <h3 className="text-lg font-black leading-snug">
            {showManual
              ? "Apna Delivery Address Likhein"
              : isDenied
              ? "Location Band Hai — Aise On Karein"
              : "Apni Location Set Karein"}
          </h3>
          <p className="text-xs font-medium text-pink-100 mt-1 leading-relaxed">
            {showManual
              ? "Agar location share nahi karni, to sirf apna ilaqa aur pata likh kar save karein."
              : "Ek baar location save hone par order karte waqt dobara permission nahi maangi jayegi."}
          </p>
        </div>

        <div className="p-5 space-y-3">
          {!showManual ? (
            <>
              {(isDenied || gpsFailed) && !isUnsupported && (
                <div className="rounded-2xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/35 px-3.5 py-3 text-left space-y-1.5">
                  <div className="flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <p className="text-xs font-black">Chrome mein location on karne ka tareeqa:</p>
                  </div>
                  <ol className="text-[11px] font-semibold text-amber-900/90 dark:text-amber-200/90 leading-relaxed list-decimal list-inside space-y-0.5">
                    <li>Upar address bar mein <b>lock / settings icon</b> par tap karein.</li>
                    <li><b>Permissions → Location</b> ko <b>Allow</b> kar dein.</li>
                    <li>Neeche <b>Dobara Check Karein</b> dabayein — ya khud map par pin lagayein.</li>
                  </ol>
                </div>
              )}

              {!isUnsupported && (
                <button
                  type="button"
                  onClick={handleGps}
                  disabled={gpsBusy}
                  className="w-full min-h-[50px] py-3.5 px-4 rounded-2xl bg-[#D70F64] hover:bg-[#B80C54] text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-pink-500/20 active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-70"
                >
                  {gpsBusy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Location le rahe hain...
                    </>
                  ) : isDenied || gpsFailed ? (
                    <>
                      <RefreshCw className="w-4 h-4" />
                      Dobara Check Karein
                    </>
                  ) : (
                    <>
                      <Navigation className="w-4 h-4" />
                      Location On Karein (GPS)
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onPickOnMap();
                }}
                className="w-full min-h-[48px] py-3 px-4 rounded-2xl border border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26] hover:bg-[#EFE9DF] dark:hover:bg-[#272733] text-[#1F1B16] dark:text-[#F5F5F8] font-black text-xs sm:text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer"
              >
                <Map className="w-4 h-4 text-[#D70F64] dark:text-[#FF4D94]" />
                Map Par Khud Pin Lagayein
              </button>

              <button
                type="button"
                onClick={() => setShowManual(true)}
                className="w-full min-h-[48px] py-3 px-4 rounded-2xl border border-[#E8E2D6] dark:border-[#272733] bg-white dark:bg-[#14141A] hover:bg-[#F7F4EE] dark:hover:bg-[#1D1D26] text-[#1F1B16] dark:text-[#F5F5F8] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer"
              >
                <PenLine className="w-4 h-4 text-[#5E554A] dark:text-[#A1A1B2]" />
                Address Khud Likhein (Bina GPS)
              </button>

              {!requireForOrder && (
                <button
                  type="button"
                  onClick={onLater}
                  className="w-full py-2 text-xs font-bold text-[#5E554A] hover:text-[#1F1B16] dark:text-[#A1A1B2] dark:hover:text-[#F5F5F8] cursor-pointer"
                >
                  Abhi Nahi, Baad Mein
                </button>
              )}
            </>
          ) : (
            <form onSubmit={handleSaveManual} className="space-y-3">
              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-[#5E554A] dark:text-[#A1A1B2] mb-1">
                  Dadu Area / Mohalla
                </label>
                <select
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26] text-sm font-bold text-[#1F1B16] dark:text-[#F5F5F8] focus:outline-none focus:border-[#D70F64]"
                >
                  {DADU_AREAS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-[#5E554A] dark:text-[#A1A1B2] mb-1">
                  Ghar / Dukaan / Gali / Nishani
                </label>
                <textarea
                  autoFocus
                  rows={2}
                  value={street}
                  onChange={(e) => {
                    setStreet(e.target.value);
                    setError(null);
                  }}
                  placeholder="Maslan: Ghar #12, Civil Hospital Gate ke paas, Dadu"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E2D6] dark:border-[#272733] bg-white dark:bg-[#1D1D26] text-sm font-semibold text-[#1F1B16] dark:text-[#F5F5F8] placeholder:text-[#5E554A]/60 dark:placeholder:text-[#A1A1B2]/60 focus:outline-none focus:border-[#D70F64]"
                />
              </div>

              {error && <p className="text-xs font-bold text-red-600 dark:text-red-400">{error}</p>}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowManual(false)}
                  className="flex-1 min-h-[46px] py-3 rounded-xl border border-[#E8E2D6] dark:border-[#272733] text-[#1F1B16] dark:text-[#F5F5F8] hover:bg-[#EFE9DF] dark:hover:bg-[#1D1D26] font-bold text-xs cursor-pointer"
                >
                  Wapas
                </button>
                <button
                  type="submit"
                  className="flex-[2] min-h-[46px] py-3 rounded-xl bg-[#D70F64] hover:bg-[#B80C54] text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]"
                >
                  <Check className="w-4 h-4" />
                  Address Save Karein
                </button>
              </div>
              <button
                type="button"
                onClick={onPickOnMap}
                className="w-full py-1.5 text-[11px] font-bold text-[#D70F64] dark:text-[#FF4D94] hover:underline flex items-center justify-center gap-1 cursor-pointer"
              >
                <Map className="w-3.5 h-3.5" />
                Ya Map Par Pin Lagayein
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default LocationPermissionModal;
