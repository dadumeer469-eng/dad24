import { useEffect, useRef } from "react";
import { CheckCircle2, MessageCircleWarning } from "lucide-react";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { useBackStackLayer } from "../hooks/useBackStack";
import type { OrderFollowup } from "../utils/orderFollowup";

interface OrderFollowupPromptProps {
  order: OrderFollowup;
  onAnswered: () => void;
  onNoReply: () => void;
}

export default function OrderFollowupPrompt({
  order,
  onAnswered,
  onNoReply,
}: OrderFollowupPromptProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, true, () => {});
  useBackStackLayer(true, `order-followup-${order.orderId}`, () => true);

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  const orderLabel = order.orderId || "—";

  return (
    <div className="fixed inset-0 z-[11000] flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center sm:p-5">
      <section
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-followup-title"
        aria-describedby="order-followup-description"
        className="w-full max-w-md overflow-hidden rounded-3xl bg-[#FDFBF7] dark:bg-[#14141A] border border-[#E8E2D6] dark:border-[#272733] shadow-2xl outline-none"
      >
        <div className="bg-gradient-to-br from-[#075E54] to-[#008069] px-5 py-5 text-white sm:px-6">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
            <MessageCircleWarning className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 id="order-followup-title" className="text-xl font-black tracking-tight">
            Restaurant se jawab mila?
          </h2>
          <p id="order-followup-description" className="mt-1 text-sm font-medium text-white/85">
            Aapke order ke baad 2 minute guzar gaye hain. Jawab batane ke liye ek option chunein.
          </p>
        </div>

        <div className="space-y-4 p-5 sm:p-6">
          <div className="rounded-2xl border border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26] p-3.5">
            <p className="text-xs font-bold uppercase tracking-wide text-[#5E554A] dark:text-[#A1A1B2]">Order reference</p>
            <p className="mt-1 break-all font-mono text-sm font-black text-[#1F1B16] dark:text-[#F5F5F8]">{orderLabel}</p>
          </div>

          <div className="grid gap-2.5">
            <button
              type="button"
              onClick={onAnswered}
              className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-black text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99]"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Jawab mila
            </button>
            <button
              type="button"
              onClick={onNoReply}
              className="min-h-12 rounded-2xl border border-[#E8E2D6] dark:border-[#272733] bg-white dark:bg-[#1D1D26] px-4 py-3 text-sm font-black text-[#1F1B16] dark:text-[#F5F5F8] transition hover:border-[#075E54] hover:bg-[#F7F4EE] dark:hover:bg-[#272733] active:scale-[0.99]"
            >
              Jawab nahi mila
            </button>
          </div>
          <p className="text-center text-[11px] font-medium text-[#5E554A] dark:text-[#A1A1B2]">
            Aage barhne ke liye in mein se ek option chunein.
          </p>
        </div>
      </section>
    </div>
  );
}
