import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { springSnappy } from "../utils/motion";
import { Dish } from "../types";
import { LazyImage } from "./LazyImage";
import { Clock, BadgeAlert, Plus, Minus, Heart } from "lucide-react";

interface DashboardMenuItemCardProps {
  dish: Dish;
  idx: number;
  isRestaurantClosed: boolean;
  openingTime?: string;
  isFavorite: boolean;
  quantityInCart: number;
  onToggleFavorite: (id: string) => void;
  onSelectDetail: (dish: Dish) => void;
  onAddToCart: (dish: Dish) => void;
  onUpdateCartQuantity: (dishId: string, qty: number) => void;
}

export const DashboardMenuItemCard = React.memo(function DashboardMenuItemCard({
  dish,
  isRestaurantClosed,
  openingTime,
  isFavorite,
  quantityInCart,
  onToggleFavorite,
  onSelectDetail,
  onAddToCart,
  onUpdateCartQuantity,
}: DashboardMenuItemCardProps) {
  const dishRestaurantName = dish.restaurantName || "Dadu Fast Food & Kitchen";
  const reduceMotion = useReducedMotion();
  const hasDiscount = dish.discountPrice && dish.discountPrice < dish.price;
  const discountPct = hasDiscount
    ? Math.round(((dish.price - dish.discountPrice!) / dish.price) * 100)
    : 0;
  const hasCustomization =
    (dish.sizes && dish.sizes.length > 0) ||
    (dish.flavors && dish.flavors.length > 0) ||
    (dish.addOns && dish.addOns.length > 0);
  const unavailable = !dish.isAvailable || isRestaurantClosed;

  const handleAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (hasCustomization) {
      onSelectDetail(dish);
    } else {
      onAddToCart(dish);
    }
  };

  const openDetail = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (unavailable) return;
    onSelectDetail(dish);
  };

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={reduceMotion ? undefined : { y: -4 }}
      whileTap={reduceMotion ? undefined : { scale: 0.985 }}
      transition={springSnappy}
      className={`bg-white dark:bg-[#14141A] rounded-3xl overflow-hidden shadow-[0_2px_10px_rgba(20,20,26,0.06)] hover:shadow-[0_16px_36px_rgba(31,27,22,0.14)] dark:hover:shadow-[0_16px_36px_rgba(0,0,0,0.5)] transition-[box-shadow,border-color] duration-200 flex flex-col group relative text-[#14141A] dark:text-[#F5F5F8] border border-[#EDEDF2] dark:border-[#2A2A35] hover:border-[#D70F64]/30 will-change-transform ${
        isRestaurantClosed ? "opacity-80" : ""
      }`}
    >
      {!dish.isAvailable && !isRestaurantClosed && (
        <div className="absolute inset-0 bg-white/92 dark:bg-[#0B0B0F]/92 z-20 flex flex-col items-center justify-center text-center p-3">
          <BadgeAlert className="w-6 h-6 text-[#717185] mb-1" />
          <span className="font-bold text-xs uppercase tracking-wider text-[#E21B70]">
            Sold Out
          </span>
        </div>
      )}

      {isRestaurantClosed && (
        <div className="absolute inset-0 bg-white/80 dark:bg-[#0B0B0F]/80 z-20 flex flex-col items-center justify-center text-center p-3 cursor-not-allowed">
          <Clock className="w-6 h-6 text-[#DC2626] mb-1" />
          <span className="font-bold text-xs uppercase tracking-wider text-[#DC2626]">
            Closed
          </span>
          <span className="text-[11px] font-semibold text-[#14141A] dark:text-[#F5F5F8] mt-1 bg-white dark:bg-[#14141A] px-2.5 py-0.5 rounded-lg border border-[#E6E6EE] dark:border-[#272733]">
            Opens {openingTime || "soon"}
          </span>
        </div>
      )}

      {/* Photo */}
      <div
        className="relative aspect-[4/3] bg-[#F2F2F6] dark:bg-[#1D1D26] overflow-hidden shrink-0 cursor-pointer"
        onClick={openDetail}
      >
        <LazyImage
          referrerPolicy="no-referrer"
          src={dish.imageUrl || "/images/dishes/biryani.jpg"}
          alt={`${dish.name} from ${dishRestaurantName}`}
          className="w-full h-full"
          imgClassName="object-cover group-hover:scale-[1.06] transition-transform duration-300 ease-out will-change-transform"
        />
        <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/45 to-transparent pointer-events-none" />
        <span className="absolute left-2.5 bottom-2.5 max-w-[75%] truncate rounded-full bg-white/92 backdrop-blur px-2.5 py-1 text-[10px] font-extrabold text-[#14141A] shadow-sm">
          {dishRestaurantName}
        </span>
        <button
          type="button"
          aria-label="Favorite"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(dish.id);
          }}
          className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/92 backdrop-blur shadow-sm flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
        >
          <Heart
            className={`w-4 h-4 ${isFavorite ? "fill-[#D70F64] text-[#D70F64]" : "text-[#5A5A6B]"}`}
          />
        </button>
        {hasDiscount && (
          <span className="absolute top-2.5 left-2.5 rounded-full bg-[#D70F64] px-2 py-1 text-[10px] font-black text-white shadow-sm">
            {discountPct}% OFF
          </span>
        )}
      </div>

      {/* Details */}
      <div className="p-3 sm:p-3.5 flex-1 flex flex-col cursor-pointer" onClick={openDetail}>
        <h4
          title={dish.name}
          className="font-extrabold text-[#14141A] dark:text-[#F5F5F8] text-[13px] sm:text-sm leading-snug line-clamp-2 min-h-[34px] sm:min-h-[38px]"
        >
          {dish.name}
        </h4>
        {dish.sizes && dish.sizes.length > 1 ? (
          <p className="text-[11px] font-bold text-[#5A5A6B] dark:text-[#A1A1B2] leading-snug line-clamp-2 mt-0.5">
            {dish.sizes.map((sz) => `${sz.name} Rs. ${sz.price}`).join(" · ")}
          </p>
        ) : dish.description ? (
          <p className="text-[11px] text-[#8A8A99] dark:text-[#8E8EA3] leading-snug line-clamp-1 mt-0.5">
            {dish.description}
          </p>
        ) : null}

        <div className="mt-auto pt-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="font-black text-[15px] sm:text-base text-[#14141A] dark:text-white tabular-nums">
                Rs. {hasDiscount ? dish.discountPrice : dish.price}
              </span>
              {hasDiscount && (
                <span className="text-[11px] line-through text-[#9a9aad] dark:text-[#717185] tabular-nums">
                  Rs. {dish.price}
                </span>
              )}
            </div>
            {dish.sizes && dish.sizes.length > 1 && (
              <span className="text-[10px] font-semibold text-[#8A8A99]">se shuru</span>
            )}
          </div>

          {dish.isAvailable && quantityInCart > 0 && !hasCustomization ? (
            <motion.div
              initial={reduceMotion ? false : { scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={springSnappy}
              className="flex items-center bg-[#D70F64] rounded-full shadow-md shadow-pink-600/25 p-0.5 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <motion.button
                type="button"
                whileTap={reduceMotion ? undefined : { scale: 0.88 }}
                onClick={() => onUpdateCartQuantity(dish.id, quantityInCart - 1)}
                aria-label="Decrease quantity"
                className="w-7 h-7 rounded-full flex items-center justify-center text-white cursor-pointer"
              >
                <Minus className="w-4 h-4" strokeWidth={2.5} />
              </motion.button>
              <motion.span
                key={quantityInCart}
                initial={reduceMotion ? false : { scale: 1.35 }}
                animate={{ scale: 1 }}
                transition={springSnappy}
                className="text-sm font-black text-white min-w-[18px] text-center tabular-nums"
              >
                {quantityInCart}
              </motion.span>
              <motion.button
                type="button"
                whileTap={reduceMotion ? undefined : { scale: 0.88 }}
                onClick={() => onUpdateCartQuantity(dish.id, quantityInCart + 1)}
                aria-label="Increase quantity"
                className="w-7 h-7 rounded-full flex items-center justify-center text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" strokeWidth={2.5} />
              </motion.button>
            </motion.div>
          ) : (
            <motion.button
              type="button"
              whileTap={reduceMotion ? undefined : { scale: 0.92 }}
              onClick={handleAdd}
              disabled={unavailable}
              aria-label={`Add ${dish.name} to cart`}
              className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-full text-xs font-black shrink-0 transition-all ${
                unavailable
                  ? "bg-slate-100 dark:bg-[#1D1D26] text-slate-400 cursor-not-allowed"
                  : "bg-[#D70F64] hover:bg-[#b80c55] text-white shadow-md shadow-pink-600/25 cursor-pointer"
              }`}
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={3} />
              {quantityInCart > 0 ? `Add (${quantityInCart})` : "Add"}
            </motion.button>
          )}
        </div>
      </div>
    </motion.div>
  );
});
