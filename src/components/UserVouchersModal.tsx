import React, { useMemo, useState } from "react";
import { X, Ticket, CheckCircle2, Lock, Sparkles, Search, Truck } from "lucide-react";
import {
  Voucher,
  UserProfile,
  canUserUseVoucher,
  calculateVoucherDiscount,
  isVoucherExpired,
} from "../types";

interface UserVouchersModalProps {
  isOpen: boolean;
  onClose: () => void;
  vouchers: Voucher[];
  currentUser: UserProfile | null;
  cartType: "food" | "grocery";
  cartSubtotal: number;
  cartRestaurant?: string;
  onApplyVoucher: (v: Voucher) => void;
}

const UserVouchersModal: React.FC<UserVouchersModalProps> = ({
  isOpen,
  onClose,
  vouchers,
  currentUser,
  cartType,
  cartSubtotal,
  cartRestaurant,
  onApplyVoucher,
}) => {
  const [manualCode, setManualCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);

  const evaluatedVouchers = useMemo(() => {
    const list = Array.isArray(vouchers) ? vouchers : [];
    const uid = currentUser?.uid || null;

    return list
      .filter((v) => {
        if (!v || !v.code) return false;
        const assigned = [
          ...(Array.isArray(v.assignedToUsers) ? v.assignedToUsers : []),
          ...(Array.isArray(v.assignedUserIds) ? v.assignedUserIds : []),
        ];
        if ((v.isPrivate || assigned.length > 0) && (!uid || !assigned.includes(uid))) {
          return false;
        }
        return v.isActive && !isVoucherExpired(v);
      })
      .map((v) => {
        const baseCheck = canUserUseVoucher(v, uid);
        let eligible = baseCheck.allowed;
        let reason = baseCheck.reason;

        if (eligible && v.applicableType === "food_only" && cartType !== "food") {
          eligible = false;
          reason = "Valid for food orders only.";
        } else if (eligible && v.applicableType === "grocery_only" && cartType !== "grocery") {
          eligible = false;
          reason = "Valid for grocery orders only.";
        } else if (
          eligible &&
          v.applicableType === "restaurant" &&
          v.applicableRestaurant &&
          cartRestaurant &&
          v.applicableRestaurant.trim().toLowerCase() !== cartRestaurant.trim().toLowerCase()
        ) {
          eligible = false;
          reason = `Only valid at ${v.applicableRestaurant}.`;
        } else if (eligible && v.minOrderAmount && cartSubtotal < v.minOrderAmount) {
          eligible = false;
          reason = `Add Rs. ${Math.ceil(v.minOrderAmount - cartSubtotal)} more (Min Rs. ${v.minOrderAmount}).`;
        }

        const savings =
          v.discountType === "free_delivery"
            ? 0
            : calculateVoucherDiscount(v, cartSubtotal);

        return { voucher: v, eligible, reason, savings };
      })
      .sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.savings - a.savings);
  }, [vouchers, currentUser, cartType, cartSubtotal, cartRestaurant]);

  if (!isOpen) return null;

  const handleManualApply = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim().toUpperCase();
    if (!cleaned) return;
    const match = (vouchers || []).find(
      (v) => (v.code || "").trim().toUpperCase() === cleaned
    );
    if (!match) {
      setCodeError("Voucher code not found.");
      return;
    }
    const check = canUserUseVoucher(match, currentUser?.uid || null);
    if (!check.allowed) {
      setCodeError(check.reason || "You cannot use this voucher.");
      return;
    }
    if (match.applicableType === "food_only" && cartType !== "food") {
      setCodeError("This voucher is valid for food orders only.");
      return;
    }
    if (match.applicableType === "grocery_only" && cartType !== "grocery") {
      setCodeError("This voucher is valid for grocery orders only.");
      return;
    }
    if (match.minOrderAmount && cartSubtotal < match.minOrderAmount) {
      setCodeError(`Minimum order Rs. ${match.minOrderAmount} required.`);
      return;
    }
    setCodeError(null);
    onApplyVoucher(match);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[10000] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-[#FDFBF7] dark:bg-[#14141A] border border-[#E8E2D6] dark:border-[#272733] w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[88vh] flex flex-col">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-gradient-to-r from-[#D70F64] to-[#E21B70] text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center">
              <Ticket className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black leading-tight">Apply Voucher</h3>
              <p className="text-[11px] font-medium text-pink-100">
                Save on your {cartType === "grocery" ? "grocery" : "food"} basket
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close vouchers"
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleManualApply} className="p-4 border-b border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#0B0B0F]">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#5E554A] dark:text-[#A1A1B2] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={manualCode}
                onChange={(e) => {
                  setManualCode(e.target.value.toUpperCase());
                  setCodeError(null);
                }}
                placeholder="Enter voucher code (e.g. DADU10)"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#E8E2D6] dark:border-[#272733] bg-white dark:bg-[#1D1D26] text-sm font-bold text-[#1F1B16] dark:text-[#F5F5F8] placeholder:text-[#5E554A]/60 dark:placeholder:text-[#A1A1B2]/60 uppercase focus:outline-none focus:ring-2 focus:ring-[#D70F64]/25 focus:border-[#D70F64]"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-[#D70F64] hover:bg-[#B80C54] text-white font-black text-xs uppercase tracking-wide transition-colors active:scale-95"
            >
              Apply
            </button>
          </div>
          {codeError && (
            <p className="mt-2 text-xs font-bold text-red-600 dark:text-red-400">{codeError}</p>
          )}
        </form>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {evaluatedVouchers.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-pink-50 dark:bg-[#D70F64]/15 text-[#D70F64] dark:text-[#FF4D94] flex items-center justify-center mx-auto">
                <Sparkles className="w-6 h-6" />
              </div>
              <p className="text-sm font-black text-[#1F1B16] dark:text-[#F5F5F8]">No active vouchers right now</p>
              <p className="text-xs text-[#5E554A] dark:text-[#A1A1B2]">
                Enter a promo code above or check back soon for Dadu Food deals.
              </p>
            </div>
          ) : (
            evaluatedVouchers.map(({ voucher, eligible, reason, savings }, idx) => (
              <div
                key={`${voucher.id || voucher.code}-${idx}`}
                className={`rounded-2xl border p-3.5 transition-all ${
                  eligible
                    ? "border-pink-200 dark:border-[#D70F64]/40 bg-pink-50/30 dark:bg-[#D70F64]/10 hover:border-[#D70F64]"
                    : "border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26] opacity-75"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#D70F64] text-white text-xs font-black tracking-wider font-mono">
                        {voucher.discountType === "free_delivery" && (
                          <Truck className="w-3 h-3" />
                        )}
                        {voucher.code}
                      </span>
                      <span className="text-xs font-black text-[#1F1B16] dark:text-[#F5F5F8]">
                        {voucher.discountType === "free_delivery"
                          ? "DELIVERY CHARGE LAGEGA"
                          : voucher.discountType === "percentage"
                          ? `${voucher.discountValue}% OFF`
                          : `Rs. ${voucher.discountValue} OFF`}
                      </span>
                    </div>
                    {voucher.title && (
                      <p className="mt-1 text-xs font-bold text-[#1F1B16] dark:text-[#F5F5F8]">{voucher.title}</p>
                    )}
                    {voucher.description && (
                      <p className="text-[11px] text-[#5E554A] dark:text-[#A1A1B2] mt-0.5">{voucher.description}</p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] font-bold text-[#5E554A] dark:text-[#A1A1B2]">
                      {voucher.minOrderAmount ? (
                        <span>Min. order Rs. {voucher.minOrderAmount}</span>
                      ) : null}
                      {voucher.maxDiscountAmount ? (
                        <span>• Up to Rs. {voucher.maxDiscountAmount}</span>
                      ) : null}
                    </div>
                    {!eligible && reason && (
                      <p className="mt-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1">
                        <Lock className="w-3 h-3 shrink-0" />
                        {reason}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={!eligible}
                    onClick={() => {
                      onApplyVoucher(voucher);
                      onClose();
                    }}
                    className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-black transition-all ${
                      eligible
                        ? "bg-[#D70F64] hover:bg-[#B80C54] text-white shadow-sm active:scale-95"
                        : "bg-[#E8E2D6] dark:bg-[#272733] text-[#5E554A]/60 dark:text-[#A1A1B2]/60 cursor-not-allowed"
                    }`}
                  >
                    {eligible ? (
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {savings > 0 ? `Save Rs.${savings}` : "Apply"}
                      </span>
                    ) : (
                      "Locked"
                    )}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default UserVouchersModal;
