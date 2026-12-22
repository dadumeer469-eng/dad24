import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  Search,
  ShieldCheck,
  Clock,
  Heart,
  Plus,
  ShoppingBag,
  AlertTriangle,
  MapPin,
} from "lucide-react";
import { Dish, Order, OrderItem, SystemSettings } from "../types";
import { getDefaultRestaurantImage } from "../data";
import { LazyImage } from "./LazyImage";
import { restaurantHoursText } from "../config/siteConfig";
import { matchesFoodSearch } from "../utils/catalogNormalizer";

interface FoodpandaRestaurantPageProps {
  restaurantName: string;
  dishes: Dish[];
  deliverySettings?: SystemSettings;
  orders?: Order[];
  initialCategory?: string;
  isRestaurantClosed: boolean;
  bgImageUrl?: string;
  onBack: () => void;
  onOpenShop: (shopName: string) => void;
  onAddToCart: (dish: Dish, quantity?: number, options?: { size?: string }) => void;
  cartItems: OrderItem[];
  cartCountTotal: number;
  cartPriceTotal: number;
  onViewCart: () => void;
  toggleFavorite: (dishId: string) => void;
  favoriteDishIds: string[];
  isRiderRangeExceeded?: boolean;
  distanceDisplay?: string | null;
}

const FoodpandaRestaurantPage: React.FC<FoodpandaRestaurantPageProps> = ({
  restaurantName,
  dishes,
  deliverySettings,
  initialCategory,
  isRestaurantClosed,
  bgImageUrl,
  onBack,
  onAddToCart,
  cartItems,
  cartCountTotal,
  cartPriceTotal,
  onViewCart,
  toggleFavorite,
  favoriteDishIds,
  isRiderRangeExceeded = false,
  distanceDisplay,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  // Size option sheet: karahi/handi/pizza jaise items par Add dabane se
  // pehle Half (½ kg) / Full (1 kg) type options price ke saath show hon,
  // customer jo chune wahi price cart me jaye (owner instruction 21 Dec).
  const [sizeDish, setSizeDish] = useState<Dish | null>(null);
  const [selectedSize, setSelectedSize] = useState<string>("");
  const [activeCategory, setActiveCategory] = useState<string>(initialCategory || "All");

  const restaurantDishes = useMemo(() => {
    const normalized = restaurantName.trim().toLowerCase();
    return (dishes || []).filter(
      (d) => (d.restaurantName || "").trim().toLowerCase() === normalized
    );
  }, [dishes, restaurantName]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    restaurantDishes.forEach((d) => {
      if (d.category) set.add(d.category);
    });
    return ["All", ...Array.from(set)];
  }, [restaurantDishes]);

  const filteredDishes = useMemo(() => {
    const q = searchQuery.trim();
    return restaurantDishes.filter((d) => {
      // Search ke waqt category filter rok nahi banta, warna "biryani"
      // likhne par bhi purani category ki wajah se result khali aata tha.
      if (!q && activeCategory !== "All" && d.category !== activeCategory)
        return false;
      if (!q) return true;
      return matchesFoodSearch(d, q);
    });
  }, [restaurantDishes, activeCategory, searchQuery]);

  const restaurantConfig = deliverySettings?.restaurantStatuses?.[restaurantName];
  const heroImage =
    bgImageUrl ||
    restaurantConfig?.bgImageUrl ||
    restaurantConfig?.imageUrl ||
    restaurantDishes[0]?.imageUrl ||
    getDefaultRestaurantImage(restaurantName);

  const deliveryTime =
    "25–35 min";

  const getDishQtyInCart = (dishId: string) =>
    (cartItems || [])
      .filter((i) => i.dishId === dishId || i.baseDishId === dishId)
      .reduce((sum, i) => sum + (i.quantity || 0), 0);

  return (
    <div className="min-h-screen bg-slate-50 pb-28">
      {/* Restaurant Hero Banner */}
      <div className="relative h-52 sm:h-64 w-full overflow-hidden bg-slate-900">
        <LazyImage
          src={heroImage}
          alt={restaurantName}
          className="w-full h-full"
          imgClassName="opacity-85"
          loading="eager"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-black/30" />

        <div className="absolute top-4 left-4 right-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/95 hover:bg-white text-slate-900 font-black text-xs shadow-lg active:scale-95"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full backdrop-blur-md border border-white/25 text-white text-[11px] font-extrabold shadow-md ${
              isRestaurantClosed ? "bg-[#B91C1C]/95" : "bg-[#15803D]/95"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-white" aria-hidden="true" />
            {isRestaurantClosed
              ? "Band hai · shaam 4 baje khulega"
              : "Khula hai"}
          </span>
        </div>

        <div className="absolute bottom-4 left-4 right-4 text-white">
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight drop-shadow">
            {restaurantName}
          </h1>
          {/* Bharose wali line: pehle yahan baghair asal review ke 4.8
              rating dikhti thi, wo hata di — ab asal baat likhi hai. */}
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/25 px-3 py-1.5 text-[11.5px] font-extrabold leading-snug text-white">
            <ShieldCheck className="w-4 h-4 shrink-0 text-pink-200" aria-hidden="true" />
            {deliveryTime} me ghar par · Paisay khana milne par (COD)
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs font-bold text-slate-100">
            <span className="inline-flex items-center rounded-full bg-white/15 backdrop-blur-md border border-white/25 px-2.5 py-0.5 tabular-nums">
              Rs. 300+ par delivery sirf Rs. 70
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5">
              <Clock className="w-3.5 h-3.5 text-pink-300" />
              {restaurantHoursText(restaurantName)}
            </span>
            {distanceDisplay && (
              <span className="inline-flex items-center gap-1 text-pink-200">
                <MapPin className="w-3.5 h-3.5" />
                {distanceDisplay}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Alerts */}
      <div className="max-w-5xl mx-auto px-4 pt-4 space-y-3">
        {(isRestaurantClosed || isRiderRangeExceeded) && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 flex items-center gap-2.5 text-amber-900 text-xs font-bold">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              {isRestaurantClosed
                ? `Band hai — shaam 4:00 baje khulega. Timing: ${restaurantHoursText(restaurantName)} (Pakistan time). Menu dekh sakte hain, order khulne par karein.`
                : "Your pinned location is outside our regular delivery range."}
            </span>
          </div>
        )}

        {/* Search & Category Tabs */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3 shadow-sm space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`${restaurantName} me khana dhoondein — zinger, pizza, roll...`}
              className="w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#D70F64] focus:bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Search saaf karein"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-full text-slate-500 hover:text-[#D70F64] hover:bg-pink-50 cursor-pointer active:scale-95 transition-transform"
              >
                ×
              </button>
            )}
          </div>

          <div className="flex gap-2 overflow-x-auto pb-0.5 no-scrollbar">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                aria-pressed={activeCategory === cat}
                className={`shrink-0 min-h-[40px] px-4 py-2 rounded-full text-xs font-black transition-[color,background-color,transform] duration-180 active:scale-95 cursor-pointer ${
                  activeCategory === cat
                    ? "bg-[#D70F64] text-white shadow-[0_6px_16px_rgba(215,15,100,0.30)]"
                    : "bg-slate-100 text-slate-700 hover:bg-pink-50 hover:text-[#D70F64]"
                }`}
              >
                {cat === "All" ? "Saare" : cat}
              </button>
            ))}
          </div>
        </div>

        {/* Dish Grid */}
        {filteredDishes.length === 0 ? (
          <div className="py-12 px-6 text-center bg-white rounded-3xl border border-slate-200/70">
            <span className="mx-auto mb-3 flex w-14 h-14 items-center justify-center rounded-full bg-zinc-100 border border-zinc-200">
              <Search className="w-6 h-6 text-[#D70F64]" aria-hidden="true" />
            </span>
            <p className="text-base font-black text-slate-900">
              {searchQuery
                ? `"${searchQuery}" yahan nahi mila`
                : "Is category me abhi koi item nahi"}
            </p>
            <p className="text-xs font-medium text-slate-500 mt-1.5 leading-relaxed">
              Zinger, pizza, roll ya broast likh kar dekhein, ya saara menu
              khol lein.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setActiveCategory("All");
              }}
              className="mt-4 min-h-[44px] px-6 rounded-full bg-[#D70F64] hover:bg-[#b80c55] text-white text-xs font-black cursor-pointer active:scale-95 transition-transform"
            >
              Saara menu dekhein
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredDishes.map((dish, idx) => {
              const isFav = favoriteDishIds.includes(dish.id);
              const qty = getDishQtyInCart(dish.id);
              const unavailable = dish.isAvailable === false || isRestaurantClosed;
              const displayPrice =
                dish.discountPrice && dish.discountPrice < dish.price
                  ? dish.discountPrice
                  : dish.price;

              return (
                <div
                  key={`${dish.id}-${idx}`}
                  className="bg-white rounded-2xl border border-slate-200/80 p-3 flex gap-3 shadow-sm hover:border-pink-200 transition-all"
                >
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-black text-slate-900 leading-snug line-clamp-2">
                          {dish.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() => toggleFavorite(dish.id)}
                          aria-label="Toggle favorite"
                          className="shrink-0 p-1 text-slate-400 hover:text-[#D70F64]"
                        >
                          <Heart
                            className={`w-4 h-4 ${
                              isFav ? "fill-[#D70F64] text-[#D70F64]" : ""
                            }`}
                          />
                        </button>
                      </div>
                      {dish.description && (
                        <p className="text-[11px] text-slate-500 line-clamp-2 mt-1">
                          {dish.description}
                        </p>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <div className="flex items-baseline gap-1.5">
                        {dish.sizes && dish.sizes.length > 1 ? (
                          <span className="text-[11.5px] font-black text-[#D70F64] leading-tight tabular-nums">
                            {dish.sizes
                              .map((sz) => `${sz.name} Rs. ${sz.price}`)
                              .join("  ·  ")}
                          </span>
                        ) : (
                          <>
                            <span className="text-base font-black text-[#D70F64] tabular-nums">
                              Rs. {displayPrice}
                            </span>
                            {dish.discountPrice && dish.discountPrice < dish.price && (
                              <span className="text-[11px] font-bold text-slate-400 line-through">
                                Rs. {dish.price}
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={unavailable}
                        onClick={() => {
                          if (dish.sizes && dish.sizes.length > 1) {
                            setSizeDish(dish);
                            setSelectedSize(dish.sizes[0].name);
                          } else {
                            onAddToCart(dish, 1);
                          }
                        }}
                        className={`inline-flex items-center justify-center gap-1 min-h-[40px] px-4 py-2 rounded-full text-xs font-black transition-[color,background-color,transform] duration-180 ${
                          unavailable
                            ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                            : "bg-[#D70F64] hover:bg-[#b80c55] text-white shadow-sm active:scale-95"
                        }`}
                      >
                        <Plus className="w-4 h-4" />
                        {isRestaurantClosed
                          ? "Band hai"
                          : qty > 0
                            ? `Add (${qty})`
                            : "Add"}
                      </button>
                    </div>
                  </div>

                  <div className="w-24 h-24 rounded-xl overflow-hidden shrink-0 border border-slate-100">
                    <LazyImage
                      src={dish.imageUrl}
                      alt={dish.name}
                      className="w-full h-full"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Size option sheet (Half ½ kg / Full 1 kg wagera, price ke saath) */}
      {sizeDish && sizeDish.sizes && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50" onClick={() => setSizeDish(null)}>
          <div
            className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-black text-slate-900">{sizeDish.name}</h3>
            <p className="text-xs text-slate-500 mt-0.5">Size chunein — har size ka price saath likha hai</p>
            <div className="mt-4 space-y-2">
              {sizeDish.sizes.map((sz) => (
                <button
                  key={sz.name}
                  type="button"
                  onClick={() => setSelectedSize(sz.name)}
                  className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl border-2 text-sm font-black transition-all ${
                    selectedSize === sz.name
                      ? "border-[#D70F64] bg-pink-50 text-slate-900"
                      : "border-slate-200 text-slate-700"
                  }`}
                >
                  <span>{sz.name}</span>
                  <span>Rs. {sz.price}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                onAddToCart(sizeDish, 1, { size: selectedSize });
                setSizeDish(null);
              }}
              className="mt-4 w-full py-3.5 rounded-2xl bg-[#D70F64] hover:bg-[#b80c55] text-white font-black text-sm active:scale-[0.98] transition-all"
            >
              Cart me dalo — Rs. {sizeDish.sizes.find((sz) => sz.name === selectedSize)?.price}
            </button>
            <button
              type="button"
              onClick={() => setSizeDish(null)}
              className="mt-2 w-full py-2.5 rounded-2xl text-slate-500 font-bold text-sm"
            >
              Band karo
            </button>
          </div>
        </div>
      )}

      {/* Floating Cart Bar */}
      {cartCountTotal > 0 && (
        <div className="fixed bottom-[84px] lg:bottom-4 left-4 right-4 z-40 max-w-lg mx-auto animate-slide-up">
          <button
            type="button"
            onClick={onViewCart}
            className="w-full min-h-[52px] py-3.5 px-5 rounded-2xl bg-[#D70F64]/95 backdrop-blur-md border border-white/25 hover:bg-[#b80c55] text-white shadow-xl shadow-pink-600/30 flex items-center justify-between font-black text-sm active:scale-[0.98] transition-[background-color,transform] duration-180 cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-white/20 flex items-center justify-center text-xs">
                {cartCountTotal}
              </span>
              <ShoppingBag className="w-4 h-4" />
              View Basket
            </span>
            <span>Rs. {Math.round(cartPriceTotal).toLocaleString()}</span>
          </button>
        </div>
      )}
    </div>
  );
};

export default FoodpandaRestaurantPage;
