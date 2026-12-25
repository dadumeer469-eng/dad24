import React, { useState } from "react";
import { MapPin, Navigation, Map, Check, X, PenLine, Loader2 } from "lucide-react";
import { useBackStackLayer } from "../hooks/useBackStack";

interface LocationPermissionModalProps {
  onAllow: () => Promise<boolean> | boolean | void;
  onLater: () => void;
  onManualAddressSave: (area: string, street: string) => void;
  onPickOnMap: () => void;
  requireForOrder?: boolean;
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
}) => {
  const [showManual, setShowManual] = useState(true);
  useBackStackLayer(!showManual, "location-gps-step", () => setShowManual(true));
  const [area, setArea] = useState(DADU_AREAS[0]);
  const [street, setStreet] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsFailed, setGpsFailed] = useState(false);

  // GPS optional hai, lazmi nahi. Facebook in-app WebView me geolocation
  // callback aksar wapas aata hi nahi — is liye sakht watchdog: kuch
  // second me location na mile to sheet khud address likhne par le jati
  // hai, user intezaar me atka nahi rehta.
  const handleGps = async () => {
    if (gpsBusy) return;
    setGpsBusy(true);
    setGpsFailed(false);
    let ok = false;
    try {
      ok = await Promise.race([
        Promise.resolve(onAllow()).then((r) => r === true),
        new Promise<boolean>((resolve) =>
          setTimeout(() => resolve(false), 4500),
        ),
      ]);
    } catch {
      ok = false;
    }
    setGpsBusy(false);
    if (!ok) {
      setGpsFailed(true);
      setShowManual(true);
    }
  };

  const handleSaveManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!area.trim() || !street.trim()) {
      setError("Please enter your street, house or shop details.");
      return;
    }
    setError(null);
    onManualAddressSave(area.trim(), street.trim());
  };

  return (
    <div className="fixed inset-0 z-[10050] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-[#FDFBF7] dark:bg-[#14141A] border border-[#E8E2D6] dark:border-[#272733] w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden">
        <div className="p-5 pb-4 bg-gradient-to-br from-[#D70F64] to-[#E21B70] text-white relative">
          {!requireForOrder && (
            <button
              type="button"
              onClick={onLater}
              aria-label="Close"
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center mb-3">
            <MapPin className="w-6 h-6 text-white" />
          </div>
          <h3 className="text-lg font-black leading-snug">
            {requireForOrder ? "Delivery Address Required" : "Set Your Delivery Address"}
          </h3>
          <p className="text-xs font-medium text-pink-100 mt-1">
            Write your address so our rider reaches your door quickly.
          </p>
        </div>

        <div className="p-5 space-y-3">
          {!showManual ? (
            <>
              <button
                type="button"
                onClick={() => setShowManual(true)}
                className="w-full py-3.5 px-4 rounded-2xl bg-[#D70F64] hover:bg-[#B80C54] text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-pink-500/20 active:scale-[0.98] transition-all"
              >
                <PenLine className="w-4 h-4" />
                Enter Address Manually
              </button>


              {!requireForOrder && (
                <button
                  type="button"
                  onClick={onLater}
                  className="w-full py-2 text-xs font-bold text-[#5E554A] hover:text-[#1F1B16] dark:text-[#A1A1B2] dark:hover:text-[#F5F5F8]"
                >
                  Maybe Later
                </button>
              )}
            </>
          ) : (
            <form onSubmit={handleSaveManual} className="space-y-3">
              {gpsFailed && (
                <p className="text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-xl px-3 py-2">
                  GPS se location nahi mili — koi baat nahi, apna address
                  likh dein, order ho jayega.
                </p>
              )}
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
                  House / Shop / Street / Landmark
                </label>
                <textarea
                  autoFocus
                  rows={2}
                  value={street}
                  onChange={(e) => {
                    setStreet(e.target.value);
                    setError(null);
                  }}
                  placeholder="e.g. House #12, Near Civil Hospital Gate, Dadu"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E2D6] dark:border-[#272733] bg-white dark:bg-[#1D1D26] text-sm font-semibold text-[#1F1B16] dark:text-[#F5F5F8] placeholder:text-[#5E554A]/60 dark:placeholder:text-[#A1A1B2]/60 focus:outline-none focus:border-[#D70F64]"
                />
              </div>

              {error && <p className="text-xs font-bold text-red-600 dark:text-red-400">{error}</p>}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowManual(false)}
                  className="flex-1 py-3 rounded-xl border border-[#E8E2D6] dark:border-[#272733] text-[#1F1B16] dark:text-[#F5F5F8] hover:bg-[#EFE9DF] dark:hover:bg-[#1D1D26] font-bold text-xs"
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="flex-[2] py-3 rounded-xl bg-[#D70F64] hover:bg-[#B80C54] text-white font-black text-xs flex items-center justify-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  Save Address
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default LocationPermissionModal;
