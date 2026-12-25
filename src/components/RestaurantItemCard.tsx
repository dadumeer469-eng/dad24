import React, { useState } from "react";
import { Heart, Image as ImageIcon, Minus, Plus, Star } from "lucide-react";
import type { Dish } from "../types";
import { LazyImage } from "./LazyImage";

export interface RestaurantItemCardProps {
  key?: string;
  dish: Dish;
  isRestaurantClosed: boolean;
  openingTime?: string;
  isFavorite: boolean;
  quantityInCart: number;
  onToggleFavorite: (id: string) => void;
  onSelectDetail: (dish: Dish) => void;
  onAddToCart: (dish: Dish, quantity?: number, options?: { size?: string }) => boolean | void;
  onUpdateQuantity?: (dishId: string, qty: number) => void;
}

function triggerHaptic(ms = 10) {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(ms);
    }
  } catch {
    // ignore on unsupported devices
  }
}

function formatPrice(price: number): string {
  const rounded = Number.isInteger(price) ? price : Number(price.toFixed(2));
  return rounded.toLocaleString("en-PK");
}

function RestaurantItemCard({
  dish,
  isRestaurantClosed,
  openingTime,
  isFavorite,
  quantityInCart,
  onToggleFavorite,
  onSelectDetail,
  onAddToCart,
  onUpdateQuantity,
}: RestaurantItemCardProps) {
  const [justAdded, setJustAdded] = useState(false);
  const sizes = dish.sizes || [];
  const hasCustomization =
    sizes.length > 0 || (dish.flavors?.length || 0) > 0 || (dish.addOns?.length || 0) > 0;
  const unavailable = dish.isAvailable === false || isRestaurantClosed;
  const hasDiscount = Boolean(dish.discountPrice && dish.discountPrice < dish.price);
  const basePrice = hasDiscount ? dish.discountPrice! : dish.price;
  const minSizePrice = sizes.length > 0 ? Math.min(...sizes.map((s) => s.price)) : undefined;
  const displayedPrice = minSizePrice ?? basePrice;
  const discountPct =
    !sizes.length && hasDiscount
      ? Math.round(((dish.price - dish.discountPrice!) / dish.price) * 100)
      : 0;
  const rating = Number(dish.rating);
  const reviewCount = Number(dish.reviewCount);
  const hasRating = Number.isFinite(rating) && rating > 0;
  const hasReviewCount = Number.isFinite(reviewCount) && reviewCount > 0;
  const isPopular = hasRating && rating >= 4.7 && hasReviewCount && reviewCount >= 5;
  const saveAmount = !sizes.length && hasDiscount ? Math.round(dish.price - dish.discountPrice!) : 0;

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
    if (hasCustomization) {
      onSelectDetail(dish);
      return;
    }
    const res = onAddToCart(dish, 1);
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
      onAddToCart(dish, 1);
    }
  };

  return (
    <article
      role="button"
      tabIndex={unavailable ? -1 : 0}
      onClick={openDetails}
      onKeyDown={handleCardKeyDown}
      aria-label={`${dish.name}, Rs. ${formatPrice(displayedPrice)}${unavailable ? ", currently unavailable" : ", tap for details"}`}
      aria-disabled={unavailable || undefined}
      className={`dish-card-interactive group relative flex h-full min-h-[142px] items-stretch gap-3 overflow-hidden rounded-2xl border border-[#E8E2D6] dark:border-[#272733] bg-[#FDFBF7] dark:bg-[#14141A] p-3 text-left shadow-xs hover:shadow-md hover:border-[#D70F64]/35 dark:hover:border-[#FF4D94]/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D70F64] sm:min-h-[158px] sm:gap-3.5 sm:p-3.5 ${
        unavailable ? "opacity-70 cursor-not-allowed" : "cursor-pointer"
      }`}
    >
      {/* Left Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Title + Favorite */}
        <div className="flex items-start gap-2">
          <h3 className="line-clamp-2 flex-1 text-[15px] font-extrabold leading-[1.28] tracking-[-0.01em] text-[#1F1B16] dark:text-[#F5F5F8] group-hover:text-[#D70F64] dark:group-hover:text-[#FF4D94] transition-colors duration-150 sm:text-[16px]">
            {dish.name}
          </h3>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerHaptic(8);
              onToggleFavorite(dish.id);
            }}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform duration-150 hover:scale-105 active:scale-90 cursor-pointer ${
              isFavorite
                ? "bg-[#D70F64] text-white shadow-sm"
                : "bg-[#FFF0F5] dark:bg-[#2A101B] text-[#D70F64] dark:text-[#FF4D94]"
            }`}
            aria-label={isFavorite ? `Remove ${dish.name} from favorites` : `Add ${dish.name} to favorites`}
            aria-pressed={isFavorite}
          >
            <Heart className={`h-4 w-4 transition-transform duration-150 ${isFavorite ? "fill-current scale-110" : ""}`} />
          </button>
        </div>

        {/* Metadata line — clean dot separators, zero extra pill clutter */}
        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-none">
          <span className="inline-flex items-center gap-1 font-bold text-[#1F1B16] dark:text-[#F5F5F8]">
            <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
            <span className="tabular-nums">{hasRating ? rating.toFixed(1) : "New"}</span>
          </span>
          {hasReviewCount && (
            <span className="font-medium tabular-nums text-[#5E554A] dark:text-[#A1A1B2]">
              · ({reviewCount.toLocaleString()})
            </span>
          )}
          {isPopular && (
            <span className="font-extrabold text-[#D70F64] dark:text-[#FF4D94]">
              · Popular
            </span>
          )}
          {quantityInCart > 0 && (
            <span className="font-extrabold tabular-nums text-[#D70F64] dark:text-[#FF4D94]">
              · {quantityInCart} in cart
            </span>
          )}
        </div>

        {/* Description — capped consistently at 2 lines */}
        {dish.description && (
          <p className="mt-1.5 line-clamp-2 text-[12px] leading-[1.4] text-[#5E554A] dark:text-[#A1A1B2]">
            {dish.description}
          </p>
        )}

        {/* Adaptive compact size chips — never squash awkwardly */}
        {sizes.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1">
            {sizes.slice(0, 3).map((size) => (
              <span
                key={size.name}
                className="inline-flex items-center gap-1 rounded-md border border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26] px-1.5 py-0.5 text-[10px] leading-tight"
              >
                <span className="max-w-[56px] truncate font-semibold text-[#5E554A] dark:text-[#A1A1B2]">
                  {size.name}
                </span>
                <span className="font-extrabold tabular-nums text-[#D70F64] dark:text-[#FF4D94]">
                  {formatPrice(size.price)}
                </span>
              </span>
            ))}
            {sizes.length > 3 && (
              <span className="text-[10px] font-bold text-[#5E554A] dark:text-[#A1A1B2]">
                +{sizes.length - 3} more
              </span>
            )}
          </div>
        )}

        {/* Bottom Price + Add Action Row — locked to bottom for uniform alignment */}
        <div className="mt-auto flex items-end justify-between gap-2 pt-2.5">
          <div className="min-w-0 leading-none">
            {sizes.length > 0 && (
              <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-[#5E554A] dark:text-[#A1A1B2]">
                From
              </span>
            )}
            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
              <p className="whitespace-nowrap font-extrabold tabular-nums text-[#1F1B16] dark:text-[#F5F5F8] text-[16px] sm:text-[17px] tracking-[-0.01em]">
                <span className="mr-0.5 text-[11px] font-bold text-[#D70F64] dark:text-[#FF4D94]">
                  Rs.
                </span>
                {formatPrice(displayedPrice)}
              </p>
              {!sizes.length && hasDiscount && (
                <span className="whitespace-nowrap text-[11px] font-semibold tabular-nums text-[#5E554A]/80 dark:text-[#7A7A90] line-through">
                  Rs. {formatPrice(dish.price)}
                </span>
              )}
            </div>
            {saveAmount > 0 && (
              <span className="mt-0.5 block text-[10px] font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
                Save Rs. {formatPrice(saveAmount)}
              </span>
            )}
          </div>

          {!unavailable && !hasCustomization && quantityInCart > 0 && onUpdateQuantity ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="inline-flex h-9 shrink-0 items-center rounded-full bg-[#D70F64] text-white shadow-sm"
              role="group"
              aria-label={`Quantity for ${dish.name}`}
            >
              <button
                type="button"
                onClick={handleDecrement}
                aria-label={`Decrease quantity of ${dish.name}`}
                className="flex h-9 w-8 items-center justify-center rounded-l-full hover:bg-[#B80C54] active:scale-90 transition-transform duration-150 cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
              </button>
              <span className="min-w-[20px] text-center text-[12px] font-extrabold tabular-nums">
                {quantityInCart}
              </span>
              <button
                type="button"
                onClick={handleIncrement}
                aria-label={`Increase quantity of ${dish.name}`}
                className="flex h-9 w-8 items-center justify-center rounded-r-full hover:bg-[#B80C54] active:scale-90 transition-transform duration-150 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={unavailable}
              onClick={handleQuickAdd}
              className={`inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-full bg-[#D70F64] hover:bg-[#B80C54] px-3.5 text-[12px] font-extrabold text-white shadow-sm transition-transform duration-150 active:scale-90 disabled:cursor-not-allowed disabled:bg-zinc-300 dark:disabled:bg-zinc-700 cursor-pointer sm:h-9 sm:px-4 ${
                justAdded ? "animate-cart-pop" : ""
              }`}
              aria-label={`${hasCustomization ? "Customize" : "Add"} ${dish.name} to cart`}
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
              <span>{hasCustomization ? "Select" : "Add"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Right Square Locked Thumbnail — uniform size on every single dish */}
      <div className="relative h-[112px] w-[112px] shrink-0 self-center overflow-hidden rounded-xl bg-[#EFE9DF] dark:bg-[#1D1D26] sm:h-[126px] sm:w-[126px]">
        {dish.imageUrl ? (
          <LazyImage
            src={dish.imageUrl}
            alt={dish.name}
            className="h-full w-full"
            imgClassName="object-cover transition-transform duration-300 ease-out group-hover:scale-105"
            dimmed={unavailable}
            referrerPolicy="no-referrer"
          />
        ) : (
          <span className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-2 text-center text-[#D70F64] dark:text-[#FF4D94]">
            <ImageIcon className="h-6 w-6 opacity-75" aria-hidden="true" />
            <span className="text-[10px] font-semibold leading-tight">No photo</span>
          </span>
        )}

        {unavailable ? (
          <span className="absolute inset-x-1.5 bottom-1.5 rounded-md bg-black/75 px-1.5 py-0.5 text-center text-[9px] font-extrabold uppercase tracking-wide text-white">
            {dish.isAvailable === false ? "Sold out" : `Opens ${openingTime || "soon"}`}
          </span>
        ) : discountPct > 0 ? (
          <span className="absolute left-1.5 top-1.5 rounded-md bg-[#D70F64] px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-white shadow-sm">
            -{discountPct}%
          </span>
        ) : null}
      </div>
    </article>
  );
}

export default React.memo(RestaurantItemCard);

