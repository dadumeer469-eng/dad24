import React from "react";
import { CheckCircle2, MapPin, ShoppingBag, Sparkles, ArrowRight, X, MessageCircle } from "lucide-react";
import { Order, SystemSettings } from "../types";
import { getRestaurantWhatsAppTargets } from "../utils/whatsappOrder";

interface OrderSuccessAnimationProps {
  isOpen: boolean;
  onClose: () => void;
  order: Order | null;
  onTrackOrder: () => void;
  deliverySettings?: SystemSettings | null;
}

const OrderSuccessAnimation: React.FC<OrderSuccessAnimationProps> = ({
  isOpen,
  onClose,
  order,
  onTrackOrder,
  deliverySettings,
}) => {
  if (!isOpen || !order) return null;

  const total = order.grandTotal ?? order.totalPrice ?? 0;
  const itemCount = (order.items || []).reduce((sum, i) => sum + (i.quantity || 1), 0);
  const whatsappTargets = getRestaurantWhatsAppTargets(order, deliverySettings);

  return (
    <div className="fixed inset-0 z-[10100] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden text-center relative animate-in fade-in zoom-in-95 duration-200">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/25 hover:bg-white/35 text-white flex items-center justify-center z-10"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-600 px-6 pt-8 pb-7 text-white relative overflow-hidden">
          <div className="w-20 h-20 rounded-full bg-white/20 flex items-center justify-center mx-auto mb-3 ring-8 ring-white/10">
            <CheckCircle2 className="w-12 h-12 text-white" />
          </div>
          <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/20 text-[11px] font-black uppercase tracking-wider mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            Order Confirmed
          </div>
          <h2 className="text-2xl font-black tracking-tight">Order Placed!</h2>
          <p className="text-xs font-medium text-emerald-50 mt-1">
            Order #{order.orderNumber || order.id.slice(-6).toUpperCase()} has been received.
          </p>
        </div>

        <div className="p-5 space-y-4">
          <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-100 text-left space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-500 flex items-center gap-1.5">
                <ShoppingBag className="w-3.5 h-3.5 text-[#D70F64]" />
                {itemCount} {itemCount === 1 ? "Item" : "Items"}
              </span>
              <span className="font-black text-slate-900 text-sm">
                Rs. {Math.round(total).toLocaleString()}
              </span>
            </div>
            {(order.items || []).map((i, idx) => (
              <div key={idx} className="flex items-center justify-between text-[11px] text-slate-600">
                <span className="truncate pr-2 font-medium">{i.quantity}x {i.name}</span>
                <span className="font-bold shrink-0">Rs. {Math.round(i.price * i.quantity)}</span>
              </div>
            ))}
            {(order.deliveryAddress || order.userAddress || order.address) && (
              <div className="flex items-start gap-1.5 text-[11px] text-slate-600 pt-1.5 border-t border-slate-200/70">
                <MapPin className="w-3.5 h-3.5 text-[#D70F64] shrink-0 mt-0.5" />
                <span className="line-clamp-2 font-medium">
                  {order.deliveryAddress || order.userAddress || order.address}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            {whatsappTargets.map((target) => (
              <a
                key={target.restaurantName}
                href={target.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3 px-4 rounded-2xl bg-[#25D366] hover:bg-[#1ebe5d] text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-[0.98] transition-all"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  WhatsApp Order: {target.restaurantName}
                </span>
              </a>
            ))}
            <button
              type="button"
              onClick={onTrackOrder}
              className="w-full py-3.5 px-4 rounded-2xl bg-[#D70F64] hover:bg-[#b80c55] text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-pink-500/25 active:scale-[0.98] transition-all"
            >
              Mera Order Dekho
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800"
            >
              Continue Browsing
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrderSuccessAnimation;
