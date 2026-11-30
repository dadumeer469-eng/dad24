import React from "react";
import { X, Clock, RotateCcw, Navigation, ShoppingBag, CheckCircle2, XCircle } from "lucide-react";
import { Order } from "../types";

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
      cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
      isActive: false,
    };
  }
  if (s === "cancelled") {
    return {
      label: "Cancelled",
      cls: "bg-red-50 text-red-700 border-red-200",
      isActive: false,
    };
  }
  if (s === "on_the_way" || s === "picked_up") {
    return {
      label: "On the Way",
      cls: "bg-blue-50 text-blue-700 border-blue-200",
      isActive: true,
    };
  }
  if (s === "preparing" || s === "accepted" || s === "confirmed") {
    return {
      label: s === "preparing" ? "Preparing" : "Confirmed",
      cls: "bg-amber-50 text-amber-800 border-amber-200",
      isActive: true,
    };
  }
  return {
    label: "Pending",
    cls: "bg-pink-50 text-[#D70F64] border-pink-200",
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
    <div className="fixed inset-0 z-[10040] bg-slate-950/60 backdrop-blur-sm flex justify-end">
      <div className="bg-white w-full max-w-md h-full shadow-2xl flex flex-col">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-pink-50 text-[#D70F64] flex items-center justify-center">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">Your Orders</h3>
              <p className="text-[11px] font-semibold text-slate-500">
                {sortedOrders.length} {sortedOrders.length === 1 ? "order" : "orders"} in history
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order history"
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/70">
          {sortedOrders.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <div className="w-14 h-14 rounded-2xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center mx-auto">
                <Clock className="w-7 h-7" />
              </div>
              <p className="text-sm font-black text-slate-800">No orders yet</p>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Once you place a food or grocery order on Dadu Food, you can track and reorder it here.
              </p>
            </div>
          ) : (
            sortedOrders.map((order, idx) => {
              const st = getStatusStyle(order.status);
              const total = order.grandTotal ?? order.totalPrice ?? 0;
              return (
                <div
                  key={`${order.id || "ord"}-${idx}`}
                  className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-black text-slate-900">
                        Order #{order.orderNumber || order.id.slice(-6).toUpperCase()}
                      </p>
                      <p className="text-[11px] font-medium text-slate-500 mt-0.5">
                        {formatOrderDate(order.createdAt)}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black border ${st.cls}`}
                    >
                      {order.status === "delivered" || order.status === "completed" ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : order.status === "cancelled" ? (
                        <XCircle className="w-3 h-3" />
                      ) : null}
                      {st.label}
                    </span>
                  </div>

                  <div className="space-y-1 border-t border-slate-100 pt-2.5">
                    {(order.items || []).slice(0, 3).map((item, iIdx) => (
                      <div
                        key={`${item.dishId || item.name}-${iIdx}`}
                        className="flex items-center justify-between text-xs"
                      >
                        <span className="text-slate-700 font-semibold truncate pr-2">
                          {item.quantity}x {item.name}
                        </span>
                        <span className="text-slate-600 font-bold shrink-0">
                          Rs. {Math.round(item.price * item.quantity)}
                        </span>
                      </div>
                    ))}
                    {(order.items || []).length > 3 && (
                      <p className="text-[11px] font-bold text-slate-400">
                        +{(order.items || []).length - 3} more items
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Total
                      </span>
                      <span className="text-sm font-black text-slate-900">
                        Rs. {Math.round(total).toLocaleString()}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {st.isActive && (
                        <button
                          type="button"
                          onClick={() => {
                            onTrackOrder(order);
                            onClose();
                          }}
                          className="px-3 py-2 rounded-xl bg-[#D70F64] hover:bg-[#b80c55] text-white text-xs font-black flex items-center gap-1.5 active:scale-95"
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
                          className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-black flex items-center gap-1.5 active:scale-95"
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
