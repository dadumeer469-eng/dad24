import React, { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { useBackStackLayer } from "../hooks/useBackStack";
import { MapContainer, TileLayer, Marker, Polyline } from "react-leaflet";
import L from "leaflet";
import {
  X,
  Clock,
  CheckCircle2,
  ChefHat,
  Bike,
  MapPin,
  MessageCircle,
  Package,
  XCircle,
} from "lucide-react";
import { db } from "../firebase";
import { Order, SystemSettings, UserProfile } from "../types";
import InAppCallButton from "./InAppCallButton";
import OrderChat from "./OrderChat";

interface OrderTrackerProps {
  order: Order;
  onClose: () => void;
  currentUser: UserProfile | null;
  deliverySettings?: SystemSettings;
}

const STEPS = [
  { key: "pending", label: "Order Placed", icon: Clock },
  { key: "confirmed", label: "Confirmed", icon: CheckCircle2 },
  { key: "preparing", label: "Preparing", icon: ChefHat },
  { key: "on_the_way", label: "On the Way", icon: Bike },
  { key: "delivered", label: "Delivered", icon: Package },
];

const getStepIndex = (status: string): number => {
  const s = (status || "").toLowerCase();
  if (s === "delivered" || s === "completed") return 4;
  if (s === "on_the_way" || s === "picked_up") return 3;
  if (s === "preparing") return 2;
  if (s === "confirmed" || s === "accepted") return 1;
  return 0;
};

const riderPinIcon = L.divIcon({
  className: "dadu-rider-pin",
  html: `<div style="width:34px;height:34px;border-radius:9999px;background:#D70F64;border:3px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;font-size:16px;">🛵</div>`,
  iconSize: [34, 34],
  iconAnchor: [17, 17],
});

const customerPinIcon = L.divIcon({
  className: "dadu-customer-pin",
  html: `<div style="width:32px;height:32px;border-radius:9999px;background:#10b981;border:3px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;font-size:15px;">🏠</div>`,
  iconSize: [32, 32],
  iconAnchor: [16, 16],
});

const OrderTracker: React.FC<OrderTrackerProps> = ({
  order,
  onClose,
  currentUser,
  deliverySettings,
}) => {
  const [liveOrder, setLiveOrder] = useState<Order>(order);
  const [showChat, setShowChat] = useState(false);
  useBackStackLayer(showChat, "order-tracker-chat", () => setShowChat(false));

  useEffect(() => {
    setLiveOrder(order);
    if (!order?.id) return;
    const unsub = onSnapshot(
      doc(db, "orders", order.id),
      (snap) => {
        if (snap.exists()) {
          setLiveOrder({ id: snap.id, ...(snap.data() as Omit<Order, "id">) });
        }
      },
      () => {}
    );
    return () => unsub();
  }, [order?.id]);

  const currentStep = getStepIndex(liveOrder.status);
  const isCancelled = (liveOrder.status || "").toLowerCase() === "cancelled";

  const riderLat = liveOrder.riderCoords?.latitude;
  const riderLng = liveOrder.riderCoords?.longitude;
  const userLat = liveOrder.userCoords?.latitude ?? liveOrder.location?.lat;
  const userLng = liveOrder.userCoords?.longitude ?? liveOrder.location?.lng;
  const hasMap =
    (typeof riderLat === "number" && typeof riderLng === "number") ||
    (typeof userLat === "number" && typeof userLng === "number");

  const mapCenter: [number, number] =
    typeof riderLat === "number" && typeof riderLng === "number"
      ? [riderLat, riderLng]
      : typeof userLat === "number" && typeof userLng === "number"
      ? [userLat, userLng]
      : [26.7323, 67.7744];

  const total = liveOrder.grandTotal ?? liveOrder.totalPrice ?? 0;

  return (
    <div className="fixed inset-0 z-[10080] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-[#FDFBF7] dark:bg-[#14141A] border border-[#E8E2D6] dark:border-[#272733] w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 bg-gradient-to-r from-[#D70F64] to-[#E21B70] text-white flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-pink-100 uppercase tracking-wider">
              Live Order Tracking
            </p>
            <h3 className="text-lg font-black leading-tight">
              #{liveOrder.orderNumber || liveOrder.id.slice(-6).toUpperCase()}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tracker"
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {isCancelled ? (
            <div className="rounded-2xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900/60 p-4 flex items-center gap-3 text-red-700 dark:text-red-300">
              <XCircle className="w-6 h-6 shrink-0" />
              <div>
                <p className="text-sm font-black">Order Cancelled</p>
                <p className="text-xs font-medium">
                  This order was cancelled. Contact support if you need help.
                </p>
              </div>
            </div>
          ) : (
            <div className="bg-[#F7F4EE] dark:bg-[#1D1D26] rounded-2xl p-4 border border-[#E8E2D6] dark:border-[#272733]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-black text-[#1F1B16] dark:text-[#F5F5F8]">
                  {STEPS[currentStep]?.label || "In Progress"}
                </span>
                <span className="text-[11px] font-bold text-[#D70F64] dark:text-[#FF4D94]">
                  {liveOrder.riderEtaMinutes
                    ? `ETA ~${liveOrder.riderEtaMinutes} mins`
                    : deliverySettings?.deliveryTimeText || "25-35 mins"}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1">
                {STEPS.map((step, idx) => {
                  const Icon = step.icon;
                  const done = idx <= currentStep;
                  return (
                    <div key={step.key} className="flex flex-col items-center text-center">
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center transition-all ${
                          done
                            ? "bg-[#D70F64] text-white shadow-sm"
                            : "bg-[#E8E2D6] dark:bg-[#272733] text-[#5E554A]/60 dark:text-[#A1A1B2]/60"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <span
                        className={`mt-1.5 text-[10px] font-bold leading-tight ${
                          done ? "text-[#1F1B16] dark:text-[#F5F5F8]" : "text-[#5E554A]/70 dark:text-[#A1A1B2]/70"
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {hasMap && !isCancelled && (
            <div className="rounded-2xl overflow-hidden border border-[#E8E2D6] dark:border-[#272733] h-48 relative z-0">
              <MapContainer
                center={mapCenter}
                zoom={15}
                scrollWheelZoom={false}
                className="w-full h-full"
              >
                <TileLayer
                  attribution="&copy; OpenStreetMap"
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                {typeof riderLat === "number" && typeof riderLng === "number" && (
                  <Marker position={[riderLat, riderLng]} icon={riderPinIcon} />
                )}
                {typeof userLat === "number" && typeof userLng === "number" && (
                  <Marker position={[userLat, userLng]} icon={customerPinIcon} />
                )}
                {typeof riderLat === "number" &&
                  typeof riderLng === "number" &&
                  typeof userLat === "number" &&
                  typeof userLng === "number" && (
                    <Polyline
                      positions={[
                        [riderLat, riderLng],
                        [userLat, userLng],
                      ]}
                      pathOptions={{ color: "#D70F64", weight: 3, dashArray: "6 6" }}
                    />
                  )}
              </MapContainer>
            </div>
          )}

          {liveOrder.riderId && !isCancelled && (
            <div className="bg-white dark:bg-[#1D1D26] rounded-2xl border border-[#E8E2D6] dark:border-[#272733] p-3.5 space-y-3 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-pink-50 dark:bg-[#D70F64]/15 text-[#D70F64] dark:text-[#FF4D94] flex items-center justify-center font-black shrink-0">
                    <Bike className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#5E554A] dark:text-[#A1A1B2]">
                      Assigned Rider
                    </p>
                    <p className="text-sm font-black text-[#1F1B16] dark:text-[#F5F5F8] truncate">
                      {liveOrder.riderName || "Dadu Food Rider"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <InAppCallButton
                  myId={currentUser?.uid || liveOrder.userId}
                  myName={currentUser?.name || liveOrder.userName || "Customer"}
                  peerId={liveOrder.riderId}
                  peerName={liveOrder.riderName || "Rider"}
                  orderId={liveOrder.id}
                />
                <button
                  type="button"
                  onClick={() => setShowChat(true)}
                  className="bg-[#1F1B16] hover:bg-[#332D26] dark:bg-[#272733] dark:hover:bg-[#343444] text-white py-2 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 active:scale-[0.98]"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Chat Rider
                </button>
              </div>
            </div>
          )}

          <div className="bg-[#F7F4EE] dark:bg-[#1D1D26] rounded-2xl p-4 border border-[#E8E2D6] dark:border-[#272733] space-y-2.5">
            <div className="flex items-start gap-2 text-xs text-[#5E554A] dark:text-[#A1A1B2]">
              <MapPin className="w-4 h-4 text-[#D70F64] dark:text-[#FF4D94] shrink-0 mt-0.5" />
              <div>
                <p className="text-[10px] font-bold uppercase text-[#5E554A] dark:text-[#A1A1B2]">
                  Delivery Address
                </p>
                <p className="font-bold text-[#1F1B16] dark:text-[#F5F5F8]">
                  {liveOrder.deliveryAddress ||
                    liveOrder.userAddress ||
                    liveOrder.address ||
                    "Dadu City"}
                </p>
              </div>
            </div>

            <div className="border-t border-[#E8E2D6] dark:border-[#272733] pt-2.5 space-y-1.5">
              {(liveOrder.items || []).map((item, idx) => (
                <div
                  key={`${item.dishId || item.name}-${idx}`}
                  className="flex items-center justify-between text-xs"
                >
                  <span className="font-semibold text-[#5E554A] dark:text-[#A1A1B2]">
                    {item.quantity}x {item.name}
                  </span>
                  <span className="font-mono tabular-nums font-bold text-[#1F1B16] dark:text-[#F5F5F8]">
                    Rs. {Math.round(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="border-t border-[#E8E2D6] dark:border-[#272733] pt-2.5 flex items-center justify-between">
              <span className="text-xs font-black text-[#5E554A] dark:text-[#A1A1B2] uppercase">
                Total ({liveOrder.paymentMethod || "COD"})
              </span>
              <span className="font-mono tabular-nums text-base font-black text-[#D70F64] dark:text-[#FF4D94]">
                Rs. {Math.round(total).toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      </div>

      {showChat && liveOrder.riderId && (
        <OrderChat
          isOpen={showChat}
          onClose={() => setShowChat(false)}
          orderId={liveOrder.id}
          currentUser={{
            uid: currentUser?.uid || liveOrder.userId,
            name: currentUser?.name || liveOrder.userName || "Customer",
            role: "user",
          }}
          recipientName={liveOrder.riderName || "Rider"}
          recipientRole="rider"
        />
      )}
    </div>
  );
};

export default OrderTracker;
