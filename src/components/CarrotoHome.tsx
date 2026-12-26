// CarrotoHome.tsx — Carroto-style HOME / FOOD page sections for Dadu Food.
//
// DESIGN SOURCE: Carroto food-home screenshots (round category photo icons,
// "Meals Under Rs. 350" rail, dark promo banner with dots, "Dishes Up to
// 10% off" rail, "Trending Now" restaurant cards). Dadu Food branding is
// kept: name "Dadu Food", pink accent #D70F64 / #E21B70. No Carroto branding,
// no invented restaurants, dishes, prices or ratings — every name, photo,
// price and count below comes from the props (finalDishes /
// DIRECTORY_RESTAURANTS / directoryDishCounts), i.e. the real live data.
//
// REAL-DATA RULES enforced here:
// - Dish photos are always dish.imageUrl (never dailymartdadu.com).
// - Prices are the dish's own price / discountPrice; the fee is the
//   foodDeliveryFee prop (App.tsx: delivery_config.foodDeliveryFee,
//   default Rs 70) and the time is the deliveryTimeText prop (default
//   "25–35 min"). Nothing invents "Rs 49" or any other fee/time.
// - No star rating is rendered anywhere: no ratings exist in the data.
//   Trending cards show TRENDING badge + cuisines + time + fee + dish count.
// - Closed-restaurant blocking is NOT done here: the "+" button only calls
//   the props onAddToCart (App.tsx handleAddToCart, which rejects closed
//   dishes via isDishClosedNow) or onSelectDetail for customisable dishes
//   (same rule as DashboardMenuItemCard). This file never adds to a cart
//   itself and never weakens that guard.
//
// NO-CLIP RULE (user complaint: "All Kitchens" rendered as "ll Kitchens"):
// every horizontal scroller in this file uses the same pattern — the scroll
// container carries px-4, NO negative margins, and its inner flex is w-max
// with an end pr-4 (right padding on a scroll container alone is not
// reliably part of the scroll area, so the inner flex carries it). First
// item starts 16px inside the viewport edge, last item is reachable with
// 16px of end padding. Verified mentally at 390px: nothing is cut off at
// either edge. The same pattern is applied to the FilterChipsRow
// replacement (see APP_WIRING.md).
//
// PLACEMENT (see APP_WIRING.md): CategoryIconRow goes directly under the
// hero banner (replacing FoodpandaHero's internal "Cuisines" row, which
// must be removed to avoid two category rows / a duplicate
// layoutId="cuisine-active-ring"). MealsUnder350, PromoBannerCarousel,
// DiscountedDishes and TrendingNow go in that order immediately after the
// hero </section>, before the thin pink route line. FilterChipsRow replaces
// the chips div inside #catalog-section in place.

import {
  DELIVERY_FEE_RULE_SHORT,
  deliveryFeesForRestaurant,
  deliveryFeeShortTextForRestaurant,
  openingTimeDisplay,
  restaurantPriorityRank,
} from "../config/siteConfig";
import type { DeliveryFeeOverride } from "../config/siteConfig";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  BadgeAlert,
  Bike,
  CakeSlice,
  ChefHat,
  Clock,
  Coffee,
  Croissant,
  Drumstick,
  Flame,
  Minus,
  Pizza,
  Plus,
  Popcorn,
  Sandwich,
  ShieldCheck,
  Soup,
  UtensilsCrossed,
  Wheat,
  Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { springSnappy } from "../utils/motion";
import { LazyImage } from "./LazyImage";
import { DIRECTORY_RESTAURANTS } from "./DirectoryView";
import { findRestaurantStatus, restaurantNameKey } from "../utils/catalogNormalizer";
import type { Dish, FoodCategory } from "../types";

export type CarrotoQuickFilter =
  | "all"
  | "top_rated"
  | "under_300"
  | "fast_food"
  | "desi"
  | "pizza"
  | "chai_sweets";

export const DEFAULT_DELIVERY_TIME_TEXT = "25–35 min";
export const DEFAULT_FOOD_DELIVERY_FEE = 70;
const DISH_PHOTO_FALLBACK = "/images/dishes/pizza.jpg";

// ---------------------------------------------------------------------------
// Small shared helpers (real data only)
// ---------------------------------------------------------------------------

/** Price the customer actually pays: discountPrice when set, else price. */
export function effectivePrice(dish: Dish): number {
  return dish.discountPrice && dish.discountPrice > 0
    ? dish.discountPrice
    : dish.price;
}

function hasDiscount(dish: Dish): boolean {
  return !!dish.discountPrice && dish.discountPrice < dish.price;
}

function discountPct(dish: Dish): number {
  if (!hasDiscount(dish)) return 0;
  return Math.round(((dish.price - dish.discountPrice!) / dish.price) * 100);
}

/** Checkout-exclusive soft drinks are hidden from main browsing in App.tsx
 *  (filteredDishes) — the same exclusion applies to these rails. */
function isDrinkDish(dish: Dish): boolean {
  return (
    dish.id.startsWith("drink_") ||
    dish.category === "Drinks" ||
    dish.category === "Beverages"
  );
}

function isOrderableDish(dish: Dish): boolean {
  return dish.isAvailable !== false && !isDrinkDish(dish);
}

function hasCustomization(dish: Dish): boolean {
  return (
    (dish.sizes && dish.sizes.length > 0) ||
    (dish.flavors && dish.flavors.length > 0) ||
    (dish.addOns && dish.addOns.length > 0)
  );
}

function restaurantKey(name?: string): string {
  return (name || "Dadu Fast Food & Kitchen").trim().toLowerCase();
}

/** Case-insensitive dish-count lookup. Restaurant names are matched
 *  case-insensitively so a spelling/case difference between the bundled
 *  catalogue and DIRECTORY_RESTAURANTS never hides a dish count. */
function dishCountFor(
  counts: Record<string, number> | undefined,
  restaurantName: string,
): number | undefined {
  if (!counts) return undefined;
  const want = restaurantKey(restaurantName);
  for (const [key, value] of Object.entries(counts)) {
    if (restaurantKey(key) === want) return value;
  }
  return undefined;
}

/** First dish photo per restaurant (case-insensitive), used as the
 *  restaurant's representative image — the same source App.tsx uses for
 *  vendorImageUrl (first dish image for that vendor). There is no
 *  per-restaurant logo asset in the repo, so the small circular "vendor
 *  logo" on a dish card and the Trending card photo both use this. */
function useVendorImageByName(dishes: Dish[]): Map<string, string> {
  return useMemo(() => {
    const map = new Map<string, string>();
    for (const d of dishes) {
      if (!d.imageUrl) continue;
      const key = restaurantKey(d.restaurantName);
      if (!map.has(key)) map.set(key, d.imageUrl);
    }
    return map;
  }, [dishes]);
}

/** Dish ke apne restaurant ka delivery range (Rs. 500+ wala – Rs. 500 se
 *  kam wala): Zavii "Rs. 50–100", D Pizza "Rs. 70–120", Puff & Stuff "Rs. 150–200".
 *  Admin override (restaurantStatuses) set ho to wohi jeet-ta hai. */
function feeText(
  restaurantName?: string | null,
  override?: DeliveryFeeOverride | null,
): string {
  const fees = deliveryFeesForRestaurant(restaurantName, override);
  return `Rs. ${fees.standardFee}–${fees.smallOrderFee}`;
}

// ---------------------------------------------------------------------------
// No-clip horizontal scroller (the pattern every rail in this file uses)
// ---------------------------------------------------------------------------

function NoClipScroller({
  children,
  ariaLabel,
}: {
  children: React.ReactNode;
  ariaLabel: string;
}) {
  return (
    <div
      aria-label={ariaLabel}
      className="overflow-x-auto scrollbar-none px-4 pb-1 touch-pan-both overscroll-x-contain"
    >
      <div className="flex w-max items-stretch gap-3 pr-4">{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// CarrotoDishCard — shared by MealsUnder350 and DiscountedDishes
// ---------------------------------------------------------------------------

export interface CarrotoDishCardProps {
  dish: Dish;
  /** Representative photo of the dish's restaurant (first dish photo for
   *  that vendor). Falls back to a utensils icon when absent. */
  vendorImageUrl?: string;
  isRestaurantClosed?: boolean;
  /** Opening time shown on the Closed badge (same source as the catalog:
   *  deliverySettings restaurantStatuses openingTime). */
  openingTime?: string;
  deliveryTimeText?: string;
  foodDeliveryFee?: number;
  /** Admin per-restaurant delivery-fee overrides (restaurantStatuses). */
  deliveryFeeOverrides?: Record<string, DeliveryFeeOverride>;
  isRiderRangeExceeded?: boolean;
  quantityInCart?: number;
  onAddToCart: (dish: Dish) => void;
  /** Opens FoodDetailModal (App.tsx setActiveDetailDish). Used for dishes
   *  with sizes / flavours / add-ons, exactly like DashboardMenuItemCard. */
  onSelectDetail: (dish: Dish) => void;
  onUpdateCartQuantity?: (dishId: string, qty: number) => void;
}

export const CarrotoDishCard = React.memo(function CarrotoDishCard({
  dish,
  vendorImageUrl,
  isRestaurantClosed = false,
  openingTime,
  deliveryTimeText = DEFAULT_DELIVERY_TIME_TEXT,
  foodDeliveryFee = DEFAULT_FOOD_DELIVERY_FEE,
  deliveryFeeOverrides,
  isRiderRangeExceeded = false,
  quantityInCart = 0,
  onAddToCart,
  onSelectDetail,
  onUpdateCartQuantity,
}: CarrotoDishCardProps) {
  const reduceMotion = useReducedMotion();
  const closed = isRestaurantClosed || !dish.isAvailable;
  const discounted = hasDiscount(dish);
  const price = effectivePrice(dish);
  const showStepper = quantityInCart > 0 && !!onUpdateCartQuantity;

  const handleAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (closed) return;
    // Customisable dish → detail modal (size / flavour / add-on picker),
    // exactly like DashboardMenuItemCard.handleAdd. The modal's own add
    // still goes through handleAddToCart, so the closed-restaurant guard
    // still applies.
    if (hasCustomization(dish)) onSelectDetail(dish);
    else onAddToCart(dish);
  };

  const openDetail = () => {
    if (closed) return;
    onSelectDetail(dish);
  };

  return (
    <motion.article
      initial={reduceMotion ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={reduceMotion ? undefined : { y: -3 }}
      transition={springSnappy}
      className={`w-[200px] shrink-0 snap-start bg-white dark:bg-[#14141A] rounded-2xl overflow-hidden border border-[#E6E6EE] dark:border-[#272733] shadow-[0_1px_4px_rgba(0,0,0,0.07)] flex flex-col ${
        closed ? "opacity-80" : ""
      }`}
    >
      {/* Photo with vendor logo top-left and + button bottom-right */}
      <div
        className="relative h-[140px] bg-[#f7f7f7] dark:bg-[#1D1D26] overflow-hidden shrink-0 cursor-pointer"
        onClick={openDetail}
        role="button"
        tabIndex={closed ? -1 : 0}
        aria-label={`${dish.name} — view details`}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !closed) {
            e.preventDefault();
            openDetail();
          }
        }}
      >
        <LazyImage
          referrerPolicy="no-referrer"
          src={dish.imageUrl || DISH_PHOTO_FALLBACK}
          alt={`${dish.name} from ${dish.restaurantName || "Dadu Fast Food & Kitchen"}`}
          className="w-full h-full"
          imgClassName="object-cover w-full h-full"
        />

        {/* Small circular vendor logo, top-left of the photo */}
        <span className="absolute top-2 left-2 z-10 w-8 h-8 rounded-full overflow-hidden bg-white border-2 border-white shadow-md flex items-center justify-center">
          {vendorImageUrl ? (
            <img
              src={vendorImageUrl}
              alt={`${dish.restaurantName || "Restaurant"} logo`}
              className="w-full h-full object-cover"
              loading="lazy"
            />
          ) : (
            <UtensilsCrossed className="w-4 h-4 text-[#D70F64]" aria-hidden="true" />
          )}
        </span>

        {isRestaurantClosed && (
          <span className="absolute top-2 right-2 z-10 px-2 py-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-extrabold shadow">
            Closed · Opens {openingTimeDisplay(dish.restaurantName, openingTime)}
          </span>
        )}
        {!isRestaurantClosed && !dish.isAvailable && (
          <span className="absolute top-2 right-2 z-10 px-2 py-1 rounded-full bg-white/95 text-[#717185] text-[10px] font-extrabold shadow flex items-center gap-1">
            <BadgeAlert className="w-3 h-3" aria-hidden="true" /> Sold Out
          </span>
        )}

        {showStepper ? (
          <motion.div
            initial={reduceMotion ? false : { scale: 0.82, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={springSnappy}
            className="absolute bottom-2 right-2 z-10 flex items-center bg-white dark:bg-[#14141A] rounded-full shadow-lg border border-black/5 p-0.5"
            onClick={(e) => e.stopPropagation()}
          >
            <motion.button
              type="button"
              whileTap={reduceMotion ? undefined : { scale: 0.88 }}
              onClick={() => onUpdateCartQuantity!(dish.id, quantityInCart - 1)}
              aria-label="Decrease quantity"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#E21B70] hover:bg-[#FDE7F0] dark:hover:bg-[#2A121D] cursor-pointer"
            >
              <Minus className="w-4 h-4" strokeWidth={2.5} />
            </motion.button>
            <motion.span
              key={quantityInCart}
              initial={reduceMotion ? false : { scale: 1.35 }}
              animate={{ scale: 1 }}
              transition={springSnappy}
              className="text-sm font-bold text-[#14141A] dark:text-white min-w-[20px] text-center"
            >
              {quantityInCart}
            </motion.span>
            <motion.button
              type="button"
              whileTap={reduceMotion ? undefined : { scale: 0.88 }}
              onClick={() => onUpdateCartQuantity!(dish.id, quantityInCart + 1)}
              disabled={closed}
              aria-label="Increase quantity"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#E21B70] hover:bg-[#FDE7F0] dark:hover:bg-[#2A121D] cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={2.5} />
            </motion.button>
          </motion.div>
        ) : (
          <motion.button
            type="button"
            whileTap={reduceMotion ? undefined : { scale: 0.88 }}
            onClick={handleAdd}
            disabled={closed}
            aria-label={`Add ${dish.name} to cart`}
            className={`hidden rounded-full bg-white dark:bg-[#14141A] text-[#E21B70] flex items-center justify-center shadow-lg border border-black/5 active:scale-95 ${
              closed ? "cursor-not-allowed opacity-50" : "cursor-pointer"
            }`}
          >
            <Plus className="w-5 h-5" strokeWidth={2.5} />
          </motion.button>
        )}
      </div>

      {/* Name, time + fee, price */}
      <div
        className="p-3 flex-1 flex flex-col gap-1 cursor-pointer"
        onClick={openDetail}
      >
        <h3
          title={dish.name}
          className="font-bold text-[#14141A] dark:text-[#F5F5F8] text-sm leading-snug line-clamp-2"
        >
          {dish.name}
        </h3>
        <p className="text-[11px] font-semibold text-[#5A5A6B] dark:text-[#A1A1B2] flex items-center gap-1 flex-wrap">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {deliveryTimeText}
          <span className="text-[#E6E6EE] dark:text-[#272733]" aria-hidden="true">
            |
          </span>
          <Bike className="w-3.5 h-3.5 shrink-0 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
          {feeText(dish.restaurantName, findRestaurantStatus(deliveryFeeOverrides, dish.restaurantName))}
        </p>
        <p className="mt-auto grid w-full grid-cols-[1fr_auto] items-center gap-x-2 gap-y-2 pt-1">
          <span className="whitespace-nowrap font-extrabold text-base text-[#E21B70] dark:text-[#FF4D94] tabular-nums">
            Rs. {price}
          </span>
          {discounted && (
            <span className="justify-self-end whitespace-nowrap text-xs line-through text-[#9a9aad] dark:text-[#717185] tabular-nums">
              Rs. {dish.price}</span>)}{!showStepper && (<button type="button" onClick={handleAdd} disabled={closed} aria-label={`Add ${dish.name} to cart`} className="shrink-0 rounded-full bg-gradient-to-r from-[#e21b70] to-[#ff0066] px-3 py-2 text-[11px] font-black leading-none text-white shadow-[0_10px_24px_rgba(226,27,112,0.45)] transition hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:from-zinc-600 disabled:to-zinc-600 disabled:shadow-none">{closed ? "Closed" : "Add"}</button>)}{false && (<span>
            </span>
          )}
        </p>
      </div>
    </motion.article>
  );
});

// Props shared by the two dish rails.
export interface CarrotoDishRailProps {
  dishes: Dish[];
  onAddToCart: (dish: Dish) => void;
  onSelectDetail: (dish: Dish) => void;
  onUpdateCartQuantity?: (dishId: string, qty: number) => void;
  getQuantityInCart?: (dishId: string) => number;
  isRestaurantClosed?: (restaurantName?: string) => boolean;
  openingTimeByRestaurant?: (restaurantName?: string) => string | undefined;
  deliveryTimeText?: string;
  foodDeliveryFee?: number;
  deliveryFeeOverrides?: Record<string, DeliveryFeeOverride>;
  isRiderRangeExceeded?: boolean;
}

function dishRailCards(
  props: CarrotoDishRailProps,
  list: Dish[],
  vendorImages: Map<string, string>,
) {
  return list.map((dish) => {
    const rName = dish.restaurantName || "Dadu Fast Food & Kitchen";
    return (
      <CarrotoDishCard
        key={dish.id}
        dish={dish}
        vendorImageUrl={vendorImages.get(restaurantKey(rName))}
        isRestaurantClosed={props.isRestaurantClosed?.(rName) ?? false}
        openingTime={props.openingTimeByRestaurant?.(rName)}
        deliveryTimeText={props.deliveryTimeText}
        foodDeliveryFee={props.foodDeliveryFee}
        deliveryFeeOverrides={props.deliveryFeeOverrides}
        isRiderRangeExceeded={props.isRiderRangeExceeded}
        quantityInCart={props.getQuantityInCart?.(dish.id) ?? 0}
        onAddToCart={props.onAddToCart}
        onSelectDetail={props.onSelectDetail}
        onUpdateCartQuantity={props.onUpdateCartQuantity}
      />
    );
  });
}

// ---------------------------------------------------------------------------
// CategoryIconRow — round photo icons under the hero banner
// ---------------------------------------------------------------------------

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  All: UtensilsCrossed,
  "Desi Food": Soup,
  Pizza: Pizza,
  Burgers: Sandwich,
  Broast: Drumstick,
  "Rolls & Wraps": Croissant,
  Pasta: Wheat,
  Lasagna: CakeSlice,
  Lazania: CakeSlice,
  Fries: Popcorn,
  Paratha: Croissant,
  Sandwich: Sandwich,
  "Tea & Chai": Coffee,
  Specials: ChefHat,
  "BBQ & Grill": Flame,
  "Karahi & Handi": Soup,
  "Rice & Biryani": Wheat,
  Tandoori: Croissant,
};

/** Chip par chhota saaf naam; filter asal category naam se hi lagta hai. */
const CATEGORY_LABELS: Record<string, string> = {
  All: "Saare",
  Burgers: "Burger",
  "Rolls & Wraps": "Rolls",
  "BBQ & Grill": "BBQ",
  "Karahi & Handi": "Karahi",
  "Rice & Biryani": "Biryani",
};

/** Log sab se zyada ye khane dhoondte hain, is liye patti ki tartib ye hai.
 *  Jo category asal menu me nahi, wo chip bhi nahi banti (count 0 wali
 *  categories pehle hi hat jati hain). */
const CATEGORY_ORDER = [
  "Pizza",
  "Burgers",
  "Beef Burgers",
  "Neon Burgers",
  "Chinese",
  "Continental",
  "Steak",
  "Sandwich",
  "Broast",
  "Wraps",
  "Snacks",
  "Soup & Starters",
  "Cocktails",
  "Drinks",
  "Dessert",
  "Rice & Biryani",
  "Rolls & Wraps",
  "BBQ & Grill",
  "Karahi & Handi",
  "Broast",
  "Pasta",
  "Sandwich",
  "Fries",
  "Specials",
  "Tandoori",
  "Tea & Chai",
  "Desi Food",
];

/** Category name → dish categories whose photo can stand in for it. The
 *  catalogue has no "Desi Food" or "Tea & Chai" dish category, so those
 *  icons borrow a photo from Specials / Chicken & Rice / Only Tea. */
const CATEGORY_PHOTO_MATCH: Record<string, string[]> = {
  All: [],
  "Desi Food": ["Specials", "Chicken & Rice"],
  "BBQ & Grill": ["BBQ & Grill", "BBQ"],
  "Karahi & Handi": ["Karahi & Handi"],
  "Rice & Biryani": ["Rice & Biryani"],
  Tandoori: ["Tandoori"],
  Pizza: ["Pizza", "Pizzas"],
  Burgers: ["Burgers", "Burger"],
  Broast: ["Broast"],
  "Rolls & Wraps": ["Rolls", "Rolls & Wraps"],
  Pasta: ["Pasta"],
  Lasagna: ["Lasagna", "Lazania"],
  Lazania: ["Lasagna", "Lazania"],
  Fries: ["Fries"],
  Paratha: ["Paratha"],
  Sandwich: ["Sandwich"],
  "Tea & Chai": ["Only Tea"],
  Specials: ["Specials"],
};

export interface CategoryIconRowProps {
  /** App.tsx normalizedFoodCategories. */
  foodCategories: FoodCategory[];
  /** App.tsx finalDishes — only used to find a real dish photo per category. */
  dishes: Dish[];
  activeCategory: string;
  onSelectCategory: (category: string) => void;
}

export function CategoryIconRow({
  foodCategories,
  dishes,
  activeCategory,
  onSelectCategory,
}: CategoryIconRowProps) {
  const reduceMotion = useReducedMotion();

  const categories = useMemo(() => {
    const fromProps = (foodCategories || []).filter(
      (c) =>
        !c.name.toLowerCase().includes("home service") &&
        c.name !== "All" &&
        // Sirf asal menu wali categories: jis me ek bhi item nahi, us ka
        // chip dabane par khali page aata tha, is liye wo chip hi nahi.
        (typeof c.count !== "number" || c.count > 0),
    );
    const seen = new Set<string>(["all"]);
    const rest: { name: string; imageUrl?: string; count?: number }[] = [];
    for (const c of fromProps) {
      const lower = c.name.trim().toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      rest.push({
        name: c.name,
        imageUrl: c.imageUrl || c.bgImageUrl,
        count: c.count,
      });
    }
    rest.sort((a, b) => {
      const ai = CATEGORY_ORDER.indexOf(a.name);
      const bi = CATEGORY_ORDER.indexOf(b.name);
      if (ai === -1 && bi === -1) return a.name.localeCompare(b.name);
      if (ai === -1) return 1;
      if (bi === -1) return -1;
      return ai - bi;
    });
    return [{ name: "All" }, ...rest];
  }, [foodCategories]);

  // Real dish photo per category (first available dish in that category).
  const photoByCategory = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of dishes) {
      // isAvailable band restaurant par false ho jata hai; din ke waqt
      // category ki photo phir bhi dikhni chahiye, is liye wo check nahi.
      if (!d.imageUrl || isDrinkDish(d)) continue;
      const wanted = CATEGORY_PHOTO_MATCH[d.category] || [d.category];
      for (const catName of wanted) {
        const key = catName.toLowerCase();
        if (!map.has(key)) map.set(key, d.imageUrl);
      }
      // "All" gets the first bestseller / featured dish photo.
      if ((d.isBestseller || d.isFeatured) && !map.has("all")) {
        map.set("all", d.imageUrl);
      }
    }
    if (!map.has("all") && dishes.length > 0) {
      const first = dishes.find((d) => d.imageUrl);
      if (first?.imageUrl) map.set("all", first.imageUrl);
    }
    return map;
  }, [dishes]);

  if (categories.length <= 1) return null;

  return (
    <section aria-label="Food categories" className="max-w-7xl mx-auto mt-4">
      <div className="px-4 mb-2.5 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#14141A] dark:text-[#F5F5F8] leading-tight">
            Kya khana hai?
          </h2>
          <p className="text-xs font-medium text-[#5A5A6B] dark:text-[#A1A1B2] mt-0.5">
            Category par tap karein, us ke items seedha neeche aa jayenge
          </p>
        </div>
        {activeCategory !== "All" && (
          <button
            type="button"
            onClick={() => onSelectCategory("All")}
            className="shrink-0 min-h-[44px] px-2 text-xs font-extrabold text-[#D70F64] dark:text-[#FF4D94] hover:underline cursor-pointer active:scale-95 transition-transform"
          >
            Saare dekhein
          </button>
        )}
      </div>
      <NoClipScroller ariaLabel="Food categories">
        {categories.map((cat) => {
          const isSelected = activeCategory === cat.name;
          const CategoryIcon = CATEGORY_ICONS[cat.name] ?? UtensilsCrossed;
          const photoUrl =
            cat.imageUrl || photoByCategory.get(cat.name.toLowerCase());
          const label = CATEGORY_LABELS[cat.name] || cat.name;
          return (
            <motion.button
              key={cat.name}
              type="button"
              onClick={() => onSelectCategory(cat.name)}
              aria-pressed={isSelected}
              aria-label={`${label} category${isSelected ? ", selected" : ""}`}
              whileTap={reduceMotion ? undefined : { scale: 0.96 }}
              transition={springSnappy}
              className={`relative inline-flex items-center gap-2 shrink-0 min-h-[48px] pl-1.5 pr-3.5 py-1.5 rounded-full border cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-180 ${
                isSelected
                  ? "bg-[#D70F64] border-[#D70F64] text-white shadow-[0_6px_16px_rgba(215,15,100,0.32)]"
                  : "bg-white/95 dark:bg-[#14141A]/95 border-[#E6E6EE] dark:border-[#272733] text-[#14141A] dark:text-[#F5F5F8] shadow-[0_1px_4px_rgba(0,0,0,0.06)] hover:border-[#D70F64]/50"
              }`}
            >
              <span
                className={`w-9 h-9 rounded-full overflow-hidden shrink-0 flex items-center justify-center ${
                  isSelected
                    ? "bg-white/20 ring-2 ring-white/60"
                    : "bg-[#FFF0F5] dark:bg-[#2A101C]"
                }`}
              >
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt=""
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <CategoryIcon
                    className={`w-4.5 h-4.5 ${
                      isSelected
                        ? "text-white"
                        : "text-[#D70F64] dark:text-[#FF5C9E]"
                    }`}
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                )}
              </span>
              <span className="text-[13px] font-extrabold tracking-tight whitespace-nowrap">
                {label}
              </span>
              {typeof cat.count === "number" && cat.count > 0 && (
                <span
                  className={`text-[10px] font-black tabular-nums rounded-full px-1.5 py-0.5 leading-none ${
                    isSelected
                      ? "bg-white/25 text-white"
                      : "bg-zinc-100 dark:bg-white/10 text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  {cat.count}
                </span>
              )}
            </motion.button>
          );
        })}
      </NoClipScroller>
    </section>
  );
}

// ---------------------------------------------------------------------------
// MealsUnder350 — "Meals Under [Rs. 350 pill]" + arrow, horizontal dish rail
// ---------------------------------------------------------------------------

export interface MealsUnder350Props extends CarrotoDishRailProps {
  /** Arrow button: scroll to the catalogue with the closest existing
   *  filter (see APP_WIRING.md). Optional — without it the arrow is hidden. */
  onSeeAll?: () => void;
}

export function MealsUnder350({ onSeeAll, ...props }: MealsUnder350Props) {
  const vendorImages = useVendorImageByName(props.dishes);
  const list = useMemo(() => {
    return props.dishes
      .filter((d) => isOrderableDish(d) && effectivePrice(d) <= 350)
      .sort((a, b) => {
        const disc = discountPct(b) - discountPct(a);
        if (disc !== 0) return disc;
        return effectivePrice(a) - effectivePrice(b);
      })
      .slice(0, 10);
  }, [props.dishes]);

  if (list.length === 0) return null;

  return (
    <section aria-label="Meals under Rs. 350" className="max-w-7xl mx-auto mt-6">
      <div className="flex items-center gap-2 px-4 mb-3">
        <h2 className="text-[22px] sm:text-2xl font-extrabold tracking-tight text-[#14141A] dark:text-[#F5F5F8]">
          Meals Under
        </h2>
        <span className="rounded-full bg-[#E21B70] text-white px-3 py-1 text-sm sm:text-base font-extrabold tabular-nums shadow-[0_4px_14px_rgba(226,27,112,0.34)]">
          Rs. 350
        </span>
        {onSeeAll && (
          <button
            type="button"
            onClick={onSeeAll}
            aria-label="See all meals under Rs. 350"
            className="ml-auto w-11 h-11 shrink-0 rounded-full bg-white dark:bg-[#14141A] border border-[#E6E6EE] dark:border-[#272733] shadow-md flex items-center justify-center text-[#14141A] dark:text-white cursor-pointer active:scale-95 transition"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        )}
      </div>
      <NoClipScroller ariaLabel="Meals under Rs. 350">
        {dishRailCards(props, list, vendorImages)}
      </NoClipScroller>
    </section>
  );
}

// ---------------------------------------------------------------------------
// PromoBannerCarousel — dark rounded banner, real dishes / real offers only
// ---------------------------------------------------------------------------

interface PromoSlide {
  kind: "deal" | "favourite" | "delivery-charge";
  dish: Dish;
  kicker: string;
  title: string;
  sub: string;
}

export interface PromoBannerCarouselProps {
  dishes: Dish[];
  foodDeliveryFee?: number;
  deliveryTimeText?: string;
  /** Opens the dish detail (App.tsx setActiveDetailDish). */
  onSelectDish: (dish: Dish) => void;
}

export function PromoBannerCarousel({
  dishes,
  foodDeliveryFee = DEFAULT_FOOD_DELIVERY_FEE,
  deliveryTimeText = DEFAULT_DELIVERY_TIME_TEXT,
  onSelectDish,
}: PromoBannerCarouselProps) {
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  // Smooth fix: banner screen se bahir ho to autoplay ruk jaye — pehle
  // neeche feed scroll karte hue bhi har 5 second me ye section re-render
  // hota aur nayi tasveer load hoti thi.
  const [inView, setInView] = useState(true);
  const sectionRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => setInView(entries[0]?.isIntersecting ?? true),
      { threshold: 0.1 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const slides = useMemo<PromoSlide[]>(() => {
    const available = dishes.filter(isOrderableDish);
    if (available.length === 0) return [];
    const discounted = [...available]
      .filter(hasDiscount)
      .sort((a, b) => discountPct(b) - discountPct(a));
    const heroDish =
      available.find((d) => d.isBestseller && d.id !== discounted[0]?.id) ||
      available.find((d) => d.isFeatured && d.id !== discounted[0]?.id) ||
      available.find((d) => d.id !== discounted[0]?.id) ||
      available[0];

    const out: PromoSlide[] = [];
    if (discounted[0]) {
      const d = discounted[0];
      out.push({
        kind: "deal",
        dish: d,
        kicker: `Up to ${discountPct(d)}% off`,
        title: d.name,
        sub: `Rs. ${effectivePrice(d)} · was Rs. ${d.price} — ${d.restaurantName || "Dadu Food"}`,
      });
    }
    out.push({
      kind: "favourite",
      dish: heroDish,
      kicker: "Dadu's favourite",
      title: heroDish.name,
      sub: `Rs. ${effectivePrice(heroDish)} · ${heroDish.restaurantName || "Dadu Food"}`,
    });
    out.push({
      kind: "delivery-charge",
      dish: heroDish,
      kicker: "Delivery charge",
      title: DELIVERY_FEE_RULE_SHORT,
      sub: `Har order par delivery charge lagega, free delivery nahi hai · Cash on Delivery (COD) · ${deliveryTimeText}`,
    });
    return out;
  }, [dishes, foodDeliveryFee, deliveryTimeText]);

  useEffect(() => {
    if (slides.length <= 1 || reduceMotion || paused || !inView) return;
    const t = window.setInterval(
      () => setActive((a) => (a + 1) % slides.length),
      5000,
    );
    return () => window.clearInterval(t);
  }, [slides.length, reduceMotion, paused, inView]);

  if (slides.length === 0) return null;
  const slide = slides[active % slides.length];

  return (
    <section ref={sectionRef} aria-label="Promotions" className="max-w-7xl mx-auto mt-6 px-4">
      <div
        className="rounded-3xl overflow-hidden border border-[#E8E2D6] dark:border-[#272733] bg-[#FDFBF7] dark:bg-[#14141A] shadow-sm hover:shadow-md transition-shadow"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => setPaused(false)}
      >
        <button
          type="button"
          onClick={() => onSelectDish(slide.dish)}
          aria-label={`${slide.title} — view dish`}
          className="w-full flex items-stretch text-left cursor-pointer active:scale-[0.99] transition-transform duration-150"
        >
          <span className="relative w-[42%] sm:w-[45%] h-44 sm:h-52 shrink-0 overflow-hidden bg-[#EFE9DF] dark:bg-[#1D1D26]">
            <LazyImage
              referrerPolicy="no-referrer"
              src={slide.dish.imageUrl || DISH_PHOTO_FALLBACK}
              alt={slide.dish.name}
              className="w-full h-full"
              imgClassName="object-cover w-full h-full"
            />
          </span>
          <span className="flex-1 min-w-0 p-4 sm:p-5 flex flex-col justify-center gap-1.5">
            <span className="self-start rounded-md bg-[#D70F64] text-white px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
              {slide.kicker}
            </span>
            <span className="text-[#1F1B16] dark:text-white font-extrabold text-lg sm:text-2xl leading-tight line-clamp-2">
              {slide.title}
            </span>
            <span className="text-[#5E554A] dark:text-white/75 text-xs sm:text-sm font-medium leading-snug line-clamp-2">
              {slide.sub}
            </span>
            <span className="mt-1 inline-flex self-start items-center gap-1.5 bg-[#D70F64] hover:bg-[#B80C54] text-white text-xs font-extrabold px-3.5 py-2 rounded-full shadow-sm transition-colors">
              Order now <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          </span>
        </button>
      </div>
      {/* Carousel dots (grey, red active) — below the banner, like Carroto */}
      <div className="flex items-center justify-center gap-1.5 mt-3" role="tablist" aria-label="Promotions">
        {slides.map((s, i) => (
          <button
            key={`${s.kind}-${s.dish.id}`}
            type="button"
            role="tab"
            aria-selected={i === active}
            aria-label={`Promotion ${i + 1}: ${s.title}`}
            onClick={() => setActive(i)}
            className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
              i === active ? "w-6 bg-[#E21B70]" : "w-2 bg-zinc-300 dark:bg-zinc-600 hover:bg-zinc-400"
            }`}
          />
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// DiscountedDishes — "Dishes Up to {real max %} off", horizontal dish rail
// ---------------------------------------------------------------------------

export function DiscountedDishes(props: CarrotoDishRailProps) {
  const vendorImages = useVendorImageByName(props.dishes);
  const { list, maxPct } = useMemo(() => {
    const discounted = props.dishes
      .filter((d) => isOrderableDish(d) && hasDiscount(d))
      .sort((a, b) => discountPct(b) - discountPct(a))
      .slice(0, 10);
    return {
      list: discounted,
      maxPct: discounted.length > 0 ? discountPct(discounted[0]) : 0,
    };
  }, [props.dishes]);

  if (list.length === 0) return null;

  return (
    <section aria-label="Discounted dishes" className="max-w-7xl mx-auto mt-6">
      <div className="px-4 mb-3">
        <h2 className="text-[22px] sm:text-2xl font-extrabold tracking-tight text-[#14141A] dark:text-[#F5F5F8]">
          Dishes Up to {maxPct}% off
        </h2>
      </div>
      <NoClipScroller ariaLabel="Discounted dishes">
        {dishRailCards(props, list, vendorImages)}
      </NoClipScroller>
    </section>
  );
}

// ---------------------------------------------------------------------------
// TrendingNow — "Trending Now / Most popular spots near you", restaurant cards
// ---------------------------------------------------------------------------

export interface TrendingNowProps {
  /** App.tsx finalDishes — only used for real restaurant photos. */
  dishes: Dish[];
  /** Admin home-hide switch: in restaurantNameKey walon ka card Trending
   *  me bhi nahi dikhega (pehle DIRECTORY list bina filter ke aati thi,
   *  chhupa restaurant yahan leak ho jata tha). */
  hiddenRestaurantKeys?: Set<string>;
  /** App.tsx directoryDishCounts (real counts, keyed by restaurant name). */
  dishCounts?: Record<string, number>;
  onOpenRestaurant: (restaurantName: string) => void;
  isRestaurantClosed?: (restaurantName?: string) => boolean;
  /** Live open-status line for a restaurant, e.g. "Closed · Opens 4:00 PM" or "Open · Until 2:00 AM". */
  openStatusDetail?: (restaurantName: string) => string | undefined;
  deliveryTimeText?: string;
  foodDeliveryFee?: number;
  /** Admin per-restaurant delivery-fee overrides (restaurantStatuses) —
   *  card par har restaurant ka apna charge dikhega (Zavii Rs. 50,
   *  D Pizza Rs. 70, Puff Rs. 150), sab par ek hi hardcode nahi. */
  deliveryFeeOverrides?: Record<string, DeliveryFeeOverride>;
  isRiderRangeExceeded?: boolean;
}

export function TrendingNow({
  dishes,
  hiddenRestaurantKeys,
  dishCounts,
  onOpenRestaurant,
  isRestaurantClosed,
  openStatusDetail,
  deliveryTimeText = DEFAULT_DELIVERY_TIME_TEXT,
  foodDeliveryFee = DEFAULT_FOOD_DELIVERY_FEE,
  deliveryFeeOverrides,
  isRiderRangeExceeded = false,
}: TrendingNowProps) {
  const vendorImages = useVendorImageByName(dishes);
  const visibleRestaurants = DIRECTORY_RESTAURANTS.filter(
    (r) => !hiddenRestaurantKeys?.has(restaurantNameKey(r.name)) && (!dishCounts || (dishCountFor(dishCounts, r.name) ?? 0) > 0), // FIX: khali menu wala restaurant (Foodpanda) Trending me na dikhe
  );
  if (visibleRestaurants.length === 0) return null;

  return (
    <section aria-label="Trending restaurants" className="max-w-7xl mx-auto mt-6">
      <div className="px-4 mb-3">
        <h2 className="text-[22px] sm:text-2xl font-extrabold tracking-tight text-[#14141A] dark:text-[#F5F5F8]">
          Trending Now
        </h2>
        <p className="text-sm text-[#5A5A6B] dark:text-[#A1A1B2] font-medium mt-0.5">
          Most popular spots near you
        </p>
      </div>
      <NoClipScroller ariaLabel="Trending restaurants">
        {[...visibleRestaurants]
          .sort((a, b) => {
            const aClosed = isRestaurantClosed?.(a.name) ? 1 : 0;
            const bClosed = isRestaurantClosed?.(b.name) ? 1 : 0;
            if (aClosed !== bClosed) return aClosed - bClosed;
            return restaurantPriorityRank(a.name) - restaurantPriorityRank(b.name);
          })
          .map((restaurant) => {
          const closed = isRestaurantClosed?.(restaurant.name) ?? false;
          const count = dishCountFor(dishCounts, restaurant.name);
          const imageUrl =
            restaurant.imageUrl || vendorImages.get(restaurantKey(restaurant.name));
          return (
            <article
              key={restaurant.slug}
              className="w-[300px] sm:w-[320px] shrink-0 snap-start bg-white dark:bg-[#14141A] rounded-3xl overflow-hidden border border-[#E6E6EE] dark:border-[#272733] shadow-[0_1px_4px_rgba(0,0,0,0.07)] flex flex-col"
            >
              <button
                type="button"
                onClick={() => onOpenRestaurant(restaurant.name)}
                aria-label={`${restaurant.name} — view menu`}
                className="relative h-44 bg-[#1D1D26] overflow-hidden shrink-0 cursor-pointer text-left w-full"
              >
                {imageUrl ? (
                  <LazyImage
                    referrerPolicy="no-referrer"
                    src={imageUrl}
                    alt={`${restaurant.name} in Dadu`}
                    className="w-full h-full"
                    dimmed={closed}
                    imgClassName="object-cover w-full h-full"
                  />
                ) : (
                  <span className="w-full h-full flex items-center justify-center">
                    <UtensilsCrossed className="w-8 h-8 text-white/70" aria-hidden="true" />
                  </span>
                )}
                {/* Sirf ek badge: asal haal — khula hai ya band hai */}
                <span
                  className={`absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-white/25 px-2.5 py-1 text-[11px] font-extrabold text-white shadow ${
                    closed ? "bg-[#B91C1C]/95" : "bg-[#15803D]/95"
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-white" aria-hidden="true" />
                  {closed ? `Band hai · ${openingTimeDisplay(restaurant.name)} khulega` : "Khula hai"}
                </span>
              </button>
              <div className="p-4 flex flex-col gap-1 flex-1">
                <h3 className="font-extrabold text-lg tracking-tight text-[#14141A] dark:text-[#F5F5F8] leading-tight">
                  {restaurant.name}
                </h3>
                <p className="text-xs text-[#5A5A6B] dark:text-[#A1A1B2] leading-relaxed">
                  {restaurant.cuisines.join(", ")}
                  {typeof count === "number" && count > 0 ? ` · ${count} dishes` : ""}
                </p>
                {restaurant.name.trim().toLowerCase() === "foodpanda" && (
                              <p className="mt-2 flex items-start gap-1.5 rounded-xl border border-[#F8BBD0] bg-[#FFF0F5] px-2.5 py-1.5 text-[11px] font-semibold leading-snug text-[#8A0A3F]">
                                <BadgeAlert size={13} className="mt-px shrink-0 text-[#D70F64]" />
                                <span>Note: Is restaurant ka response slow ho sakta hai, order confirm hone ki guarantee nahi hai.</span>
                              </p>
                            )}
                            {/* Bharose wali line — jhooti rating ki jagah asal baat:
                    kitni der me khana ghar par hoga aur paisay kab dene hain. */}
                <p className="mt-2 flex items-center gap-1.5 rounded-xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200/80 dark:border-white/10 px-2.5 py-2 text-[11.5px] font-extrabold leading-snug text-zinc-800 dark:text-zinc-100">
                  <ShieldCheck className="w-4 h-4 shrink-0 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
                  <span>
                    {deliveryTimeText} me ghar par · Paisay khana milne par (COD)
                  </span>
                </p>
                <p className="mt-1.5 inline-flex self-start items-center gap-1.5 rounded-full bg-zinc-100 dark:bg-white/[0.06] px-2.5 py-1 text-[11px] font-extrabold text-zinc-700 dark:text-zinc-200 tabular-nums">
                  <Bike className="w-3.5 h-3.5 shrink-0 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
                  {deliveryFeeShortTextForRestaurant(
                    restaurant.name,
                    findRestaurantStatus(deliveryFeeOverrides, restaurant.name),
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => onOpenRestaurant(restaurant.name)}
                  className="mt-3 min-h-[44px] inline-flex items-center justify-center rounded-xl bg-[#D70F64] hover:bg-[#B80C54] text-white text-xs font-extrabold uppercase tracking-wider px-4 py-2.5 transition-colors cursor-pointer"
                >
                  View menu
                </button>
              </div>
            </article>
          );
        })}
      </NoClipScroller>
    </section>
  );
}

// ---------------------------------------------------------------------------
// FilterChipsRow — the 1-tap quick-filter chips, with the clip bug fixed
// ---------------------------------------------------------------------------

export const QUICK_FILTER_CHIPS: {
  id: CarrotoQuickFilter;
  label: string;
  icon: LucideIcon;
}[] = [
  { id: "all", label: "All Kitchens", icon: UtensilsCrossed },
  { id: "top_rated", label: "Featured", icon: Flame },
  { id: "under_300", label: "Under Rs. 300", icon: Zap },
  { id: "fast_food", label: "Burgers & Fast Food", icon: Sandwich },
  { id: "desi", label: "BBQ & Desi", icon: ChefHat },
  { id: "pizza", label: "Pizzas & Pasta", icon: Pizza },
  { id: "chai_sweets", label: "Chai & Sweets", icon: Coffee },
];

export interface FilterChipsRowProps {
  quickFilter: CarrotoQuickFilter;
  setQuickFilter: (filter: CarrotoQuickFilter) => void;
  prefersReducedMotion: boolean;
}

export function FilterChipsRow({
  quickFilter,
  setQuickFilter,
  prefersReducedMotion,
}: FilterChipsRowProps) {
  return (
    <div
      role="group"
      aria-label="Quick filters"
      className="overflow-x-auto scrollbar-none pb-1.5 pt-0.5 touch-pan-both"
    >
      <div className="flex w-max items-center gap-2 pr-4">
        {QUICK_FILTER_CHIPS.map((chip) => {
          const active = quickFilter === chip.id;
          return (
            <motion.button
              key={chip.id}
              type="button"
              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
              onClick={() => setQuickFilter(chip.id)}
              aria-pressed={active}
              className={`relative inline-flex items-center justify-center gap-1.5 shrink-0 min-h-[44px] px-4 rounded-full text-xs font-semibold tracking-tight transition-colors duration-180 cursor-pointer border ${
                active
                  ? "text-white border-transparent"
                  : "bg-white dark:bg-[#14141A] text-[#111118] dark:text-[#F5F5F8] border-[#E6E6EE] dark:border-[#272733] hover:border-[#D70F64]/60 hover:text-[#D70F64] dark:hover:text-[#FF4D94]"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="quick-filter-active-pill"
                  transition={springSnappy}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full bg-[#E21B70] shadow-[0_4px_14px_rgba(226,27,112,0.34)]"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                <chip.icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                {chip.label}
              </span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
