import { Dish } from "../types";

/**
 * Dishes bundled locally — D Pizza Food ONLY (38 dishes) since the
 * combined deploy of 29 Nov 2026. The 3 old demo restaurants
 * (Tasty Bites Dadu 104, Dadu Fast Food & Kitchen 23, S M Bilal
 * hotel 18 — 145 dishes total) were REMOVED from the bundle in that
 * deploy (owner order 29 Nov 11:28) and D Pizza Food's 38 dishes added
 * in the same deploy, so the site never went empty. The removed dishes
 * are backed up in deploy/combined-2026-11-29/removed-dishes.json.
 * NOTE: the old dishes still exist as Firestore `menu` docs — see the
 * deploy README for the Firestore cleanup step.
 *
 * WHY: every first-time visitor used to run a full getDocs on
 * `menu` (~145 reads per load). At the Spark free tier's 50,000
 * reads/day that alone exhausts the quota — the app now reads
 * dishes from this file FIRST (0 Firestore reads) and only uses
 * Firestore as a fallback (delta says full re-fetch, or the
 * bundle is empty). Admin edits still reach users through the
 * catalogue delta (./catalogDelta.ts), which re-fetches only the
 * changed dish by ID — see LOCAL_DISHES_SYNCED_AT below.
 *
 * D Pizza Food entries are clean (no zero-width chars or truncated
 * names — the old Firestore quirks applied to the removed Dadu Fast
 * Food dishes only).
 *
 * Tuple order matches the app's display order (stable sort by
 * position, ties in Firestore order) so the first paint shows
 * the same menu order as a live fetch.
 */

interface DishExtras {
  discountPrice?: number;
  position?: number;
  isFeatured?: boolean;
  isBestseller?: boolean;
  openingTime?: string;
  closingTime?: string;
  commission?: number;
  sizes?: [name: string, price: number][];
  flavors?: [name: string, price: number][];
  addOns?: [name: string, price: number][];
}

type DishTuple = [
  id: string,
  name: string,
  description: string,
  price: number,
  category: string,
  imageUrl: string,
  restaurantName: string,
  isAvailable: boolean,
  extras?: DishExtras,
];

// 38 dishes (D Pizza Food only), in display order.
const RAW_DISHES: DishTuple[] = [

  // ---- Pizza (menu: Small 350 / Medium 700 / Large 1000 / Extra Large 1300) ----
  ["d_pizza_pizza_small", "Small Pizza", "Classic pizza, baked fresh to order.", 350, "Pizza", "https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 35 }],
  ["d_pizza_pizza_medium", "Medium Pizza", "Classic pizza, baked fresh to order.", 700, "Pizza", "https://images.unsplash.com/photo-1604382354936-07c5d9983bd3?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 70 }],
  ["d_pizza_pizza_large", "Large Pizza", "Classic pizza, baked fresh to order.", 1000, "Pizza", "https://images.unsplash.com/photo-1593560708920-61dd98c46a4e?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 100 }],
  ["d_pizza_pizza_xlarge", "Extra Large Pizza", "Classic pizza, baked fresh to order.", 1300, "Pizza", "https://images.unsplash.com/photo-1513104890138-7c749659a591?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 130 }],
  // ---- Lava Pizza (menu: Small 600 / Medium 1000 / Large 1600 / X Large 2000) ----
  ["d_pizza_lava_pizza_small", "Lava Pizza Small", "Cheese-loaded lava pizza with a molten cheesy centre.", 600, "Pizza", "https://images.unsplash.com/photo-1541745537411-b8046dc6d66c?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 60 }],
  ["d_pizza_lava_pizza_medium", "Lava Pizza Medium", "Cheese-loaded lava pizza with a molten cheesy centre.", 1000, "Pizza", "https://images.unsplash.com/photo-1595708684082-a173bb3a06c5?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 100 }],
  ["d_pizza_lava_pizza_large", "Lava Pizza Large", "Cheese-loaded lava pizza with a molten cheesy centre.", 1600, "Pizza", "https://images.unsplash.com/photo-1574126154517-d1e0d89ef734?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 160 }],
  ["d_pizza_lava_pizza_xlarge", "Lava Pizza X Large", "Cheese-loaded lava pizza with a molten cheesy centre.", 2000, "Pizza", "https://images.unsplash.com/photo-1534308983496-4fabb1a015ee?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 200 }],
  // ---- Broast (menu: Broast 400 / Steam Broast 450 / Cheese Broast 450) + Fries 100 ----
  ["d_pizza_broast_broast", "Broast", "Crispy fried chicken broast.", 400, "Broast", "https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 40 }],
  ["d_pizza_broast_steam_broast", "Steam Broast", "Juicy steam-cooked broast.", 450, "Broast", "https://images.unsplash.com/photo-1524114664604-cd8133cd67ad?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 45 }],
  ["d_pizza_broast_cheese_broast", "Cheese Broast", "Crispy broast topped with melted cheese.", 450, "Broast", "https://images.unsplash.com/photo-1562967914-608f82629710?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 45 }],
  ["d_pizza_fries_fries", "Fries", "Hot and crispy fries.", 100, "Fries", "https://images.unsplash.com/photo-1576107232684-1279f390859f?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 10 }],
  // ---- Roll (menu section "ROLL") — split across the two existing roll categories (see header) ----
  ["d_pizza_rolls_afghani_roll", "Afghani Roll", "Creamy Afghani-style chicken roll.", 350, "Rolls & Wraps", "https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 35 }],
  ["d_pizza_rolls_jumbo_roll", "Jumbo Roll", "Big, filling chicken jumbo roll.", 250, "Rolls & Wraps", "https://images.unsplash.com/photo-1566740933430-b5e70b06d2d5?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 25 }],
  ["d_pizza_rolls_zinger_jumbo_roll", "Zinger Jumbo Roll", "Crispy zinger chicken in a jumbo roll.", 250, "Rolls & Wraps", "https://images.unsplash.com/photo-1600850056064-a8b380df8395?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 25 }],
  ["d_pizza_rolls_shawarma_roll", "Shawarma Roll", "Grilled shawarma meat wrapped in flatbread.", 150, "Rolls & Wraps", "https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 15 }],
  ["d_pizza_rolls_mayo_roll", "Mayo Roll", "Chicken roll with creamy mayo.", 150, "Rolls", "https://images.unsplash.com/photo-1600850056064-a8b380df8395?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 15 }],
  ["d_pizza_rolls_chatni_roll", "Chatni Roll", "Chicken roll with spicy chatni.", 150, "Rolls", "https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 15 }],
  ["d_pizza_rolls_cheese_roll", "Cheese Roll", "Chicken and cheese roll.", 220, "Rolls", "https://images.unsplash.com/photo-1566740933430-b5e70b06d2d5?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 20 }],
  // ---- Pasta (menu: Half 500 / Full 1000) ----
  ["d_pizza_pasta_half", "Half Pasta", "Half portion of fresh pasta.", 500, "Pasta", "https://images.unsplash.com/photo-1551183053-bf91a1d81141?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 50 }],
  ["d_pizza_pasta_full", "Full Pasta", "Full portion of fresh pasta.", 1000, "Pasta", "https://images.unsplash.com/photo-1563379926898-05f4575a45d8?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 100 }],
  // ---- Sandwich (menu: Club Sandwich 350 / Sandwich 300) ----
  ["d_pizza_sandwich_club_sandwich", "Club Sandwich", "Triple-layer club sandwich.", 350, "Sandwich", "https://images.unsplash.com/photo-1553909489-cd47e0907980?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 35 }],
  ["d_pizza_sandwich_sandwich", "Sandwich", "Freshly made sandwich.", 300, "Sandwich", "https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 30 }],
  // ---- Zinger (menu: Zinger Burger 250 / Zinger Tower 400 / Zinger Cheese Burger 350 / Pizza Burger 450) ----
  ["d_pizza_burgers_zinger_burger", "Zinger Burger", "Crispy zinger chicken burger.", 250, "Burgers", "https://images.unsplash.com/photo-1553979459-d2229ba7433b?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 25 }],
  ["d_pizza_burgers_zinger_tower", "Zinger Tower", "Towering double zinger burger.", 400, "Burgers", "https://images.unsplash.com/photo-1615297928064-24977384d0da?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 40 }],
  ["d_pizza_burgers_zinger_cheese_burger", "Zinger Cheese Burger", "Crispy zinger burger with melted cheese.", 350, "Burgers", "https://images.unsplash.com/photo-1594212699903-ec8a3eca50f5?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 35 }],
  ["d_pizza_burgers_pizza_burger", "Pizza Burger", "Pizza flavours in a burger.", 450, "Burgers", "https://images.unsplash.com/photo-1607013251379-e6eecfffe234?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 45 }],
  // ---- BBQ (menu: Chicken Tikka 400 / Chicken Malai Tikka 400 / Chicken Leg Piece Tikka 350 /
  //      Chicken Leg Malai Tikka 350 / Chicken Malai Boti 250 / Chicken Red Boti 250 /
  //      Reshmi Kabab 200 / Chicken Hot Wings 200) ----
  ["d_pizza_bbq_chicken_tikka", "Chicken Tikka", "Charcoal-grilled chicken tikka.", 400, "BBQ", "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 40 }],
  ["d_pizza_bbq_chicken_malai_tikka", "Chicken Malai Tikka", "Creamy malai-marinated grilled chicken tikka.", 400, "BBQ", "https://images.unsplash.com/photo-1626074353765-517a681e40be?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 40 }],
  ["d_pizza_bbq_chicken_leg_piece_tikka", "Chicken Leg Piece Tikka", "Grilled chicken leg piece tikka.", 350, "BBQ", "https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 35 }],
  ["d_pizza_bbq_chicken_leg_malai_tikka", "Chicken Leg Malai Tikka", "Creamy malai-marinated grilled chicken leg tikka.", 350, "BBQ", "https://images.unsplash.com/photo-1603360946369-dc9bb6258143?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 35 }],
  ["d_pizza_bbq_chicken_malai_boti", "Chicken Malai Boti", "Soft, creamy malai chicken boti, grilled.", 250, "BBQ", "https://images.unsplash.com/photo-1679711246825-1f2bd51b16d0?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 25 }],
  ["d_pizza_bbq_chicken_red_boti", "Chicken Red Boti", "Spicy red-marinated grilled chicken boti.", 250, "BBQ", "https://images.unsplash.com/photo-1558030006-450675393462?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 25 }],
  ["d_pizza_bbq_reshmi_kabab", "Reshmi Kabab", "Soft, silky reshmi kabab, grilled.", 200, "BBQ", "https://images.unsplash.com/photo-1529193591184-b1d58069ecdd?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 20 }],
  ["d_pizza_bbq_chicken_hot_wings", "Chicken Hot Wings", "Spicy grilled chicken hot wings.", 200, "BBQ", "https://images.unsplash.com/photo-1626645738196-c2a7c87a8f58?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 20 }],
  // ---- BBQ Platters (each is ONE orderable item; contents in the description) ----
  ["d_pizza_platter_01", "BBQ Platter 01", "1 Chicken Tikka, 1 Reshmi Kabab, Chicken Red Boti, Chicken Malai Boti.", 1000, "Deals & Combos", "https://images.unsplash.com/photo-1544025162-d76694265947?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 100 }],
  ["d_pizza_platter_02", "BBQ Platter 02", "1 Chicken Red Tikka, 1 Chicken White Tikka, 2 Reshmi Kabab, Chicken Red Boti, Chicken Malai Boti, Poori.", 1800, "Deals & Combos", "https://images.unsplash.com/photo-1600891964599-f61ba0e24092?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 180 }],
  ["d_pizza_platter_03", "BBQ Platter 03", "1 Chicken Red Tikka, 1 Chicken White Tikka, 2 Reshmi Kabab, 2 Chicken Red Boti, 2 Chicken Malai Boti.", 2100, "Deals & Combos", "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=800&q=80", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 210 }],
]

/** Epoch ms when this bundle was exported from Firestore
 * (28 Nov 2026). Used as the `savedAt` when the app builds the
 * dish list from the bundle instead of Firestore, so the
 * catalogue delta only re-fetches admin changes made AFTER this
 * moment — anything earlier is already in the bundle. Update
 * this whenever the bundle is re-exported from Firestore. */
export const LOCAL_DISHES_SYNCED_AT = 1795853764642;

export const LOCAL_DISHES: Dish[] = RAW_DISHES.map(
  ([id, name, description, price, category, imageUrl, restaurantName, isAvailable, extras]) => ({
    id,
    name,
    description,
    price,
    category,
    imageUrl,
    restaurantName,
    isAvailable,
    type: "food",
    ...(extras?.discountPrice !== undefined ? { discountPrice: extras.discountPrice } : {}),
    ...(extras?.position !== undefined ? { position: extras.position } : {}),
    ...(extras?.isFeatured ? { isFeatured: true } : {}),
    ...(extras?.isBestseller ? { isBestseller: true } : {}),
    ...(extras?.openingTime ? { openingTime: extras.openingTime } : {}),
    ...(extras?.closingTime ? { closingTime: extras.closingTime } : {}),
    ...(extras?.commission !== undefined ? { commission: extras.commission } : {}),
    ...(extras?.sizes ? { sizes: extras.sizes.map(([sName, sPrice]) => ({ name: sName, price: sPrice })) } : {}),
    ...(extras?.flavors ? { flavors: extras.flavors.map(([fName, fPrice]) => ({ name: fName, price: fPrice })) } : {}),
    ...(extras?.addOns ? { addOns: extras.addOns.map(([aName, aPrice]) => ({ name: aName, price: aPrice })) } : {}),
  }),
);
