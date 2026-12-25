import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Search,
  ShieldCheck,
  Clock,
  ShoppingBag,
  AlertTriangle,
  MapPin,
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
} from "../config/siteConfig";
import { findRestaurantStatus, matchesFoodSearch } from "../utils/catalogNormalizer";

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
  const heroImage = restaurantConfig?.imageUrl || restaurantConfig?.bgImageUrl ||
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
    />
  );

  return (
    <div className="min-h-screen pb-40 text-zinc-900 lg:pb-24" style={{ background: "radial-gradient(120% 55% at 0% 0%, rgba(226,27,112,0.10), transparent 55%), radial-gradient(120% 50% at 100% 16%, rgba(255,46,125,0.48), transparent 55%), radial-gradient(140% 65% at 50% 112%, rgba(255,80,40,0.45), transparent 60%), linear-gradient(160deg, #0b0407 0%, #1a0710 42%, #2b0a18 68%, #0b0407 100%)", backgroundAttachment: "fixed" }}><header className="hidden"><div className="max-w-5xl mx-auto flex items-center gap-3 px-4 py-3"><button type="button" onClick={onBack} aria-label="Back" className="shrink-0 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#e21b70] shadow-[0_8px_20px_rgba(226,27,112,0.45)] text-white active:scale-95 cursor-pointer"><ArrowLeft className="h-5 w-5" /></button><div className="min-w-0 flex-1"><h1 className="truncate text-[19px] font-black leading-tight tracking-tight">{restaurantName}</h1><p className="truncate text-[11px] font-semibold text-white/85">{deliveryTime} - Paisay khana milne par (COD)</p></div>{openBadge(true)}</div></header>
      {/* Restaurant Hero Banner — scroll par tasveer dheere sikudti/parallax
          hoti hai, back+naam+Band badge upar hat jate hain aur neeche wali
          search+category patti sab se upar chipak jati hai. */}
      <div ref={heroRef} className="relative h-44 sm:h-60 w-full overflow-visible bg-pink-50">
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
        {/* Gradient sirf neeche gehra hai jahan naam/chips hain — banner
            ka darmiyan wala hissa saaf dikhta hai, text tasveer ko
            nahi dhakta. */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-black/20" />

        <div className="absolute inset-x-4 top-3 z-10 flex items-center justify-between">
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
          className="absolute inset-x-0 top-full z-10 mx-auto max-w-5xl px-4 pt-3"> <h1 className="absolute -top-12 left-4 max-w-[92%] truncate text-[26px] font-black leading-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)] sm:text-3xl">
            {restaurantName}
          </h1>
          {/* Chhoti chips ek patti me side par — pehle lambi trust patti
              aur bare chips banner ko dhak dete thay. Bharose wali baat
              (waqt + COD), delivery charge aur timing, teeno chhote
              alfaaz me; jagah kam ho to timing chip dusri line par
              aa jati hai, banner ka darmiyan phir bhi saaf rehta hai. */}
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold text-slate-100">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#e21b70] shadow-[0_8px_20px_rgba(226,27,112,0.45)] backdrop-blur-md border border-white/25 px-2 py-1 whitespace-nowrap">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-pink-200" aria-hidden="true" />
              {deliveryTime} · Paisay khana milne par (COD)
            </span>
            <span className="inline-flex items-center rounded-full bg-[#e21b70] shadow-[0_8px_20px_rgba(226,27,112,0.45)] backdrop-blur-md border border-white/25 px-2 py-1 whitespace-nowrap tabular-nums">
              {deliveryFeeShortTextForRestaurant(
                restaurantName,
                findRestaurantStatus(deliverySettings?.restaurantStatuses, restaurantName),
              )}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#e21b70] shadow-[0_8px_20px_rgba(226,27,112,0.45)] backdrop-blur-md border border-white/25 px-2 py-1 whitespace-nowrap">
              <Clock className="w-3.5 h-3.5 text-pink-300" aria-hidden="true" />
              {restaurantHoursText(restaurantName)}
            </span>
            {distanceDisplay && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#e21b70] shadow-[0_8px_20px_rgba(226,27,112,0.45)] backdrop-blur-md border border-white/25 px-2 py-1 whitespace-nowrap text-pink-200">
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                {distanceDisplay}
              </span>
            )}
          </div>
        </motion.div>
      </div>

      <div className="max-w-5xl mx-auto px-4 pt-20 sm:pt-14 space-y-3">
        {/* Alerts — band honay ki baat upar badge me aa gayi hai
            ("Band hai · 6:00 PM khulega"), yahan wahi dohrana nahi:
            sirf ye ke menu dekh sakte hain, order khulne par hoga. */}
        {(isRestaurantClosed || isRiderRangeExceeded) && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 flex items-center gap-2 text-amber-900 text-[13px] font-bold leading-snug">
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
          className="sticky top-2 z-30 mx-1.5 space-y-1.5 rounded-[20px] border border-pink-100 bg-white/95 shadow-sm p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] backdrop-blur-md scroll-mt-2"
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
                className="relative inline-flex min-h-[40px] w-10 items-center justify-center rounded-full bg-white text-white hover:bg-[#7a0030] active:scale-95 cursor-pointer"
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
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              id="restaurant-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Khana dhoondein — zinger, pizza, roll..."
              className="h-10 min-h-[40px] w-full rounded-full border border-pink-200 bg-pink-50/60 text-zinc-900 placeholder:text-zinc-400 py-1.5 pl-9 pr-9 text-base font-semibold text-white placeholder:text-white/40 focus:border-[#e21b70] focus:outline-none sm:text-[13px]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Search saaf karein"
                className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-white/55 hover:bg-[#7a0030]/50 hover:text-[#e21b70] cursor-pointer active:scale-95 transition-transform"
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
                  className={`relative shrink-0 min-h-[40px] px-3.5 rounded-full text-[13px] font-black cursor-pointer active:scale-95 transition-transform ${
                    isActive ? "text-white" : "text-zinc-600 hover:text-[#e21b70]"
                  }`}
                >
                  {isActive ? (
                    <motion.span
                      layoutId="restaurant-category-pill"
                      aria-hidden="true"
                      transition={reducedMotion ? { duration: 0 } : springSnappy}
                      className="absolute inset-x-0 inset-y-[3px] rounded-full bg-[#e21b70] shadow-[0_4px_14px_rgba(122,0,48,0.55)]"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 inset-y-[3px] rounded-full border border-pink-100 bg-pink-50"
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
            className="grid grid-cols-1 gap-3.5 lg:grid-cols-2"
            aria-label="Menu load ho raha hai"
            role="status"
          >
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                aria-hidden="true"
                className="flex gap-3 rounded-2xl border border-pink-100 bg-white p-3 shadow-sm"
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
          <div className="rounded-3xl border border-pink-100 bg-white px-6 py-12 text-center">
            <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full border border-[#7a0030] bg-white">
              <Search className="h-6 w-6 text-[#e21b70]" aria-hidden="true" />
            </span>
            <p className="text-base font-black text-zinc-900">
              {searchQuery
                ? `"${searchQuery}" yahan nahi mila`
                : "Is category me abhi koi item nahi"}
            </p>
            <p className="mt-1.5 text-xs font-medium leading-relaxed text-zinc-500">
              Zinger, pizza, roll ya broast likh kar dekhein, ya saara menu
              khol lein.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                scrollToCategory("All");
              }}
              className="mt-4 min-h-[44px] rounded-full bg-[#e21b70] px-6 text-xs font-black text-white transition-transform hover:bg-[#e6005f] active:scale-95"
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
              <h2 className="mt-2 flex items-center gap-2 rounded-2xl border border-pink-100 bg-white text-zinc-900 px-3 py-2.5 text-[16px] font-black tracking-tight text-white backdrop-blur sm:text-base">
                {section.category}
                <span className="ml-2 text-[11px] font-bold tabular-nums text-zinc-400">
                  {section.dishes.length} items
                </span>
              </h2>
              <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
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
          className="fixed bottom-[calc(94px+env(safe-area-inset-bottom))] lg:bottom-4 right-4 left-auto z-[45] w-fit max-w-[calc(100vw-2rem)] max-w-lg mx-auto"
        >
          <button
            type="button"
            onClick={onViewCart}
            className="flex min-h-[44px] w-auto px-4 text-sm items-center justify-between rounded-2xl border border-white/20 bg-[#e21b70] px-5 py-3.5 text-sm font-black text-white shadow-xl shadow-[#7a0030]/50 backdrop-blur-md transition-[background-color,transform] duration-180 hover:bg-[#e6005f] active:scale-[0.98] cursor-pointer"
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
