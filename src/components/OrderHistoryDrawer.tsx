import React from "react";
import { X, Clock, RotateCcw, Navigation, ShoppingBag, CheckCircle2, XCircle } from "lucide-react";
import { Order } from "../types";
import { ORDER_TRACKING_ENABLED } from "../config/siteConfig";

interface OrderHistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  orders: Order[];
  onReorder: (order: Order) => void;
  onTrackOrder: (order: Order) => void;
}

const formatOrderDate = (createdAt: any): string => {
  if (!createdAt) return "Recent";
  let ms = 0;
  if (typeof createdAt === "number") ms = createdAt;
  else if (typeof createdAt === "string") ms = Date.parse(createdAt);
  else if (typeof createdAt?.toMillis === "function") ms = createdAt.toMillis();
  else if (typeof createdAt?.seconds === "number") ms = createdAt.seconds * 1000;
  if (!ms || Number.isNaN(ms)) return "Recent";
  return new Date(ms).toLocaleDateString("en-PK", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
};

const getStatusStyle = (status: string) => {
  const s = (status || "").toLowerCase();
  if (s === "delivered" || s === "completed") {
    return {
      label: "Delivered",
      cls: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60",
      isActive: false,
    };
  }
  if (s === "cancelled") {
    return {
      label: "Cancelled",
      cls: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/60",
      isActive: false,
    };
  }
  if (s === "on_the_way" || s === "picked_up") {
    return {
      label: "On the Way",
      cls: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/60",
      isActive: true,
    };
  }
  if (s === "preparing" || s === "accepted" || s === "confirmed") {
    return {
      label: s === "preparing" ? "Preparing" : "Confirmed",
      cls: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60",
      isActive: true,
    };
  }
  return {
    label: "Pending",
    cls: "bg-pink-50 text-[#D70F64] border-pink-200 dark:bg-[#D70F64]/15 dark:text-[#FF4D94] dark:border-[#D70F64]/40",
    isActive: true,
  };
};

const OrderHistoryDrawer: React.FC<OrderHistoryDrawerProps> = ({
  isOpen,
  onClose,
  orders,
  onReorder,
  onTrackOrder,
}) => {
  if (!isOpen) return null;

  const sortedOrders = [...(orders || [])].sort((a, b) => {
    const getMs = (v: any) =>
      typeof v === "number"
        ? v
        : typeof v?.toMillis === "function"
        ? v.toMillis()
        : typeof v?.seconds === "number"
        ? v.seconds * 1000
        : Date.parse(v || "") || 0;
    return getMs(b.createdAt) - getMs(a.createdAt);
  });

  return (
    <div className="fixed inset-0 z-[10040] bg-black/60 backdrop-blur-sm flex justify-end">
      <div className="bg-[#FDFBF7] dark:bg-[#14141A] border-l border-[#E8E2D6] dark:border-[#272733] w-full max-w-md h-full shadow-2xl flex flex-col">
        <div className="px-5 py-4 border-b border-[#E8E2D6] dark:border-[#272733] flex items-center justify-between bg-[#FDFBF7] dark:bg-[#14141A]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-pink-50 dark:bg-[#D70F64]/15 text-[#D70F64] dark:text-[#FF4D94] flex items-center justify-center">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-[#1F1B16] dark:text-[#F5F5F8]">Your Orders</h3>
              <p className="text-[11px] font-semibold text-[#5E554A] dark:text-[#A1A1B2]">
                {sortedOrders.length} {sortedOrders.length === 1 ? "order" : "orders"} in history
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order history"
            className="w-8 h-8 rounded-full bg-[#EFE9DF] hover:bg-[#E8E2D6] dark:bg-[#1D1D26] dark:hover:bg-[#272733] text-[#5E554A] dark:text-[#A1A1B2] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F7F4EE] dark:bg-[#0B0B0F]">
          {sortedOrders.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <div className="w-14 h-14 rounded-2xl bg-white dark:bg-[#14141A] border border-[#E8E2D6] dark:border-[#272733] text-[#5E554A] dark:text-[#A1A1B2] flex items-center justify-center mx-auto">
                <Clock className="w-7 h-7" />
              </div>
              <p className="text-sm font-black text-[#1F1B16] dark:text-[#F5F5F8]">No orders yet</p>
              <p className="text-xs text-[#5E554A] dark:text-[#A1A1B2] max-w-xs mx-auto">
                Once you place an order on Dadu Food, what you ordered will show here.
              </p>
            </div>
          ) : (
            sortedOrders.map((order, idx) => {
              const st = getStatusStyle(order.status);
              const total = order.grandTotal ?? order.totalPrice ?? 0;
              return (
                <div
                  key={`${order.id || "ord"}-${idx}`}
                  className="bg-white dark:bg-[#14141A] rounded-2xl border border-[#E8E2D6] dark:border-[#272733] p-4 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-mono font-black text-[#1F1B16] dark:text-[#F5F5F8]">
                        Order #{order.orderNumber || order.id.slice(-6).toUpperCase()}
                      </p>
                      <p className="text-[11px] font-medium text-[#5E554A] dark:text-[#A1A1B2] mt-0.5">
                        {formatOrderDate(order.createdAt)}
                      </p>
                    </div>
                    {ORDER_TRACKING_ENABLED && (<span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black border ${st.cls}`}
                    >
                      {order.status === "delivered" || order.status === "completed" ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : order.status === "cancelled" ? (
                        <XCircle className="w-3 h-3" />
                      ) : null}
                      {st.label}
                    </span>)}
                  </div>

                  <div className="space-y-1 border-t border-[#E8E2D6] dark:border-[#272733] pt-2.5">
                    {(order.items || []).map((item, iIdx) => (
                      <div
                        key={`${item.dishId || item.name}-${iIdx}`}
                        className="flex items-center justify-between text-xs"
                      >
                        <span className="text-[#1F1B16] dark:text-[#F5F5F8] font-semibold truncate pr-2">
                          {item.quantity}x {item.name}
                        </span>
                        <span className="font-mono tabular-nums text-[#5E554A] dark:text-[#A1A1B2] font-bold shrink-0">
                          Rs. {Math.round(item.price * item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#E8E2D6] dark:border-[#272733]">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-[#5E554A] dark:text-[#A1A1B2] block">
                        Total
                      </span>
                      <span className="font-mono tabular-nums text-sm font-black text-[#1F1B16] dark:text-[#F5F5F8]">
                        Rs. {Math.round(total).toLocaleString()}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {ORDER_TRACKING_ENABLED && st.isActive && (
                        <button
                          type="button"
                          onClick={() => {
                            onTrackOrder(order);
                            onClose();
                          }}
                          className="px-3 py-2 rounded-xl bg-[#D70F64] hover:bg-[#B80C54] text-white text-xs font-black flex items-center gap-1.5 active:scale-95"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          Track
                        </button>
                      )}
                      {!order.isGrocery && (order.items || []).length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            onReorder(order);
                            onClose();
                          }}
                          className="px-3 py-2 rounded-xl bg-[#EFE9DF] hover:bg-[#E8E2D6] dark:bg-[#1D1D26] dark:hover:bg-[#272733] text-[#1F1B16] dark:text-[#F5F5F8] text-xs font-black flex items-center gap-1.5 active:scale-95"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Reorder
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export default OrderHistoryDrawer;
