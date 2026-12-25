import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "motion/react";
import { X } from "lucide-react";
import { springSmooth } from "../utils/motion";

/**
 * DealPopupModal — Carroto-style featured-deal popup (screenshot 2).
 *
 * White card, rounded-3xl, ~90% width. Big food photo full-bleed on top
 * with a white circular X overlapping it, centered bold title, grey
 * description (clamped to 3 lines), big pink rounded-full "Order Now"
 * button, full width.
 *
 * CONTENT RULE: the parent passes a REAL Dadu Food dish (see
 * APP_WIRING.md — first available discounted bestseller from
 * `finalDishes`). Never hard-code Carroto content ("Pizza 100",
 * "Grilled Wrap") or invent a dish, price or offer here.
 *
 * BEHAVIOUR (owned by the parent, App.tsx):
 * - Shown once per visit — the parent gates `open` with a
 *   sessionStorage flag (`dadu_deal_seen`), mirroring the existing
 *   `dadu_splash_seen` pattern.
 * - Dismissible via the X button or a backdrop tap (click on the overlay
 *   itself, `e.target === e.currentTarget`), or the Escape key.
 * - "Order Now" calls `onOrder` — the parent adds the featured dish to
 *   the cart with its existing `handleAddToCart` (see APP_WIRING.md).
 *
 * Pattern follows FoodDetailModal.tsx: framer-motion AnimatePresence +
 * createPortal to document.body, z-[100] overlay, backdrop-blur.
 * Self-contained: no cart, auth or Firestore logic in here.
 */

interface DealPopupModalProps {
  /** Controlled by the parent (once-per-visit gate lives in App.tsx). */
  open: boolean;
  /** Real dish photo URL (dish.imageUrl from `finalDishes`). */
  imageUrl: string;
  /** Real dish name (dish.name). */
  title: string;
  /** Real dish description (dish.description), clamped to 3 lines. */
  description: string;
  /** CTA label. Defaults to "Order Now". */
  ctaLabel?: string;
  /** Parent's order action — adds the featured dish to the cart. */
  onOrder: () => void;
  /** Dismiss (X / backdrop / Escape). Parent also marks `dadu_deal_seen`. */
  onClose: () => void;
}

export default function DealPopupModal({
  open,
  imageUrl,
  title,
  description,
  ctaLabel = "Order Now",
  onOrder,
  onClose,
}: DealPopupModalProps) {
  // Escape closes the popup (same a11y behaviour as FoodDetailModal's
  // focus-trap ESC handling).
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // Lock body scroll while the popup is open; restore on close/unmount.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="deal-popup-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
        >
          <motion.div
            initial={{ y: 32, opacity: 0, scale: 0.94 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, opacity: 0, scale: 0.96 }}
            transition={springSmooth}
            className="relative w-[92%] max-w-[420px] overflow-hidden rounded-3xl bg-[#FDFBF7] dark:bg-[#14141A] border border-[#E8E2D6] dark:border-[#272733] shadow-2xl will-change-transform"
          >
            {/* Big food photo, full-bleed, rounded top corners (the card's
                overflow-hidden supplies the rounding). */}
            <div className="relative h-52 w-full bg-[#EFE9DF] dark:bg-[#1D1D26] sm:h-60">
              <img
                src={imageUrl}
                alt={title}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              {/* X close button: white circle, top-right, overlapping the
                  photo. 44px touch target. */}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close deal popup"
                className="absolute right-3 top-3 z-10 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white dark:bg-[#14141A] text-[#1F1B16] dark:text-[#F5F5F8] border border-transparent dark:border-[#272733] shadow-lg transition-all duration-180 hover:bg-[#F7F4EE] dark:hover:bg-[#1D1D26] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D70F64]"
              >
                <X className="h-5 w-5 stroke-[2.5]" />
              </button>
            </div>

            {/* Title / description / CTA — centered, like the screenshot. */}
            <div className="px-6 pb-6 pt-5 text-center">
              <h2
                id="deal-popup-title"
                className="text-[22px] font-black leading-tight tracking-tight text-[#1F1B16] dark:text-[#F5F5F8]"
              >
                {title}
              </h2>
              <p className="mt-2 line-clamp-3 text-sm font-medium leading-relaxed text-[#5E554A] dark:text-[#A1A1B2]">
                {description}
              </p>
              <button
                type="button"
                onClick={onOrder}
                className="mt-5 min-h-[52px] w-full cursor-pointer rounded-full bg-[#D70F64] py-4 text-base font-black tracking-wide text-white shadow-lg shadow-[#D70F64]/25 transition-all duration-180 hover:bg-[#C40E5C] active:scale-[0.98] active:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D70F64]"
              >
                {ctaLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
