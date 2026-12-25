import React, { useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { springSnappy } from "../utils/motion";
import { GroceryCategory, GroceryProduct, GroceryOrderItem } from "../types";
import { Check, Package, Plus, Minus, ChevronDown, ChevronRight, Lock, UtensilsCrossed } from "lucide-react";
import { GROCERY_LOCKED, HIDE_GROCERY_FROM_USERS } from "../config/siteConfig";
import useLazyBatchLoad from "../hooks/useLazyBatchLoad";
import { useBackStackLayer } from "../hooks/useBackStack";
import GroceryProductDetailModal from "./GroceryProductDetailModal";
import { GROCERY_CATEGORY_VISUALS } from "../data/ownerGroceryCatalog";

interface GroceryModuleProps {
  categories: GroceryCategory[];
  products: GroceryProduct[];
  isLoading?: boolean;
  onAddToCart: (product: GroceryProduct, quantity?: number) => void;
  cartItems: GroceryOrderItem[];
  onUpdateCartQuantity: (productId: string, quantity: number) => void;
  onRemoveFromCart: (productId: string) => void;
  searchQuery: string;
  // Deep-link / route support: e.g. /pharmacy opens with the Medicine &
  // Pharmacy category (gcat_medicine) pre-selected.
  initialCategoryId?: string;
  // Controlled category / catalog state (lifted to App so the mobile
  // back-button controller can step back out of a grocery category
  // instead of jumping straight to the homepage).
  selectedCategoryId: string;
  onSelectCategory: (id: string) => void;
  showAllCatalog: boolean;
  onSetShowAllCatalog: (v: boolean) => void;
  // OPTIONAL — shop navigation (FoodpandaRestaurantPage-style onOpenShop in
  // App.tsx: setSelectedRestaurant(shopName) + scroll to top). App.tsx does
  // NOT pass this today, so the featured card falls back to the existing
  // grocery navigation (onSelectCategory). Only wire it once real grocery
  // shops exist — a grocery category name sent to setSelectedRestaurant
  // would open an empty food-restaurant page (see GROCERY_NOTES.md).
  onOpenShop?: (shopName: string) => void;
  onBackToFood?: () => void;
}

// ---------------------------------------------------------------------------
// Carroto-style redesign (Nov 2026). Same props / state / callbacks as the
// original GroceryModule — presentation only, plus the NEW featured slot.
// Header + search bar live in App.tsx (searchQuery arrives debounced here),
// so this file starts at the banner carousel.
//
// NO-CLIP RULE (user complaint): every horizontal-scroll row uses the same
// pattern — outer `overflow-x-auto scrollbar-none`, inner `flex w-max px-4`.
// The px-4 lives on the INNER flex (inside the scrollable content), so the
// first and last cards are fully visible and reachable at 390px. NO
// negative margins anywhere. Page sections use matching px-4.
// ---------------------------------------------------------------------------

// Short factual one-liners per category (generic category copy only — no
// product, price or offer claims; see GROCERY_NOTES.md).
const CATEGORY_DESCRIPTIONS: Record<string, string> = {
  gcat_rashan: "Daily staples — rice, atta, sugar & more for every home.",
  gcat_oil_ghee: "Cooking oils & ghee for everyday cooking.",
  gcat_spices: "Whole & ground spices and masalas for Dadu kitchens.",
  gcat_bakery: "Bread, jam, custard & breakfast essentials.",
  gcat_dairy: "Milk, cream, tea whiteners & baby milk.",
  gcat_tea_coffee: "Patti, tea bags & coffee for your daily chai.",
  gcat_cigarettes: "Cigarettes — available brands in Dadu.",
  gcat_snacks_beverages: "Chips, biscuits, juices & cold drinks.",
  gcat_personal_care: "Soap, shampoo, toothpaste & daily care.",
  gcat_cleaning_laundry: "Detergents, dishwash & toilet cleaners.",
  gcat_mother_baby: "Diapers, baby food & baby care essentials.",
  gcat_feminine_care: "Sanitary pads & personal care essentials.",
  gcat_medicine: "Common OTC medicines & pharmacy essentials.",
  gcat_ronin: "Chargers, cables, handsfree & power banks.",
};

function GroceryProductImage({
  product,
  categoryName,
  eager = false,
}: {
  product: GroceryProduct;
  categoryName: string;
  eager?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const visual = GROCERY_CATEGORY_VISUALS[product.categoryId] || {
    accentBg: "",
    accentText: "text-[#D70F64] dark:text-pink-300",
    badge: categoryName || "Mart",
  };

  const initials = (product.name || "DF")
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("");

  const packLabel = product.unit && product.unit !== "—" ? product.unit : "Pack";

  if (!product.imageUrl || imgFailed) {
    return (
      <div className="w-full h-full bg-[#efe9df] dark:bg-[#191922] flex flex-col items-center justify-center p-3 text-center relative overflow-hidden select-none">
        <div className="w-12 h-12 rounded-2xl bg-[#fdfbf7] dark:bg-[#14141A] border border-[#e8e2d6] dark:border-[#272733] shadow-xs flex items-center justify-center mb-1.5 relative">
          <Package className="w-6 h-6 text-[#5e554a] dark:text-[#A1A1B2]" strokeWidth={1.5} aria-hidden="true" />
          <span className="absolute -bottom-1 -right-1 bg-[#D70F64] text-white text-[8px] font-semibold px-1 py-0.5 rounded leading-none">
            {initials || "DF"}
          </span>
        </div>
        <span className={`text-[9.5px] font-semibold tracking-wider line-clamp-1 ${visual.accentText}`}>
          {visual.badge}
        </span>
        <span className="text-[9px] font-medium text-[#5A5A6B] dark:text-[#A1A1B2] mt-0.5">
          Dadu Mart · {packLabel}
        </span>
      </div>
    );
  }

  return (
    <img
      src={product.imageUrl}
      alt={product.name}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : "auto"}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className="relative w-full h-full object-contain p-2 transition-transform duration-180 group-hover:scale-105"
    />
  );
}

function CategoryTileThumb({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <Package className="w-6 h-6 text-[#5e554a] dark:text-[#A1A1B2]" strokeWidth={1.5} aria-hidden="true" />;
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover"
    />
  );
}

export default function GroceryModule({
  categories = [],
  products = [],
  isLoading = false,
  onAddToCart,
  cartItems = [],
  onUpdateCartQuantity,
  searchQuery = "",
  initialCategoryId,
  selectedCategoryId,
  onSelectCategory,
  showAllCatalog,
  onSetShowAllCatalog,
  onOpenShop,
  onBackToFood,
}: GroceryModuleProps) {
  // Batch limit for the product grid (24 vs all). Kept internal: it is a
  // display concern (e.g. "Show all N items" while searching), not a
  // navigation sub-view, so the back-button controller does not need it.
  const [showAllInCategory, setShowAllInCategory] = useState<boolean>(Boolean(initialCategoryId));
  // Product detail modal — opens when a product card is tapped (user 28 Nov:
  // "detail ho, product kisi pe bhi click kre to"). Shows the photo gallery
  // (2–3 pics), name, pack, price and Add to Cart.
  const [selectedProduct, setSelectedProduct] = useState<GroceryProduct | null>(null);
  // Carroto grid: collapsed shows 6 tiles, "View All Categories" expands.
  const [showAllCategories, setShowAllCategories] = useState(false);
  useBackStackLayer(showAllCategories, "grocery-all-categories", () => setShowAllCategories(false));
  useBackStackLayer(!!selectedProduct, "grocery-product-detail", () => setSelectedProduct(null));
  // Reduced motion: micro-interactions become instant state changes.
  const reduceMotion = useReducedMotion();

  // Pharmacy route (mobile-UX finding F2, fix 27 Nov 2026): App passes
  // initialCategoryId="gcat_medicine" only on /pharmacy, so this is the
  // route signal — the grocery banner must not render there.
  const isPharmacy = initialCategoryId === "gcat_medicine";

  // Follow route changes (e.g. /grocery -> /pharmacy) while the module stays mounted.
  React.useEffect(() => {
    onSelectCategory(initialCategoryId || "All");
    setShowAllInCategory(Boolean(initialCategoryId));
    onSetShowAllCatalog(false);
  }, [initialCategoryId]);

  // On /pharmacy show ONLY the medicine category tile — the full grocery
  // row let users switch to Rashan etc. while the header still said
  // "Pharmacy" (audit 28 Nov #10).
  const activeCategories = useMemo(() => {
    const seen = new Set<string>();
    return categories
      .filter((c) => c.isAvailable !== false)
      .filter((c) => !isPharmacy || c.id === "gcat_medicine")
      .sort((a, b) => (a.position ?? 99) - (b.position ?? 99))
      .filter((c) => {
        if (!c.id || seen.has(c.id)) return false;
        seen.add(c.id);
        return true;
      });
  }, [categories, isPharmacy]);

  const uniqueProducts = useMemo(() => {
    const seen = new Set<string>();
    return products.filter((p) => {
      if (!p.id || seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  }, [products]);

  const categoryNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of activeCategories) map[c.id] = c.name;
    return map;
  }, [activeCategories]);

  const activeCategoryIdList = useMemo(
    () => activeCategories.map((c) => c.id),
    [activeCategories]
  );

  const countByCategory = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of uniqueProducts) {
      counts[p.categoryId] = (counts[p.categoryId] || 0) + 1;
    }
    return counts;
  }, [uniqueProducts]);

  const categoryThumb = useMemo(() => {
    const map: Record<string, string> = {};
    for (const cat of activeCategories) {
      const first = uniqueProducts.find((p) => p.categoryId === cat.id && p.imageUrl);
      if (first?.imageUrl) map[cat.id] = first.imageUrl;
    }
    return map;
  }, [activeCategories, uniqueProducts]);

  // NEW / FEATURED SLOT — data rule (see GROCERY_NOTES.md):
  // the available category with the highest `position` (most recently
  // added to the catalogue) that has at least 1 product. With the current
  // catalogue that is Ronin Accessories (position 14, added 28 Nov 2026).
  // Hidden on /pharmacy and whenever no category qualifies (renders
  // nothing — no placeholder, no hardcoded name).
  const featuredCategory = useMemo(() => {
    if (isPharmacy) return null;
    const withItems = activeCategories.filter((c) => (countByCategory[c.id] || 0) > 0);
    if (withItems.length === 0) return null;
    return [...withItems].sort((a, b) => (b.position ?? 99) - (a.position ?? 99))[0];
  }, [isPharmacy, activeCategories, countByCategory]);

  const openCategory = (id: string) => {
    onSelectCategory(id);
    setShowAllInCategory(true);
    onSetShowAllCatalog(false);
    document.getElementById("grocery-products")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Featured tap: reuse the app's existing shop navigation when App passes
  // onOpenShop (FoodpandaRestaurantPage-style callback); otherwise use the
  // existing grocery category navigation — the correct destination for a
  // grocery category, whose "shop page" is its product list.
  const openFeatured = () => {
    if (!featuredCategory) return;
    if (onOpenShop) {
      onOpenShop(featuredCategory.name);
      return;
    }
    openCategory(featuredCategory.id);
  };

  const filteredProducts = useMemo(() => {
    const q = (searchQuery || "").trim().toLowerCase();
    return uniqueProducts.filter((p) => {
      const matchesCategory =
        q.length > 0 || selectedCategoryId === "All" || p.categoryId === selectedCategoryId;
      const isCategoryEnabled =
        activeCategoryIdList.length === 0 || activeCategoryIdList.includes(p.categoryId);
      const matchesSearch =
        !q ||
        (p.name || "").toLowerCase().includes(q) ||
        (p.description || "").toLowerCase().includes(q) ||
        (p.unit || "").toLowerCase().includes(q);

      return matchesCategory && isCategoryEnabled && matchesSearch;
    });
  }, [uniqueProducts, selectedCategoryId, activeCategoryIdList, searchQuery]);

  const { visibleItems, hasMore, observerTargetRef } = useLazyBatchLoad<GroceryProduct>(
    filteredProducts,
    showAllInCategory ? Math.max(filteredProducts.length, 100) : 24
  );

  const getProductQuantityInCart = (prodId: string) => {
    const item = cartItems.find((i) => i.productId === prodId);
    return item ? item.quantity : 0;
  };

  // Grouped category view for "All": each category gets its own section (no mixed list).
  const isGroupedView = selectedCategoryId === "All" && !(searchQuery || "").trim() && !showAllCatalog;
  const groupedSections = useMemo(() => {
    if (!isGroupedView) return [] as { id: string; name: string; count: number; items: GroceryProduct[] }[];
    return activeCategories
      .map((cat) => {
        const items = uniqueProducts.filter((p) => p.categoryId === cat.id);
        return {
          id: cat.id,
          name: cat.name,
          count: items.length,
          items: items.slice(0, 8),
        };
      })
      .filter((s) => s.count > 0);
  }, [isGroupedView, activeCategories, uniqueProducts]);

  // Category grid tiles: "All items" first, then the real categories in
  // position order. Collapsed = first 6 tiles (screenshot 3); the
  // "View All Categories" pill expands to the full grid (screenshot 4).
  const gridTiles = useMemo(() => {
    const tiles: { id: string; name: string; imageUrl?: string; count: number }[] = [
      {
        id: "All",
        name: "All items",
        imageUrl: "/images/home/grocery-basket.jpg",
        count: products.length,
      },
      ...activeCategories.map((cat) => ({
        id: cat.id,
        name: cat.name,
        imageUrl: cat.imageUrl || categoryThumb[cat.id],
        count: countByCategory[cat.id] || 0,
      })),
    ];
    return tiles;
  }, [activeCategories, categoryThumb, countByCategory, products.length]);

  const visibleTiles = showAllCategories ? gridTiles : gridTiles.slice(0, 6);

  // Carroto-style product card: white rounded card, size pill top-right,
  // red "% off" pill top-left when discounted, red price + strikethrough
  // old price, name + pack below. Tap opens the detail modal; the
  // bottom-right + / stepper is the original add-to-cart behaviour.
  // `inRow` = fixed-width card inside a horizontal-scroll row; otherwise
  // full-width inside the 2-col grid.
  const renderProductCard = (p: GroceryProduct, eager = false, inRow = false) => {
    const qty = getProductQuantityInCart(p.id);
    const isOutOfStock = !p.isAvailable || p.stock <= 0;
    const hasDiscount = p.discountPrice && p.discountPrice < p.price;
    const displayPrice = hasDiscount ? p.discountPrice : p.price;
    const packLabel = p.unit && p.unit !== "—" ? p.unit : "Standard Pack";
    const discountPct = hasDiscount
      ? Math.round(((p.price - p.discountPrice!) / p.price) * 100)
      : 0;

    return (
      <motion.div
        key={p.id}
        initial={reduceMotion ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        whileHover={reduceMotion ? undefined : { y: -2 }}
        transition={springSnappy}
        onClick={() => setSelectedProduct(p)}
        className={`bg-white dark:bg-[#1B1B24] rounded-3xl overflow-hidden shadow-[0_1px_4px_rgba(0,0,0,0.07)] hover:shadow-md transition-shadow duration-180 flex flex-col relative group border border-[#f0f0f0] dark:border-[#2A2A35] cursor-pointer ${
          inRow ? "w-[164px] sm:w-[180px] shrink-0 snap-start" : "w-full"
        }`}
      >
        <div className="relative aspect-square bg-[#f7f7f7] dark:bg-[#23232E] shrink-0 select-none overflow-hidden">
          <GroceryProductImage product={p} categoryName={categoryNameMap[p.categoryId] || "Grocery"} eager={eager} />
          {hasDiscount && (
            <span className="absolute top-2 left-2 z-10 text-[11px] font-bold text-white bg-[#E21B70] px-2 py-0.5 rounded-full shadow-sm">
              {`${discountPct}% off`}
            </span>
          )}
          {p.unit && p.unit !== "—" && (
            <span className="absolute top-2 right-2 z-10 text-[11px] font-bold text-[#8a6d00] bg-[#FFF3C4] border border-[#F5E3A8] px-2 py-0.5 rounded-full shadow-sm">
              {p.unit}
            </span>
          )}
          {GROCERY_LOCKED ? (
            <span className="absolute inset-0 z-10 bg-black/35 flex flex-col items-center justify-center gap-1 text-white" aria-label="Locked">
              <span className="w-11 h-11 rounded-full bg-black/55 flex items-center justify-center shadow-lg">
                <Lock className="w-5 h-5" strokeWidth={2.5} />
              </span>
              <span className="text-[10px] font-black uppercase tracking-wider bg-black/55 px-2.5 py-1 rounded-full">Locked</span>
            </span>
          ) : isOutOfStock ? (
            <span className="absolute bottom-2 right-2 z-10 text-[10px] font-semibold text-[#717185] px-2.5 py-1.5 rounded-full bg-white/95 dark:bg-[#14141A]/95 shadow-md">
              Out of stock
            </span>
          ) : qty > 0 ? (
            <motion.div
              initial={reduceMotion ? false : { scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={springSnappy}
              className="absolute bottom-2 right-2 z-10 flex items-center bg-white dark:bg-[#14141A] rounded-full shadow-md border border-black/5 p-0.5"
            >
              <motion.button
                type="button"
                whileTap={reduceMotion ? undefined : { scale: 0.88 }}
                onClick={(e) => { e.stopPropagation(); onUpdateCartQuantity(p.id, qty - 1); }}
                aria-label="Decrease quantity"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#E21B70] hover:bg-[#FDE7F0] dark:hover:bg-[#2A121D] cursor-pointer"
              >
                <Minus className="w-4 h-4" strokeWidth={2.5} />
              </motion.button>
              <motion.span
                key={qty}
                initial={reduceMotion ? false : { scale: 1.35 }}
                animate={{ scale: 1 }}
                transition={springSnappy}
                className="text-sm font-bold text-[#14141A] dark:text-white min-w-[20px] text-center"
              >
                {qty}
              </motion.span>
              <motion.button
                type="button"
                whileTap={reduceMotion ? undefined : { scale: 0.88 }}
                onClick={(e) => { e.stopPropagation(); onUpdateCartQuantity(p.id, qty + 1); }}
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
              onClick={(e) => { e.stopPropagation(); onAddToCart(p); }}
              aria-label={`Add ${p.name} to cart`}
              className="absolute bottom-2 right-2 z-10 w-10 h-10 rounded-full bg-white dark:bg-[#14141A] text-[#14141A] dark:text-white flex items-center justify-center cursor-pointer shadow-lg border border-black/5 active:scale-95"
            >
              <Plus className="w-5 h-5" strokeWidth={2.5} />
            </motion.button>
          )}
        </div>

        <div className="p-2.5 sm:p-3 flex-1 flex flex-col gap-0.5">
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span className="text-base sm:text-lg font-extrabold text-[#E21B70] dark:text-[#FF4D94]">
              {`Rs. ${displayPrice}`}
            </span>
            {hasDiscount && (
              <span className="text-xs text-[#9a9aad] dark:text-[#717185] line-through">
                {`Rs. ${p.price}`}
              </span>
            )}
          </div>
          <h4
            title={p.name}
            className="font-semibold text-[#14141A] dark:text-[#F5F5F8] text-[13px] sm:text-sm leading-snug line-clamp-2 mt-0.5"
          >
            {p.name}
          </h4>
          <span className="block text-[11px] sm:text-xs text-[#717185] dark:text-[#A1A1B2] line-clamp-1">
            {packLabel}
          </span>
        </div>
      </motion.div>
    );
  };

  const roninCount = countByCategory["gcat_ronin"] || 0;

  // When Admin has Grocery turned OFF / locked, do NOT render or request ANY
  // grocery item photos, promo banners, category thumbnails, or product grids
  // so zero bytes load on user devices until Grocery is turned back ON.
  if (HIDE_GROCERY_FROM_USERS || GROCERY_LOCKED) {
    return (
      <div className="bg-[#F7F4EE] dark:bg-[#0B0B0F] text-[#1F1B16] dark:text-[#F5F5F8] min-h-[65vh] px-4 py-12 flex items-center justify-center">
        <div className="w-full max-w-md rounded-3xl border border-[#E8E2D6] dark:border-[#272733] bg-[#FDFBF7] dark:bg-[#14141A] p-7 text-center shadow-sm space-y-4">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-[#FFF0F5] dark:bg-[#2A101B] text-[#D70F64] dark:text-[#FF4D94] flex items-center justify-center">
            <Lock className="w-7 h-7" strokeWidth={2.2} aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-xl font-extrabold tracking-tight text-[#1F1B16] dark:text-[#F5F5F8]">
              {isPharmacy ? "Pharmacy abhi band hai" : "Groceries abhi band hain"}
            </h2>
            <p className="text-sm font-medium leading-relaxed text-[#5E554A] dark:text-[#A1A1B2]">
              Admin ne filhal grocery section band rakha hai. Jab dobara ON hoga, saare items aur photos yahan nazar aa jayenge.
            </p>
          </div>
          {onBackToFood && (
            <button
              type="button"
              onClick={onBackToFood}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#D70F64] hover:bg-[#B80C54] px-6 py-2.5 text-sm font-extrabold text-white shadow-sm transition-transform duration-150 active:scale-95 cursor-pointer"
            >
              <UtensilsCrossed className="w-4 h-4" aria-hidden="true" />
              Food Delivery dekhein
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-transparent dark:bg-[#0B0B0F] text-[#14141A] dark:text-[#F5F5F8] min-h-screen py-3 sm:py-4 transition-colors duration-200 animate-slide-screen">
      <div className="max-w-7xl mx-auto space-y-4 sm:space-y-5">
        {/* Banner carousel (grocery) / single banner (pharmacy).
            Existing site images only — no dailymartdadu.com images.
            No-clip pattern: outer overflow-x-auto, inner flex w-max px-4. */}
        {isPharmacy ? (
          <div className="px-4">
            <div className="relative overflow-hidden rounded-[28px] shadow-[0_12px_28px_rgba(0,0,0,0.10)] min-h-[210px] sm:min-h-[230px]">
              <img
                src="/images/grocery/dettol-antiseptic-liquid-100ml.jpg"
                alt="Medicines available for delivery from Dadu Food"
                className="absolute inset-0 w-full h-full object-cover object-center"
                loading="eager"
                fetchPriority="high"
                decoding="async"
              />
              <div
                className="absolute inset-0 bg-gradient-to-r from-[#1A0A12]/95 via-[#1A0A12]/60 to-transparent"
                aria-hidden="true"
              />
              <div className="relative z-10 p-5 sm:p-7 max-w-[56%] sm:max-w-[58%]">
                <h2 className="text-[24px] sm:text-4xl font-medium tracking-tight text-white leading-[1.08] mt-2.5">
                  Medicine Delivered{" "}
                  <span className="text-white">Fast in Dadu</span>
                </h2>
                <p className="flex items-center gap-3 text-xs sm:text-sm text-white font-semibold mt-2.5 flex-wrap">
                  <span className="inline-flex items-center gap-1">
                    <Check className="w-4 h-4 text-white" strokeWidth={1.5} aria-hidden="true" /> Genuine
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Check className="w-4 h-4 text-white" strokeWidth={1.5} aria-hidden="true" /> Quality
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Check className="w-4 h-4 text-white" strokeWidth={1.5} aria-hidden="true" /> Affordable
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() =>
                    document.getElementById("grocery-products")?.scrollIntoView({ behavior: "smooth", block: "start" })
                  }
                  className="mt-3.5 inline-flex items-center gap-1.5 bg-white text-[#14141A] font-semibold text-xs sm:text-sm px-4 py-2.5 min-h-[44px] rounded-full shadow-md hover:bg-pink-50 transition-transform duration-180 active:scale-[0.97] active:brightness-110 cursor-pointer"
                >
                  Shop now <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto scrollbar-none">
            <div className="flex w-max gap-3 px-4">
              {/* Slide 1 — grocery hero. Offer line is a REAL Dadu Food
                  delivery charge rule (Rs. 120 below Rs. 500, Rs. 70 at Rs. 300+, no free delivery). */}
              <div className="relative overflow-hidden rounded-[28px] shadow-[0_12px_28px_rgba(0,0,0,0.10)] min-h-[210px] sm:min-h-[230px] w-[86vw] max-w-[420px] sm:w-[560px] shrink-0 snap-start">
                <img
                  src="/images/home/grocery-basket.jpg"
                  alt="Fresh groceries in a Dadu Food basket"
                  className="absolute inset-0 w-full h-full object-cover object-center"
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-[#1A0A12]/90 via-[#1A0A12]/35 to-transparent"
                  aria-hidden="true"
                />
                <div className="absolute inset-x-0 bottom-0 z-10 p-5 sm:p-6">
                  <h2 className="text-[22px] sm:text-3xl font-extrabold tracking-tight text-white leading-[1.12]">
                    Daily Groceries Delivered Fast in Dadu
                  </h2>
                  <p className="text-sm sm:text-base text-white font-bold mt-1">
                    Delivery Rs. 120 (Rs. 500 se kam) · Rs. 70 (Rs. 500 ya zyada) — free delivery nahi hai
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      document.getElementById("grocery-products")?.scrollIntoView({ behavior: "smooth", block: "start" })
                    }
                    className="mt-3 inline-flex items-center gap-1.5 bg-white text-[#14141A] font-semibold text-xs sm:text-sm px-4 py-2.5 min-h-[44px] rounded-full shadow-md hover:bg-pink-50 transition-transform duration-180 active:scale-[0.97] active:brightness-110 cursor-pointer"
                  >
                    Shop now <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Slide 2 — Ronin Accessories (its OWN separate option, user
                  28 Nov: "unki option bilkul alag ho"). Previously a
                  standalone banner below the hero; now slide 2 of the
                  carousel so the second banner peeks, per the spec. */}
              {activeCategories.some((c) => c.id === "gcat_ronin") && (
                <button
                  type="button"
                  onClick={() => openCategory("gcat_ronin")}
                  className="relative overflow-hidden rounded-[28px] shadow-[0_12px_28px_rgba(0,0,0,0.10)] min-h-[210px] sm:min-h-[230px] w-[86vw] max-w-[420px] sm:w-[560px] shrink-0 snap-start text-left cursor-pointer group"
                >
                  <img
                    src="/images/grocery/ronin-r-29-handsfree.jpg"
                    alt="Ronin Accessories — chargers, cables and handsfree"
                    className="absolute inset-0 w-full h-full object-cover object-center group-active:scale-[1.02] transition-transform duration-300"
                    loading="lazy"
                    decoding="async"
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-[#1A0A12]/90 via-[#1A0A12]/35 to-transparent"
                    aria-hidden="true"
                  />
                  <div className="absolute inset-x-0 bottom-0 z-10 p-5 sm:p-6">
                    <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-white bg-[#E21B70] px-2.5 py-1 rounded-full">
                      New
                    </span>
                    <h3 className="text-[22px] sm:text-3xl font-extrabold text-white leading-[1.12] mt-2">
                      Ronin Accessories
                    </h3>
                    <p className="text-sm sm:text-base text-white/90 font-semibold mt-1">
                      Chargers · Cables · Handsfree{roninCount > 0 ? ` · ${roninCount} products` : ""}
                    </p>
                    <span className="mt-3 inline-flex items-center gap-1.5 bg-white text-[#14141A] font-semibold text-xs sm:text-sm px-4 py-2.5 min-h-[44px] rounded-full shadow-md">
                      Shop Ronin <ChevronRight className="w-4 h-4" />
                    </span>
                  </div>
                </button>
              )}
            </div>
          </div>
        )}

        {/* NEW / FEATURED SLOT — just under the banner, above Explore
            Categories. Data-driven (highest-position available category
            with ≥1 product); renders nothing when nothing qualifies. */}
        {featuredCategory && (
          <section aria-label="New on Dadu Food">
            <div className="px-4 flex items-center justify-between gap-2 mb-2">
              <h3 className="text-base sm:text-lg font-extrabold text-[#14141A] dark:text-[#F5F5F8]">
                New on Dadu Food
              </h3>
              <span className="text-[11px] font-bold uppercase tracking-wider text-white bg-[#E21B70] px-2.5 py-1 rounded-full">
                New
              </span>
            </div>
            <div className="overflow-x-auto scrollbar-none">
              <div className="flex w-max gap-3 px-4">
                <button
                  type="button"
                  onClick={openFeatured}
                  className="w-[320px] max-w-[85vw] shrink-0 snap-start bg-white dark:bg-[#1B1B24] rounded-3xl border border-[#ececec] dark:border-[#2A2A35] shadow-[0_1px_4px_rgba(0,0,0,0.07)] p-3 flex items-center gap-3 text-left cursor-pointer active:scale-[0.98] transition-transform duration-180"
                >
                  <span className="w-20 h-20 rounded-2xl overflow-hidden bg-[#f7f7f7] dark:bg-[#23232E] flex items-center justify-center shrink-0">
                    {featuredCategory.imageUrl || categoryThumb[featuredCategory.id] ? (
                      <CategoryTileThumb
                        src={featuredCategory.imageUrl || categoryThumb[featuredCategory.id]}
                        alt={featuredCategory.name}
                      />
                    ) : (
                      <Package className="w-6 h-6 text-[#5e554a] dark:text-[#A1A1B2]" strokeWidth={1.5} aria-hidden="true" />
                    )}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-extrabold text-[#14141A] dark:text-white leading-tight line-clamp-2">
                      {featuredCategory.name}
                    </span>
                    <span className="block text-xs text-[#717185] dark:text-[#A1A1B2] font-medium mt-0.5">
                      {`Just added · ${countByCategory[featuredCategory.id] || 0} ${
                        (countByCategory[featuredCategory.id] || 0) === 1 ? "product" : "products"
                      }`}
                    </span>
                    <span className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-bold text-[#E21B70] dark:text-[#FF4D94]">
                      Shop now <ChevronRight className="w-4 h-4" />
                    </span>
                  </span>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Explore Categories — 3-col white tiles (screenshot 3/4). */}
        {activeCategories.length > 0 && (
          <section>
            <h3 className="px-4 text-xl sm:text-2xl font-extrabold text-[#14141A] dark:text-[#F5F5F8] mb-3">
              Explore Categories
            </h3>
            <div className="px-4 grid grid-cols-3 gap-3">
              {visibleTiles.map((tile) => {
                const isActive =
                  (tile.id === "All" && selectedCategoryId === "All" && !showAllCatalog) ||
                  selectedCategoryId === tile.id;
                return (
                  <button
                    key={tile.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      if (tile.id === "All") {
                        onSelectCategory("All");
                        setShowAllInCategory(false);
                        onSetShowAllCatalog(false);
                      } else {
                        openCategory(tile.id);
                      }
                    }}
                    className={`bg-white dark:bg-[#1B1B24] rounded-3xl border p-3 flex flex-col items-center text-center transition-[color,background-color,border-color,transform,opacity] duration-180 active:scale-[0.97] active:brightness-110 cursor-pointer ${
                      isActive
                        ? "border-[#D70F64] ring-2 ring-[#D70F64]/40 shadow-md"
                        : "border-[#ececec] dark:border-[#2A2A35] hover:border-[#D70F64]/60"
                    }`}
                  >
                    <span className="w-14 h-14 rounded-2xl overflow-hidden bg-[#f7f7f7] dark:bg-[#23232E] flex items-center justify-center">
                      {tile.imageUrl ? (
                        <CategoryTileThumb src={tile.imageUrl} alt={tile.name} />
                      ) : (
                        <Package className="w-6 h-6 text-[#5e554a] dark:text-[#A1A1B2]" strokeWidth={1.5} aria-hidden="true" />
                      )}
                    </span>
                    <span className="mt-2 text-[13px] font-bold text-[#14141A] dark:text-white leading-tight line-clamp-2">
                      {tile.name}
                    </span>
                    <span className="text-[11px] font-medium text-[#717185] dark:text-[#A1A1B2] mt-0.5">
                      ({tile.count})
                    </span>
                  </button>
                );
              })}
            </div>

            {gridTiles.length > 6 && (
              <div className="px-4 mt-3 flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllCategories((v) => !v)}
                  aria-expanded={showAllCategories}
                  className="inline-flex items-center gap-1.5 bg-white dark:bg-[#1B1B24] text-[#E21B70] dark:text-[#FF4D94] font-bold text-sm px-5 py-2.5 min-h-[44px] rounded-full border border-[#ececec] dark:border-[#2A2A35] shadow-sm cursor-pointer active:scale-[0.97] transition-transform duration-180"
                >
                  {showAllCategories ? "Show fewer categories" : "View All Categories"}
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-180 ${showAllCategories ? "rotate-180" : ""}`}
                  />
                </button>
              </div>
            )}
          </section>
        )}

        {/* Grocery Products */}
        <div id="grocery-products" className="scroll-mt-28">
          {filteredProducts.length > 0 && (
            <div className="px-4 flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="text-sm sm:text-base font-semibold text-[#14141A] dark:text-[#F5F5F8]">
                {selectedCategoryId === "All"
                  ? "All grocery essentials"
                  : categoryNameMap[selectedCategoryId] || "Groceries"}{" "}
                <span className="text-xs text-[#5A5A6B] dark:text-[#A1A1B2] font-semibold tabular-nums">
                  {`(${filteredProducts.length} ${filteredProducts.length === 1 ? "item" : "items"})`}
                </span>
              </h3>
              {searchQuery && (
                <span className="text-xs text-[#D70F64] dark:text-[#FF4D94] font-semibold">
                  {`Search: "${searchQuery}"`}
                </span>
              )}
              {isGroupedView && (
                <button
                  type="button"
                  onClick={() => {
                    onSetShowAllCatalog(true);
                    setShowAllInCategory(true);
                  }}
                  className="text-xs font-semibold text-[#D70F64] dark:text-[#FF4D94] hover:underline shrink-0 cursor-pointer min-h-[44px] px-2 transition-[color,background-color,border-color,transform,opacity] duration-180 active:scale-[0.97] active:brightness-110"
                >
                  See all →
                </button>
              )}
            </div>
          )}

          {isLoading ? (
            <div className="px-4 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="bg-[#fdfbf7] dark:bg-[#14141A] border border-[#e8e2d6] dark:border-[#272733] rounded-3xl overflow-hidden p-3 space-y-3"
                >
                  <div className="h-32 sm:h-36 rounded-xl skeleton-box" />
                  <div className="h-3 w-1/3 rounded skeleton-box" />
                  <div className="h-4 w-4/5 rounded skeleton-box" />
                  <div className="h-10 w-full rounded-xl skeleton-box" />
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="px-4 space-y-5">
              <div className="py-10 px-5 bg-[#fdfbf7] dark:bg-[#14141A] rounded-2xl sm:rounded-3xl border border-[#e8e2d6] dark:border-[#272733] flex flex-col items-center justify-center text-center space-y-2.5">
                <div className="w-14 h-14 rounded-2xl bg-[#efe9df] dark:bg-[#2A101B] text-[#D70F64] dark:text-[#FF4D94] flex items-center justify-center">
                  <Package className="w-7 h-7" />
                </div>
                <h3 className="font-semibold text-base text-[#14141A] dark:text-[#F5F5F8]">
                  {searchQuery
                    ? `No grocery items match "${searchQuery}"`
                    : "No items in this category yet"}
                </h3>
                <p className="text-xs sm:text-sm text-[#5A5A6B] dark:text-[#A1A1B2] max-w-md leading-relaxed">
                  Try another category or search for the item you need.
                </p>
              </div>
            </div>
          ) : isGroupedView ? (
            <div className="space-y-7">
              {groupedSections.map((section) => (
                <section key={section.id}>
                  <div className="px-4 flex items-start justify-between gap-2 mb-3">
                    <div className="min-w-0">
                      <h4 className="text-lg sm:text-xl font-extrabold text-[#14141A] dark:text-[#F5F5F8] leading-tight">
                        {section.name}{" "}
                        <span className="text-xs text-[#5A5A6B] dark:text-[#A1A1B2] font-semibold tabular-nums">
                          {`(${section.count} ${section.count === 1 ? "item" : "items"})`}
                        </span>
                      </h4>
                      <p className="text-[13px] text-[#717185] dark:text-[#A1A1B2] leading-snug mt-0.5 line-clamp-2">
                        {CATEGORY_DESCRIPTIONS[section.id] || "Everyday essentials in this category."}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openCategory(section.id)}
                      className="text-xs font-semibold text-[#D70F64] dark:text-[#FF4D94] hover:underline shrink-0 cursor-pointer min-h-[44px] px-2 transition-[color,background-color,border-color,transform,opacity] duration-180 active:scale-[0.97] active:brightness-110"
                    >
                      See all →
                    </button>
                  </div>
                  {/* No-clip row: outer overflow-x-auto, inner flex w-max px-4. */}
                  <div className="overflow-x-auto scrollbar-none">
                    <div className="flex w-max gap-3 px-4 py-1">
                      {section.items.map((p, i) => renderProductCard(p, i < 6, true))}
                    </div>
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="space-y-6">
              <div className="px-4 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
                {visibleItems.map((p, i) => renderProductCard(p, i < 9, false))}
              </div>

              {hasMore && (
                <div className="px-4 flex flex-col items-center gap-2">
                  <div ref={observerTargetRef} className="h-2 w-full" />
                  <button
                    type="button"
                    onClick={() => setShowAllInCategory(true)}
                    className="min-h-[44px] px-6 py-2.5 rounded-xl bg-white dark:bg-[#14141A] border border-[#E6E6EE] dark:border-[#272733] hover:border-[#D70F64] text-xs font-semibold text-[#14141A] dark:text-white flex items-center gap-1.5 cursor-pointer transition-[color,background-color,border-color,transform,opacity] duration-180 active:scale-[0.97] active:brightness-110"
                  >
                    <span>{`Show all ${filteredProducts.length} items`}</span>
                    <ChevronDown className="w-4 h-4 text-[#D70F64]" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      {/* Product detail modal — tap any product card to see its photos,
          name, pack, price and Add to Cart. */}
      <GroceryProductDetailModal
        product={selectedProduct}
        categoryName={selectedProduct ? categoryNameMap[selectedProduct.categoryId] : undefined}
        initialQuantity={selectedProduct ? getProductQuantityInCart(selectedProduct.id) : 0}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={onAddToCart}
        locked={GROCERY_LOCKED}
        onUpdateCartQuantity={onUpdateCartQuantity}
      />
    </div>
  );
}
