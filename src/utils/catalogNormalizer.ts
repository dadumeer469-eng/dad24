import { Dish, SystemSettings, Banner, Order } from "../types";
import { DELIVERY_TIME_TEXT, isOrderingOpenPKT, nowMinutesPKT, ORDERING_HOURS_TEXT, deliveryFeeForSubtotal, deliveryFeesForRestaurant, MIN_ORDER_RS, SMALL_ORDER_THRESHOLD_RS, restaurantHoursPKT } from "../config/siteConfig";

export interface ShopProfile {
  name: string;
  rating: string | null;
  reviewCount: number;
  deliveryTime: string;
  minOrder: number | null;
  deliveryFee: number;
  oneLineDescription: string;
  servesCuisine: string[];
  openingHours: string;
  priceRange: string;
}

export interface ShopOpenStatus {
  isOpen: boolean;
  label: string;
  detail: string;
  hoursText: string;
}

const SPELLING_RULES: Array<[RegExp, string]> = [
  [/\bBrost\b/gi, "Broast"],
  [/\blitter\b/gi, "litre"],
  [/\bMashroom\b/gi, "Mushroom"],
  [/\bAlfrido\b/gi, "Alfredo"],
  [
    /\bPlan\b(?=\s+(?:Lasagna|Lazania|Lazina|Paratha|Naan|Roti|Fries|Rice|Biryani|Tea|Chai|Burger|Pizza|Pasta|Sandwich|Roll))/gi,
    "Plain",
  ],
  [/\bVaggis\b/gi, "Veggies"],
  [/\bVaggi\b/gi, "Veggie"],
  [/\bSouce\b/gi, "Sauce"],
  [/\bChees\b/gi, "Cheese"],
  [/\bCheez\b/gi, "Cheese"],
  [/\bSupreem\b/gi, "Supreme"],
  [/\bLazina\b/gi, "Lasagna"],
  [/\bLazania\b/gi, "Lasagna"],
  [/\bRunch\b/gi, "Ranch"],
  [/\bDlight\b/gi, "Delight"],
  [/\bper\s+kgh\b/gi, "per kg"],
  [/\bAfgani\b/gi, "Afghani"],
  [/\bBeef\s+Double\s+Party\s+Burger\b/gi, "Beef Double Patty Burger"],
  [/\bParty\s+Burger\b/gi, "Patty Burger"],
  [/\bTastys\b/gi, "Tasty's"],
  [/\bTodays\b/gi, "Today's"],
  [/\bChowmin\b/gi, "Chowmein"],
  [/(\d+)\s*fresh\s*items\s*available/gi, "$1 fresh items available"],
  [/(\d+)\s*fresh\s*item\s*available/gi, "$1 fresh item available"],
  [/Sign in to order food,\s*books\s*and\s*services/gi, "Sign in to order fresh food & groceries in Dadu"],
];

export function fixSpelling(text: string | undefined | null): string {
  if (!text) return "";
  let out = String(text).replace(/[\u200B-\u200D\uFEFF]/g, "");
  for (const [pattern, replacement] of SPELLING_RULES) {
    out = out.replace(pattern, replacement);
  }
  return out.replace(/\s{2,}/g, " ").trim();
}

/** Restaurant naam ka matching key: admin raw naam save karta hai
 *  ("Puff & Stuff Cafe " / chhoti-bari spelling), home par dish ka naam
 *  normalizeCatalog se fixSpelling hokar aata hai. Exact string match
 *  par home-hide / shop-band switch chup-chaap miss ho jata tha, is liye
 *  har status lookup isi key se hota hai. */
export function restaurantNameKey(name: string | undefined | null): string {
  return fixSpelling(name || "")
    .replace(/[\u2018\u2019]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** restaurantStatuses map me naam se status dhoondo — pehle exact,
 *  phir restaurantNameKey match (case/spacing/spelling farq bardasht). */
export function findRestaurantStatus<T>(
  statuses: Record<string, T> | undefined | null,
  name: string | undefined | null,
): T | undefined {
  if (!statuses || !name) return undefined;
  if (statuses[name]) return statuses[name];
  const key = restaurantNameKey(name);
  for (const [k, v] of Object.entries(statuses)) {
    if (restaurantNameKey(k) === key) return v;
  }
  return undefined;
}

export function stripEmbeddedPrice(name: string): string {
  if (!name) return "";
  let cleaned = fixSpelling(name);
  cleaned = cleaned
    .replace(/\(\s*(?:rs\.?|pkr)?\s*\d[\d,]*(?:\s*\/\s*kg|\s*per\s*kg)?\s*\)/gi, "")
    .replace(/[-–:|]\s*(?:rs\.?|pkr)?\s*\d[\d,]*(?:\s*\/\s*kg|\s*per\s*kg)?(?:,)?/gi, "")
    .replace(/\b(?:rs\.?|pkr)\s*\d[\d,]*(?:\s*\/\s*kg|\s*per\s*kg)?(?:,)?/gi, "")
    .replace(/\b\d[\d,]*\s*(?:\/\s*kg|per\s*kg)\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/[\s\-–:|,]+$/, "")
    .trim();

  // Close unclosed opening parenthesis (e.g. "Chicken Biryani Single Plate (with Raita & Salad")
  const openParens = (cleaned.match(/\(/g) || []).length;
  const closeParens = (cleaned.match(/\)/g) || []).length;
  if (openParens > closeParens) {
    cleaned = `${cleaned}${")".repeat(openParens - closeParens)}`;
  }

  return cleaned || fixSpelling(name);
}

export function isBlockedShop(name: string | undefined | null): boolean {
  if (!name) return false;
  const n = name.toLowerCase().trim();
  return (
    n === "foodpanda" ||
    n.includes("foodpanda") ||
    n.includes("food panda") ||
    /\bkfc\b/i.test(n) ||
    n.includes("dadu home care") ||
    n.includes("dadu home services") ||
    n === "home services" ||
    n.includes("home care services")
  );
}

export function isBlockedTrademarkItem(dish: Partial<Dish>): boolean {
  if (dish.type === "service") return true;
  const catLower = (dish.category || "").toLowerCase().trim();
  if (catLower === "home services" || catLower.includes("home care")) return true;

  const combined = `${dish.name || ""} ${dish.description || ""} ${dish.restaurantName || ""}`.toLowerCase();
  if (isBlockedShop(dish.restaurantName)) return true;
  if (/\bkfc\b/i.test(combined)) return true;
  if (combined.includes("hot shots") && (combined.includes("kfc") || combined.includes("foodpanda"))) return true;
  if (combined.includes("foodpanda")) return true;
  if (
    /\b(home\s+electrician|ac\s+service\s*&\s*gas|inverter\s+ac\s+diagnostic|plumber\s+repair|emergency\s+plumber)\b/i.test(
      combined
    )
  ) {
    return true;
  }
  // Remove implausible luxury items and stray imported menu section headings
  const nameOnly = fixSpelling(dish.name || "").toLowerCase();
  if (
    nameOnly.includes("belgian dark chocolate mousse") ||
    nameOnly.includes("san pellegrino") ||
    /\bwagyu\b/i.test(nameOnly) ||
    nameOnly.includes("chef's signature steaks") ||
    nameOnly === "signature steaks & mains"
  ) {
    return true;
  }
  return false;
}

const CATEGORY_ALIASES: Record<string, string> = {
  "lazania": "Lasagna",
  "lazina": "Lasagna",
  "lasagna": "Lasagna",
  "sandwich": "Sandwich",
  "sandwiches": "Sandwich",
  "pasta": "Pasta",
  "pasta & chowmin": "Pasta",
  "pasta & chowmein": "Pasta",
  "pasta and chowmein": "Pasta",
  "specials": "Specials",
  "special deals": "Specials",
  "deals": "Specials",
  "deals & combos": "Specials",
  "pizzas": "Pizza",
  "pizza": "Pizza",
  "burgers": "Burgers",
  "burger": "Burgers",
  "rolls": "Rolls & Wraps",
  "rolls & wraps": "Rolls & Wraps",
  "paratha": "Paratha",
  "parathas": "Paratha",
  "brost": "Broast",
  "broast": "Broast",
  "broast & fried chicken": "Broast",
  "bbq": "BBQ & Grill",
  "b.b.q": "BBQ & Grill",
  "desi": "Desi Food",
  "desi food": "Desi Food",
  "chicken & rice": "Rice & Biryani",
  "rice & biryani": "Rice & Biryani",
  "rice and biryani": "Rice & Biryani",
  "karahi": "Karahi & Handi",
  "karahi & handi": "Karahi & Handi",
  "karahi and handi": "Karahi & Handi",
  "handi": "Karahi & Handi",
  "biryani": "Rice & Biryani",
  "bbq & grill": "BBQ & Grill",
  "tandoori": "Tandoori",
  "tea": "Tea & Chai",
  "only tea": "Tea & Chai",
  "chai": "Tea & Chai",
  "tea & chai": "Tea & Chai",
  "milkshake": "Shakes & Drinks",
  "milkshakes": "Shakes & Drinks",
  "shakes": "Shakes & Drinks",
  "drinks": "Drinks",
  "beverages": "Drinks",
  "fries": "Fries",
  "fries & sides": "Fries",
  "desserts": "Dessert",
  "dessert": "Dessert",
  "sweets": "Dessert",
  "beef burgers": "Beef Burgers",
  "beef burger": "Beef Burgers",
  "neon burgers": "Neon Burgers",
  "neon burger": "Neon Burgers",
  "chinese": "Chinese",
  "continental": "Continental",
  "steak": "Steak",
  "wraps": "Wraps",
  "snacks": "Snacks",
  "soup & starters": "Soup & Starters",
  "cocktails": "Cocktails",
  "cocktails / limca": "Cocktails",
  "steaks": "Steaks & Grill",
  "steaks & grill": "Steaks & Grill",
  "salads": "Salads",
  "salad": "Salads",
  "groceries": "Groceries",
};

export function normalizeCategoryName(cat: string | undefined | null): string {
  const fixed = fixSpelling(cat || "Specials");
  const key = fixed.toLowerCase().trim();
  return CATEGORY_ALIASES[key] || fixed;
}

export function recategorizeDish(dish: Dish): string {
  const nameOnly = fixSpelling(dish.name || "").toLowerCase();
  const baseCatRaw = normalizeCategoryName(dish.category);
  const baseCat = baseCatRaw.toLowerCase() === "all" ? "Specials" : baseCatRaw;

  // Zavii's Cafe (22 Dec 2026) ki menu categories jaisi hain waisi rahen —
  // warna naam dekh kar Beef/Neon burger aam Burgers me, Chinese fried
  // rice Rice & Biryani me, wrap Rolls me aur steak Steaks & Grill me
  // ghul jata aur restaurant page ki category patti kharab ho jati.
  const PRESERVED_CATEGORIES = new Set([
    "Beef Burgers", "Neon Burgers", "Chinese", "Continental", "Steak",
    "Wraps", "Snacks", "Dessert", "Soup & Starters", "Cocktails",
    "Add-ons", "Dip Sauces",
  ]);
  if (PRESERVED_CATEGORIES.has(baseCat)) return baseCat;

  // Check Steaks BEFORE Sandwich & Tea so "Grilled Tenderloin Steak Sandwich" and "Prime Ribeye Steak" move to Steaks & Grill
  if (/\b(steak|t-bone|ribeye|sirloin|tenderloin)\b/i.test(nameOnly)) {
    return "Steaks & Grill";
  }
  if (/\b(pasta|alfredo|penne|spaghetti|macaroni|chowmein|noodles)\b/i.test(nameOnly) && !/\bpizza\b/i.test(nameOnly)) {
    return "Pasta";
  }
  if (/\b(lasagna|lazania|lazina)\b/i.test(nameOnly)) {
    return "Lasagna";
  }
  if (/\b(sandwich|club\s+sandwich)\b/i.test(nameOnly)) {
    return "Sandwich";
  }
  if (/\b(salad|russian\s+salad|fresh\s+salad|kachumber)\b/i.test(nameOnly) && !/\b(burger|roll|wrap|fries|biryani)\b/i.test(nameOnly)) {
    return "Salads";
  }
  if (/\b(cheesecake|cake|brownie|gulab\s+jamun|kheer|ice\s+cream|custard|halwa|pastry)\b/i.test(nameOnly) && !/\b(shake|milkshake)\b/i.test(nameOnly)) {
    return "Dessert";
  }
  if (/\b(chai|doodh\s+patti|green\s+tea|kehwa|kahwa|karak\s+tea|black\s+tea|masala\s+tea|iced\s+tea|tea)\b/i.test(nameOnly)) {
    return "Tea & Chai";
  }
  // Biryani aur Karahi home ki category patti par apne naam se hain, is
  // liye inhen "Desi Food" me ghulne ki bajaye asal category me rakho —
  // warna Biryani/Karahi chip dabane par filter khali aa jata tha.
  if (/\b(biryani|pulao)\b/i.test(nameOnly) || /\bfried\s+rice\b/i.test(nameOnly)) {
    return "Rice & Biryani";
  }
  if (/\b(karahi|handi)\b/i.test(nameOnly)) {
    return "Karahi & Handi";
  }
  if (/\b(naan|roti|chapati)\b/i.test(nameOnly) && baseCat === "Tandoori") {
    return "Tandoori";
  }
  if (/\b(nihari|haleem|qorma|korma|daal|dal|palak|saag|paye|sindhi|mutton|makhni|naan|roti|chapati|keema|qeema)\b/i.test(nameOnly) && baseCat !== "BBQ & Grill") {
    return "Desi Food";
  }
  if (/\bparatha\b/i.test(nameOnly) && !/\broll\b/i.test(nameOnly)) {
    return "Paratha";
  }
  if (/\b(roll|shawarma|wrap|tortilla)\b/i.test(nameOnly)) {
    return "Rolls & Wraps";
  }
  if (/\b(broast|brost|crispy\s+chicken|fried\s+chicken|wings|nuggets)\b/i.test(nameOnly)) {
    return "Broast";
  }
  if (/\b(burger|zinger)\b/i.test(nameOnly)) {
    return "Burgers";
  }
  if (/\bfries\b/i.test(nameOnly)) {
    return "Fries";
  }
  if (/\bpizza\b/i.test(nameOnly)) {
    return "Pizza";
  }

  return baseCat;
}

// Local branded dish photos (public/images/dishes/) — professional real food
// photography with the Dadu Food logo, each under 200KB. These replace the old
// Unsplash hotlinks so dish photos load from our own site (no external
// dependency, no wrong-dish hotlink risk). One photo per dish category; the
// top sellers get dedicated photos (zinger, shawarma, seekhKabab).
const DISH_IMAGE_MAP = {
  paratha: "/images/dishes/paratha.jpg",
  mountainDew: "/images/dishes/mountain-dew.jpg",
  sevenUp: "/images/dishes/seven-up.jpg",
  cola: "/images/dishes/cola.jpg",
  bbq: "/images/dishes/bbq.jpg",
  biryani: "/images/dishes/biryani.jpg",
  karahi: "/images/dishes/karahi.jpg",
  pizza: "/images/dishes/pizza.jpg",
  burger: "/images/dishes/burger.jpg",
  zinger: "/images/dishes/zinger.jpg",
  broast: "/images/dishes/broast.jpg",
  pasta: "/images/dishes/pasta.jpg",
  lasagna: "/images/dishes/lasagna.jpg",
  sandwich: "/images/dishes/sandwich.jpg",
  roll: "/images/dishes/roll.jpg",
  shawarma: "/images/dishes/shawarma.jpg",
  fries: "/images/dishes/fries.jpg",
  salad: "/images/dishes/salad.jpg",
  sabzi: "/images/dishes/sabzi.jpg",
  steak: "/images/dishes/steak.jpg",
  chai: "/images/dishes/chai.jpg",
  greenTea: "/images/dishes/green-tea.jpg",
  shake: "/images/dishes/shake.jpg",
  cheesecake: "/images/dishes/cheesecake.jpg",
  naan: "/images/dishes/naan.jpg",
  seekhKabab: "/images/dishes/seekh-kabab.jpg",
};

const KNOWN_BAD_PHOTO_SNIPPETS = [
  "photo-1534080564583-6be75777b70a",
  "photo-1628840042765-356cda07504e",
  "photo-1565299624946-b28f40a0ae38",
  "photo-1513104890138-7c749659a591",
  "photo-1593560708920-61dd98c46a4e",
  "photo-1544025162-d76694265947",
  "photo-1594212691516-436ad271c591",
  "photo-1601050690597-df056fb4ce78",
];

function pickFallbackPhotoByName(name: string): string {
  if (name.includes("mountain dew") || name.includes("dew")) return DISH_IMAGE_MAP.mountainDew;
  if (name.includes("7up") || name.includes("7 up") || name.includes("sprite")) return DISH_IMAGE_MAP.sevenUp;
  if (name.includes("pepsi") || name.includes("coke") || (name.includes("cola") && !name.includes("chocolate"))) return DISH_IMAGE_MAP.cola;
  if (name.includes("steak") || name.includes("ribeye") || name.includes("tenderloin")) return DISH_IMAGE_MAP.steak;
  if (name.includes("green tea") || name.includes("kehwa") || name.includes("kahwa")) return DISH_IMAGE_MAP.greenTea;
  if (name.includes("chai") || name.includes("tea")) return DISH_IMAGE_MAP.chai;
  if (name.includes("coffee") || name.includes("cold brew")) return DISH_IMAGE_MAP.chai;
  if (name.includes("paratha")) return DISH_IMAGE_MAP.paratha;
  if (name.includes("naan") || name.includes("roti") || name.includes("chapati")) return DISH_IMAGE_MAP.naan;
  if (name.includes("biryani") || name.includes("pulao")) return DISH_IMAGE_MAP.biryani;
  if (name.includes("seekh")) return DISH_IMAGE_MAP.seekhKabab;
  if (name.includes("karahi") || name.includes("handi") || name.includes("nihari") || name.includes("desi") || name.includes("keema") || name.includes("qeema") || name.includes("qorma") || name.includes("korma")) return DISH_IMAGE_MAP.karahi;
  if (name.includes("pizza") && !name.includes("burger") && !name.includes("fries")) return DISH_IMAGE_MAP.pizza;
  if (name.includes("lasagna") || name.includes("lazania") || name.includes("lazina")) return DISH_IMAGE_MAP.lasagna;
  if (name.includes("tikka") || name.includes("kabab") || name.includes("bbq") || name.includes("malai boti")) return DISH_IMAGE_MAP.bbq;
  if (name.includes("pasta") || name.includes("alfredo") || name.includes("chowmein") || name.includes("fettuccine")) return DISH_IMAGE_MAP.pasta;
  if (name.includes("sandwich")) return DISH_IMAGE_MAP.sandwich;
  if (name.includes("shawarma")) return DISH_IMAGE_MAP.shawarma;
  if (name.includes("roll") || name.includes("wrap")) return DISH_IMAGE_MAP.roll;
  if (name.includes("broast") || name.includes("fried chicken") || name.includes("wings") || name.includes("nuggets")) return DISH_IMAGE_MAP.broast;
  if (name.includes("zinger")) return DISH_IMAGE_MAP.zinger;
  if (name.includes("burger")) return DISH_IMAGE_MAP.burger;
  if (name.includes("samosa") || name.includes("pakora")) return DISH_IMAGE_MAP.fries;
  if (name.includes("fries")) return DISH_IMAGE_MAP.fries;
  if (name.includes("raita") || name.includes("dahi")) return DISH_IMAGE_MAP.salad;
  if (name.includes("sabzi")) return DISH_IMAGE_MAP.sabzi;
  if (name.includes("salad")) return DISH_IMAGE_MAP.salad;
  if (name.includes("cheesecake") || name.includes("cake") || name.includes("dessert") || name.includes("brownie") || name.includes("kheer") || name.includes("gulab jamun") || name.includes("ice cream") || name.includes("halwa") || name.includes("sweet")) return DISH_IMAGE_MAP.cheesecake;
  if (name.includes("shake") || name.includes("lassi") || name.includes("mojito") || name.includes("mocktail") || name.includes("beverage")) return DISH_IMAGE_MAP.shake;
  return DISH_IMAGE_MAP.pizza;
}

export function resolveAccurateDishImage(dish: Partial<Dish>): string {
  const name = `${dish.name || ""} ${dish.category || ""}`.toLowerCase();
  const img = (dish.imageUrl || "").trim();

  // Round 2 blanket rule: never serve an external hotlink as a dish photo.
  // Google thumbnails, blog/Pinterest images, YouTube stills and data: URIs
  // are low-res or wrong-dish risks, and Unsplash URLs were the same problem
  // in Round 1. Only our own local photos are trusted — everything else
  // falls back to a local dish photo chosen by name.
  if (!img.startsWith("/")) {
    return pickFallbackPhotoByName(name);
  }

  if (name.includes("mountain dew") || name.includes("dew")) {
    if (!img || img.includes("photo-1534080564583") || img.includes("pizza") || img.includes("1622483767028")) {
      return DISH_IMAGE_MAP.mountainDew;
    }
  }
  if (name.includes("7up") || name.includes("7 up") || name.includes("sprite")) {
    if (!img || img.includes("1622483767028") || img.includes("coca") || img.includes("photo-1534080564583")) {
      return DISH_IMAGE_MAP.sevenUp;
    }
  }
  if (name.includes("paratha")) {
    if (!img || KNOWN_BAD_PHOTO_SNIPPETS.some((s) => img.includes(s))) {
      return DISH_IMAGE_MAP.paratha;
    }
  }
  if (img.includes("photo-1544025162-d76694265947")) {
    return DISH_IMAGE_MAP.bbq;
  }
  // Fix broken/404 Grilled Jalapeno Burger photo and chai photos wrongly assigned to Steaks
  if (
    img.includes("photo-1594212691516-436ad271c591") ||
    img.includes("photo-1601050690597-df056fb4ce78")
  ) {
    return pickFallbackPhotoByName(name);
  }
  if (
    img.includes("photo-1576092768241-dec231879fc3") &&
    dish.category !== "Tea & Chai" &&
    !name.includes("chai") &&
    !name.includes("tea")
  ) {
    return pickFallbackPhotoByName(name);
  }

  const isPizza = name.includes("pizza");
  if (!isPizza && KNOWN_BAD_PHOTO_SNIPPETS.some((s) => img.includes(s))) {
    return pickFallbackPhotoByName(name);
  }
  if (!img || img.startsWith("blob:") || img.includes("placeholder.com")) {
    return pickFallbackPhotoByName(name);
  }
  return img;
}

export function isDishVeg(dish: Partial<Dish>): boolean {
  const text = `${dish.name || ""} ${dish.category || ""} ${dish.description || ""}`.toLowerCase();
  const nonVegKeywords = [
    "chicken", "beef", "mutton", "fish", "prawn", "shrimp", "zinger", "broast", "tikka",
    "kabab", "kebab", "seekh", "malai boti", "bihari", "reshmi", "pepperoni", "sausage",
    "fajita", "shawarma", "steak", "nihari", "haleem", "qorma", "korma", "handi", "karahi",
    "biryani", "wings", "nuggets", "drumstick", "meat", "keema", "qeema", "lamb", "paya", "paye",
  ];
  if (nonVegKeywords.some((k) => text.includes(k))) {
    if (/\b(veg|vegetable|veggies|paneer|aloo|daal|dal|palak)\b/i.test(text) && !/\b(chicken|beef|mutton|fish)\b/i.test(text)) {
      return true;
    }
    return false;
  }
  const vegKeywords = [
    "naan", "roti", "chapati", "paratha", "chai", "tea", "kehwa", "kahwa", "lassi",
    "fries", "salad", "raita", "veg", "veggie", "veggies", "vegetable", "margherita", "cheese",
    "paneer", "aloo", "daal", "dal", "chana", "shake", "milkshake", "juice", "soda",
    "pepsi", "7up", "dew", "water", "cake", "cheesecake", "brownie", "ice cream", "kheer",
    "gulab jamun", "halwa", "coffee", "cold coffee", "mint margarita",
  ];
  if (vegKeywords.some((k) => text.includes(k))) {
    return true;
  }
  return Boolean(dish.isVeg);
}

export function fixDishDescription(name: string, category: string, rawDesc: string): string {
  const n = name.toLowerCase();
  const d = rawDesc.toLowerCase();

  // Fix Chicken Biryani wrongly carrying a Raita dip description
  if (n.includes("biryani") && (d.includes("yogurt dip") || d.includes("creamy yogurt") || d.includes("raita dip") || !rawDesc)) {
    return "Fragrant long-grain basmati rice layered with spiced tender chicken, saffron, and traditional spices, served hot with fresh mint raita and salad.";
  }

  // Fix Sada Roti / Chapati wrongly carrying a Roghni Naan description
  if ((n.includes("sada roti") || n.includes("chapati")) && (d.includes("sesame") || d.includes("pure butter") || d.includes("roghni") || d.includes("naan") || !rawDesc)) {
    return "Soft, freshly baked plain whole-wheat chapati (sada roti), made hot to order.";
  }

  // Fix Steaks wrongly carrying a Karak Chai description
  if (n.includes("tenderloin") && n.includes("steak") && (d.includes("karak") || d.includes("cardamom") || d.includes("tea") || d.includes("chai") || !rawDesc)) {
    return "Flame-grilled beef tenderloin steak layered in toasted artisanal bread with melted cheese, caramelized onions, and signature peppercorn sauce.";
  }
  if ((n.includes("ribeye") || n.includes("steak")) && (d.includes("karak") || d.includes("cardamom") || d.includes("tea") || d.includes("chai") || !rawDesc)) {
    return "Juicy char-grilled steak seasoned with crushed black pepper and herbs, served hot with garlic herb butter and crispy sides.";
  }

  // Fix Smoked Berry Iced Tea wrongly carrying a hot Karak Chai description
  if (n.includes("iced tea") && (d.includes("steaming") || d.includes("hot") || d.includes("karak") || d.includes("milk") || !rawDesc)) {
    return "Chilled, refreshing iced tea infused with smoky berry notes and citrus, served cold over ice.";
  }

  if (category === "Tea & Chai" && !rawDesc) {
    return "Freshly brewed hot tea prepared to order.";
  }

  return rawDesc;
}

export function normalizePrice(dish: Dish, normalizedCat: string): number {
  const nameLower = (dish.name || "").toLowerCase();
  const price = Number(dish.price) || 0;

  // Fix mispriced Sada Roti / Chapati (Rs. 250 -> Rs. 30 per piece)
  if ((nameLower.includes("sada roti") || nameLower.includes("chapati")) && price >= 100) {
    return 30;
  }

  if (price <= 0) {
    // No price on file — never invent one. Returns 0; normalizeDish hides
    // the dish from the menu and warns the admin to price it.
    return 0;
  }
  return Math.round(price);
}

// No invented dishes or fabricated partner shops — show real catalog data only.
export const SUPPLEMENTAL_DADU_DISHES: Dish[] = [];

export function normalizeDish(raw: Dish): Dish {
  const cleanName = stripEmbeddedPrice(raw.name || "Fresh Dish");
  const rawDescClean = fixSpelling(raw.description || "");
  const cleanRestaurant = fixSpelling(raw.restaurantName || "Dadu Kitchen");
  const recat = recategorizeDish({ ...raw, name: cleanName, description: rawDescClean });
  const cleanDesc = fixDishDescription(cleanName, recat, rawDescClean);
  const price = normalizePrice({ ...raw, name: cleanName }, recat);
  const discountPrice =
    raw.discountPrice && raw.discountPrice > 0 && raw.discountPrice < price
      ? Math.round(raw.discountPrice)
      : undefined;

  const isSmBilal = cleanRestaurant.toLowerCase().includes("bilal");
  // A dish with no price (and no priced size) cannot be ordered — hide it
  // instead of showing a fabricated price. Sized dishes (e.g. pizzas with
  // Small/Medium/Large prices) stay available through their sizes.
  const hasPricedSize = raw.sizes?.some((s) => Number(s.price) > 0) ?? false;
  const isAvailable =
    (price > 0 || hasPricedSize) && (isSmBilal ? true : raw.isAvailable !== false);
  if (price <= 0 && !hasPricedSize) {
    console.warn(`[Dadu Food] Dish has no price, hidden from menu: ${cleanName}`);
  }

  const normalizedSizes = raw.sizes?.map((s) => ({
    ...s,
    name: fixSpelling(s.name),
    price: Math.max(50, Math.round(Number(s.price) || price)),
  }));

  const normalizedFlavors = raw.flavors?.map((f) =>
    typeof f === "string"
      ? fixSpelling(f)
      : { ...f, name: fixSpelling(f.name) }
  );

  const normalizedAddOns = raw.addOns?.map((a) => ({
    ...a,
    name: fixSpelling(a.name),
  }));

  return {
    ...raw,
    name: cleanName,
    description: cleanDesc,
    restaurantName: cleanRestaurant,
    category: recat,
    price,
    discountPrice,
    imageUrl: resolveAccurateDishImage({ ...raw, name: cleanName, category: recat }),
    isVeg: isDishVeg({ ...raw, name: cleanName, category: recat, description: cleanDesc }),
    isAvailable,
    type: "food",
    sizes: normalizedSizes,
    flavors: normalizedFlavors as Dish["flavors"],
    addOns: normalizedAddOns,
  };
}

export function normalizeCatalog(rawDishes: Dish[]): Dish[] {
  const seen = new Set<string>();
  const seenIds = new Set<string>();
  const cleaned: Dish[] = [];

  for (const raw of rawDishes) {
    if (!raw || !raw.name) continue;
    if (isBlockedTrademarkItem(raw)) continue;

    const dish = normalizeDish(raw);
    if (isBlockedShop(dish.restaurantName)) continue;

    const dedupeKey = `${(dish.restaurantName || "").toLowerCase()}::${dish.name.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    let uniqueId = String(dish.id || "").trim() || `dish_${cleaned.length}_${dish.name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
    if (seenIds.has(uniqueId)) {
      let suffix = 2;
      while (seenIds.has(`${uniqueId}_${suffix}`)) suffix++;
      uniqueId = `${uniqueId}_${suffix}`;
    }
    seenIds.add(uniqueId);
    cleaned.push(uniqueId === dish.id ? dish : { ...dish, id: uniqueId });
  }

  return cleaned;
}

export function normalizeFoodCategories<
  T extends {
    id?: string;
    name: string;
    imageUrl?: string;
    bgImageUrl?: string;
    emoji?: string;
    subtitle?: string;
    position?: number;
    isAvailable?: boolean;
  }
>(
  rawCategories: T[],
  normalizedDishes: Dish[]
): Array<T & { id: string; name: string; count: number; isAvailable: boolean }> {
  const counts = new Map<string, number>();
  const firstImageByCat = new Map<string, string>();

  for (const dish of normalizedDishes) {
    // Sirf checkout wali drink_ items chhupo; restaurant ki apni Drinks
    // (Zavii 500ml/1.5Ltr, Puff drinks) category patti me aayen.
    if (dish.id?.startsWith("drink_")) {
      continue;
    }
    const cat = normalizeCategoryName(dish.category);
    if (cat.toLowerCase().includes("home service")) continue;
    counts.set(cat, (counts.get(cat) || 0) + 1);
    if (!firstImageByCat.has(cat) && dish.imageUrl) {
      firstImageByCat.set(cat, dish.imageUrl);
    }
  }

  const seen = new Set<string>();
  const seenIds = new Set<string>(["cat_all_top"]);
  const result: Array<T & { id: string; name: string; count: number; isAvailable: boolean }> = [];

  const allocateCategoryId = (preferredId: string | undefined, normName: string) => {
    const base = String(preferredId || "").trim() || `cat_${normName.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
    let id = base;
    let suffix = 2;
    while (seenIds.has(id)) {
      id = `${base}_${suffix}`;
      suffix++;
    }
    seenIds.add(id);
    return id;
  };

  for (const c of rawCategories) {
    const normName = normalizeCategoryName(c.name);
    if (normName === "All" || normName.toLowerCase().includes("home service") || seen.has(normName)) continue;
    const count = counts.get(normName) || 0;
    if (count === 0) continue; // Hide empty categories with 0 items
    seen.add(normName);
    result.push({
      ...c,
      id: allocateCategoryId(c.id, normName),
      name: normName,
      subtitle: `${count} ${count === 1 ? "item" : "items"}`,
      imageUrl: c.imageUrl || firstImageByCat.get(normName),
      isAvailable: true,
      count,
    });
  }

  for (const [catName, count] of counts.entries()) {
    if (count > 0 && !seen.has(catName)) {
      seen.add(catName);
      result.push({
        id: allocateCategoryId(undefined, catName),
        name: catName,
        subtitle: `${count} ${count === 1 ? "item" : "items"}`,
        imageUrl: firstImageByCat.get(catName),
        isAvailable: true,
        count,
      } as T & { id: string; name: string; count: number; isAvailable: boolean });
    }
  }

  return result;
}

// Search ke aam Roman Urdu / ghalat spelling wale lafz asal naam se mila do,
// taake "brost", "briyani", "jinger" likhne par bhi item mil jaye.
const SEARCH_SYNONYMS: Record<string, string> = {
  brost: "broast",
  briyani: "biryani",
  biriyani: "biryani",
  jinger: "zinger",
  zingar: "zinger",
  lazania: "lasagna",
  lazina: "lasagna",
  vaggis: "veggie",
  vaggi: "veggie",
  karai: "karahi",
  kabab: "kabab",
  kebab: "kabab",
  shawrma: "shawarma",
  burgar: "burger",
  piza: "pizza",
};

/** Query ko saaf tokens me toro: "&" aur nishan hatao, taake restaurant ka
 *  poora naam ("Puff & Stuff Cafe") likhne par bhi us ke items milen —
 *  pehle "&" wala token kabhi match nahi hota tha aur result khali aata tha. */
function searchTokens(rawQuery: string): string[] {
  return rawQuery
    .trim()
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => SEARCH_SYNONYMS[t] || t);
}

function tokenMatchesHaystack(token: string, haystack: string): boolean {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (token.length <= 3) {
    return new RegExp(`\\b${escaped}`, "i").test(haystack);
  }
  if (haystack.includes(token)) return true;
  // Jama (plural) lafz: "pizzas" -> "pizza", "burgers" -> "burger".
  if (token.endsWith("s") && haystack.includes(token.slice(0, -1))) return true;
  // "kabab" aur "kebab" dono spelling menu me milti hain.
  if (token === "kabab" && haystack.includes("kebab")) return true;
  return false;
}

// Ye lafz khane ke aam naam hain. Restaurant ke naam me "Pizza" hone ki
// wajah se "pizza" search par poora D Pizza Food menu (broast, rolls sab)
// nahi aana chahiye — sirf pizza wale items aayen.
const COMMON_DISH_TOKENS = new Set([
  "pizza", "burger", "burgers", "roll", "rolls", "broast", "biryani",
  "karahi", "handi", "bbq", "pasta", "fries", "sandwich", "zinger",
  "tikka", "kabab", "naan", "chai", "tea", "food", "cafe",
]);

/** Category ka search-lafz: "Rice & Biryani" category ki wajah se biryani
 *  search me Chicken Fried Rice nahi aana chahiye, isi tarah karahi search
 *  me sirf handi wale items bhi nahi. Naam/description hi kaafi hai. */
function categorySearchText(category: string): string {
  const c = (category || "").toLowerCase();
  if (c === "rice & biryani") return "rice";
  if (c === "karahi & handi") return "";
  return c;
}

export function matchesFoodSearch(dish: Dish, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  const dishHaystack =
    `${dish.name} ${categorySearchText(dish.category)} ${dish.description || ""}`.toLowerCase();
  const restaurantHaystack = (dish.restaurantName || "").toLowerCase();

  if (q === "tea" || q === "chai") {
    return /\b(tea|chai|kehwa|kahwa|doodh\s+patti)\b/i.test(dishHaystack) && !/\bsteak\b/i.test(dish.name.toLowerCase());
  }

  const tokens = searchTokens(rawQuery);
  if (tokens.length === 0) return true;

  // Restaurant ke naam se search: "Puff & Stuff", "puff", "D Pizza Food"
  // likhne par us restaurant ke saare items aayen.
  const allTokensInRestaurant = tokens.every((t) =>
    tokenMatchesHaystack(t, restaurantHaystack),
  );
  const firstSingular = tokens[0].endsWith("s")
    ? tokens[0].slice(0, -1)
    : tokens[0];
  if (
    allTokensInRestaurant &&
    (tokens.length >= 2 ||
      (!COMMON_DISH_TOKENS.has(tokens[0]) &&
        !COMMON_DISH_TOKENS.has(firstSingular)))
  ) {
    return true;
  }

  // Aam search: har lafz item me mile, ya restaurant ke khaas naam
  // (masalan "puff pizza" me "puff") se mile.
  return tokens.every(
    (token) =>
      tokenMatchesHaystack(token, dishHaystack) ||
      (!COMMON_DISH_TOKENS.has(token) &&
        !COMMON_DISH_TOKENS.has(
          token.endsWith("s") ? token.slice(0, -1) : token,
        ) &&
        tokenMatchesHaystack(token, restaurantHaystack)),
  );
}

/** Search results ki tartib: jis item ke naam me lafz seedha mile wo pehle,
 *  phir category, phir restaurant naam, aakhir me description wala. Is se
 *  "zinger" par Zinger Burger upar aata hai, Zinger Jumbo Roll baad me. */
export function foodSearchScore(dish: Dish, rawQuery: string): number {
  const tokens = searchTokens(rawQuery);
  if (tokens.length === 0) return 0;
  const name = (dish.name || "").toLowerCase();
  const category = (dish.category || "").toLowerCase();
  const restaurant = (dish.restaurantName || "").toLowerCase();
  let score = 0;
  const nameWords = name.split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    if (name === token) score += 60;
    else if (nameWords[nameWords.length - 1] === token) score += 45;
    else if (name.startsWith(token)) score += 40;
    else if (new RegExp(`\\b${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(name)) score += 30;
    else if (name.includes(token)) score += 20;
    else if (category.includes(token)) score += 12;
    else if (restaurant.includes(token)) score += 8;
    else score += 2; // sirf description me mila
  }
  return score;
}

function formatTime12h(hhmm?: string): string {
  if (!hhmm || !hhmm.includes(":")) return "";
  const [hRaw, mRaw] = hhmm.split(":").map(Number);
  if (Number.isNaN(hRaw) || Number.isNaN(mRaw)) return hhmm;
  const suffix = hRaw >= 12 ? "PM" : "AM";
  const h12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  return `${h12}:${String(mRaw).padStart(2, "0")} ${suffix}`;
}

export function getShopOpenStatus(
  shopName: string,
  systemSettings?: SystemSettings,
  isClosedOverride?: boolean
): ShopOpenStatus {
  const specific = systemSettings?.restaurantStatuses?.[shopName];
  const globalStatus = systemSettings?.restaurantStatus;

  // Asal timing siteConfig se force hoti hai (Pakistan time), admin/
  // Firestore ki purani setting asar nahi karti: D Pizza 4 PM–12 AM,
  // Puff 3 PM–1 AM, The Zavii's Cafe 6 PM–3 AM.
  const forced = restaurantHoursPKT(shopName);
  const openStr = forced?.open || "16:00";
  const closeStr = forced?.close || "00:00";
  const openFormatted = formatTime12h(openStr) || "12:00 PM";
  const closeFormatted = formatTime12h(closeStr) || "11:00 PM";
  const hoursText = forced?.text || ORDERING_HOURS_TEXT;

  const isClosed = Boolean(isClosedOverride);

  if (isClosed) {
    return {
      isOpen: false,
      label: "Closed",
      detail: `Opens ${openFormatted}`,
      hoursText,
    };
  }

  // Real clock check: compare the current local time against open/close
  // (Dadu food shops: 12:00 PM – 11:00 PM). Previously this always returned
  // Open, so the badge could show "Open" at 3 AM.
  const toMinutes = (hhmm: string): number | null => {
    const [h, m] = hhmm.split(":").map((v) => Number(v));
    if (Number.isNaN(h) || Number.isNaN(m)) return null;
    return h * 60 + m;
  };
  const openMin = toMinutes(openStr);
  const closeMin = toMinutes(closeStr);
  if (openMin !== null && closeMin !== null) {
    const nowMin = nowMinutesPKT();
    // Aadhi raat paar wali timing (Puff 1 AM, Zavii 3 AM) bhi sahi:
    // close open se chhota ho to raat wala hissa bhi khula hai.
    const withinHours = forced
      ? closeMin < openMin
        ? nowMin >= openMin || (closeMin > 0 && nowMin < closeMin)
        : nowMin >= openMin && nowMin < closeMin
      : isOrderingOpenPKT();
    if (!withinHours) {
      return {
        isOpen: false,
        label: "Closed",
        detail: `Opens ${openFormatted}`,
        hoursText,
      };
    }
  }

  return {
    isOpen: true,
    label: "Open",
    detail: `Until ${closeFormatted}`,
    hoursText,
  };
}

const SHOP_DESCRIPTIONS: Record<string, { oneLineDescription: string; servesCuisine: string[] }> = {
  "d pizza food": {
    oneLineDescription: "Lava pizza, crispy broast, BBQ tikka and zinger burgers in Dadu. Open 4 PM to 12 AM.",
    servesCuisine: ["Pizza", "Broast", "BBQ", "Rolls"],
  },
  "puff & stuff cafe": {
    oneLineDescription: "Pizza, BBQ, karahi, handi and biryani in Dadu. Open 3 PM to 1 AM.",
    servesCuisine: ["Pizza", "BBQ", "Karahi & Handi", "Rice & Biryani"],
  },
  "the zavii's cafe": {
    oneLineDescription:
      "Pizza, neon burgers, Chinese, steak and cocktails — Gharebbad Muhala, Dawach St, Near Aiman's Spa & Salon, Dadu. Open 6 PM to 3 AM.",
    servesCuisine: ["Pizza", "Burgers", "Chinese", "Cocktails"],
  },
};

export function getShopProfile(
  shopName: string,
  systemSettings?: SystemSettings,
  shopDishes?: Dish[],
  realOrders?: Order[]
): ShopProfile {
  const cleanName = fixSpelling(shopName || "Dadu Kitchen");
  const key = cleanName.toLowerCase().trim();
  const descPreset = SHOP_DESCRIPTIONS[key];
  const specific = systemSettings?.restaurantStatuses?.[shopName] || systemSettings?.restaurantStatuses?.[cleanName];

  const derivedCuisines = Array.from(
    new Set((shopDishes || []).map((d) => normalizeCategoryName(d.category)).filter(Boolean))
  ).slice(0, 4);

  const servesCuisine =
    derivedCuisines.length > 0
      ? derivedCuisines
      : descPreset?.servesCuisine || ["Fresh Food"];

  const oneLineDescription =
    descPreset?.oneLineDescription ||
    `Order fresh ${servesCuisine.slice(0, 2).join(" & ").toLowerCase()} from ${cleanName} in Dadu.`;

  // Honest ratings ONLY: derive from actual rated orders for this shop if available, never invent fake numbers.
  let rating: string | null = null;
  let reviewCount = 0;

  if (realOrders && realOrders.length > 0) {
    const shopRatedOrders = realOrders.filter((o) => {
      const r = Number((o as any).rating || (o as any).restaurantRating || 0);
      if (r < 1 || r > 5) return false;
      const matchesShop = o.items?.some(
        (i) => (i.restaurantName || "").toLowerCase().trim() === key
      );
      return Boolean(matchesShop);
    });
    if (shopRatedOrders.length > 0) {
      const avg =
        shopRatedOrders.reduce(
          (sum, o) => sum + Number((o as any).rating || (o as any).restaurantRating || 0),
          0
        ) / shopRatedOrders.length;
      rating = avg.toFixed(1);
      reviewCount = shopRatedOrders.length;
    }
  }

  // Har restaurant ka apna delivery charge (siteConfig defaults,
  // admin override restaurantStatuses se). deliveryFee = Rs. 500+
  // wala standard charge jo card/profile par dikhta hai.
  const deliveryFee = deliveryFeesForRestaurant(shopName, specific).standardFee;

  // Minimum order Rs. 400 sab restaurant par (user rule); admin ne
  // is se zyada set kiya ho to wohi, kam kabhi nahi.
  const configuredMin = Number(specific?.minOrder || 0);
  const minOrder = Math.max(MIN_ORDER_RS, configuredMin || 0);

  const deliveryTime = DELIVERY_TIME_TEXT;

  const openStatus = getShopOpenStatus(shopName, systemSettings, false);

  // Honest price range computed from real menu items if available
  const prices = (shopDishes || [])
    .map((d) => Number(d.discountPrice || d.price || 0))
    .filter((p) => p > 0);
  const priceRange =
    prices.length > 0
      ? `Rs. ${Math.min(...prices).toLocaleString()} – Rs. ${Math.max(...prices).toLocaleString()}`
      : "Rs. 100 – Rs. 2,500";

  return {
    name: cleanName,
    rating,
    reviewCount,
    deliveryTime,
    minOrder,
    deliveryFee,
    oneLineDescription,
    servesCuisine,
    openingHours: openStatus.hoursText,
    priceRange,
  };
}

export function generateUniqueOrderId(prefix: "DF" | "DG" = "DF"): string {
  const timePart = Date.now().toString(36).toUpperCase().slice(-4);
  const randPart = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${timePart}${randPart}`;
}

export function formatOrderId(id: string | undefined | null): string {
  if (!id) return "#DF-NEW";
  const trimmed = String(id).trim();
  if (/^(DF|DG)-[A-Z0-9]{4,}$/i.test(trimmed)) {
    return `#${trimmed.toUpperCase()}`;
  }
  const suffix = trimmed.replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase();
  return `#DF-${suffix || "000001"}`;
}

export function calculateDeliveryFee(
  itemsSubtotal: number,
  _baseFeeInput?: number,
  _freeThresholdInput?: number,
  _doubleBelowInput?: number
): { fee: number; isFree: boolean; isDoubledBelow500: boolean; isSmallOrder: boolean; freeThreshold: number } {
  // Rule: koi free delivery nahi. Aam charge subtotal Rs. 500 se kam
  // Rs. 120, Rs. 500+ Rs. 70 (restaurant wala charge CartDrawer/App
  // deliveryFeeForSubtotal(subtotal, restaurantName) se lagta hai).
  const fee = deliveryFeeForSubtotal(itemsSubtotal);
  return {
    fee,
    isFree: false,
    isDoubledBelow500: false,
    isSmallOrder: itemsSubtotal > 0 && itemsSubtotal < SMALL_ORDER_THRESHOLD_RS,
    freeThreshold: SMALL_ORDER_THRESHOLD_RS,
  };
}

export function sanitizeBanner(banner: Banner): Banner | null {
  const rawRest = fixSpelling(banner.restaurantName || "");
  const rawDetail = fixSpelling(banner.detail || "");
  const combined = `${rawRest} ${rawDetail}`;

  if (
    isBlockedShop(rawRest) ||
    /\bfoodpanda\b|\bkfc\b|\blorem\s+ipsum\b|\bdolor\s+sit\s+amet\b|\b45%\b|\bhome\s+services?\b/i.test(
      combined
    )
  ) {
    return null;
  }

  let detail = rawDetail;
  const pctMatches = detail.match(/\b\d{1,2}%\s*(?:off)?/gi);
  if (pctMatches && pctMatches.length > 1) {
    const firstPct = detail.match(/\b(\d{1,2})%/)?.[1] || "20";
    detail = detail.replace(/\b\d{1,2}%\s*(?:off)?/gi, `${firstPct}% OFF`).replace(/OFF\s+OFF/gi, "OFF");
  }

  return {
    ...banner,
    restaurantName: rawRest,
    detail,
  };
}

// ============================================================================
// PROTECTED ACCOUNTS & DEMO DATA CLEANUP HELPERS
// ============================================================================
const PROTECTED_PHONES = new Set([
  "03277004471",
  "923277004471",
  "3277004471",
  "03277004427",
  "923277004427",
  "3277004427",
]);

export function normalizePhoneDigits(phone?: string | null): string {
  return String(phone || "").replace(/\D/g, "");
}

/**
 * STRICT PROTECTION GUARD:
 * NEVER delete or modify:
 * 1) Owner account: phone 03277004471, name "meer", role admin
 * 2) Pending user: Raza Khan, phone 03277004427 (must remain pending)
 */
export function isProtectedUserAccount(user: {
  phone?: string;
  name?: string;
  role?: string;
  email?: string;
}): boolean {
  const digits = normalizePhoneDigits(user?.phone);
  if (digits && PROTECTED_PHONES.has(digits)) return true;
  if (digits.endsWith("3277004471") || digits.endsWith("3277004427")) return true;
  const nameLower = (user?.name || "").trim().toLowerCase();
  if (nameLower === "raza khan") return true;
  if (nameLower === "meer" && user?.role === "admin") return true;
  if (user?.role === "admin") return true;
  return false;
}

export function isDemoOrderRecord(order: Partial<Order> & { id?: string }): boolean {
  const idStr = String(order?.id || "").toUpperCase();
  const nameStr = String(order?.userName || order?.name || "").toLowerCase();
  const riderStr = String(order?.riderName || "").toLowerCase();
  if (idStr.includes("DADU-ORDER_17") || idStr === "ORDER" || idStr.startsWith("DEMO")) return true;
  if (riderStr.includes("create name meer") || riderStr === "hero: meer") return true;
  if (nameStr.includes("demo") || nameStr.includes("test user") || nameStr === "test") return true;
  return false;
}

export function isDemoUserRecord(user: {
  phone?: string;
  name?: string;
  role?: string;
  email?: string;
}): boolean {
  if (isProtectedUserAccount(user)) return false;
  const nameLower = (user?.name || "").trim().toLowerCase();
  const phoneDigits = normalizePhoneDigits(user?.phone);
  if (nameLower.includes("create name meer")) return true;
  if (nameLower.includes("demo") || nameLower.includes("test") || nameLower.includes("dummy")) return true;
  if (phoneDigits === "03001234567" || phoneDigits === "03000000000" || phoneDigits === "03111111111") return true;
  return false;
}

