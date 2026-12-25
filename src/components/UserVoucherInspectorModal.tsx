import React, { useRef, useState } from "react";
import { X, Ticket, Send, Trash2, CheckCircle, Calendar, Plus, Store, ShoppingBag } from "lucide-react";
import { collection, doc, updateDoc, arrayUnion, arrayRemove, addDoc } from "firebase/firestore";
import { db } from "../firebase";
import { Voucher, UserProfile, isVoucherExpired } from "../types";
import { useFocusTrap } from "../hooks/useFocusTrap";

interface UserVoucherInspectorModalProps {
  user: UserProfile | null;
  onClose: () => void;
  allVouchers: Voucher[];
}

export default function UserVoucherInspectorModal({
  user,
  onClose,
  allVouchers,
}: UserVoucherInspectorModalProps) {
  const [selectedVoucherCode, setSelectedVoucherCode] = useState<string>("");
  const [customNote, setCustomNote] = useState<string>("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [pendingRevokeCode, setPendingRevokeCode] = useState<string | null>(null);

  // Focus trap + ESC to close (a11y fix 27 Nov 2026). Must sit above the
  // `if (!user) return null` below so the hook order never changes.
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, !!user, onClose);

  if (!user) return null;

  // Find all vouchers assigned to this user
  const assignedVouchers = allVouchers.filter(
    (v) => v.assignedUserIds && v.assignedUserIds.includes(user.uid)
  );

  // Active vouchers available to assign (not already assigned)
  const assignableVouchers = allVouchers.filter((v) => {
    if (!v.isActive || isVoucherExpired(v)) return false;
    if (v.assignedUserIds && v.assignedUserIds.includes(user.uid)) return false;
    return true;
  });

  // Assign Voucher to this user
  const handleAssignVoucher = async () => {
    if (!selectedVoucherCode) {
      alert("Please select a voucher to assign!");
      return;
    }
    const targetVoucher = allVouchers.find((v) => v.code === selectedVoucherCode);
    if (!targetVoucher) return;

    setIsProcessing(true);
    try {
      const vId = targetVoucher.id || targetVoucher.code;
      await updateDoc(doc(db, "vouchers", vId), {
        assignedUserIds: arrayUnion(user.uid),
      });

      const discountText =
        targetVoucher.discountType === "percentage"
          ? `${targetVoucher.discountValue}% OFF`
          : `Rs. ${targetVoucher.discountValue} OFF`;
      const noteMsg =
        customNote.trim() ||
        `🎁 Admin ne aapko special discount voucher '${targetVoucher.code}' (${discountText}) assign kiya hai! Enjoy your meal! 🎉`;

      await addDoc(collection(db, "notifications"), {
        userId: user.uid,
        title: `🎟️ Voucher Assigned: ${targetVoucher.code}`,
        message: noteMsg,
        createdAt: new Date(),
        read: false,
      });

      alert(`✅ Voucher '${targetVoucher.code}' successfully assigned to ${user.name || user.phone}!`);
      setSelectedVoucherCode("");
      setCustomNote("");
    } catch (err: any) {
      alert("Failed to assign voucher: " + err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  // Revoke Voucher from this user (two-step inline confirmation — iframe-safe)
  const handleRevokeVoucher = async (v: Voucher) => {
    if (pendingRevokeCode !== v.code) {
      setPendingRevokeCode(v.code);
      return;
    }
    setPendingRevokeCode(null);
    setIsProcessing(true);
    try {
      const vId = v.id || v.code;
      await updateDoc(doc(db, "vouchers", vId), {
        assignedUserIds: arrayRemove(user.uid),
      });
      alert(`Voucher '${v.code}' removed from user.`);
    } catch (err: any) {
      alert("Failed to revoke voucher: " + err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div ref={dialogRef} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs text-left">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="voucher-inspector-heading"
        tabIndex={-1}
        className="bg-[#FDFBF7] dark:bg-[#14141A] rounded-3xl border border-[#E8E2D6] dark:border-[#272733] max-w-lg w-full max-h-[85vh] overflow-hidden shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="p-5 border-b border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-800 dark:text-amber-300 font-black">
              <Ticket className="w-5 h-5" />
            </div>
            <div>
              <h3 id="voucher-inspector-heading" className="font-black text-base text-[#1F1B16] dark:text-[#F5F5F8]">
                Vouchers for {user.name || user.phone || "User"}
              </h3>
              <p className="text-xs text-[#5E554A] dark:text-[#A1A1B2] font-medium">
                Phone: {user.phone || "N/A"} • UID: {user.uid.slice(0, 8)}...
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center p-2 text-[#5E554A] dark:text-[#A1A1B2] hover:text-[#1F1B16] dark:hover:text-[#F5F5F8] bg-white dark:bg-[#14141A] hover:bg-[#EFE9DF] dark:hover:bg-[#272733] rounded-full border border-[#E8E2D6] dark:border-[#272733] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 flex-1 overflow-y-auto space-y-5">
          {/* Section 1: Assign New Voucher */}
          <div className="p-4 bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/50 rounded-2xl space-y-3">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              Assign / Send a New Voucher
            </span>

            {assignableVouchers.length === 0 ? (
              <p className="text-xs text-amber-800 dark:text-amber-200 font-medium">
                No new assignable vouchers available. Create more active vouchers from the Vouchers tab.
              </p>
            ) : (
              <div className="space-y-2">
                <select
                  value={selectedVoucherCode}
                  onChange={(e) => setSelectedVoucherCode(e.target.value)}
                  className="w-full p-2.5 bg-white dark:bg-[#1D1D26] border border-amber-300 dark:border-amber-700/60 rounded-xl text-xs font-bold text-[#1F1B16] dark:text-[#F5F5F8] outline-none"
                >
                  <option value="">-- Select Active Voucher to Send --</option>
                  {assignableVouchers.map((v, idx) => (
                    <option key={`${v.id || v.code}-${idx}`} value={v.code}>
                      {v.code} ({v.discountType === "percentage" ? `${v.discountValue}% OFF` : `Rs. ${v.discountValue} OFF`}{" "}
                      - Min Order: Rs. {v.minOrderAmount || 0})
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  placeholder="Optional custom message to include in user notification..."
                  className="w-full p-2 bg-white dark:bg-[#1D1D26] border border-amber-300 dark:border-amber-700/60 rounded-xl text-xs font-semibold text-[#1F1B16] dark:text-[#F5F5F8] placeholder:text-[#5E554A]/60 dark:placeholder:text-[#A1A1B2]/60 outline-none"
                />

                <button
                  type="button"
                  disabled={!selectedVoucherCode || isProcessing}
                  onClick={handleAssignVoucher}
                  className="w-full py-2.5 bg-[#D70F64] hover:bg-[#B80C54] text-white font-black text-xs uppercase tracking-wider rounded-xl transition shadow-sm cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isProcessing ? "Assigning..." : "Assign & Send Notification"}</span>
                </button>
              </div>
            )}
          </div>

          {/* Section 2: Currently Assigned Vouchers */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-[#5E554A] dark:text-[#A1A1B2]">
                Assigned Vouchers ({assignedVouchers.length})
              </span>
            </div>

            {assignedVouchers.length === 0 ? (
              <div className="p-6 text-center bg-[#F7F4EE] dark:bg-[#1D1D26] rounded-2xl border border-[#E8E2D6] dark:border-[#272733] text-[#5E554A] dark:text-[#A1A1B2] space-y-1">
                <span className="text-2xl block">🎟️</span>
                <p className="text-xs font-bold text-[#1F1B16] dark:text-[#F5F5F8]">No exclusive vouchers currently assigned</p>
                <p className="text-[10.5px] text-[#5E554A] dark:text-[#A1A1B2]">
                  This user can still use public vouchers available across the store.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {assignedVouchers.map((v, idx) => {
                  const expired = isVoucherExpired(v);
                  return (
                    <div
                      key={`${v.id || v.code}-${idx}`}
                      className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                        expired
                          ? "bg-[#F7F4EE] dark:bg-[#1D1D26] border-[#E8E2D6] dark:border-[#272733] opacity-60"
                          : "bg-white dark:bg-[#1D1D26] border-amber-200 dark:border-amber-800/50 shadow-xs"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-black text-xs text-[#1F1B16] dark:text-[#F5F5F8] bg-[#EFE9DF] dark:bg-[#272733] px-2 py-0.5 rounded-md">
                            {v.code}
                          </span>
                          <span className="text-xs font-black text-[#D70F64] dark:text-[#FF4D94]">
                            {v.discountType === "percentage"
                              ? `${v.discountValue}% OFF`
                              : `Rs. ${v.discountValue} OFF`}
                          </span>
                          {expired && (
                            <span className="text-[8.5px] bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-red-300 font-black uppercase px-1.5 py-0.5 rounded">
                              Expired
                            </span>
                          )}
                        </div>
                        <div className="text-[10.5px] text-[#5E554A] dark:text-[#A1A1B2] font-semibold mt-1">
                          Min Order: Rs. {v.minOrderAmount || 0} • Scope: {v.applicableType || "All"}
                        </div>
                      </div>

                      {pendingRevokeCode === v.code ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={isProcessing}
                            onClick={() => handleRevokeVoucher(v)}
                            className="px-2.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-[10px] font-black uppercase transition cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingRevokeCode(null)}
                            className="p-1.5 text-[#5E554A] dark:text-[#A1A1B2] hover:bg-[#EFE9DF] dark:hover:bg-[#272733] rounded-xl transition cursor-pointer border border-[#E8E2D6] dark:border-[#272733]"
                            title="Cancel"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => handleRevokeVoucher(v)}
                          className="p-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition cursor-pointer border border-red-200 dark:border-red-900/50 shrink-0"
                          title="Remove voucher from this user"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26] flex items-center justify-end shrink-0">
          <button
            onClick={onClose}
            className="px-5 py-2 bg-[#1F1B16] hover:bg-[#332D26] dark:bg-[#272733] dark:hover:bg-[#343444] text-white rounded-xl text-xs font-black uppercase tracking-wider transition cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
