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
        className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 pb-[76px] sm:p-6"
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
          className="relative flex max-h-[calc(92dvh-76px)] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border-t border-[#7a0030]/70 bg-[#17171f] text-white shadow-2xl will-change-transform sm:max-h-[90dvh] sm:rounded-[32px] sm:border"
        >
          {/* Mobile Bottom-Sheet Drag Handle (swipe down to dismiss) */}
          <div
            onPointerDown={(e) => dragControls.start(e)}
            className="sm:hidden absolute top-0 left-0 right-0 h-9 z-20 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
            aria-hidden="true"
          >
            <span className="w-11 h-1.5 rounded-full bg-white/85 shadow-sm" />
          </div>

          {/* Close Button */}
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close dish details"
            className="absolute top-4 right-4 z-30 w-11 h-11 bg-black/45 hover:bg-black/65 backdrop-blur-md text-white rounded-full flex items-center justify-center transition-all duration-180 active:scale-[0.97] active:brightness-110 cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
          >
            <X className="w-5 h-5" />
          </button>

            <>
              {/* Header Image (also swipeable down on mobile) */}
              <div
                onPointerDown={(e) => dragControls.start(e)}
                className="relative h-48 shrink-0 touch-pan-x bg-[#0d0d12] sm:h-72"
              >
                {dish.imageUrl ? (
                  <LazyImage src={dish.imageUrl} alt={dish.name} className="h-full w-full" referrerPolicy="no-referrer" />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-2 text-white/40">
                    <ImageIcon className="h-10 w-10" aria-hidden="true" />
                    <span className="text-xs font-semibold">Photo unavailable</span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                
                <div className="absolute bottom-4 left-5 flex items-center gap-2">
                  <span className="rounded-lg bg-[#ff0f6b] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm">
                    Fresh Kitchen
                  </span>
                  <span className="rounded-lg border border-white/15 bg-[#0d0d12]/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm backdrop-blur-sm">
                    🏪 {dish.restaurantName || "Dadu Fast Food & Kitchen"}
                  </span>
                </div>
              </div>

              {/* Content Body */}
              <div className="px-5 py-4 sm:p-7 overflow-y-auto scrollbar-none flex-grow">
                <h3 id="food-detail-heading" className="text-xl font-black leading-tight tracking-tight text-white sm:text-2xl">{dish.name}</h3>
                {dish.description && <p className="mt-1.5 line-clamp-2 text-sm font-medium leading-snug text-white/60">{dish.description}</p>}

                {isService && (
                  <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-950/30 p-3.5 text-xs font-semibold leading-relaxed text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <span>
                      <strong>Visitation Note:</strong> This charge is strictly the visitation and diagnostic fee. General repairs and materials are evaluated and quoted on-site.
                    </span>
                  </div>
                )}

                {isActiveDetailDishClosed && (
                   <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#7a0030] bg-[#7a0030]/25 p-3.5 text-xs font-bold text-white">
                     <Clock className="w-4 h-4 shrink-0" />
                     <span>This vendor is currently unavailable or closed.</span>
                   </div>
                )}

            {!isService && ((dish.sizes && dish.sizes.length > 0) || (dish.flavors && dish.flavors.length > 0) || (dish.addOns && dish.addOns.length > 0)) && (
              <div className="mt-4 space-y-5 border-t border-white/10 pt-4">
                {/* Size Selection */}
                {dish.sizes && dish.sizes.length > 0 && (
                  <div>
                    <h4 className="mb-2.5 flex items-center justify-between text-sm font-bold text-white">
                      Select Size
                      {sizeError && <span className="text-xs font-bold text-[#ff0f6b]">Please select a size first</span>}
                    </h4>
                    {/* Teeno size (Small/Medium/Large) ek hi row me — pehle mobile par
                        grid-cols-2 tha, Large dusri row me neeche kat jata tha aur
                        scroll kiye baghair dabta nahi tha. */}
                    <div
                      className={`grid gap-2 sm:gap-3 ${sizeError ? "rounded-2xl border border-[#ff0f6b] bg-[#7a0030]/20 p-2" : ""}`}
                      style={{ gridTemplateColumns: `repeat(${Math.min(dish.sizes.length, 3)}, minmax(0, 1fr))` }}
                    >
                      {dish.sizes.map((sizeObj, idx) => (
                        <button
                          key={`${sizeObj.name}-${idx}`}
                          type="button"
                          onClick={() => {
                            setSelectedSizeObj(sizeObj);
                            setSizeError(false);
                          }}
                          aria-pressed={selectedSizeObj?.name === sizeObj.name}
                          className={`min-h-[60px] min-w-0 cursor-pointer rounded-xl border-2 px-1.5 py-2.5 transition-all duration-300 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#ff0f6b] ${
                            selectedSizeObj?.name === sizeObj.name
                              ? "border-[#ff0f6b] bg-[#7a0030]/40 text-white"
                              : "border-white/10 bg-[#0d0d12] text-white/75 hover:border-[#7a0030]"
                          }`}
                        >
                          {sizeObj.imageUrl && (
                            <LazyImage src={sizeObj.imageUrl} alt={sizeObj.name} className="w-12 h-12 rounded-full overflow-hidden mb-2" referrerPolicy="no-referrer" />
                          )}
                          <div className="text-[13px] sm:text-sm font-black leading-tight text-center break-words max-w-full">{sizeObj.name}</div>
                          <div className="text-xs sm:text-sm font-extrabold mt-1 tabular-nums whitespace-nowrap">Rs. {sizeObj.price}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Flavor Selection */}
                {dish.flavors && dish.flavors.length > 0 && (
                  <div className="mt-6 border-t border-white/10 pt-5">
                    <div className="flex justify-between items-start mb-1">
                      <h4 className="text-lg font-black text-white">Choose Your {dish.name} Flavor</h4>
                      {selectedFlavorObj ? (
                        <span className="bg-emerald-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-widest mt-1">Completed</span>
                      ) : (
                        <span className="mt-1 rounded-full bg-[#ff0f6b] px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-white">Required</span>
                      )}
                    </div>
                    <p className="mb-4 text-sm text-white/55">Select one</p>
                    <div className={`flex flex-col ${flavorError ? "p-1 border border-red-500 rounded-2xl bg-red-50/50 dark:bg-red-950/30" : ""}`}>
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
                            className={`flex w-full cursor-pointer items-center justify-between py-4 text-left transition-all duration-300 ${idx !== dish.flavors!.length - 1 ? "border-b border-white/10" : ""} ${isSelected ? "bg-[#7a0030]/20" : ""}`}
                          >
                            <div className="flex flex-col px-2">
                              <span className="text-base font-black text-white">{flavorObj.name}</span>
                              {flavorObj.isPopular && (
                                <span className="text-[#f04f23] text-xs font-bold flex items-center gap-1 mt-0.5">
                                  🔥 Popular
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-4 px-2">
                              <div className="flex flex-col items-end">
                                {flavorObj.price === 0 ? (
                                  <span className="text-sm font-bold text-white/55">Free</span>
                                ) : (
                                  <span className="text-sm font-bold text-[#ff0f6b]">+ Rs. {fmtRs(flavorObj.price)}</span>
                                )}
                                {flavorObj.originalPrice && flavorObj.originalPrice > 0 && (
                                  <span className="text-zinc-400 dark:text-zinc-500 text-xs line-through mt-0.5">Rs. {fmtRs(flavorObj.originalPrice)}</span>
                                )}
                              </div>
                              <div className={`flex h-5 w-5 items-center justify-center rounded-full border-[1.5px] ${isSelected ? "border-[#ff0f6b] bg-[#17171f]" : "border-white/35"}`}>
                                {isSelected && <div className="h-2.5 w-2.5 rounded-full bg-[#ff0f6b]" />}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {flavorError && <span className="text-xs font-bold text-red-500 block mt-2 text-right px-2">Please select a flavor first</span>}
                  </div>
                )}

                {/* Add-ons Selection */}
                {dish.addOns && dish.addOns.length > 0 && (
                  <div className="mt-6 border-t border-white/10 pt-5">
                    <div className="flex justify-between items-start mb-1">
                      <h4 className="text-lg font-black text-white">Frequently bought together</h4>
                      <span className="mt-1 rounded-full bg-[#0d0d12] px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-white/65">Optional</span>
                    </div>
                    <p className="mb-4 text-sm text-white/55">Other customers also ordered these</p>
                    <div className="flex flex-col">
                      {dish.addOns.map((addOn, idx) => {
                        const addOnCount = selectedAddOns.filter(a => a.name === addOn.name).length;
                        return (
                          <div key={`${addOn.name}-${idx}`} className={`flex items-center justify-between py-4 transition-all duration-300 ${idx !== dish.addOns!.length - 1 ? "border-b border-white/10" : ""}`}>
                            <div className="flex items-center gap-3 px-2">
                              {addOn.imageUrl ? (
                                <LazyImage src={addOn.imageUrl} alt={addOn.name} className="w-14 h-14 rounded-xl overflow-hidden" referrerPolicy="no-referrer" />
                              ) : (
                                <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#0d0d12]">
                                  <ImageIcon className="h-5 w-5 text-white/35" aria-hidden="true" />
                                </div>
                              )}
                              <span className="text-base font-black text-white">{addOn.name}</span>
                            </div>
                            <div className="flex items-center gap-4 px-2">
                              <div className="flex flex-col items-end">
                                <span className="text-sm font-bold text-[#ff0f6b]">+ Rs. {fmtRs(addOn.price)}</span>
                                {addOn.originalPrice && addOn.originalPrice > 0 && (
                                  <span className="text-zinc-400 dark:text-zinc-500 text-xs line-through mt-0.5">Rs. {fmtRs(addOn.originalPrice)}</span>
                                )}
                              </div>
                              {/* Stepper buttons are 44px tall, so the pill must
                                  be 44px too — it was h-8, clipping the buttons. */}
                              <div className="flex h-11 items-center rounded-full bg-[#0d0d12]">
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
                                  className="flex h-11 w-11 items-center justify-center rounded-l-full text-white/65 transition-transform duration-180 hover:text-white active:scale-[0.97] active:bg-[#7a0030]"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="w-6 text-center text-sm font-bold text-white transition-all duration-200">{addOnCount}</span>
                                <button
                                  type="button"
                                  aria-label={`Add one ${addOn.name}`}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setSelectedAddOns([...selectedAddOns, addOn]);
                                  }}
                                  className="flex h-11 w-11 items-center justify-center rounded-r-full text-[#ff0f6b] transition-transform duration-180 active:scale-[0.97] active:bg-[#7a0030]"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Special Instructions: available for EVERY food dish, not
                only ones with sizes/flavors/add-ons — it was previously
                trapped inside that conditional above. */}
            {!isService && (
              <div className="mt-6 space-y-5 border-t border-white/10 pt-5">
                {/* Special Instructions */}
                <div>
                  <h4 className="mb-3 text-sm font-bold text-white">Special Instructions</h4>
                  <textarea
                    value={specialInstructions}
                    onChange={(e) => setSpecialInstructions(e.target.value)}
                    placeholder="e.g. No mayo, extra spicy..."
                    aria-label="Special instructions for this dish"
                    className="h-20 w-full resize-none rounded-xl border border-white/10 bg-[#0d0d12] p-3 text-base text-white outline-none transition-all duration-300 placeholder:text-white/35 focus:border-[#ff0f6b] sm:text-sm"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Footer Action */}
          <div className="sticky bottom-0 z-10 flex shrink-0 items-center justify-between gap-3 border-t border-white/10 bg-[#17171f] p-4 shadow-[0_-4px_20px_rgba(0,0,0,0.3)] sm:p-5">
            <div className="flex shrink-0 items-center gap-2 rounded-full border border-white/10 bg-[#0d0d12] p-1 shadow-sm">
              <button
                type="button"
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                aria-label="Decrease quantity"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-[#17171f] text-white/70 shadow-sm transition-all duration-180 hover:text-[#ff0f6b] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#ff0f6b]"
              >
                <Minus className="w-5 h-5" />
              </button>
              <span className="min-w-6 text-center text-base font-black text-white transition-all duration-200">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity(quantity + 1)}
                aria-label="Increase quantity"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-[#17171f] text-white/70 shadow-sm transition-all duration-180 hover:text-[#ff0f6b] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#ff0f6b]"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>
            
            <button
              onClick={handleAdd}
              disabled={dish.isAvailable === false || isActiveDetailDishClosed}
              className={`flex min-h-[52px] flex-1 items-center justify-between rounded-full px-4 py-4 text-sm font-black capitalize tracking-wide shadow-lg transition-all duration-180 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff0f6b] sm:px-6 ${
                (dish.isAvailable === false || isActiveDetailDishClosed) 
                  ? 'cursor-not-allowed opacity-60 bg-white/10 text-white/40 shadow-none'
                  : ((dish.sizes && dish.sizes.length > 0 && !selectedSizeObj) || (dish.flavors && dish.flavors.length > 0 && !selectedFlavorObj))
                    ? 'bg-white/10 text-white/45 shadow-none'
                    : "bg-[#ffd400] text-[#17171f] shadow-[#ffd400]/20 hover:bg-[#ffe04a]"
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
