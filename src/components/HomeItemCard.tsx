import React, { useState } from "react";
import { Heart, Minus, Plus, Star } from "lucide-react";
import type { RestaurantItemCardProps } from "./RestaurantItemCard";
import { LazyImage } from "./LazyImage";

function triggerHaptic(ms = 10) {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(ms);
    }
  } catch {
    // ignore on unsupported devices
  }
}

/* Home feed item card: dual-theme, locked 4:3 image, uniform crisp Rs. price,
   inline qty stepper, and smooth GPU-only tap/click feedback. */
function HomeItemCard({
  dish,
  quantityInCart,
  isFavorite,
  isRestaurantClosed = false,
  onSelectDetail,
  onAddToCart,
  onToggleFavorite,
  onUpdateQuantity,
}: RestaurantItemCardProps) {
  const [justAdded, setJustAdded] = useState(false);
  const hasVariants = Boolean(
    (dish.sizes && dish.sizes.length > 0) ||
      (dish.flavors && dish.flavors.length > 0) ||
      (dish.addOns && dish.addOns.length > 0),
  );
  const startingPrice =
    dish.sizes && dish.sizes.length > 0
      ? Math.min(...dish.sizes.map((s) => s.price))
      : dish.discountPrice && dish.discountPrice < dish.price
        ? dish.discountPrice
        : dish.price;
  const originalPrice =
    dish.sizes && dish.sizes.length > 0
      ? Math.min(...dish.sizes.map((s) => s.price))
      : dish.price;
  const discountPercent =
    !dish.sizes?.length && originalPrice > startingPrice
      ? Math.round(((originalPrice - startingPrice) / originalPrice) * 100)
      : 0;
  const saveAmount =
    !dish.sizes?.length && originalPrice > startingPrice
      ? Math.round(originalPrice - startingPrice)
      : 0;
  const isPopular =
    Number(dish.rating) >= 4.7 && Number(dish.reviewCount) >= 5;
  const unavailable = dish.isAvailable === false || isRestaurantClosed;

  const openDetails = () => {
    if (!unavailable) onSelectDetail(dish);
  };

  const handleCardKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (unavailable) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelectDetail(dish);
    }
  };

  const handleQuickAdd = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (unavailable) return;
    if (hasVariants) {
      onSelectDetail(dish);
      return;
    }
    const res = onAddToCart(dish);
    if (res !== false) {
      triggerHaptic(10);
      setJustAdded(true);
      window.setTimeout(() => setJustAdded(false), 380);
    }
  };

  const handleDecrement = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!onUpdateQuantity) return;
    triggerHaptic(8);
    onUpdateQuantity(dish.id, Math.max(0, quantityInCart - 1));
  };

  const handleIncrement = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (unavailable) return;
    triggerHaptic(10);
    if (onUpdateQuantity) {
      onUpdateQuantity(dish.id, quantityInCart + 1);
    } else {
      onAddToCart(dish);
    }
  };

  return (
    <article
      role="button"
      tabIndex={unavailable ? -1 : 0}
      onClick={openDetails}
      onKeyDown={handleCardKeyDown}
      aria-label={`${dish.name}, Rs. ${startingPrice.toLocaleString("en-PK")}${unavailable ? ", currently unavailable" : ""}`}
      className={`dish-card-interactive group flex h-full w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-[#E8E2D6] dark:border-[#272733] bg-[#FDFBF7] dark:bg-[#14141A] text-left shadow-xs hover:shadow-md hover:border-[#D70F64]/35 dark:hover:border-[#FF4D94]/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D70F64] ${
        unavailable ? "opacity-70 cursor-not-allowed" : "cursor-pointer"
      }`}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#EFE9DF] dark:bg-[#1D1D26]">
        <LazyImage
          src={dish.imageUrl || "/images/dishes/pizza.jpg"}
          alt={dish.name}
          className="h-full w-full"
          imgClassName="object-cover transition-transform duration-300 ease-out group-hover:scale-105"
          dimmed={unavailable}
        />
        {discountPercent > 0 && (
          <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-[#D70F64] px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-white shadow-sm">
            -{discountPercent}%
          </span>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerHaptic(8);
            onToggleFavorite(dish.id);
          }}
          aria-label={isFavorite ? `Remove ${dish.name} from favorites` : `Save ${dish.name} to favorites`}
          aria-pressed={isFavorite}
          className={`absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full shadow-sm transition-transform duration-150 hover:scale-105 active:scale-90 cursor-pointer ${
            isFavorite
              ? "bg-[#D70F64] text-white"
              : "bg-white/92 dark:bg-[#14141A]/85 text-[#D70F64] dark:text-[#FF4D94]"
          }`}
        >
          <Heart className={`h-4 w-4 ${isFavorite ? "fill-current" : ""}`} />
        </button>
        {quantityInCart > 0 && (
          <span className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-[#D70F64] px-2 py-0.5 text-[10px] font-extrabold tabular-nums text-white shadow-sm">
            {quantityInCart} in cart
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1 p-2.5 min-[400px]:p-3">
        <p className="truncate text-[10px] font-extrabold uppercase tracking-wider text-[#D70F64] dark:text-[#FF4D94]">
          {dish.restaurantName || "Dadu Food"}
        </p>
        <h3 className="line-clamp-2 min-h-[2.5em] text-[14px] font-extrabold leading-[1.28] text-[#1F1B16] dark:text-[#F5F5F8] group-hover:text-[#D70F64] dark:group-hover:text-[#FF4D94] transition-colors duration-150">
          {dish.name}
        </h3>
        <div className="flex items-center gap-1 text-[11px] font-semibold text-[#5E554A] dark:text-[#A1A1B2]">
          <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
          <span className="tabular-nums text-[#1F1B16] dark:text-[#F5F5F8]">
            {(dish.rating ?? 0) > 0 ? Number(dish.rating).toFixed(1) : "New"}
          </span>
          {(dish.reviewCount ?? 0) > 0 && (
            <span className="tabular-nums">({dish.reviewCount})</span>
          )}
          {isPopular && (
            <span className="font-extrabold text-[#D70F64] dark:text-[#FF4D94]">
              · Popular
            </span>
          )}
        </div>

        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <div className="min-w-0 leading-none">
            {dish.sizes && dish.sizes.length > 0 && (
              <span className="mb-0.5 block text-[9px] font-bold uppercase tracking-wider text-[#5E554A] dark:text-[#A1A1B2]">
                From
              </span>
            )}
            <p className="whitespace-nowrap text-[15px] font-extrabold tabular-nums text-[#1F1B16] dark:text-[#F5F5F8]">
              <span className="mr-0.5 text-[11px] font-bold text-[#D70F64] dark:text-[#FF4D94]">
                Rs.
              </span>
              {startingPrice.toLocaleString("en-PK")}
            </p>
            {discountPercent > 0 && (
              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 whitespace-nowrap text-[10px] font-semibold tabular-nums">
                <span className="text-[#5E554A]/80 dark:text-[#7A7A90] line-through">
                  Rs. {originalPrice.toLocaleString("en-PK")}
                </span>
                {saveAmount > 0 && (
                  <span className="font-extrabold text-emerald-700 dark:text-emerald-400">
                    Save Rs. {saveAmount.toLocaleString("en-PK")}
                  </span>
                )}
              </p>
            )}
          </div>

          {!unavailable && !hasVariants && quantityInCart > 0 && onUpdateQuantity ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="inline-flex h-8 shrink-0 items-center rounded-full bg-[#D70F64] text-white shadow-sm"
              role="group"
              aria-label={`Quantity for ${dish.name}`}
            >
              <button
                type="button"
                onClick={handleDecrement}
                aria-label={`Decrease quantity of ${dish.name}`}
                className="flex h-8 w-7 items-center justify-center rounded-l-full hover:bg-[#B80C54] active:scale-90 transition-transform duration-150 cursor-pointer"
              >
                <Minus className="h-3 w-3 stroke-[2.75]" aria-hidden="true" />
              </button>
              <span className="min-w-[18px] text-center text-[11px] font-extrabold tabular-nums">
                {quantityInCart}
              </span>
              <button
                type="button"
                onClick={handleIncrement}
                aria-label={`Increase quantity of ${dish.name}`}
                className="flex h-8 w-7 items-center justify-center rounded-r-full hover:bg-[#B80C54] active:scale-90 transition-transform duration-150 cursor-pointer"
              >
                <Plus className="h-3 w-3 stroke-[2.75]" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={unavailable}
              onClick={handleQuickAdd}
              aria-label={`${hasVariants ? "Select options for" : "Add"} ${dish.name}`}
              className={`inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-full bg-[#D70F64] hover:bg-[#B80C54] px-3 text-[11px] font-extrabold text-white shadow-sm transition-transform duration-150 active:scale-90 disabled:cursor-not-allowed disabled:bg-zinc-300 dark:disabled:bg-zinc-700 cursor-pointer ${
                justAdded ? "animate-cart-pop" : ""
              }`}
            >
              {unavailable ? (
                <span>Closed</span>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
                  <span>{hasVariants ? "Select" : "Add"}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export default React.memo(HomeItemCard);

