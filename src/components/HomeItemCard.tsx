import React from "react";
import { Heart, Star } from "lucide-react";
import type { RestaurantItemCardProps } from "./RestaurantItemCard";

/* Bahar (home) card - pehle wali design: 2 column, upar pic,
   restaurant naam, item, pink price, price ke side pink Add to Cart.
   Plus nahi. Restaurant andar design alag rehti hai. */
export default function HomeItemCard({
  dish, quantityInCart, isFavorite, isRestaurantClosed = false,
  onSelectDetail, onAddToCart, onToggleFavorite,
}: RestaurantItemCardProps) {
  const hasVariants = Boolean((dish.sizes && dish.sizes.length > 0) || (dish.flavors && dish.flavors.length > 0) || (dish.addOns && dish.addOns.length > 0));
  const startingPrice = dish.sizes && dish.sizes.length > 0 ? Math.min(...dish.sizes.map((s) => s.price)) : dish.discountPrice ?? dish.price;
  const originalPrice = dish.sizes && dish.sizes.length > 0 ? Math.min(...dish.sizes.map((s) => s.price)) : dish.price;
  const discountPercent = originalPrice > startingPrice ? Math.round(((originalPrice - startingPrice) / originalPrice) * 100) : 0;
  const unavailable = dish.isAvailable === false || isRestaurantClosed;
  return (
    <article className="group flex h-full w-full min-w-0 flex-col overflow-hidden rounded-[20px] border border-white/10 bg-[#171717] text-left shadow-[0_14px_34px_rgba(0,0,0,0.35)] transition hover:border-[#e21b70]/50">
      <div className="relative">
        <button type="button" onClick={() => onSelectDetail(dish)} className="block aspect-[4/3] w-full overflow-hidden bg-[#222]" aria-label={`View ${dish.name}`}>
          <img src={dish.imageUrl || "/images/dishes/pizza.jpg"} alt={dish.name} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
        </button>
        {discountPercent > 0 && <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-[#e21b70] px-2 py-0.5 text-[10px] font-black text-white shadow-lg">-{discountPercent}%</span>}
        <button type="button" onClick={() => onToggleFavorite(dish.id)} aria-label={`Save ${dish.name} to favorites`} className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-[#e21b70] text-white shadow-[0_8px_20px_rgba(226,27,112,0.45)] transition hover:bg-[#ff0066]">
          <Heart className={`h-4 w-4 ${isFavorite ? "fill-white" : ""}`} />
        </button>
        {quantityInCart > 0 && <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-[#e21b70] px-2 py-0.5 text-[10px] font-black text-white shadow-lg">{quantityInCart} in cart</span>}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-2.5 min-[400px]:p-3">
        <p className="truncate text-[11px] font-black uppercase tracking-wide text-[#ff4d94]">{dish.restaurantName || "Dadu Food"}</p>
        <button type="button" onClick={() => onSelectDetail(dish)} className="text-left">
          <h3 className="line-clamp-2 min-h-[2.5em] text-sm font-black leading-snug text-white">{dish.name}</h3>
        </button>
        <div className="flex items-center gap-1 text-[11px] font-bold text-white/60">
          <Star className="h-3.5 w-3.5 fill-[#ffb800] text-[#ffb800]" />
          <span className="text-white/85">{(dish.rating ?? 0).toFixed(1)}</span><span>({dish.reviewCount ?? 0})</span>
        </div>
        <div className="mt-auto flex items-center justify-between gap-1.5 pt-2">
          <div className="shrink-0">
            <p className="whitespace-nowrap text-[13px] min-[400px]:text-[15px] font-black leading-none text-[#ff4d94]">Rs. {startingPrice.toLocaleString("en-PK")}</p>
            {discountPercent > 0 && <p className="mt-1 whitespace-nowrap text-[11px] font-bold leading-none text-white/40 line-through">Rs. {originalPrice.toLocaleString("en-PK")}</p>}
          </div>
          <button type="button" disabled={unavailable} onClick={() => (hasVariants ? onSelectDetail(dish) : onAddToCart(dish))} aria-label={`Add ${dish.name} to cart`} className="shrink-0 whitespace-nowrap rounded-full bg-gradient-to-r from-[#e21b70] to-[#ff0066] px-2 py-2 text-[10px] min-[400px]:px-3 min-[400px]:text-[11px] font-black leading-none text-white shadow-[0_10px_24px_rgba(226,27,112,0.45)] transition hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:from-zinc-700 disabled:to-zinc-700 disabled:shadow-none">
            {unavailable ? "Closed" : "Add to Cart"}
          </button>
        </div>
      </div>
    </article>
  );
}
