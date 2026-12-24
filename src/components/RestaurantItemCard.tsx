import { Heart, Image as ImageIcon, Plus, Star } from "lucide-react";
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
}

function priceLabel(price: number): string {
  return Number.isInteger(price) ? String(price) : price.toFixed(2);
}

export default function RestaurantItemCard({
  dish,
  isRestaurantClosed,
  openingTime,
  isFavorite,
  quantityInCart,
  onToggleFavorite,
  onSelectDetail,
  onAddToCart,
}: RestaurantItemCardProps) {
  const sizes = dish.sizes || [];
  const hasCustomization =
    sizes.length > 0 ||
    (dish.flavors?.length || 0) > 0 ||
    (dish.addOns?.length || 0) > 0;
  const unavailable = dish.isAvailable === false || isRestaurantClosed;
  const basePrice =
    dish.discountPrice && dish.discountPrice < dish.price ? dish.discountPrice : dish.price;
  const minSizePrice = sizes.length > 0
    ? Math.min(...sizes.map((size) => size.price))
    : undefined;
  const displayedPrice = minSizePrice ?? basePrice;
  const rating = Number(dish.rating);
  const reviewCount = Number(dish.reviewCount);
  const hasRating = Number.isFinite(rating) && rating > 0;
  const hasReviewCount = Number.isFinite(reviewCount) && reviewCount > 0;

  const openDetails = () => {
    if (!unavailable) onSelectDetail(dish);
  };

  return (
    <article
      className={`relative grid min-h-[148px] grid-cols-[minmax(0,1fr)_126px] gap-3 overflow-hidden rounded-2xl border border-[#7a0030]/80 bg-[#200a16]/90 p-3 backdrop-blur text-white shadow-[0_8px_24px_rgba(0,0,0,0.28)] transition hover:border-[#ff0f6b]/70 sm:min-h-[176px] sm:grid-cols-[minmax(0,1fr)_152px] sm:gap-4 sm:p-4 ${
        unavailable ? "opacity-80" : ""
      }`}
    >
      {unavailable && (
        <span className="absolute left-3 top-3 z-10 rounded-full border border-white/15 bg-[#0d0d12]/90 px-2.5 py-1 text-[10px] font-black text-white">
          {dish.isAvailable === false ? "Sold out" : `Closed · ${openingTime || "soon"}`}
        </span>
      )}

      <div className="flex min-w-0 flex-col justify-between gap-2">
        <div className="flex min-w-0 flex-col">
          <div className="flex items-start gap-2">
            <button
              type="button"
              onClick={openDetails}
              disabled={unavailable}
              className="min-h-11 min-w-0 flex-1 text-left disabled:cursor-not-allowed"
              aria-label={`View ${dish.name} details`}
            >
              <span className="hidden">
                {dish.restaurantName || "Dadu Food"}
              </span>
              <span className="mt-1 line-clamp-2 block text-[15px] font-black leading-snug text-white sm:text-lg">
                {dish.name}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onToggleFavorite(dish.id)}
              className="absolute right-5 top-5 z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-[#7a0030]/50 hover:text-[#ff0f6b] focus-visible:outline-2 focus-visible:outline-[#ff0f6b]"
              aria-label={isFavorite ? `Remove ${dish.name} from favorites` : `Add ${dish.name} to favorites`}
              aria-pressed={isFavorite}
            >
              <Heart className={`h-5 w-5 ${isFavorite ? "fill-[#ff0f6b] text-[#ff0f6b]" : ""}`} />
            </button>
          </div>

          {(hasRating || hasReviewCount) && (
            <div className="mt-1 flex min-h-5 items-center gap-1.5 text-xs">
              {hasRating && (
                <span className="inline-flex items-center gap-1 font-bold text-white">
                  <Star className="h-3.5 w-3.5 fill-[#ffd400] text-[#ffd400]" aria-hidden="true" />
                  {rating.toFixed(1)}
                </span>
              )}
              {hasReviewCount && (
                <span className="text-[11px] font-medium text-white/55">
                  {reviewCount.toLocaleString()} {reviewCount === 1 ? "review" : "reviews"}
                </span>
              )}
            </div>
          )}

          {sizes.length > 0 && (
            <div className="order-5 mt-2">
              <p className="mb-1 text-[10px] font-black uppercase tracking-wide text-white/50">Available sizes</p>
              <div className="grid grid-cols-3 gap-1.5 pb-0.5">
                {sizes.map((size) => (
                  <span
                    key={size.name}
                    className="min-w-0 rounded-xl border border-[#ff2e7d]/50 bg-[#0d0d12]/70 px-1 py-1.5 text-center text-[10px] font-bold leading-tight text-white/95"
                  >
                    <span className="block truncate">{size.name}</span><span className="block text-[#ffb3cd]">Rs {priceLabel(size.price)}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {dish.description && (
            <p className="order-4 mt-1.5 line-clamp-2 text-[12px] leading-snug text-white/70">
              {dish.description}
            </p>
          )}
        </div>

        <div className="mt-auto flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-white/45">
              {sizes.length > 0 ? "Starting at" : "Price"}
            </p>
            <p className="text-lg font-black tabular-nums text-white sm:text-xl">
              Rs {priceLabel(displayedPrice)}
              {!sizes.length && dish.discountPrice && dish.discountPrice < dish.price && (
                <span className="ml-1.5 text-xs font-semibold text-white/40 line-through">
                  Rs {priceLabel(dish.price)}
                </span>
              )}
            </p>
          </div>
          {quantityInCart > 0 && (
            <span className="rounded-full bg-[#7a0030]/70 px-2.5 py-1 text-[10px] font-black text-white">
              In cart · {quantityInCart}
            </span>
          )}
          <button
            type="button"
            disabled={unavailable}
            onClick={() => {
              if (unavailable) return;
              if (hasCustomization) onSelectDetail(dish);
              else onAddToCart(dish, 1);
            }}
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#ff0f6b] to-[#ff6a00] px-3 py-2.5 text-xs font-black text-white shadow-[0_5px_15px_rgba(255,15,107,0.24)] transition hover:bg-[#e6005f] active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/40 disabled:shadow-none sm:w-auto sm:min-w-[136px]"
            aria-label={`${hasCustomization ? "Customize" : "Add"} ${dish.name} to cart`}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add to Cart
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={openDetails}
        disabled={unavailable}
        aria-label={`View ${dish.name} details`}
        className="group relative min-h-[140px] self-stretch overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d12] disabled:cursor-not-allowed sm:min-h-[152px]"
      >
        {dish.imageUrl ? (
          <LazyImage
            src={dish.imageUrl}
            alt={dish.name}
            className="h-full w-full"
            imgClassName="object-cover transition-transform duration-300 group-hover:scale-105"
            dimmed={unavailable}
            referrerPolicy="no-referrer"
          />
        ) : (
          <span className="flex h-full min-h-[118px] flex-col items-center justify-center gap-2 px-2 text-center text-white/35 sm:min-h-[152px]">
            <ImageIcon className="h-8 w-8" aria-hidden="true" />
            <span className="text-[10px] font-bold">Photo unavailable</span>
          </span>
        )}
        <span className="hidden">
          View details
        </span>
      </button>
    </article>
  );
}
