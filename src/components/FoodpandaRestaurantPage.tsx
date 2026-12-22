import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  Search,
  Star,
  Clock,
  Heart,
  Plus,
  ShoppingBag,
  AlertTriangle,
  Sparkles,
  MapPin,
} from "lucide-react";
import { Dish, Order, OrderItem, SystemSettings } from "../types";
import { getDefaultRestaurantImage } from "../data";
import { LazyImage } from "./LazyImage";
import { restaurantHoursText } from "../config/siteConfig";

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
    const q = searchQuery.trim().toLowerCase();
    return restaurantDishes.filter((d) => {
      if (activeCategory !== "All" && d.category !== activeCategory) return false;
      if (!q) return true;
      return (
        (d.name || "").toLowerCase().includes(q) ||
        (d.description || "").toLowerCase().includes(q) ||
        (d.category || "").toLowerCase().includes(q)
      );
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
  const deliveryFeeText = "Rs. 70–120"; // < Rs. 300: Rs. 120, Rs. 300+: Rs. 70 (siteConfig rule)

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

          {isRestaurantClosed && (
            <span className="px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-black shadow-md">
              Closed Now
            </span>
          )}
        </div>

        <div className="absolute bottom-4 left-4 right-4 text-white">
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight drop-shadow">
            {restaurantName}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs font-bold text-slate-100">
            <span className="inline-flex items-center gap-1">
              <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
              {(restaurantConfig?.rating || 4.8).toFixed(1)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-pink-300" />
              {deliveryTime}
            </span>
            <span>Delivery {deliveryFeeText} (Rs. 300 se kam par Rs. 120)</span>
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
              placeholder={`Search in ${restaurantName}...`}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#D70F64] focus:bg-white"
            />
          </div>

          <div className="flex gap-2 overflow-x-auto pb-0.5 no-scrollbar">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-black transition-all ${
                  activeCategory === cat
                    ? "bg-[#D70F64] text-white shadow-sm"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Dish Grid */}
        {filteredDishes.length === 0 ? (
          <div className="py-14 text-center bg-white rounded-3xl border border-slate-200/70">
            <Sparkles className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-black text-slate-800">No dishes matched</p>
            <p className="text-xs text-slate-500 mt-1">Try another search term or category.</p>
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
                          <span className="text-[11px] font-black text-slate-900 leading-tight">
                            {dish.sizes
                              .map((sz) => `${sz.name} Rs. ${sz.price}`)
                              .join("  ·  ")}
                          </span>
                        ) : (
                          <>
                            <span className="text-sm font-black text-slate-900">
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
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-black transition-all ${
                          unavailable
                            ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                            : "bg-[#D70F64] hover:bg-[#b80c55] text-white shadow-sm active:scale-95"
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {qty > 0 ? `Add (${qty})` : "Add"}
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
        <div className="fixed bottom-[84px] lg:bottom-4 left-4 right-4 z-40 max-w-lg mx-auto">
          <button
            type="button"
            onClick={onViewCart}
            className="w-full py-3.5 px-5 rounded-2xl bg-[#D70F64] hover:bg-[#b80c55] text-white shadow-xl shadow-pink-600/30 flex items-center justify-between font-black text-sm active:scale-[0.98] transition-all"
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
