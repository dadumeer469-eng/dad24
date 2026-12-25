import React, { useState, useEffect } from "react";
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from "react-leaflet";
import L from "leaflet";
import { X, Crosshair, Check, MapPin, Loader2 } from "lucide-react";

const DADU_CENTER: [number, number] = [26.7323, 67.7744];

const pinIcon = L.divIcon({
  className: "dadu-map-pin-icon",
  html: `<div style="width:36px;height:36px;border-radius:9999px;background:#D70F64;border:3px solid #ffffff;box-shadow:0 6px 16px rgba(215,15,100,0.45);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:900;font-size:16px;">📍</div>`,
  iconSize: [36, 36],
  iconAnchor: [18, 36],
});

interface MapLocationPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialLat: number | null;
  initialLng: number | null;
  onSaveLocation: (lat: number, lng: number) => void;
  title?: string;
}

const MapClickHandler: React.FC<{ onPick: (lat: number, lng: number) => void }> = ({
  onPick,
}) => {
  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
};

const MapRecenter: React.FC<{ lat: number; lng: number }> = ({ lat, lng }) => {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], Math.max(map.getZoom(), 15), { animate: true });
  }, [lat, lng, map]);
  return null;
};

const MapLocationPickerModal: React.FC<MapLocationPickerModalProps> = ({
  isOpen,
  onClose,
  initialLat,
  initialLng,
  onSaveLocation,
  title = "Pin Delivery Location",
}) => {
  const [coords, setCoords] = useState<[number, number]>([
    initialLat ?? DADU_CENTER[0],
    initialLng ?? DADU_CENTER[1],
  ]);
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCoords([initialLat ?? DADU_CENTER[0], initialLng ?? DADU_CENTER[1]]);
      setGpsError(null);
    }
  }, [isOpen, initialLat, initialLng]);

  if (!isOpen) return null;

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      setGpsError("GPS is not supported in this browser.");
      return;
    }
    setLocating(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords([pos.coords.latitude, pos.coords.longitude]);
        setLocating(false);
      },
      () => {
        setGpsError("Could not get GPS signal. Tap directly on the map to pin your spot.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="fixed inset-0 z-[10120] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-[#FDFBF7] dark:bg-[#14141A] border border-[#E8E2D6] dark:border-[#272733] w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-5 py-4 border-b border-[#E8E2D6] dark:border-[#272733] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-pink-50 dark:bg-[#D70F64]/15 text-[#D70F64] dark:text-[#FF4D94] flex items-center justify-center">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-[#1F1B16] dark:text-[#F5F5F8]">{title}</h3>
              <p className="text-[11px] font-semibold text-[#5E554A] dark:text-[#A1A1B2]">
                Tap anywhere on the map to move the delivery pin
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close map picker"
            className="w-8 h-8 rounded-full bg-[#EFE9DF] hover:bg-[#E8E2D6] dark:bg-[#1D1D26] dark:hover:bg-[#272733] text-[#5E554A] dark:text-[#A1A1B2] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative h-[52vh] min-h-[300px] w-full bg-[#EFE9DF] dark:bg-[#0B0B0F]">
          <MapContainer
            center={coords}
            zoom={15}
            scrollWheelZoom={true}
            className="w-full h-full z-0"
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <MapClickHandler onPick={(lat, lng) => setCoords([lat, lng])} />
            <MapRecenter lat={coords[0]} lng={coords[1]} />
            <Marker position={coords} icon={pinIcon} />
          </MapContainer>

          <button
            type="button"
            onClick={handleUseCurrentGps}
            disabled={locating}
            className="absolute bottom-4 right-4 z-[400] px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#14141A] text-[#1F1B16] dark:text-[#F5F5F8] font-black text-xs shadow-lg border border-[#E8E2D6] dark:border-[#272733] flex items-center gap-1.5 hover:bg-[#F7F4EE] dark:hover:bg-[#1D1D26] active:scale-95"
          >
            {locating ? (
              <Loader2 className="w-4 h-4 text-[#D70F64] dark:text-[#FF4D94] animate-spin" />
            ) : (
              <Crosshair className="w-4 h-4 text-[#D70F64] dark:text-[#FF4D94]" />
            )}
            My GPS
          </button>
        </div>

        <div className="p-4 space-y-3 bg-[#FDFBF7] dark:bg-[#14141A] border-t border-[#E8E2D6] dark:border-[#272733]">
          <div className="flex items-center justify-between text-xs bg-[#F7F4EE] dark:bg-[#1D1D26] rounded-xl px-3 py-2 border border-[#E8E2D6] dark:border-[#272733]">
            <span className="font-bold text-[#5E554A] dark:text-[#A1A1B2]">Pinned Coordinates</span>
            <span className="font-mono tabular-nums font-bold text-[#1F1B16] dark:text-[#F5F5F8]">
              {coords[0].toFixed(5)}, {coords[1].toFixed(5)}
            </span>
          </div>

          {gpsError && (
            <p className="text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-xl px-3 py-2">
              {gpsError}
            </p>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 rounded-xl border border-[#E8E2D6] dark:border-[#272733] text-[#1F1B16] dark:text-[#F5F5F8] hover:bg-[#EFE9DF] dark:hover:bg-[#1D1D26] font-bold text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onSaveLocation(coords[0], coords[1]);
                onClose();
              }}
              className="flex-[2] py-3 rounded-xl bg-[#D70F64] hover:bg-[#B80C54] text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-md active:scale-[0.98]"
            >
              <Check className="w-4 h-4" />
              Confirm Pinned Location
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MapLocationPickerModal;
