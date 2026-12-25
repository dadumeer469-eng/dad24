import React, { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Dish } from "../types";
import { AlertTriangle, Clock, Image as ImageIcon, Plus, Minus, X } from "lucide-react";
import { motion, AnimatePresence, useDragControls } from "motion/react";
import { LazyImage } from "./LazyImage";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { springSmooth, usePrefersReducedMotion } from "../utils/motion";
import { RollingPrice } from "./CartMotionEffects";
import { useBodyScrollLock } from "../utils/useBodyScrollLock";

interface FoodDetailModalProps {
  dish: Dish | null;
  onClose: () => void;
  onAddToCart: (dish: Dish, quantity: number, options?: { size?: string, flavor?: string, addOns?: {name: string, price: number}[], specialInstructions?: string }) => boolean | void;
  isActiveDetailDishClosed: boolean;
}

export default function FoodDetailModal({
  dish: dishProp,
  onClose,
  onAddToCart,
  isActiveDetailDishClosed,
}: FoodDetailModalProps) {
  // Exit animation ke liye aakhri dish yaad rakho: band hote hi dish null
  // ho jata tha aur sheet baghair sarke gayab ho jati thi. Ab AnimatePresence
  // ke andar sheet neeche sarak kar band hoti hai.
  const [lastDish, setLastDish] = useState<Dish | null>(dishProp);
  React.useEffect(() => {
    if (dishProp) setLastDish(dishProp);
  }, [dishProp]);
  const dish = dishProp ?? lastDish;
  const reducedMotion = usePrefersReducedMotion();
  const [quantity, setQuantity] = useState(1);
  const [selectedSizeObj, setSelectedSizeObj] = useState<{name: string, price: number, imageUrl?: string} | null>(null);
  const [selectedFlavorObj, setSelectedFlavorObj] = useState<{name: string, price: number, imageUrl?: string} | null>(null);
  const [selectedAddOns, setSelectedAddOns] = useState<{name: string, price: number}[]>([]);
  const [specialInstructions, setSpecialInstructions] = useState("");
  const [sizeError, setSizeError] = useState(false);
  const [flavorError, setFlavorError] = useState(false);

  const resetSelections = () => {
    setQuantity(1);
    setSelectedSizeObj(null);
    setSelectedFlavorObj(null);
    setSelectedAddOns([]);
    setSpecialInstructions("");
    setSizeError(false);
    setFlavorError(false);
  };

  // Reset local state on every close, not just when the dish object
  // changes: reopening the SAME dish passes the same object reference,
  // so the [dish] effect below would not fire and the previous
  // quantity/size/flavor would silently carry over.
  const handleClose = () => {
    resetSelections();
    onClose();
  };

  // Focus trap + ESC to close (a11y fix 27 Nov 2026). The modal is open
  // whenever a dish is set. Must sit above the `if (!dish) return null`
  // below so the hook order never changes.
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const dragControls = useDragControls();
  useFocusTrap(dialogRef, !!dishProp, handleClose);
  useBodyScrollLock(!!dishProp);

  React.useEffect(() => {
    if (dishProp) {
      resetSelections();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dishProp]);

  if (!dish) return null;

  const isService = dish.type === "service";
  const basePrice = dish.discountPrice && dish.discountPrice < dish.price ? dish.discountPrice : dish.price;
  
  const addOnsTotal = selectedAddOns.reduce((sum, addOn) => sum + addOn.price, 0);
  const unitPrice = selectedSizeObj ? selectedSizeObj.price : basePrice;
  const flavorPrice = selectedFlavorObj ? selectedFlavorObj.price : 0;
  const totalPrice = (unitPrice + flavorPrice + addOnsTotal) * quantity;

  // Prices elsewhere show whole rupees ("Rs. 50") — keep option prices
  // consistent instead of "Rs. 50.00".
  const fmtRs = (n: number) => (Number.isInteger(n) ? `${n}` : n.toFixed(2));

  const handleAdd = () => {
    // Treat a missing flag as available (matches the cart's `!== false`
    // checks) so legacy dishes without isAvailable set are not blocked.
    if (dish.isAvailable !== false && !isActiveDetailDishClosed) {
      if (!isService) {
        let hasError = false;
        if (dish.sizes && dish.sizes.length > 0 && !selectedSizeObj) {
          setSizeError(true);
          hasError = true;
        }
        if (dish.flavors && dish.flavors.length > 0 && !selectedFlavorObj) {
          setFlavorError(true);
          hasError = true;
        }
        if (hasError) return;

      }

      let added: boolean | void;
      try {
        added = onAddToCart(
        dish, 
        quantity, 
        isService ? undefined : { 
          size: selectedSizeObj ? selectedSizeObj.name : undefined, 
          flavor: selectedFlavorObj ? selectedFlavorObj.name : undefined,
          addOns: selectedAddOns.length > 0 ? selectedAddOns : undefined,
          // Sirf customer ki apni likhi hui note. Pehle yahan har item ke
          // saath khud-ba-khud "If item not available: Refund" jud jata tha
          // (default choice), chahe customer ne kuch chuna ho ya na ho —
          // do items par ye line WhatsApp message me do dafa aati thi.
          specialInstructions: specialInstructions.trim() || undefined
        }
        );
      } catch {
        // Cart update ke baad koi chhoti ghalti aa jaye to bhi sheet
        // atki na rahe: item peeche add ho chuka hota hai, sheet band
        // karna hi sahi jawab hai.
        added = true;
      }

      // Sheet FORAN band. Sirf tab ruko jab add asal me hua hi na ho
      // (dusre restaurant / grocery ki confirmation khuli ho) — wo
      // confirmation ab sheet ke UPAR (z-120) khulti hai, peeche
      // chhupti nahi. Pehle wo z-70 par sheet (z-100) ke peeche khul
      // jati thi: Add dabta tha, kuch nazar nahi aata tha, sheet
      // wahi rehti thi.
      if (added === false) return;
      handleClose();
    }
  };

  return createPortal(
    <AnimatePresence>
      {dishProp && (
      <motion.div
        ref={dialogRef}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={(e) => {
          if (e.target === e.currentTarget) handleClose();
        }}
        className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/55 p-0 pb-[76px] sm:p-6"
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="food-detail-heading"
          tabIndex={-1}
          initial={reducedMotion ? false : { y: "100%", opacity: 0.85, scale: 0.98 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={reducedMotion ? { opacity: 0 } : { y: "100%", opacity: 0.7, transition: { duration: 0.18, ease: [0.22, 1, 0.36, 1] } }}
          transition={reducedMotion ? { duration: 0 } : springSmooth}
          drag={reducedMotion ? false : "y"}
          dragControls={dragControls}
          dragListener={false}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.45 }}
          onDragEnd={(_, info) => {
            if (info.offset.y > 95 || info.velocity.y > 480) {
              handleClose();
            }
          }}
          className="relative flex max-h-[calc(92dvh-76px)] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border-t border-[#E8E2D6] dark:border-[#272733] bg-[#FDFBF7] dark:bg-[#14141A] text-[#1F1B16] dark:text-[#F5F5F8] shadow-2xl will-change-transform sm:max-h-[90dvh] sm:rounded-3xl sm:border"
        >
          {/* Mobile Bottom-Sheet Drag Handle (swipe down to dismiss) */}
          <div
            onPointerDown={(e) => dragControls.start(e)}
            className="sm:hidden absolute top-0 left-0 right-0 h-9 z-20 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
            aria-hidden="true"
          >
            <span className="w-11 h-1.5 rounded-full bg-white/90 shadow-sm" />
          </div>

          {/* Close Button */}
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close dish details"
            className="absolute top-3.5 right-3.5 z-30 w-10 h-10 bg-black/55 hover:bg-black/75 text-white rounded-full flex items-center justify-center transition-transform duration-150 active:scale-90 cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
          >
            <X className="w-5 h-5" />
          </button>

            <>
              {/* Header Image (also swipeable down on mobile) */}
              <div
                onPointerDown={(e) => dragControls.start(e)}
                className="relative h-52 shrink-0 touch-pan-x bg-[#EFE9DF] dark:bg-[#0B0B0F] sm:h-64"
              >
                {dish.imageUrl ? (
                  <LazyImage src={dish.imageUrl} alt={dish.name} loading="eager" className="h-full w-full" referrerPolicy="no-referrer" />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-2 text-[#5E554A] dark:text-[#A1A1B2]">
                    <ImageIcon className="h-10 w-10 opacity-60" aria-hidden="true" />
                    <span className="text-xs font-semibold">Photo unavailable</span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent" />

                <div className="absolute bottom-3.5 left-4 right-4 flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-[#D70F64] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm">
                    Fresh Kitchen
                  </span>
                  <span className="truncate rounded-lg bg-black/65 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm">
                    {dish.restaurantName || "Dadu Food Kitchen"}
                  </span>
                </div>
              </div>

              {/* Content Body */}
              <div className="px-5 py-4 sm:p-6 overflow-y-auto scrollbar-none flex-grow">
                <div className="flex items-start justify-between gap-3">
                  <h3 id="food-detail-heading" className="text-xl font-extrabold leading-tight tracking-tight text-[#1F1B16] dark:text-[#F5F5F8] sm:text-2xl">
                    {dish.name}
                  </h3>
                  {!dish.sizes?.length && (
                    <div className="shrink-0 text-right leading-tight">
                      <span className="block whitespace-nowrap text-lg font-extrabold tabular-nums text-[#D70F64] dark:text-[#FF4D94]">
                        Rs. {Number(basePrice).toLocaleString("en-PK")}
                      </span>
                      {dish.discountPrice && dish.discountPrice < dish.price && (
                        <span className="block whitespace-nowrap text-xs font-semibold tabular-nums text-[#5E554A] dark:text-[#7A7A90] line-through">
                          Rs. {Number(dish.price).toLocaleString("en-PK")}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                {dish.description && (
                  <p className="mt-1.5 text-sm font-medium leading-relaxed text-[#5E554A] dark:text-[#A1A1B2]">
                    {dish.description}
                  </p>
                )}

                {isService && (
                  <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs font-semibold leading-relaxed text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Visitation Note:</strong> This charge is strictly the visitation and diagnostic fee. General repairs and materials are evaluated and quoted on-site.
                    </span>
                  </div>
                )}

                {isActiveDetailDishClosed && (
                   <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/35 p-3.5 text-xs font-bold text-rose-800 dark:text-rose-200">
                     <Clock className="w-4 h-4 shrink-0" />
                     <span>This restaurant is currently closed for orders.</span>
                   </div>
                )}

            {!isService && ((dish.sizes && dish.sizes.length > 0) || (dish.flavors && dish.flavors.length > 0) || (dish.addOns && dish.addOns.length > 0)) && (
              <div className="mt-4 space-y-5 border-t border-[#E8E2D6] dark:border-[#272733] pt-4">
                {/* Size Selection */}
                {dish.sizes && dish.sizes.length > 0 && (
                  <div>
                    <h4 className="mb-2.5 flex items-center justify-between text-sm font-extrabold text-[#1F1B16] dark:text-[#F5F5F8]">
                      <span>Select Size</span>
                      {sizeError ? (
                        <span className="text-xs font-bold text-[#D70F64] dark:text-[#FF4D94]">Required</span>
                      ) : selectedSizeObj ? (
                        <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">Selected</span>
                      ) : (
                        <span className="text-[11px] font-semibold text-[#5E554A] dark:text-[#A1A1B2]">Choose 1</span>
                      )}
                    </h4>
                    <div
                      className={`grid gap-2 ${sizeError ? "rounded-2xl border border-[#D70F64] bg-[#FFF0F5] dark:bg-[#2A101B]/60 p-2" : ""}`}
                      style={{ gridTemplateColumns: `repeat(${Math.min(dish.sizes.length, 3)}, minmax(0, 1fr))` }}
                    >
                      {dish.sizes.map((sizeObj, idx) => {
                        const active = selectedSizeObj?.name === sizeObj.name;
                        return (
                          <button
                            key={`${sizeObj.name}-${idx}`}
                            type="button"
                            onClick={() => {
                              setSelectedSizeObj(sizeObj);
                              setSizeError(false);
                            }}
                            aria-pressed={active}
                            className={`flex min-h-[62px] min-w-0 flex-col items-center justify-center cursor-pointer rounded-xl border-2 px-2 py-2.5 transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#D70F64] ${
                              active
                                ? "border-[#D70F64] bg-[#FFF0F5] dark:bg-[#2A101B] text-[#1F1B16] dark:text-white shadow-xs"
                                : "border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26] text-[#1F1B16] dark:text-[#F5F5F8] hover:border-[#D70F64]/50"
                            }`}
                          >
                            {sizeObj.imageUrl && (
                              <LazyImage src={sizeObj.imageUrl} alt={sizeObj.name} className="w-10 h-10 rounded-full overflow-hidden mb-1.5" referrerPolicy="no-referrer" />
                            )}
                            <div className="text-[12px] sm:text-[13px] font-extrabold leading-tight text-center break-words max-w-full">
                              {sizeObj.name}
                            </div>
                            <div className={`text-[12px] sm:text-[13px] font-extrabold mt-0.5 tabular-nums whitespace-nowrap ${
                              active ? "text-[#D70F64] dark:text-[#FF4D94]" : "text-[#5E554A] dark:text-[#A1A1B2]"
                            }`}>
                              Rs. {Number(sizeObj.price).toLocaleString("en-PK")}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Flavor Selection */}
                {dish.flavors && dish.flavors.length > 0 && (
                  <div className="border-t border-[#E8E2D6] dark:border-[#272733] pt-4">
                    <div className="flex justify-between items-center mb-1">
                      <h4 className="text-sm font-extrabold text-[#1F1B16] dark:text-[#F5F5F8]">
                        Choose Your Flavor
                      </h4>
                      {selectedFlavorObj ? (
                        <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">Selected</span>
                      ) : (
                        <span className="text-[11px] font-bold text-[#D70F64] dark:text-[#FF4D94]">Required</span>
                      )}
                    </div>
                    <p className="mb-2.5 text-xs text-[#5E554A] dark:text-[#A1A1B2]">Select one option</p>
                    <div className={`flex flex-col rounded-2xl border overflow-hidden ${flavorError ? "border-[#D70F64] bg-[#FFF0F5] dark:bg-[#2A101B]/40" : "border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE]/50 dark:bg-[#1D1D26]/40"}`}>
                      {dish.flavors.map((flavorObj, idx) => {
                        const isSelected = selectedFlavorObj?.name === flavorObj.name;
                        return (
                          <button
                            type="button"
                            key={`${flavorObj.name}-${idx}`}
                            onClick={() => {
                              setSelectedFlavorObj(flavorObj);
                              setFlavorError(false);
                            }}
                            aria-pressed={isSelected}
                            className={`flex w-full cursor-pointer items-center justify-between px-3.5 py-3 text-left transition-colors duration-150 active:scale-[0.99] ${
                              idx !== dish.flavors!.length - 1 ? "border-b border-[#E8E2D6] dark:border-[#272733]" : ""
                            } ${isSelected ? "bg-[#FFF0F5] dark:bg-[#2A101B]" : "hover:bg-[#EFE9DF]/60 dark:hover:bg-[#1D1D26]"}`}
                          >
                            <div className="flex flex-col pr-2">
                              <span className="text-[14px] font-bold text-[#1F1B16] dark:text-[#F5F5F8]">{flavorObj.name}</span>
                              {flavorObj.isPopular && (
                                <span className="text-[#D70F64] dark:text-[#FF4D94] text-[11px] font-bold mt-0.5">
                                  Popular choice
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <div className="flex flex-col items-end">
                                {flavorObj.price === 0 ? (
                                  <span className="text-xs font-bold text-[#5E554A] dark:text-[#A1A1B2]">Included</span>
                                ) : (
                                  <span className="text-xs font-extrabold tabular-nums text-[#D70F64] dark:text-[#FF4D94]">+ Rs. {fmtRs(flavorObj.price)}</span>
                                )}
                                {flavorObj.originalPrice && flavorObj.originalPrice > 0 && (
                                  <span className="text-[#5E554A]/70 dark:text-[#7A7A90] text-[11px] tabular-nums line-through">Rs. {fmtRs(flavorObj.originalPrice)}</span>
                                )}
                              </div>
                              <div className={`flex h-5 w-5 items-center justify-center rounded-full border-2 transition-colors duration-150 ${isSelected ? "border-[#D70F64]" : "border-[#C8BFB0] dark:border-[#4A4A5C]"}`}>
                                {isSelected && <div className="h-2.5 w-2.5 rounded-full bg-[#D70F64]" />}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {flavorError && <span className="text-xs font-bold text-[#D70F64] dark:text-[#FF4D94] block mt-1.5 text-right">Please select a flavor first</span>}
                  </div>
                )}

                {/* Add-ons Selection */}
                {dish.addOns && dish.addOns.length > 0 && (
                  <div className="border-t border-[#E8E2D6] dark:border-[#272733] pt-4">
                    <div className="flex justify-between items-center mb-1">
                      <h4 className="text-sm font-extrabold text-[#1F1B16] dark:text-[#F5F5F8]">Frequently bought together</h4>
                      <span className="text-[11px] font-semibold text-[#5E554A] dark:text-[#A1A1B2]">Optional</span>
                    </div>
                    <p className="mb-2.5 text-xs text-[#5E554A] dark:text-[#A1A1B2]">Add extras to your order</p>
                    <div className="flex flex-col divide-y divide-[#E8E2D6] dark:divide-[#272733] rounded-2xl border border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE]/50 dark:bg-[#1D1D26]/40 overflow-hidden">
                      {dish.addOns.map((addOn, idx) => {
                        const addOnCount = selectedAddOns.filter(a => a.name === addOn.name).length;
                        return (
                          <div key={`${addOn.name}-${idx}`} className="flex items-center justify-between gap-2 px-3 py-3">
                            <div className="flex items-center gap-3 min-w-0">
                              {addOn.imageUrl ? (
                                <LazyImage src={addOn.imageUrl} alt={addOn.name} className="w-12 h-12 shrink-0 rounded-xl overflow-hidden" referrerPolicy="no-referrer" />
                              ) : (
                                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EFE9DF] dark:bg-[#14141A]">
                                  <ImageIcon className="h-5 w-5 text-[#5E554A] dark:text-[#A1A1B2] opacity-60" aria-hidden="true" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <span className="block truncate text-[14px] font-bold text-[#1F1B16] dark:text-[#F5F5F8]">{addOn.name}</span>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                  <span className="text-xs font-extrabold tabular-nums text-[#D70F64] dark:text-[#FF4D94]">+ Rs. {fmtRs(addOn.price)}</span>
                                  {addOn.originalPrice && addOn.originalPrice > 0 && (
                                    <span className="text-[#5E554A]/70 dark:text-[#7A7A90] text-[11px] tabular-nums line-through">Rs. {fmtRs(addOn.originalPrice)}</span>
                                  )}
                                </div>
                              </div>
                            </div>
                            <div className="flex h-10 shrink-0 items-center rounded-full border border-[#E8E2D6] dark:border-[#272733] bg-white dark:bg-[#14141A]">
                              <button
                                type="button"
                                aria-label={`Remove one ${addOn.name}`}
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  if (addOnCount > 0) {
                                    const index = selectedAddOns.findIndex(a => a.name === addOn.name);
                                    if (index !== -1) {
                                      const newAddOns = [...selectedAddOns];
                                      newAddOns.splice(index, 1);
                                      setSelectedAddOns(newAddOns);
                                    }
                                  }
                                }}
                                className="flex h-10 w-10 items-center justify-center rounded-l-full text-[#5E554A] dark:text-[#A1A1B2] transition-transform duration-150 hover:text-[#D70F64] active:scale-90 cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-5 text-center text-sm font-extrabold tabular-nums text-[#1F1B16] dark:text-[#F5F5F8]">{addOnCount}</span>
                              <button
                                type="button"
                                aria-label={`Add one ${addOn.name}`}
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setSelectedAddOns([...selectedAddOns, addOn]);
                                }}
                                className="flex h-10 w-10 items-center justify-center rounded-r-full text-[#D70F64] dark:text-[#FF4D94] transition-transform duration-150 active:scale-90 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Special Instructions */}
            {!isService && (
              <div className="mt-5 border-t border-[#E8E2D6] dark:border-[#272733] pt-4">
                <h4 className="mb-2 text-sm font-extrabold text-[#1F1B16] dark:text-[#F5F5F8]">Special Instructions</h4>
                <textarea
                  value={specialInstructions}
                  onChange={(e) => setSpecialInstructions(e.target.value)}
                  placeholder="e.g. No mayo, extra spicy..."
                  aria-label="Special instructions for this dish"
                  className="h-20 w-full resize-none rounded-xl border border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26] p-3 text-sm font-medium text-[#1F1B16] dark:text-[#F5F5F8] outline-none transition-colors duration-150 placeholder:text-[#5E554A]/65 dark:placeholder:text-[#A1A1B2]/60 focus:border-[#D70F64]"
                />
              </div>
            )}
          </div>

          {/* Footer Action */}
          <div className="sticky bottom-0 z-10 flex shrink-0 items-center justify-between gap-3 border-t border-[#E8E2D6] dark:border-[#272733] bg-[#FDFBF7] dark:bg-[#14141A] p-4 shadow-[0_-4px_18px_rgba(31,27,22,0.06)] dark:shadow-[0_-4px_20px_rgba(0,0,0,0.35)] sm:p-5">
            <div className="flex shrink-0 items-center gap-1 rounded-full border border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26] p-1">
              <button
                type="button"
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                aria-label="Decrease quantity"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white dark:bg-[#14141A] text-[#1F1B16] dark:text-white shadow-xs transition-transform duration-150 hover:text-[#D70F64] active:scale-90 cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="min-w-7 text-center text-base font-extrabold tabular-nums text-[#1F1B16] dark:text-[#F5F5F8]">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity(quantity + 1)}
                aria-label="Increase quantity"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white dark:bg-[#14141A] text-[#1F1B16] dark:text-white shadow-xs transition-transform duration-150 hover:text-[#D70F64] active:scale-90 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              onClick={handleAdd}
              disabled={dish.isAvailable === false || isActiveDetailDishClosed}
              className={`flex min-h-[48px] flex-1 items-center justify-between gap-2 rounded-full px-5 py-3 text-sm font-extrabold transition-transform duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D70F64] sm:px-6 cursor-pointer ${
                (dish.isAvailable === false || isActiveDetailDishClosed)
                  ? 'cursor-not-allowed opacity-60 bg-zinc-200 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 shadow-none'
                  : ((dish.sizes && dish.sizes.length > 0 && !selectedSizeObj) || (dish.flavors && dish.flavors.length > 0 && !selectedFlavorObj))
                    ? 'bg-[#D70F64]/80 hover:bg-[#D70F64] text-white shadow-sm'
                    : "bg-[#D70F64] hover:bg-[#B80C54] text-white shadow-md shadow-[#D70F64]/25"
              }`}
            >
              <span>{isService ? "Book Visitation" : "Add to cart"}</span>
              <RollingPrice value={totalPrice} prefix="Rs. " />
            </button>
          </div>
        </>
        </motion.div>
        
      </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
