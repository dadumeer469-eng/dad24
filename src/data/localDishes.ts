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
  ["d_pizza_pizza_small", "Small Pizza", "Classic pizza, baked fresh to order.", 350, "Pizza", "/images/d-pizza/d_pizza_pizza_small.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 35 }],
  ["d_pizza_pizza_medium", "Medium Pizza", "Classic pizza, baked fresh to order.", 700, "Pizza", "/images/d-pizza/d_pizza_pizza_medium.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 70 }],
  ["d_pizza_pizza_large", "Large Pizza", "Classic pizza, baked fresh to order.", 1000, "Pizza", "/images/d-pizza/d_pizza_pizza_large.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 100 }],
  ["d_pizza_pizza_xlarge", "Extra Large Pizza", "Classic pizza, baked fresh to order.", 1300, "Pizza", "/images/d-pizza/d_pizza_pizza_xlarge.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 130 }],
  // ---- Lava Pizza (menu: Small 600 / Medium 1000 / Large 1600 / X Large 2000) ----
  ["d_pizza_lava_pizza_small", "Lava Pizza Small", "Cheese-loaded lava pizza with a molten cheesy centre.", 600, "Pizza", "/images/d-pizza/d_pizza_lava_pizza_small.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 60 }],
  ["d_pizza_lava_pizza_medium", "Lava Pizza Medium", "Cheese-loaded lava pizza with a molten cheesy centre.", 1000, "Pizza", "/images/d-pizza/d_pizza_lava_pizza_medium.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 100 }],
  ["d_pizza_lava_pizza_large", "Lava Pizza Large", "Cheese-loaded lava pizza with a molten cheesy centre.", 1600, "Pizza", "/images/d-pizza/d_pizza_lava_pizza_large.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 160 }],
  ["d_pizza_lava_pizza_xlarge", "Lava Pizza X Large", "Cheese-loaded lava pizza with a molten cheesy centre.", 2000, "Pizza", "/images/d-pizza/d_pizza_lava_pizza_xlarge.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 200 }],
  // ---- Broast (menu: Broast 400 / Steam Broast 450 / Cheese Broast 450) + Fries 100 ----
  ["d_pizza_broast_broast", "Broast", "Crispy fried chicken broast.", 400, "Broast", "/images/d-pizza/d_pizza_broast_broast.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 40 }],
  ["d_pizza_broast_steam_broast", "Steam Broast", "Juicy steam-cooked broast.", 450, "Broast", "/images/d-pizza/d_pizza_broast_steam_broast.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 45 }],
  ["d_pizza_broast_cheese_broast", "Cheese Broast", "Crispy broast topped with melted cheese.", 450, "Broast", "/images/d-pizza/d_pizza_broast_cheese_broast.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 45 }],
  ["d_pizza_fries_fries", "Fries", "Hot and crispy fries.", 100, "Fries", "/images/d-pizza/d_pizza_fries_fries.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 10 }],
  // ---- Roll (menu section "ROLL") — split across the two existing roll categories (see header) ----
  ["d_pizza_rolls_afghani_roll", "Afghani Roll", "Creamy Afghani-style chicken roll.", 350, "Rolls & Wraps", "/images/d-pizza/d_pizza_rolls_afghani_roll.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 35 }],
  ["d_pizza_rolls_jumbo_roll", "Jumbo Roll", "Big, filling chicken jumbo roll.", 250, "Rolls & Wraps", "/images/d-pizza/d_pizza_rolls_jumbo_roll.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 25 }],
  ["d_pizza_rolls_zinger_jumbo_roll", "Zinger Jumbo Roll", "Crispy zinger chicken in a jumbo roll.", 250, "Rolls & Wraps", "/images/d-pizza/d_pizza_rolls_zinger_jumbo_roll.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 25 }],
  ["d_pizza_rolls_shawarma_roll", "Shawarma Roll", "Grilled shawarma meat wrapped in flatbread.", 150, "Rolls & Wraps", "/images/d-pizza/d_pizza_rolls_shawarma_roll.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 15 }],
  ["d_pizza_rolls_mayo_roll", "Mayo Roll", "Chicken roll with creamy mayo.", 150, "Rolls", "/images/d-pizza/d_pizza_rolls_mayo_roll.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 15 }],
  ["d_pizza_rolls_chatni_roll", "Chatni Roll", "Chicken roll with spicy chatni.", 150, "Rolls", "/images/d-pizza/d_pizza_rolls_chatni_roll.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 15 }],
  ["d_pizza_rolls_cheese_roll", "Cheese Roll", "Chicken and cheese roll.", 220, "Rolls", "/images/d-pizza/d_pizza_rolls_cheese_roll.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 20 }],
  // ---- Pasta (menu: Half 500 / Full 1000) ----
  ["d_pizza_pasta_half", "Half Pasta", "Half portion of fresh pasta.", 500, "Pasta", "/images/d-pizza/d_pizza_pasta_half.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 50 }],
  ["d_pizza_pasta_full", "Full Pasta", "Full portion of fresh pasta.", 1000, "Pasta", "/images/d-pizza/d_pizza_pasta_full.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 100 }],
  // ---- Sandwich (menu: Club Sandwich 350 / Sandwich 300) ----
  ["d_pizza_sandwich_club_sandwich", "Club Sandwich", "Triple-layer club sandwich.", 350, "Sandwich", "/images/d-pizza/d_pizza_sandwich_club_sandwich.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 35 }],
  ["d_pizza_sandwich_sandwich", "Sandwich", "Freshly made sandwich.", 300, "Sandwich", "/images/d-pizza/d_pizza_sandwich_sandwich.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 30 }],
  // ---- Zinger (menu: Zinger Burger 250 / Zinger Tower 400 / Zinger Cheese Burger 350 / Pizza Burger 450) ----
  ["d_pizza_burgers_zinger_burger", "Zinger Burger", "Crispy zinger chicken burger.", 250, "Burgers", "/images/d-pizza/d_pizza_burgers_zinger_burger.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 25 }],
  ["d_pizza_burgers_zinger_tower", "Zinger Tower", "Towering double zinger burger.", 400, "Burgers", "/images/d-pizza/d_pizza_burgers_zinger_tower.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 40 }],
  ["d_pizza_burgers_zinger_cheese_burger", "Zinger Cheese Burger", "Crispy zinger burger with melted cheese.", 350, "Burgers", "/images/d-pizza/d_pizza_burgers_zinger_cheese_burger.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 35 }],
  ["d_pizza_burgers_pizza_burger", "Pizza Burger", "Pizza flavours in a burger.", 450, "Burgers", "/images/d-pizza/d_pizza_burgers_pizza_burger.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 45 }],
  // ---- BBQ (menu: Chicken Tikka 400 / Chicken Malai Tikka 400 / Chicken Leg Piece Tikka 350 /
  //      Chicken Leg Malai Tikka 350 / Chicken Malai Boti 250 / Chicken Red Boti 250 /
  //      Reshmi Kabab 200 / Chicken Hot Wings 200) ----
  ["d_pizza_bbq_chicken_tikka", "Chicken Tikka", "Charcoal-grilled chicken tikka.", 400, "BBQ", "/images/d-pizza/d_pizza_bbq_chicken_tikka.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 40 }],
  ["d_pizza_bbq_chicken_malai_tikka", "Chicken Malai Tikka", "Creamy malai-marinated grilled chicken tikka.", 400, "BBQ", "/images/d-pizza/d_pizza_bbq_chicken_malai_tikka.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 40 }],
  ["d_pizza_bbq_chicken_leg_piece_tikka", "Chicken Leg Piece Tikka", "Grilled chicken leg piece tikka.", 350, "BBQ", "/images/d-pizza/d_pizza_bbq_chicken_leg_piece_tikka.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 35 }],
  ["d_pizza_bbq_chicken_leg_malai_tikka", "Chicken Leg Malai Tikka", "Creamy malai-marinated grilled chicken leg tikka.", 350, "BBQ", "/images/d-pizza/d_pizza_bbq_chicken_leg_malai_tikka.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 35 }],
  ["d_pizza_bbq_chicken_malai_boti", "Chicken Malai Boti", "Soft, creamy malai chicken boti, grilled.", 250, "BBQ", "/images/d-pizza/d_pizza_bbq_chicken_malai_boti.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 25 }],
  ["d_pizza_bbq_chicken_red_boti", "Chicken Red Boti", "Spicy red-marinated grilled chicken boti.", 250, "BBQ", "/images/d-pizza/d_pizza_bbq_chicken_red_boti.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 25 }],
  ["d_pizza_bbq_reshmi_kabab", "Reshmi Kabab", "Soft, silky reshmi kabab, grilled.", 200, "BBQ", "/images/d-pizza/d_pizza_bbq_reshmi_kabab.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 20 }],
  ["d_pizza_bbq_chicken_hot_wings", "Chicken Hot Wings", "Spicy grilled chicken hot wings.", 200, "BBQ", "/images/d-pizza/d_pizza_bbq_chicken_hot_wings.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 20 }],
  // ---- BBQ Platters (each is ONE orderable item; contents in the description) ----
  ["d_pizza_platter_01", "BBQ Platter 01", "1 Chicken Tikka, 1 Reshmi Kabab, Chicken Red Boti, Chicken Malai Boti.", 1000, "Deals & Combos", "/images/d-pizza/d_pizza_platter_01.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 100 }],
  ["d_pizza_platter_02", "BBQ Platter 02", "1 Chicken Red Tikka, 1 Chicken White Tikka, 2 Reshmi Kabab, Chicken Red Boti, Chicken Malai Boti, Poori.", 1800, "Deals & Combos", "/images/d-pizza/d_pizza_platter_02.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 180 }],
  ["d_pizza_platter_03", "BBQ Platter 03", "1 Chicken Red Tikka, 1 Chicken White Tikka, 2 Reshmi Kabab, 2 Chicken Red Boti, 2 Chicken Malai Boti.", 2100, "Deals & Combos", "/images/d-pizza/d_pizza_platter_03.webp", "D Pizza Food", true, { openingTime: "16:00", closingTime: "02:00", commission: 210 }],

  // ---- Puff & Stuff Cafe (21 Dec 2026, naya menu; sirf selected kaam ke items) ----
  ["puff_pizza_ps_special", "PS Special Pizza", "House special loaded pizza with chicken, cheese and signature sauce.", 500, "Pizza", "/images/puff-stuff/puff_pizza_ps_special.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0, sizes: [["Small", 500], ["Medium", 800], ["Large", 1200]] }],
  ["puff_pizza_tikka", "Tikka Pizza", "Smoky chicken tikka chunks on a cheesy pizza base.", 450, "Pizza", "/images/puff-stuff/puff_pizza_tikka.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0, sizes: [["Small", 450], ["Medium", 700], ["Large", 1100]] }],
  ["puff_pizza_fajita", "Fajita Pizza", "Fajita chicken, capsicum and onion on a cheesy base.", 450, "Pizza", "/images/puff-stuff/puff_pizza_fajita.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0, sizes: [["Small", 450], ["Medium", 700], ["Large", 1100]] }],
  ["puff_pizza_malai_boti", "Malai Boti Pizza", "Creamy malai boti pieces over melted cheese.", 450, "Pizza", "/images/puff-stuff/puff_pizza_malai_boti.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0, sizes: [["Small", 450], ["Medium", 700], ["Large", 1100]] }],
  ["puff_pizza_crown_crust", "Crown Crust Pizza", "Cheese-filled crown crust with loaded toppings.", 500, "Pizza", "/images/puff-stuff/puff_pizza_crown_crust.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0, sizes: [["Small", 500], ["Medium", 800], ["Large", 1200]] }],
  ["puff_burger_zinger", "Zinger Burger", "Crispy zinger fillet with mayo in a soft bun.", 350, "Burgers", "/images/puff-stuff/puff_burger_zinger.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_burger_zinger_cheese", "Zinger Cheese Burger", "Crispy zinger fillet with cheese and mayo.", 400, "Burgers", "/images/puff-stuff/puff_burger_zinger_cheese.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_burger_tikka", "Tikka Burger", "Grilled chicken tikka patty with mint mayo.", 400, "Burgers", "/images/puff-stuff/puff_burger_tikka.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_burger_double_decker", "Double Decker Burger", "Double crispy chicken layers with cheese and sauce.", 700, "Burgers", "/images/puff-stuff/puff_burger_double_decker.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_broast_chest", "Chest Broast", "Crispy fried chicken chest broast.", 500, "Broast", "/images/puff-stuff/puff_broast_chest.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_broast_chatpata", "Chatpata Broast", "Spicy chatpata-style crispy broast.", 550, "Broast", "/images/puff-stuff/puff_broast_chatpata.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_wings_crispy", "Crispy Wings (6 pc)", "Six crispy fried chicken wings.", 600, "Broast", "/images/puff-stuff/puff_wings_crispy.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_roll_chicken", "Chicken Roll", "Chicken wrapped in a soft paratha roll.", 200, "Rolls & Wraps", "/images/puff-stuff/puff_roll_chicken.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_roll_mayo", "Mayo Roll", "Chicken roll with creamy mayo.", 250, "Rolls & Wraps", "/images/puff-stuff/puff_roll_mayo.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_roll_special", "Special Roll", "Loaded house special chicken roll.", 350, "Rolls & Wraps", "/images/puff-stuff/puff_roll_special.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_roll_malai_boti", "Malai Boti Roll", "Creamy malai boti wrapped in paratha.", 350, "Rolls & Wraps", "/images/puff-stuff/puff_roll_malai_boti.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_roll_kabab_mayo", "Kabab Mayo Roll", "Kabab and mayo wrapped in a soft roll.", 350, "Rolls & Wraps", "/images/puff-stuff/puff_roll_kabab_mayo.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_bbq_chest_tikka", "Chest Tikka", "Charcoal-grilled chicken chest tikka.", 450, "BBQ", "/images/puff-stuff/puff_bbq_chest_tikka.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_bbq_malai_tikka", "Malai Tikka", "Creamy malai-marinated grilled tikka.", 470, "BBQ", "/images/puff-stuff/puff_bbq_malai_tikka.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_bbq_chicken_boti", "Chicken Boti (8 pc)", "Eight pieces of grilled chicken boti.", 740, "BBQ", "/images/puff-stuff/puff_bbq_chicken_boti.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_bbq_reshmi_kabab", "Reshmi Kabab (4 pc)", "Four soft, silky reshmi kababs.", 750, "BBQ", "/images/puff-stuff/puff_bbq_reshmi_kabab.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_bbq_cheese_kabab", "Cheese Kabab (4 pc)", "Four cheese-stuffed grilled kababs.", 750, "BBQ", "/images/puff-stuff/puff_bbq_cheese_kabab.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_karahi_chicken_special", "Special Chicken Karahi", "House special chicken karahi, cooked fresh. Half ½ kg / Full 1 kg.", 1200, "Karahi & Handi", "/images/puff-stuff/puff_karahi_chicken_special.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0, sizes: [["Half (½ kg)", 1200], ["Full (1 kg)", 2250]] }],
  ["puff_karahi_chicken_white", "Chicken White Karahi", "Creamy white chicken karahi. Half ½ kg / Full 1 kg.", 1200, "Karahi & Handi", "/images/puff-stuff/puff_karahi_chicken_white.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0, sizes: [["Half (½ kg)", 1200], ["Full (1 kg)", 2250]] }],
  ["puff_handi_chicken_special", "Special Chicken Handi", "House special chicken handi in a clay pot style gravy. Half ½ kg / Full 1 kg.", 1200, "Karahi & Handi", "/images/puff-stuff/puff_handi_chicken_special.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0, sizes: [["Half (½ kg)", 1200], ["Full (1 kg)", 2300]] }],
  ["puff_handi_chicken_makhni", "Chicken Makhni Handi", "Buttery makhni chicken handi. Half ½ kg / Full 1 kg.", 1300, "Karahi & Handi", "/images/puff-stuff/puff_handi_chicken_makhni.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0, sizes: [["Half (½ kg)", 1300], ["Full (1 kg)", 2400]] }],
  ["puff_rice_chicken_biryani", "Chicken Biryani", "Fragrant chicken biryani with raita.", 800, "Rice & Biryani", "/images/puff-stuff/puff_rice_chicken_biryani.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_rice_matka_biryani", "Matka Biryani", "Biryani sealed and served in a clay matka.", 1100, "Rice & Biryani", "/images/puff-stuff/puff_rice_matka_biryani.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_rice_chicken_fried", "Chicken Fried Rice", "Wok-tossed chicken fried rice.", 790, "Rice & Biryani", "/images/puff-stuff/puff_rice_chicken_fried.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_special_chargha", "Chicken Chargha", "Whole steam-roasted chargha chicken.", 1800, "Specials", "/images/puff-stuff/puff_special_chargha.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_special_chicken_sajji", "Chicken Sajji", "Whole sajji chicken with seasoned rice.", 2000, "Specials", "/images/puff-stuff/puff_special_chicken_sajji.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_fries_loaded_matka", "Loaded Matka Fries", "Loaded cheese fries served matka style.", 650, "Fries", "/images/puff-stuff/puff_fries_loaded_matka.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_fries_masala", "Masala Fries", "Crispy fries tossed in masala.", 200, "Fries", "/images/puff-stuff/puff_fries_masala.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_pasta_alfredo", "Alfredo Pasta", "Creamy white sauce alfredo pasta.", 900, "Pasta", "/images/puff-stuff/puff_pasta_alfredo.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_pasta_creamy", "Creamy Pasta", "Rich creamy chicken pasta.", 800, "Pasta", "/images/puff-stuff/puff_pasta_creamy.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_tandoori_plain_naan", "Plain Naan", "Fresh tandoori plain naan.", 50, "Tandoori", "/images/puff-stuff/puff_tandoori_plain_naan.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_tandoori_garlic_naan", "Garlic Naan", "Buttered garlic naan from the tandoor.", 90, "Tandoori", "/images/puff-stuff/puff_tandoori_garlic_naan.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_tandoori_roghni_naan", "Roghni Naan", "Sesame-topped roghni naan.", 80, "Tandoori", "/images/puff-stuff/puff_tandoori_roghni_naan.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_drink_limca", "Limca", "Chilled lemon soda.", 150, "Drinks", "/images/puff-stuff/puff_drink_limca.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_drink_buddy_pepsi_7up", "Buddy Pepsi / 7 Up", "Chilled buddy soft drink.", 100, "Drinks", "/images/puff-stuff/puff_drink_buddy_pepsi_7up.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_drink_mint_margarita", "Mint Margarita", "Refreshing mint margarita mocktail.", 350, "Drinks", "/images/puff-stuff/puff_drink_mint_margarita.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_drink_oreo_shake", "Oreo Shake", "Thick Oreo cookie milkshake.", 450, "Drinks", "/images/puff-stuff/puff_drink_oreo_shake.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
  ["puff_drink_special_milk_tea", "Special Milk Tea", "Hot special doodh patti chai.", 100, "Drinks", "/images/puff-stuff/puff_drink_special_milk_tea.webp", "Puff & Stuff Cafe", true, { openingTime: "16:00", closingTime: "01:00", commission: 0 }],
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
