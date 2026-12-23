import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Search,
  ShieldCheck,
  Clock,
  Heart,
  Plus,
  Minus,
  ShoppingBag,
  AlertTriangle,
  MapPin,
} from "lucide-react";
import {
  AnimatePresence,
  motion,
  useDragControls,
  useMotionValueEvent,
  useScroll,
  useTransform,
} from "motion/react";
import { Dish, Order, OrderItem, SystemSettings } from "../types";
import { getDefaultRestaurantImage } from "../data";
import { LazyImage } from "./LazyImage";
import { RollingPrice } from "./CartMotionEffects";
import { springSmooth, springSnappy, usePrefersReducedMotion } from "../utils/motion";
import {
  deliveryFeeShortTextForRestaurant,
  restaurantHoursText,
  openingTimeDisplay,
} from "../config/siteConfig";
import { findRestaurantStatus, matchesFoodSearch } from "../utils/catalogNormalizer";
import { useBodyScrollLock } from "../utils/useBodyScrollLock";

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
  onSelectDetail?: (dish: Dish) => void;
  onUpdateQuantity?: (dishId: string, qty: number) => void;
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

const FoodpandaRestaurantPage: React.FC<FoodpandaRestaurantPageProps> = ({
  restaurantName,
  dishes,
  deliverySettings,
  initialCategory,
  isRestaurantClosed,
  bgImageUrl,
  onBack,
  onAddToCart,
  onSelectDetail,
  onUpdateQuantity,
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
  // Size option sheet: karahi/handi/pizza jaise items par Add dabane se
  // pehle Half (½ kg) / Full (1 kg) type options price ke saath show hon,
  // customer jo chune wahi price cart me jaye (owner instruction 21 Dec).
  const [sizeDish, setSizeDish] = useState<Dish | null>(null);
  useBodyScrollLock(!!sizeDish);
  const [selectedSize, setSelectedSize] = useState<string>("");
  const [activeCategory, setActiveCategory] = useState<string>(initialCategory || "All");
  const sizeSheetDrag = useDragControls();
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
    bgImageUrl ||
    restaurantConfig?.bgImageUrl ||
    restaurantConfig?.imageUrl ||
    restaurantDishes[0]?.imageUrl ||
    getDefaultRestaurantImage(restaurantName);

  const deliveryTime = "25–35 min";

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
        compact ? "px-2.5 py-1 text-[10px] border-white/25" : "px-3 py-1.5 text-[11px] backdrop-blur-md border-white/25"
      } ${isRestaurantClosed ? "bg-[#B91C1C]/95" : "bg-[#15803D]/95"}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-white" aria-hidden="true" />
      {isRestaurantClosed ? `Band hai · ${openingTimeDisplay(restaurantName)} khulega` : "Khula hai"}
    </span>
  );

  const renderDishCard = (dish: Dish, idx: number) => {
    const isFav = favoriteDishIds.includes(dish.id);
    const qty = getDishQtyInCart(dish.id);
    const unavailable = dish.isAvailable === false || isRestaurantClosed;
    const displayPrice =
      dish.discountPrice && dish.discountPrice < dish.price
        ? dish.discountPrice
        : dish.price;
    const hasSizes = !!(dish.sizes && dish.sizes.length > 1);
    const needsDetail = !!((dish.flavors && dish.flavors.length > 0) || (dish.addOns && dish.addOns.length > 0));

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
                className="shrink-0 -m-2 p-3 text-slate-400 hover:text-[#D70F64] cursor-pointer"
              >
                <Heart
                  className={`w-4 h-4 ${isFav ? "fill-[#D70F64] text-[#D70F64]" : ""}`}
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
              {hasSizes ? (
                <span className="text-[11.5px] font-black text-[#D70F64] leading-tight tabular-nums">
                  {dish.sizes!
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

            {qty > 0 && onUpdateQuantity && !unavailable ? (
              /* Stepper wahi jagah spring se khulta hai jahan Add tha. */
              <motion.div
                initial={reducedMotion ? false : { scale: 0.82, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={springSnappy}
                className="flex items-center bg-[#D70F64] rounded-full shadow-sm p-0.5 shrink-0"
              >
                <motion.button
                  type="button"
                  whileTap={reducedMotion ? undefined : { scale: 0.88 }}
                  onClick={() => onUpdateQuantity(dish.id, qty - 1)}
                  aria-label={`Decrease quantity of ${dish.name}`}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-white cursor-pointer"
                >
                  <Minus className="w-4 h-4" strokeWidth={2.5} />
                </motion.button>
                <motion.span
                  key={qty}
                  initial={reducedMotion ? false : { scale: 1.35 }}
                  animate={{ scale: 1 }}
                  transition={springSnappy}
                  className="text-sm font-black text-white min-w-[22px] text-center tabular-nums"
                >
                  {qty}
                </motion.span>
                <motion.button
                  type="button"
                  whileTap={reducedMotion ? undefined : { scale: 0.88 }}
                  onClick={() => {
                    if (hasSizes) {
                      setSizeDish(dish);
                      setSelectedSize(dish.sizes![0].name);
                    } else {
                      onUpdateQuantity(dish.id, qty + 1);
                    }
                  }}
                  aria-label={`Increase quantity of ${dish.name}`}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" strokeWidth={2.5} />
                </motion.button>
              </motion.div>
            ) : (
              <motion.button
                type="button"
                whileTap={reducedMotion || unavailable ? undefined : { scale: 0.92 }}
                disabled={unavailable}
                onClick={() => {
                  if (needsDetail && onSelectDetail) {
                    onSelectDetail(dish);
                  } else if (hasSizes) {
                    setSizeDish(dish);
                    setSelectedSize(dish.sizes![0].name);
                  } else {
                    onAddToCart(dish, 1);
                  }
                }}
                className={`inline-flex items-center justify-center gap-1 min-h-[40px] px-4 py-2 rounded-full text-xs font-black transition-[color,background-color] duration-180 shrink-0 ${
                  unavailable
                    ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                    : "bg-[#D70F64] hover:bg-[#b80c55] text-white shadow-sm cursor-pointer"
                }`}
              >
                <Plus className="w-4 h-4" />
                {isRestaurantClosed ? "Band hai" : "Add"}
              </motion.button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSelectDetail?.(dish)}
          aria-label={`${dish.name} ki tafseel dekhein`}
          className="w-24 h-24 rounded-xl overflow-hidden shrink-0 border border-slate-100 cursor-pointer p-0"
        >
          <LazyImage src={dish.imageUrl} alt={dish.name} className="w-full h-full" />
        </button>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-40 lg:pb-24">
      {/* Restaurant Hero Banner — scroll par tasveer dheere sikudti/parallax
          hoti hai, back+naam+Band badge upar hat jate hain aur neeche wali
          search+category patti sab se upar chipak jati hai. */}
      <div ref={heroRef} className="relative h-52 sm:h-64 w-full overflow-hidden bg-slate-900">
        <motion.div
          style={reducedMotion ? undefined : { y: heroImgY, scale: heroImgScale }}
          className="absolute inset-0 will-change-transform"
        >
          <LazyImage
            src={heroImage}
            alt={restaurantName}
            className="w-full h-full"
            loading="eager"
          />
        </motion.div>
        {/* Gradient sirf neeche gehra hai jahan naam/chips hain — banner
            ka darmiyan wala hissa saaf dikhta hai, text tasveer ko
            nahi dhakta. */}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/15 to-black/25" />

        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/95 hover:bg-white text-slate-900 font-black text-[11px] shadow-lg active:scale-95 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          {openBadge(true)}
        </div>

        <motion.div
          style={reducedMotion ? undefined : { opacity: heroTextOpacity, y: heroTextY }}
          className="absolute bottom-3 left-3 right-3 text-white will-change-transform"
        >
          <h1 className="text-xl sm:text-2xl font-black tracking-tight leading-tight truncate drop-shadow">
            {restaurantName}
          </h1>
          {/* Chhoti chips ek patti me side par — pehle lambi trust patti
              aur bare chips banner ko dhak dete thay. Bharose wali baat
              (waqt + COD), delivery charge aur timing, teeno chhote
              alfaaz me; jagah kam ho to timing chip dusri line par
              aa jati hai, banner ka darmiyan phir bhi saaf rehta hai. */}
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold text-slate-100">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 backdrop-blur-md border border-white/25 px-2 py-1 whitespace-nowrap">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-pink-200" aria-hidden="true" />
              {deliveryTime} · Paisay khana milne par (COD)
            </span>
            <span className="inline-flex items-center rounded-full bg-white/15 backdrop-blur-md border border-white/25 px-2 py-1 whitespace-nowrap tabular-nums">
              {deliveryFeeShortTextForRestaurant(
                restaurantName,
                findRestaurantStatus(deliverySettings?.restaurantStatuses, restaurantName),
              )}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 backdrop-blur-md border border-white/25 px-2 py-1 whitespace-nowrap">
              <Clock className="w-3.5 h-3.5 text-pink-300" aria-hidden="true" />
              {restaurantHoursText(restaurantName)}
            </span>
            {distanceDisplay && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 backdrop-blur-md border border-white/25 px-2 py-1 whitespace-nowrap text-pink-200">
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                {distanceDisplay}
              </span>
            )}
          </div>
        </motion.div>
      </div>

      <div className="max-w-5xl mx-auto px-4 pt-4 space-y-3">
        {/* Alerts — band honay ki baat upar badge me aa gayi hai
            ("Band hai · 6:00 PM khulega"), yahan wahi dohrana nahi:
            sirf ye ke menu dekh sakte hain, order khulne par hoga. */}
        {(isRestaurantClosed || isRiderRangeExceeded) && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 flex items-center gap-2 text-amber-900 text-[11.5px] font-bold leading-snug">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              {isRestaurantClosed
                ? "Menu dekh sakte hain — order dukaan khulne par karein."
                : "Your pinned location is outside our regular delivery range."}
            </span>
          </div>
        )}

        {/* Search + chipki category patti: scroll par sab se upar chipak
            jati hai (back+naam+Band wali alag patti nahi aati), active chip
            scrollspy se khud badalta hai, tap par section par smooth le
            jati hai. Scroll halat me search ke saath chhota back button
            aa jata hai taake wapas jane ka rasta na khoye. */}
        <div
          id="restaurant-menu-top"
          className="sticky top-2 z-30 mx-1.5 bg-white/95 rounded-[20px] border border-slate-200/70 p-1.5 shadow-[0_4px_16px_rgba(15,23,42,0.07)] space-y-1.5 scroll-mt-2"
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
                className="relative inline-flex items-center justify-center w-9 h-9 min-h-[36px] rounded-full bg-slate-100 hover:bg-slate-200 text-slate-900 active:scale-95 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                {/* Khula/band ka chhota nishan — poora badge nahi, jagah
                    nahi leta, lekin halat samajh aa jati hai. */}
                <span
                  aria-hidden="true"
                  className={`absolute top-0.5 right-0.5 w-2 h-2 rounded-full border border-white ${
                    isRestaurantClosed ? "bg-[#B91C1C]" : "bg-[#15803D]"
                  }`}
                />
              </button>
            </div>
            <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="restaurant-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Khana dhoondein — zinger, pizza, roll..."
              className="w-full h-9 min-h-[36px] pl-9 pr-9 py-1.5 rounded-full bg-slate-100/80 border border-transparent text-base sm:text-[13px] font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#D70F64]/60 focus:bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Search saaf karein"
                className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-full text-slate-500 hover:text-[#D70F64] hover:bg-pink-50 cursor-pointer active:scale-95 transition-transform"
              >
                ×
              </button>
            )}
            </div>
          </div>

          <div
            ref={chipsScrollerRef}
            className="relative flex gap-1.5 overflow-x-auto no-scrollbar"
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
                  className={`relative shrink-0 min-h-[40px] px-3.5 rounded-full text-[11.5px] font-black cursor-pointer active:scale-95 transition-transform ${
                    isActive ? "text-white" : "text-slate-700 hover:text-[#D70F64]"
                  }`}
                >
                  {isActive ? (
                    <motion.span
                      layoutId="restaurant-category-pill"
                      aria-hidden="true"
                      transition={reducedMotion ? { duration: 0 } : springSnappy}
                      className="absolute inset-x-0 inset-y-[3px] rounded-full bg-[#D70F64] shadow-[0_4px_12px_rgba(215,15,100,0.28)]"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 inset-y-[3px] rounded-full bg-slate-100"
                    />
                  )}
                  <span className="relative z-10">{cat === "All" ? "Saare" : cat}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Menu: category sections / skeleton / khali haalat */}
        {visibleCount === 0 && isLoading ? (
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5"
            aria-label="Menu load ho raha hai"
            role="status"
          >
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                aria-hidden="true"
                className="bg-white rounded-2xl border border-slate-200/80 p-3 flex gap-3 shadow-sm"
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
                scrollToCategory("All");
              }}
              className="mt-4 min-h-[44px] px-6 rounded-full bg-[#D70F64] hover:bg-[#b80c55] text-white text-xs font-black cursor-pointer active:scale-95 transition-transform"
            >
              Saara menu dekhein
            </button>
          </div>
        ) : (
          sections.map((section) => (
            <section
              key={section.category}
              id={categorySectionId(section.category)}
              data-category={section.category}
              aria-label={section.category}
              className="scroll-mt-[112px]"
            >
              <h2 className="text-sm sm:text-base font-black tracking-tight text-slate-900 pt-2 pb-2.5">
                {section.category}
                <span className="ml-2 text-[11px] font-bold text-slate-400 tabular-nums">
                  {section.dishes.length} items
                </span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {section.dishes.map((dish, idx) => renderDishCard(dish, idx))}
              </div>
            </section>
          ))
        )}
      </div>

      {/* Size option sheet (Half ½ kg / Full 1 kg wagera, price ke saath) —
          neeche se spring ke saath aati hai, kheench kar ya bahir tap karke
          band hoti hai. */}
      <AnimatePresence>
        {sizeDish && sizeDish.sizes && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55"
            onClick={() => setSizeDish(null)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={`${sizeDish.name} size chunein`}
              initial={reducedMotion ? false : { y: "100%" }}
              animate={{ y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { y: "100%" }}
              transition={springSmooth}
              drag={reducedMotion ? false : "y"}
              dragControls={sizeSheetDrag}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.45 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 90 || info.velocity.y > 480) {
                  setSizeDish(null);
                }
              }}
              className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl px-5 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl will-change-transform"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                onPointerDown={(e) => sizeSheetDrag.start(e)}
                className="sm:hidden -mx-5 px-5 pt-2 pb-3 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
                aria-hidden="true"
              >
                <span className="w-11 h-1.5 rounded-full bg-slate-300" />
              </div>
              <h3 className="text-base font-black text-slate-900 leading-tight break-words">{sizeDish.name}</h3>
              <p className="text-xs text-slate-500 mt-0.5">Size chunein — har size ka price saath likha hai</p>
              <div className="mt-3 space-y-2">
                {sizeDish.sizes.map((sz) => (
                  <button
                    key={sz.name}
                    type="button"
                    onClick={() => setSelectedSize(sz.name)}
                    aria-pressed={selectedSize === sz.name}
                    className={`w-full min-h-[54px] flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl border-2 text-sm font-black transition-[border-color,background-color] duration-180 cursor-pointer active:scale-[0.99] ${
                      selectedSize === sz.name
                        ? "border-[#D70F64] bg-pink-50 text-slate-900"
                        : "border-slate-200 text-slate-700"
                    }`}
                  >
                    <span className="text-left leading-tight break-words">{sz.name}</span>
                    <span className="tabular-nums whitespace-nowrap text-[15px]">Rs. {sz.price}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  const added = onAddToCart(sizeDish, 1, { size: selectedSize });
                  if (added !== false) setSizeDish(null);
                }}
                className="mt-3 w-full min-h-[52px] py-3.5 rounded-2xl bg-[#D70F64] hover:bg-[#b80c55] text-white font-black text-sm active:scale-[0.98] transition-transform cursor-pointer"
              >
                Cart me dalo — Rs. {sizeDish.sizes.find((sz) => sz.name === selectedSize)?.price}
              </button>
              <button
                type="button"
                onClick={() => setSizeDish(null)}
                className="mt-2 w-full py-2.5 rounded-2xl text-slate-500 font-bold text-sm cursor-pointer"
              >
                Band karo
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Cart Bar — urti tasveer ka nishana yahi hai
          (data-cart-target), utarne par uchhalta hai, total ghumta hai. */}
      {cartCountTotal > 0 && (
        <div
          data-cart-target="mobile"
          className="fixed bottom-[calc(94px+env(safe-area-inset-bottom))] lg:bottom-4 left-4 right-4 z-[45] max-w-lg mx-auto"
        >
          <button
            type="button"
            onClick={onViewCart}
            className="w-full min-h-[52px] py-3.5 px-5 rounded-2xl bg-[#D70F64]/95 backdrop-blur-md border border-white/25 hover:bg-[#b80c55] text-white shadow-xl shadow-pink-600/30 flex items-center justify-between font-black text-sm active:scale-[0.98] transition-[background-color,transform] duration-180 cursor-pointer"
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
