import { useEffect, useRef, useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";

export interface RiderCoords {
  latitude: number;
  longitude: number;
}

const ACTIVE_TRACKING_STATUSES = new Set(["accepted", "preparing", "picked_up", "on_the_way"]);

export function useRiderLocationTracker(
  orderId?: string | null,
  status?: string | null,
): RiderCoords | null {
  const [coords, setCoords] = useState<RiderCoords | null>(null);
  const lastWriteAtRef = useRef<number>(0);

  useEffect(() => {
    if (!orderId || !status || !ACTIVE_TRACKING_STATUSES.has(status)) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) return;

    const pushLocation = (latitude: number, longitude: number) => {
      setCoords({ latitude, longitude });
      const now = Date.now();
      if (now - lastWriteAtRef.current < 45_000) return;
      lastWriteAtRef.current = now;
      updateDoc(doc(db, "orders", orderId), {
        riderCoords: { latitude, longitude },
        riderLocationUpdatedAt: now,
      }).catch(() => {});
    };

    const watchId = navigator.geolocation.watchPosition(
      (pos) => pushLocation(pos.coords.latitude, pos.coords.longitude),
      () => {},
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 15_000 },
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [orderId, status]);

  return coords;
}
