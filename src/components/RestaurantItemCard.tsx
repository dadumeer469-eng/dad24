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
    sizes.length > 0 || (dish.flavors?.length || 0) > 0 || (dish.addOns?.length || 0) > 0;
  const unavailable = dish.isAvailable === false || isRestaurantClosed;
  const basePrice =
    dish.discountPrice && dish.discountPrice < dish.price ? dish.discountPrice : dish.price;
  const minSizePrice = sizes.length > 0 ? Math.min(...sizes.map((s) => s.price)) : undefined;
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
      className={`relative grid min-h-[128px] grid-cols-[minmax(0,1fr)_118px] gap-3 overflow-hidden rounded-[20px] border border-pink-100 bg-white p-3 shadow-[0_2px_10px_rgba(226,27,112,0.07)] sm:grid-cols-[minmax(0,1fr)_168px] sm:p-4 ${
        unavailable ? "opacity-80" : ""
      }`}
    >
      {unavailable && (
        <span className="absolute left-3 top-3 z-10 rounded-full border border-pink-200 bg-white/95 px-2.5 py-1 text-[10px] font-black text-[#e21b70]">
          {dish.isAvailable === false ? "Sold out" : `Closed · ${openingTime || "soon"}`}
        </span>
      )}

      <div className="flex min-w-0 flex-col">
        <div className="flex items-start gap-1.5">
          <button
            type="button"
            onClick={openDetails}
            disabled={unavailable}
            className="min-w-0 flex-1 text-left disabled:cursor-not-allowed"
            aria-label={`View ${dish.name} details`}
          >
            <span className="line-clamp-2 block text-[15px] font-black leading-tight text-zinc-900 sm:text-lg">
              {dish.name}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onToggleFavorite(dish.id)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pink-50 text-[#e21b70]"
            aria-label={isFavorite ? `Remove ${dish.name} from favorites` : `Add ${dish.name} to favorites`}
            aria-pressed={isFavorite}
          >
            <Heart className={`h-[18px] w-[18px] ${isFavorite ? "fill-[#e21b70]" : ""}`} />
          </button>
        </div>

        <div className="mt-0.5 flex items-center gap-1.5 text-xs">
          <span className="inline-flex items-center gap-1 font-bold text-zinc-800">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
            {hasRating ? rating.toFixed(1) : "New"}
          </span>
          {hasReviewCount && (
            <span className="text-[11px] font-medium text-zinc-400">
              {reviewCount.toLocaleString()} {reviewCount === 1 ? "review" : "reviews"}
            </span>
          )}
          {quantityInCart > 0 && (
            <span className="rounded-full bg-pink-50 px-2 py-0.5 text-[10px] font-black text-[#e21b70]">
              In cart · {quantityInCart}
            </span>
          )}
        </div>

        {dish.description && (
          <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-zinc-500 sm:text-xs">
            {dish.description}
          </p>
        )}

        {sizes.length > 0 && (
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {sizes.map((size) => (
              <span
                key={size.name}
                className="min-w-0 rounded-lg border border-[#e21b70]/35 bg-pink-50/60 px-1 py-1 text-center"
              >
                <span className="block truncate text-[10px] font-bold text-zinc-600">{size.name}</span>
                <span className="block text-[11px] font-black tabular-nums text-[#e21b70]">
                  Rs {priceLabel(size.price)}
                </span>
              </span>
            ))}
          </div>
        )}

        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <p className="text-[15px] font-black tabular-nums text-zinc-900 sm:text-lg">
            <span className="mr-1 text-[10px] font-bold uppercase tracking-wide text-zinc-400">
              {sizes.length > 0 ? "From" : "Rs"}
            </span>
            {sizes.length > 0 ? `Rs ${priceLabel(displayedPrice)}` : priceLabel(displayedPrice)}
            {!sizes.length && dish.discountPrice && dish.discountPrice < dish.price && (
              <span className="ml-1.5 text-xs font-semibold text-zinc-400 line-through">
                Rs {priceLabel(dish.price)}
              </span>
            )}
          </p>
          <button
            type="button"
            disabled={unavailable}
            onClick={() => {
              if (unavailable) return;
              if (hasCustomization) onSelectDetail(dish);
              else onAddToCart(dish, 1);
            }}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-full bg-[#e21b70] px-3.5 text-xs font-black text-white shadow-sm transition active:scale-95 disabled:cursor-not-allowed disabled:bg-zinc-300 sm:h-10 sm:px-5 sm:text-sm"
            aria-label={`${hasCustomization ? "Customize" : "Add"} ${dish.name} to cart`}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={openDetails}
        disabled={unavailable}
        aria-label={`View ${dish.name} details`}
        className="group relative min-h-[118px] self-stretch overflow-hidden rounded-2xl bg-pink-50 sm:min-h-[148px]"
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
          <span className="flex h-full min-h-[118px] flex-col items-center justify-center gap-2 px-2 text-center text-[#e21b70]">
            <ImageIcon className="h-8 w-8" aria-hidden="true" />
            <span className="text-[10px] font-bold">Photo unavailable</span>
          </span>
        )}
      </button>
    </article>
  );
}
