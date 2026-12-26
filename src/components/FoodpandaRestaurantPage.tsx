import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Search,
  ShieldCheck,
  Clock,
  ShoppingBag,
  AlertTriangle,
  MapPin,
  History,
  X,
  Flame,
  Pizza,
  CupSoda,
  Utensils,
  LayoutGrid,
  Sandwich,
  Soup,
  CakeSlice,
} from "lucide-react";
import {
  motion,
  useMotionValueEvent,
  useScroll,
  useTransform,
} from "motion/react";
import RestaurantItemCard from "./RestaurantItemCard";
import { Dish, Order, OrderItem, SystemSettings } from "../types";
import { getDefaultRestaurantImage } from "../data";
import { LazyImage } from "./LazyImage";
import { RollingPrice } from "./CartMotionEffects";
import { springSnappy, usePrefersReducedMotion } from "../utils/motion";
import {
  deliveryFeeShortTextForRestaurant,
  restaurantHoursText,
  openingTimeDisplay,
  minutesUntilRestaurantClose,
} from "../config/siteConfig";
import { findRestaurantStatus, matchesFoodSearch } from "../utils/catalogNormalizer";

const RECENT_SEARCHES_KEY = "dadu_recent_searches";
function readRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string").slice(0, 5) : [];
  } catch {
    return [];
  }
}
function saveRecentSearch(q: string): string[] {
  const clean = q.trim();
  if (clean.length < 2) return readRecentSearches();
  const next = [clean, ...readRecentSearches().filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 5);
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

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
  onAddToCart: (dish: Dish, quantity?: number, options?: { size?: string }) => boolean | void;
  onUpdateQuantity?: (dishId: string, qty: number) => void;
  onSelectDetail?: (dish: Dish) => void;
  /** Catalog abhi sync ho raha hai — khali menu ki jagah skeleton dikhao. */
  isLoading?: boolean;
  cartItems: OrderItem[];
  cartCountTotal: number;
  cartPriceTotal: number;
  onViewCart: () => void;
  toggleFavorite: (dishId: string) => void;
  favoriteDishIds: string[];
  isRiderRangeExceeded?: boolean;
  distanceDisplay?: string | null;
}

const categorySectionId = (cat: string) =>
  `restaurant-cat-${cat.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

function getCategoryIcon(cat: string) {
  const c = cat.toLowerCase();
  const cls = "w-3.5 h-3.5 shrink-0";
  if (c === "all") return <LayoutGrid className={cls} aria-hidden="true" />;
  if (c.includes("pizza")) return <Pizza className={cls} aria-hidden="true" />;
  if (c.includes("burger") || c.includes("zinger") || c.includes("sandwich")) {
    return <Sandwich className={cls} aria-hidden="true" />;
  }
  if (c.includes("bbq") || c.includes("tikka") || c.includes("kabab") || c.includes("karahi") || c.includes("handi") || c.includes("broast") || c.includes("wings") || c.includes("deal")) {
    return <Flame className={cls} aria-hidden="true" />;
  }
  if (c.includes("drink") || c.includes("shake") || c.includes("tea") || c.includes("chai") || c.includes("juice") || c.includes("margarita") || c.includes("beverage") || c.includes("coffee")) {
    return <CupSoda className={cls} aria-hidden="true" />;
  }
  if (c.includes("soup") || c.includes("pasta") || c.includes("chow") || c.includes("rice") || c.includes("biryani")) {
    return <Soup className={cls} aria-hidden="true" />;
  }
  if (c.includes("dessert") || c.includes("sweet") || c.includes("cake") || c.includes("brownie") || c.includes("ice")) {
    return <CakeSlice className={cls} aria-hidden="true" />;
  }
  return <Utensils className={cls} aria-hidden="true" />;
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
  onUpdateQuantity,
  onSelectDetail,
  isLoading = false,
  cartItems,
  cartCountTotal,
  cartPriceTotal,
  onViewCart,
  toggleFavorite,
  favoriteDishIds,
  isRiderRangeExceeded = false,
  distanceDisplay,
}) => {
  const reducedMotion = usePrefersReducedMotion();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => readRecentSearches());
  const [activeCategory, setActiveCategory] = useState<string>(initialCategory || "All");
  const chipsScrollerRef = useRef<HTMLDivElement | null>(null);
  const chipRefs = useRef(new Map<string, HTMLButtonElement>());
  // Tap se scroll karte waqt scrollspy beech wali categories par chip na
  // badle — manzil tak spy khamosh rehta hai.
  const spyLockUntilRef = useRef(0);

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

  // Menu category sections me banta hai: chip tap = us section par smooth
  // scroll, scroll = chip khud badle (scrollspy). Search ke waqt sirf
  // matching items ke sections rehte hain.
  const sections = useMemo(() => {
    const q = searchQuery.trim();
    const visible = q
      ? restaurantDishes.filter((d) => matchesFoodSearch(d, q))
      : restaurantDishes;
    return categories
      .filter((cat) => cat !== "All")
      .map((cat) => ({
        category: cat,
        dishes: visible.filter((d) => d.category === cat),
      }))
      .filter((section) => section.dishes.length > 0);
  }, [restaurantDishes, categories, searchQuery]);

  const visibleCount = sections.reduce((sum, s) => sum + s.dishes.length, 0);

  const restaurantConfig = deliverySettings?.restaurantStatuses?.[restaurantName];
  const heroImage =
    restaurantConfig?.bgImageUrl ||
    restaurantConfig?.imageUrl ||
    bgImageUrl ||
    restaurantDishes[0]?.imageUrl ||
    getDefaultRestaurantImage(restaurantName);

  const deliveryTime = "25–35 min";
  const minsToClose = useMemo(
    () => (isRestaurantClosed ? null : minutesUntilRestaurantClose(restaurantName)),
    [isRestaurantClosed, restaurantName],
  );
  const isClosingSoon = minsToClose !== null && minsToClose > 0 && minsToClose <= 60;
  const popularSuggestions = useMemo(() => {
    const names = categories.filter((c) => c !== "All").slice(0, 4);
    return names.length > 0 ? names : ["Zinger", "Pizza", "Roll", "Fries"];
  }, [categories]);

  const tryTheseDishes = useMemo(() => {
    return [...restaurantDishes]
      .filter((d) => d.isAvailable !== false)
      .sort((a, b) => {
        const scoreA = (Number(a.rating) || 0) * 10 + Math.min(Number(a.reviewCount) || 0, 50);
        const scoreB = (Number(b.rating) || 0) * 10 + Math.min(Number(b.reviewCount) || 0, 50);
        return scoreB - scoreA;
      })
      .slice(0, 4);
  }, [restaurantDishes]);

  const getDishQtyInCart = (dishId: string) =>
    (cartItems || [])
      .filter((i) => i.dishId === dishId || i.baseDishId === dishId)
      .reduce((sum, i) => sum + (i.quantity || 0), 0);

  /* ---- Sikudta header: hero scroll par sikudta hai, upar chipka chhota
     header (naam + khula/band + back) spring se utar aata hai. ---- */
  const heroRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress: heroProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const heroImgY = useTransform(heroProgress, [0, 1], [0, 36]);
  const heroImgScale = useTransform(heroProgress, [0, 1], [1, 1.06]);
  const heroTextOpacity = useTransform(heroProgress, [0, 0.55], [1, 0]);
  const heroTextY = useTransform(heroProgress, [0, 0.55], [0, -14]);

  const { scrollY } = useScroll();
  /* Scroll par alag back+naam+Band wali patti nahi aati (owner hukm
     22 Dec: do patti jagah leti hain). Hero ke back/badge scroll ke saath
     upar hat jate hain, search+category patti sab se upar chipak jati hai,
     aur usi patti me search ke saath chhota back button aa jata hai taake
     wapas jane ka rasta na khoye. Upar scroll par back button ghul kar
     hat jata hai aur hero wapas aa jata hai. Hysteresis se kinare par
     jhatka/flicker nahi hota. */
  const [showBackInBar, setShowBackInBar] = useState(false);
  useMotionValueEvent(scrollY, "change", (y) => {
    const heroH = heroRef.current?.offsetHeight ?? 208;
    setShowBackInBar((prev) => {
      if (!prev && y > heroH - 90) return true;
      if (prev && y < heroH - 140) return false;
      return prev;
    });
  });

  /* ---- Scrollspy: jo section screen ke upar wale hisse me hai, usi ka
     chip roshan. Chip patti khud bhi us chip tak sarak jati hai. ---- */
  useEffect(() => {
    const els = sections
      .map((s) => document.getElementById(categorySectionId(s.category)))
      .filter((el): el is HTMLElement => !!el);
    if (els.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (Date.now() < spyLockUntilRef.current) return;
        const hit = entries.find((e) => e.isIntersecting);
        const cat = hit?.target.getAttribute("data-category");
        if (cat) setActiveCategory((prev) => (prev === cat ? prev : cat));
      },
      // Upar chipki pattiyon ke neeche wala hissa hi "active" mana jaye.
      { rootMargin: "-112px 0px -62% 0px", threshold: 0 },
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [sections]);

  useEffect(() => {
    // Tap se category badli ho to chip pehle se nazar me hai; patti ko
    // sarakana window ke smooth scroll ko cancel kar deta hai, is liye
    // tap ke baad ye auto-scroll nahi chalta. Scrollspy par chalta hai.
    if (Date.now() < spyLockUntilRef.current) return;
    const scroller = chipsScrollerRef.current;
    const chip = chipRefs.current.get(activeCategory);
    if (!scroller || !chip) return;
    const target =
      chip.offsetLeft - scroller.clientWidth / 2 + chip.clientWidth / 2;
    scroller.scrollTo({
      left: Math.max(0, target),
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }, [activeCategory, reducedMotion]);

  // Kisi category ke saath page khula ho to seedha wahan le jao.
  const initialScrollDoneRef = useRef(false);
  useEffect(() => {
    if (initialScrollDoneRef.current || !initialCategory || initialCategory === "All") return;
    const el = document.getElementById(categorySectionId(initialCategory));
    if (el) {
      initialScrollDoneRef.current = true;
      const top = el.getBoundingClientRect().top + window.scrollY - 112;
      window.scrollTo({ top: Math.max(0, top), behavior: "instant" as ScrollBehavior });
    }
  }, [initialCategory, sections]);

  const scrollToCategory = (cat: string) => {
    setActiveCategory(cat);
    spyLockUntilRef.current = Date.now() + 900;
    const el = document.getElementById(
      cat === "All" ? "restaurant-menu-top" : categorySectionId(cat),
    );
    if (!el) return;
    // Upar chipki search+category patti ke neeche section ka sar aaye.
    const top =
      el.getBoundingClientRect().top + window.scrollY - (cat === "All" ? 8 : 112);
    window.scrollTo({
      top: Math.max(0, top),
      behavior: reducedMotion ? "auto" : "smooth",
    });
  };

  /* ---- Basket banner saada (plain) div hai, motion controls nahi:
     dusra item add hone par pulse animation entrance ko kaat kar banner
     ko Facebook WebView me invisible kar deti thi (click phir bhi hota
     tha). Uchhal sirf count badge par hai (animate-cart-pop). ---- */

  const openBadge = (compact: boolean) => (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border text-white font-extrabold shadow-md ${
        compact ? "px-2.5 py-1 text-[10px] border-white/25" : "px-3 py-1.5 text-[11px] border-white/25"
      } ${
        isRestaurantClosed
          ? "bg-[#B91C1C]/95"
          : isClosingSoon
            ? "bg-amber-600/95"
            : "bg-[#15803D]/95"
      }`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-white" aria-hidden="true" />
      {isRestaurantClosed
        ? `Band hai · ${openingTimeDisplay(restaurantName)} khulega`
        : isClosingSoon
          ? `Jald band · ${minsToClose} min`
          : "Khula hai"}
    </span>
  );

  const renderDishCard = (dish: Dish) => (
    <RestaurantItemCard
      key={dish.id}
      dish={dish}
      isRestaurantClosed={isRestaurantClosed}
      openingTime={openingTimeDisplay(restaurantName)}
      isFavorite={favoriteDishIds.includes(dish.id)}
      quantityInCart={getDishQtyInCart(dish.id)}
      onToggleFavorite={toggleFavorite}
      onSelectDetail={(selectedDish) => onSelectDetail?.(selectedDish)}
      onAddToCart={onAddToCart}
      onUpdateQuantity={onUpdateQuantity}
    />
  );

  return (
    <div className="min-h-screen pb-40 bg-[#F7F4EE] dark:bg-[#0B0B0F] text-[#1F1B16] dark:text-[#F5F5F8] lg:pb-24 transition-colors duration-200">
      {/* Restaurant Hero Banner — scroll par tasveer dheere sikudti/parallax
          hoti hai, back+naam+Band badge upar hat jate hain aur neeche wali
          search+category patti sab se upar chipak jati hai. */}
      <div ref={heroRef} className="relative h-48 sm:h-64 w-full overflow-hidden bg-zinc-900">
        <motion.div
          style={reducedMotion ? undefined : { y: heroImgY, scale: heroImgScale }}
          className="absolute inset-0 overflow-hidden will-change-transform"
        >
          <LazyImage
            src={heroImage}
            alt={restaurantName}
            className="w-full h-full object-cover object-center"
            loading="eager"
          />
        </motion.div>
        {/* Measured scrim for crisp WCAG AA legibility over any food photo */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/25" />

        <div className="absolute inset-x-4 top-3.5 z-10 flex items-center justify-between max-w-5xl mx-auto">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[40px] items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/95 dark:bg-[#14141A]/90 hover:bg-white dark:hover:bg-[#1D1D26] text-[#1F1B16] dark:text-white font-bold text-xs shadow-lg active:scale-95 transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          {openBadge(true)}
        </div>

        <motion.div
          style={reducedMotion ? undefined : { opacity: heroTextOpacity, y: heroTextY }}
          className="absolute inset-x-0 bottom-0 z-10 mx-auto max-w-5xl px-4 pb-4"
        >
          <h1 className="max-w-[95%] truncate text-[26px] font-extrabold leading-tight tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)] sm:text-3xl">
            {restaurantName}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-white/90">
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
              {deliveryTime} · COD
            </span>
            <span aria-hidden="true" className="text-white/40">·</span>
            <span className="whitespace-nowrap tabular-nums">
              {deliveryFeeShortTextForRestaurant(
                restaurantName,
                findRestaurantStatus(deliverySettings?.restaurantStatuses, restaurantName),
              )}
            </span>
            <span aria-hidden="true" className="text-white/40">·</span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <Clock className="w-3.5 h-3.5 text-pink-300" aria-hidden="true" />
              {restaurantHoursText(restaurantName)}
            </span>
            {distanceDisplay && (
              <>
                <span aria-hidden="true" className="text-white/40">·</span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap text-pink-200">
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  {distanceDisplay}
                </span>
              </>
            )}
          </div>
        </motion.div>
      </div>

      <div className="max-w-5xl mx-auto px-4 pt-4 sm:pt-5 space-y-4">
        {restaurant.name.trim().toLowerCase() === "foodpanda" && (
            <div className="flex items-start gap-2 rounded-2xl border border-[#F8BBD0] bg-[#FFF0F5] px-3.5 py-2.5 text-xs font-semibold leading-relaxed text-[#8A0A3F]">
              <AlertTriangle size={15} className="mt-px shrink-0 text-[#D70F64]" />
              <span>Note: Is restaurant ka response slow ho sakta hai, order confirm hone ki guarantee nahi hai.</span>
            </div>
          )}

          {/* Alerts */}
        {(isRestaurantClosed || isClosingSoon || isRiderRangeExceeded) && (
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/50 px-3.5 py-2.5 flex items-center gap-2.5 text-amber-900 dark:text-amber-200 text-[13px] font-semibold leading-snug">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              {isRestaurantClosed
                ? "Menu dekh sakte hain — order dukaan khulne par karein."
                : isClosingSoon
                  ? `Yeh restaurant ${minsToClose} minute mein band hone wala hai — jaldi order kar lein.`
                  : "Your pinned location is outside our regular delivery range."}
            </span>
          </div>
        )}

        {/* Sticky Search + Category Bar */}
        <div
          id="restaurant-menu-top"
          className="sticky top-2 z-30 space-y-2 rounded-2xl border border-[#E8E2D6] dark:border-[#272733] bg-[#FDFBF7]/98 dark:bg-[#14141A]/98 p-2 shadow-md dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)] scroll-mt-2"
        >
          <div className="flex items-center">
            <div
              aria-hidden={!showBackInBar}
              style={{
                width: showBackInBar ? 42 : 0,
                opacity: showBackInBar ? 1 : 0,
              }}
              className={`shrink-0 overflow-hidden ${
                reducedMotion
                  ? ""
                  : "transition-[width,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
              }`}
            >
              <button
                type="button"
                onClick={onBack}
                tabIndex={showBackInBar ? 0 : -1}
                aria-label={`Back — ${restaurantName}`}
                title={restaurantName}
                className="relative inline-flex min-h-[40px] w-10 items-center justify-center rounded-full bg-[#EFE9DF] dark:bg-[#1D1D26] text-[#1F1B16] dark:text-white hover:bg-[#D70F64] hover:text-white dark:hover:bg-[#D70F64] transition active:scale-95 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span
                  aria-hidden="true"
                  className={`absolute top-0.5 right-0.5 w-2 h-2 rounded-full border border-white dark:border-[#14141A] ${
                    isRestaurantClosed ? "bg-[#B91C1C]" : "bg-[#15803D]"
                  }`}
                />
              </button>
            </div>
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5E554A] dark:text-[#A1A1B2]" />
              <input
                id="restaurant-search-input"
                type="text"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => window.setTimeout(() => setSearchFocused(false), 160)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && searchQuery.trim().length >= 2) {
                    setRecentSearches(saveRecentSearch(searchQuery));
                  }
                }}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Khana dhoondein — zinger, pizza, roll..."
                className="h-10 min-h-[40px] w-full rounded-full border border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26] text-[#1F1B16] dark:text-[#F5F5F8] placeholder:text-[#5E554A]/70 dark:placeholder:text-[#A1A1B2]/70 py-1.5 pl-10 pr-9 text-sm font-medium focus:border-[#D70F64] focus:outline-none transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Search saaf karein"
                  className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#5E554A] dark:text-[#A1A1B2] hover:bg-zinc-200 dark:hover:bg-zinc-700 hover:text-[#D70F64] cursor-pointer active:scale-95 transition"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Smart Search: Recent & Popular Quick Suggestions */}
          {searchFocused && !searchQuery.trim() && (
            <div className="flex flex-wrap items-center gap-1.5 px-1 pt-0.5 text-[11px] animate-fade-in">
              {recentSearches.length > 0 && (
                <>
                  <span className="inline-flex items-center gap-1 font-bold text-[#5E554A] dark:text-[#A1A1B2]">
                    <History className="w-3 h-3" aria-hidden="true" />
                    Recent:
                  </span>
                  {recentSearches.map((term) => (
                    <button
                      key={`recent-${term}`}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setSearchQuery(term);
                      }}
                      className="rounded-md border border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26] px-2 py-0.5 font-semibold text-[#1F1B16] dark:text-[#F5F5F8] hover:border-[#D70F64]/50 cursor-pointer"
                    >
                      {term}
                    </button>
                  ))}
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      try {
                        localStorage.removeItem(RECENT_SEARCHES_KEY);
                      } catch {}
                      setRecentSearches([]);
                    }}
                    className="ml-1 font-bold text-[#D70F64] dark:text-[#FF4D94] cursor-pointer"
                  >
                    Clear
                  </button>
                </>
              )}
              {recentSearches.length === 0 && (
                <>
                  <span className="font-bold text-[#5E554A] dark:text-[#A1A1B2]">Popular:</span>
                  {popularSuggestions.map((term) => (
                    <button
                      key={`pop-${term}`}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setSearchQuery(term);
                        setRecentSearches(saveRecentSearch(term));
                      }}
                      className="rounded-md border border-[#E8E2D6] dark:border-[#272733] bg-[#FFF0F5] dark:bg-[#2A101B] px-2 py-0.5 font-semibold text-[#D70F64] dark:text-[#FF4D94] cursor-pointer"
                    >
                      {term}
                    </button>
                  ))}
                </>
              )}
            </div>
          )}

          <div className="relative">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 z-10 w-3 bg-gradient-to-r from-[#FDFBF7] dark:from-[#14141A] to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 z-10 w-7 bg-gradient-to-l from-[#FDFBF7] dark:from-[#14141A] to-transparent"
            />
            <div
              ref={chipsScrollerRef}
              className="relative flex gap-1.5 overflow-x-auto scrollbar-none pb-0.5 pr-4"
            >
              {categories.map((cat) => {
                const isActive = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    ref={(el) => {
                      if (el) chipRefs.current.set(cat, el);
                      else chipRefs.current.delete(cat);
                    }}
                    type="button"
                    onClick={() => scrollToCategory(cat)}
                    aria-pressed={isActive}
                    className={`relative shrink-0 min-h-[38px] px-3.5 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer active:scale-95 transition ${
                      isActive
                        ? "text-white"
                        : "text-[#5E554A] dark:text-[#A1A1B2] hover:text-[#D70F64] dark:hover:text-[#FF4D94]"
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="restaurant-category-pill"
                        aria-hidden="true"
                        transition={reducedMotion ? { duration: 0 } : springSnappy}
                        className="absolute inset-x-0 inset-y-[2px] rounded-full bg-[#D70F64] shadow-[0_4px_14px_rgba(215,15,100,0.34)]"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 inset-y-[2px] rounded-full border border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26]"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      {getCategoryIcon(cat)}
                      <span>{cat === "All" ? "Saare" : cat}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Menu: category sections / skeleton / khali haalat */}
        {visibleCount === 0 && isLoading ? (
          <div
            className="grid grid-cols-1 gap-3.5 lg:grid-cols-2"
            aria-label="Menu load ho raha hai"
            role="status"
          >
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                aria-hidden="true"
                className="flex gap-3 rounded-2xl border border-[#E8E2D6] dark:border-[#272733] bg-[#FDFBF7] dark:bg-[#14141A] p-3 shadow-sm"
              >
                <div className="flex-1 space-y-2.5 py-1">
                  <div className="skeleton-box h-4 w-3/4 rounded-full" />
                  <div className="skeleton-box h-3 w-1/2 rounded-full" />
                  <div className="skeleton-box h-4 w-1/3 rounded-full mt-4" />
                </div>
                <div className="skeleton-box w-24 h-24 rounded-xl shrink-0" />
              </div>
            ))}
          </div>
        ) : visibleCount === 0 ? (
          <div className="space-y-5">
            <div className="rounded-3xl border border-[#E8E2D6] dark:border-[#272733] bg-[#FDFBF7] dark:bg-[#14141A] px-6 py-10 text-center">
              <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full border border-[#E8E2D6] dark:border-[#272733] bg-[#FFF0F5] dark:bg-[#2A101B]">
                <Search className="h-6 w-6 text-[#D70F64] dark:text-[#FF4D94]" aria-hidden="true" />
              </span>
              <p className="text-base font-extrabold text-[#1F1B16] dark:text-[#F5F5F8]">
                {searchQuery
                  ? `"${searchQuery}" yahan nahi mila`
                  : "Is category me abhi koi item nahi"}
              </p>
              <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#5E554A] dark:text-[#A1A1B2]">
                Zinger, pizza, roll ya broast likh kar dekhein, ya saara menu
                khol lein.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  scrollToCategory("All");
                }}
                className="mt-4 min-h-[44px] rounded-full bg-[#D70F64] hover:bg-[#B80C54] px-6 text-xs font-bold text-white transition active:scale-95 cursor-pointer"
              >
                Saara menu dekhein
              </button>
            </div>

            {tryTheseDishes.length > 0 && (
              <section className="space-y-3" aria-label="Yeh try karein">
                <div className="flex items-baseline justify-between gap-2 pb-1.5 border-b border-[#E8E2D6] dark:border-[#272733]">
                  <h2 className="text-base font-extrabold tracking-tight text-[#1F1B16] dark:text-[#F5F5F8]">
                    Yeh try karein
                  </h2>
                  <span className="text-xs font-semibold text-[#5E554A] dark:text-[#A1A1B2]">
                    Popular picks
                  </span>
                </div>
                <div className="grid grid-cols-1 items-stretch gap-3 lg:grid-cols-2 lg:gap-3.5">
                  {tryTheseDishes.map((dish) => renderDishCard(dish))}
                </div>
              </section>
            )}
          </div>
        ) : (
          sections.map((section, idx) => (
            <section
              key={section.category}
              id={categorySectionId(section.category)}
              data-category={section.category}
              aria-label={section.category}
              className={`scroll-mt-[124px] space-y-3 pt-2 ${idx > 0 ? "cv-section" : ""}`}
            >
              <div className="flex items-baseline justify-between gap-2 pb-1.5 border-b border-[#E8E2D6] dark:border-[#272733]">
                <h2 className="text-lg font-extrabold tracking-tight text-[#1F1B16] dark:text-[#F5F5F8]">
                  {section.category}
                </h2>
                <span className="text-xs font-semibold tabular-nums text-[#5E554A] dark:text-[#A1A1B2]">
                  {section.dishes.length} items
                </span>
              </div>
              <div className="grid grid-cols-1 items-stretch gap-3 lg:grid-cols-2 lg:gap-3.5">
                {section.dishes.map((dish) => renderDishCard(dish))}
              </div>
            </section>
          ))
        )}
      </div>

      {/* Floating Cart Bar — urti tasveer ka nishana yahi hai
          (data-cart-target), utarne par uchhalta hai, total ghumta hai. */}
      {cartCountTotal > 0 && (
        <div
          data-cart-target="mobile"
          className="fixed bottom-[calc(94px+env(safe-area-inset-bottom))] lg:bottom-5 left-4 right-4 sm:left-auto z-[45] sm:w-auto sm:min-w-[296px] sm:max-w-sm"
        >
          <button
            type="button"
            onClick={onViewCart}
            className="flex min-h-[48px] items-center justify-between gap-4 rounded-2xl bg-[#D70F64] hover:bg-[#B80C54] px-5 py-3 text-sm font-extrabold text-white shadow-xl shadow-black/25 transition active:scale-[0.98] cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <span
                key={cartCountTotal}
                className="animate-cart-pop w-6 h-6 rounded-lg bg-white/20 flex items-center justify-center text-xs tabular-nums"
              >
                {cartCountTotal}
              </span>
              <ShoppingBag className="w-4 h-4" />
              View Basket
            </span>
            <span className="shrink-0 whitespace-nowrap tabular-nums">
              <RollingPrice value={cartPriceTotal} prefix="Rs. " />
            </span>
          </button>
        </div>
      )}
    </div>
  );
};

export default FoodpandaRestaurantPage;
