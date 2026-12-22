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
  ["puff_pizza_ps_special", "PS Special Pizza", "House special loaded pizza with chicken, cheese and signature sauce.", 500, "Pizza", "/images/puff-stuff/puff_pizza_ps_special.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0, sizes: [["Small", 500], ["Medium", 800], ["Large", 1200]] }],
  ["puff_pizza_tikka", "Tikka Pizza", "Smoky chicken tikka chunks on a cheesy pizza base.", 450, "Pizza", "/images/puff-stuff/puff_pizza_tikka.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0, sizes: [["Small", 450], ["Medium", 700], ["Large", 1100]] }],
  ["puff_pizza_fajita", "Fajita Pizza", "Fajita chicken, capsicum and onion on a cheesy base.", 450, "Pizza", "/images/puff-stuff/puff_pizza_fajita.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0, sizes: [["Small", 450], ["Medium", 700], ["Large", 1100]] }],
  ["puff_pizza_malai_boti", "Malai Boti Pizza", "Creamy malai boti pieces over melted cheese.", 450, "Pizza", "/images/puff-stuff/puff_pizza_malai_boti.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0, sizes: [["Small", 450], ["Medium", 700], ["Large", 1100]] }],
  ["puff_pizza_crown_crust", "Crown Crust Pizza", "Cheese-filled crown crust with loaded toppings.", 500, "Pizza", "/images/puff-stuff/puff_pizza_crown_crust.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0, sizes: [["Small", 500], ["Medium", 800], ["Large", 1200]] }],
  ["puff_burger_zinger", "Zinger Burger", "Crispy zinger fillet with mayo in a soft bun.", 350, "Burgers", "/images/puff-stuff/puff_burger_zinger.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_burger_zinger_cheese", "Zinger Cheese Burger", "Crispy zinger fillet with cheese and mayo.", 400, "Burgers", "/images/puff-stuff/puff_burger_zinger_cheese.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_burger_tikka", "Tikka Burger", "Grilled chicken tikka patty with mint mayo.", 400, "Burgers", "/images/puff-stuff/puff_burger_tikka.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_burger_double_decker", "Double Decker Burger", "Double crispy chicken layers with cheese and sauce.", 700, "Burgers", "/images/puff-stuff/puff_burger_double_decker.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_broast_chest", "Chest Broast", "Crispy fried chicken chest broast.", 500, "Broast", "/images/puff-stuff/puff_broast_chest.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_broast_chatpata", "Chatpata Broast", "Spicy chatpata-style crispy broast.", 550, "Broast", "/images/puff-stuff/puff_broast_chatpata.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_wings_crispy", "Crispy Wings (6 pc)", "Six crispy fried chicken wings.", 600, "Broast", "/images/puff-stuff/puff_wings_crispy.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_roll_chicken", "Chicken Roll", "Chicken wrapped in a soft paratha roll.", 200, "Rolls & Wraps", "/images/puff-stuff/puff_roll_chicken.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_roll_mayo", "Mayo Roll", "Chicken roll with creamy mayo.", 250, "Rolls & Wraps", "/images/puff-stuff/puff_roll_mayo.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_roll_special", "Special Roll", "Loaded house special chicken roll.", 350, "Rolls & Wraps", "/images/puff-stuff/puff_roll_special.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_roll_malai_boti", "Malai Boti Roll", "Creamy malai boti wrapped in paratha.", 350, "Rolls & Wraps", "/images/puff-stuff/puff_roll_malai_boti.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_roll_kabab_mayo", "Kabab Mayo Roll", "Kabab and mayo wrapped in a soft roll.", 350, "Rolls & Wraps", "/images/puff-stuff/puff_roll_kabab_mayo.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_bbq_chest_tikka", "Chest Tikka", "Charcoal-grilled chicken chest tikka.", 450, "BBQ", "/images/puff-stuff/puff_bbq_chest_tikka.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_bbq_malai_tikka", "Malai Tikka", "Creamy malai-marinated grilled tikka.", 470, "BBQ", "/images/puff-stuff/puff_bbq_malai_tikka.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_bbq_chicken_boti", "Chicken Boti (8 pc)", "Eight pieces of grilled chicken boti.", 740, "BBQ", "/images/puff-stuff/puff_bbq_chicken_boti.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_bbq_reshmi_kabab", "Reshmi Kabab (4 pc)", "Four soft, silky reshmi kababs.", 750, "BBQ", "/images/puff-stuff/puff_bbq_reshmi_kabab.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_bbq_cheese_kabab", "Cheese Kabab (4 pc)", "Four cheese-stuffed grilled kababs.", 750, "BBQ", "/images/puff-stuff/puff_bbq_cheese_kabab.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_karahi_chicken_special", "Special Chicken Karahi", "House special chicken karahi, cooked fresh. Half ½ kg / Full 1 kg.", 1200, "Karahi & Handi", "/images/puff-stuff/puff_karahi_chicken_special.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0, sizes: [["Half (½ kg)", 1200], ["Full (1 kg)", 2250]] }],
  ["puff_karahi_chicken_white", "Chicken White Karahi", "Creamy white chicken karahi. Half ½ kg / Full 1 kg.", 1200, "Karahi & Handi", "/images/puff-stuff/puff_karahi_chicken_white.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0, sizes: [["Half (½ kg)", 1200], ["Full (1 kg)", 2250]] }],
  ["puff_handi_chicken_special", "Special Chicken Handi", "House special chicken handi in a clay pot style gravy. Half ½ kg / Full 1 kg.", 1200, "Karahi & Handi", "/images/puff-stuff/puff_handi_chicken_special.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0, sizes: [["Half (½ kg)", 1200], ["Full (1 kg)", 2300]] }],
  ["puff_handi_chicken_makhni", "Chicken Makhni Handi", "Buttery makhni chicken handi. Half ½ kg / Full 1 kg.", 1300, "Karahi & Handi", "/images/puff-stuff/puff_handi_chicken_makhni.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0, sizes: [["Half (½ kg)", 1300], ["Full (1 kg)", 2400]] }],
  ["puff_rice_chicken_biryani", "Chicken Biryani", "Fragrant chicken biryani with raita.", 800, "Rice & Biryani", "/images/puff-stuff/puff_rice_chicken_biryani.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_rice_matka_biryani", "Matka Biryani", "Biryani sealed and served in a clay matka.", 1100, "Rice & Biryani", "/images/puff-stuff/puff_rice_matka_biryani.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_rice_chicken_fried", "Chicken Fried Rice", "Wok-tossed chicken fried rice.", 790, "Rice & Biryani", "/images/puff-stuff/puff_rice_chicken_fried.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_special_chargha", "Chicken Chargha", "Whole steam-roasted chargha chicken.", 1800, "Specials", "/images/puff-stuff/puff_special_chargha.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_special_chicken_sajji", "Chicken Sajji", "Whole sajji chicken with seasoned rice.", 2000, "Specials", "/images/puff-stuff/puff_special_chicken_sajji.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_fries_loaded_matka", "Loaded Matka Fries", "Loaded cheese fries served matka style.", 650, "Fries", "/images/puff-stuff/puff_fries_loaded_matka.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_fries_masala", "Masala Fries", "Crispy fries tossed in masala.", 200, "Fries", "/images/puff-stuff/puff_fries_masala.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_pasta_alfredo", "Alfredo Pasta", "Creamy white sauce alfredo pasta.", 900, "Pasta", "/images/puff-stuff/puff_pasta_alfredo.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_pasta_creamy", "Creamy Pasta", "Rich creamy chicken pasta.", 800, "Pasta", "/images/puff-stuff/puff_pasta_creamy.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_tandoori_plain_naan", "Plain Naan", "Fresh tandoori plain naan.", 50, "Tandoori", "/images/puff-stuff/puff_tandoori_plain_naan.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_tandoori_garlic_naan", "Garlic Naan", "Buttered garlic naan from the tandoor.", 90, "Tandoori", "/images/puff-stuff/puff_tandoori_garlic_naan.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_tandoori_roghni_naan", "Roghni Naan", "Sesame-topped roghni naan.", 80, "Tandoori", "/images/puff-stuff/puff_tandoori_roghni_naan.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_drink_limca", "Limca", "Chilled lemon soda.", 150, "Drinks", "/images/puff-stuff/puff_drink_limca.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_drink_buddy_pepsi_7up", "Buddy Pepsi / 7 Up", "Chilled buddy soft drink.", 100, "Drinks", "/images/puff-stuff/puff_drink_buddy_pepsi_7up.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_drink_mint_margarita", "Mint Margarita", "Refreshing mint margarita mocktail.", 350, "Drinks", "/images/puff-stuff/puff_drink_mint_margarita.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_drink_oreo_shake", "Oreo Shake", "Thick Oreo cookie milkshake.", 450, "Drinks", "/images/puff-stuff/puff_drink_oreo_shake.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],
  ["puff_drink_special_milk_tea", "Special Milk Tea", "Hot special doodh patti chai.", 100, "Drinks", "/images/puff-stuff/puff_drink_special_milk_tea.webp", "Puff & Stuff Cafe", true, { openingTime: "15:00", closingTime: "01:00", commission: 0 }],

  // ---- The Zavii's Cafe (22 Dec 2026, menu ke saare 86 items; timing 6 PM–3 AM PKT, commission 0) ----
  ["zavii_chicken_tikka_pizza", "Chicken Tikka Pizza", "Smoky chicken tikka, onion, capsicum aur melted mozzarella wala classic pizza.", 450, "Pizza", "/images/zavii/zavii-chicken-tikka-pizza.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Small", 450], ["Medium", 750], ["Large", 1150]] }],
  ["zavii_chicken_fajita_pizza", "Chicken Fajita Pizza", "Fajita-spiced chicken, bell peppers aur onion ke saath cheesy pizza.", 450, "Pizza", "/images/zavii/zavii-chicken-fajita-pizza.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Small", 450], ["Medium", 750], ["Large", 1150]] }],
  ["zavii_cheese_lover_pizza", "Cheese Lover Pizza", "Extra mozzarella aur cheddar cheese wala full cheesy pizza.", 450, "Pizza", "/images/zavii/zavii-cheese-lovers-pizza.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Small", 450], ["Medium", 750], ["Large", 1150]] }],
  ["zavii_chicken_supreme_pizza", "Chicken Supreme Pizza", "Spiced chicken, pepperoni, mushrooms aur olives se loaded supreme pizza.", 450, "Pizza", "/images/zavii/zavii-supreme-pizza.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Small", 450], ["Medium", 750], ["Large", 1150]] }],
  ["zavii_hot_n_spicy_pizza", "Hot n Spicy Pizza", "Jalapenos aur red chilli flakes wala tez mirch masala pizza.", 450, "Pizza", "/images/zavii/zavii-bbq-chicken-pizza.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Small", 450], ["Medium", 750], ["Large", 1150]] }],
  ["zavii_signature_pizza", "Zavii's Signature Pizza", "Chef special \u2014 premium chicken, jalapenos, mushrooms aur black olives.", 500, "Pizza", "/images/zavii/zavii-legend-special-pizza.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Small", 500], ["Medium", 800], ["Large", 1250]] }],
  ["zavii_pakistani_fire_pizza", "Pakistani Fire Pizza", "Spicy tikka chicken aur desi garlic drizzle wala fiery pizza.", 500, "Pizza", "/images/zavii/zavii-chicken-tikka-pizza.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Small", 500], ["Medium", 800], ["Large", 1250]] }],
  ["zavii_creamy_melt_pizza", "Creamy Melt Pizza", "Creamy sauce base par chicken, mushrooms aur double cheese melt.", 500, "Pizza", "/images/zavii/zavii-malai-boti-pizza.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Small", 500], ["Medium", 800], ["Large", 1250]] }],
  ["zavii_pepperoni_pizza", "Pepperoni Pizza", "Beef pepperoni aur melted mozzarella wala premium pizza.", 500, "Pizza", "/images/zavii/zavii-premium-crown-crust-pizza.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Small", 500], ["Medium", 800], ["Large", 1250]] }],
  ["zavii_alfredo_pasta", "Alfredo Fettuccine Pasta", "Garlic-parmesan cream sauce me grilled chicken wala creamy pasta.", 900, "Continental", "/images/zavii/zavii-alfredo-pasta.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_parmesan_chicken_pasta", "Parmesan Chicken Pasta", "Crispy parmesan chicken ke saath garlic-herb cream pasta.", 1100, "Continental", "/images/zavii/zavii-alfredo-pasta.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_pizza_paratha", "Pizza Paratha", "Paratha ke andar pizza wala cheesy mazah.", 400, "Paratha", "/images/zavii/zavii-pizza-paratha.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_tarragon_steak", "Tarragon Steak", "Creamy tarragon sauce aur sauteed vegetables ke saath juicy chicken steak. Sideline any 2: rice, fries ya mashed potato.", 1550, "Steak", "/images/zavii/zavii-chicken-steak.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Rice + Fries", 1550], ["Rice + Mashed Potato", 1550], ["Fries + Mashed Potato", 1550]] }],
  ["zavii_moroccan_steak", "Moroccan Steak", "Warm Moroccan spices aur rich spicy sauce wala steak. Sideline any 2: rice, fries ya mashed potato.", 1500, "Steak", "/images/zavii/zavii-beef-steak.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Rice + Fries", 1500], ["Rice + Mashed Potato", 1500], ["Fries + Mashed Potato", 1500]] }],
  ["zavii_mexican_steak", "Mexican Steak", "Char-grilled ya sizzling style Mexican steak, sideline ke saath. Sideline any 2: rice, fries ya mashed potato.", 1450, "Steak", "/images/zavii/zavii-beef-steak.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Rice + Fries", 1450], ["Rice + Mashed Potato", 1450], ["Fries + Mashed Potato", 1450]] }],
  ["zavii_signature_chick_burger", "Zavii's Signature Chick", "Crispy zinger + crunch fillet, double cheese aur secret sauce wala ultimate burger.", 700, "Burgers", "/images/zavii/zavii-zinger-burger.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_signature_zinger", "Zavii's Signature Zinger", "Crispy, spicy aur extra juicy signature zinger burger.", 450, "Burgers", "/images/zavii/zavii-zinger-burger.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_zinger_burger", "Zinger Burger", "Extra crunchy hot-marinated crispy chicken burger.", 400, "Burgers", "/images/zavii/zavii-zinger-burger.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_crunch_burger", "Crunch Burger", "Golden crispy chicken, house sauce aur fresh lettuce wala crunch burger.", 400, "Burgers", "/images/zavii/zavii-zinger-burger.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_tower_zinger_burger", "Tower Zinger Burger", "Double crispy chicken, hash brown aur double cheese wala tower burger.", 600, "Burgers", "/images/zavii/zavii-zinger-burger.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_signature_beef_burger", "Zavii's Signature Beef", "Juicy beef patty, double cheese aur caramelized onion wala signature burger.", 750, "Beef Burgers", "/images/zavii/zavii-beef-smash-burger.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_jalapeno_beef_burger", "Jalapeno Beef", "Spicy jalapenos aur melted cheese ke saath grilled beef burger.", 600, "Beef Burgers", "/images/zavii/zavii-beef-smash-burger.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_cheetos_zinger", "The Cheetos Zinger", "Spicy Cheetos dust coated zinger, rangdar neon bun me. Bun choose karein: fiery red ya charcoal black.", 600, "Neon Burgers", "/images/zavii/zavii-neon-cheetos-burger.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Fiery Red Bun", 600], ["Charcoal Black Bun", 600]] }],
  ["zavii_color_pop_zinger", "Color Pop Zinger", "Tender zinger fillet, melted cheese aur signature sauce neon bun me. Bun choose karein: fiery red ya charcoal black.", 500, "Neon Burgers", "/images/zavii/zavii-neon-cheetos-burger.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Fiery Red Bun", 500], ["Charcoal Black Bun", 500]] }],
  ["zavii_gril_master", "Gril Master", "Flame-grilled chicken patty aur melted cheese neon bun me. Bun choose karein: fiery red ya charcoal black.", 500, "Neon Burgers", "/images/zavii/zavii-grilled-chicken-burger.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Fiery Red Bun", 500], ["Charcoal Black Bun", 500]] }],
  ["zavii_signature_sandwich", "Zavii's Signature Sandwich", "Grilled chicken, double cheese aur signature sauce wala premium sandwich.", 650, "Sandwich", "/images/zavii/zavii-grilled-chicken-cheese-sandwich.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_club_sandwich", "Club Sandwich", "Chicken, egg, cheese aur fresh veggies wala triple-decker club sandwich.", 550, "Sandwich", "/images/zavii/zavii-club-sandwich.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_quarter_broast", "Quarter Broast", "Crispy golden-fried chicken quarter broast.", 450, "Broast", "/images/zavii/zavii-chicken-broast.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_half_broast", "Half Broast", "Crispy golden-fried half chicken broast, family ke liye best.", 850, "Broast", "/images/zavii/zavii-broast-platter.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_chicken_chow_mein", "Chicken Chow-Mein", "Wok-tossed noodles, tender chicken aur fresh veggies.", 750, "Chinese", "/images/zavii/zavii-chicken-chow-mein.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_chicken_chilli_dry", "Chicken Chilli-Dry", "Crispy chicken strips, green chillies aur spicy sauce, rice ke saath.", 999, "Chinese", "/images/zavii/zavii-chicken-chilli-dry.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_beef_chilli_dry", "Beef Chilli-Dry", "Tender beef strips spicy sauce me, rice ke saath.", 1199, "Chinese", "/images/zavii/zavii-chicken-chilli-dry.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_chicken_manchurian", "Chicken Manchurian", "Sweet aur spicy red gravy wala chicken manchurian, rice ke saath.", 999, "Chinese", "/images/zavii/zavii-chicken-manchurian.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_chicken_shashlik", "Chicken Shashlik", "Tangy red sauce me glazed chicken cubes, rice ke saath.", 999, "Chinese", "/images/zavii/zavii-chicken-shashlik.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_chicken_fried_rice", "Chicken Fried Rice", "Wok-fried rice, chicken aur crisp fresh veggies ke saath.", 750, "Chinese", "/images/zavii/zavii-chicken-fried-rice.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_vegetable_fried_rice", "Vegetable Fried Rice", "Garden vegetables ke saath halka seasoned veg fried rice.", 600, "Chinese", "/images/zavii/zavii-vegetable-egg-fried-rice.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_chipotle_wrap", "Chipotle Wrap", "Juicy chicken aur smoky chipotle sauce wala soft tortilla wrap.", 500, "Wraps", "/images/zavii/zavii-chicken-wrap.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_garlic_wrap", "Garlic Wrap", "Juicy chicken aur creamy garlic sauce wala wrap.", 500, "Wraps", "/images/zavii/zavii-chicken-wrap.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_plain_masala_fries", "Plain Fries / Masala Fries", "Crispy golden fries, plain ya masala style me.", 240, "Fries", "/images/zavii/zavii-masala-fries.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Plain", 240], ["Masala", 240]] }],
  ["zavii_garlic_mayo_fries", "Garlic Mayo Fries", "Creamy garlic mayo sauce se topped crispy fries.", 350, "Fries", "/images/zavii/zavii-loaded-fries.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_lock_n_loaded_fries", "Lock n Loaded Fries", "Cheese, chicken aur signature sauces se fully loaded fries.", 600, "Fries", "/images/zavii/zavii-loaded-fries.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_nuggets_10pc", "Nuggets 10pc", "Crispy chicken nuggets, 10 pieces pack.", 500, "Snacks", "/images/zavii/zavii-chicken-nuggets.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_tender_strips_4pc", "Tender Strips 4pc", "Crispy chicken tender strips, 4 pieces.", 550, "Snacks", "/images/zavii/zavii-tender-strips.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_brownie", "Brownie", "Rich fudgy chocolate brownie, warm chocolate sauce aur nuts ke saath.", 400, "Dessert", "/images/zavii/zavii-chocolate-brownie.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_fish_crackers", "Fish Crackers", "Crispy halke fish crackers, soup ke saath best.", 250, "Soup & Starters", "/images/zavii/zavii-fish-crackers.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_corn_soup", "Corn Soup", "Garam corn soup, chhota ya bara box choose karen.", 250, "Soup & Starters", "/images/zavii/zavii-chicken-corn-soup.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["250ml Box", 250], ["500ml Box", 450]] }],
  ["zavii_hot_and_sour_soup", "Hot & Sour Soup", "Tez aur khatta hot & sour soup, chhota ya bara box.", 350, "Soup & Starters", "/images/zavii/zavii-hot-and-sour-soup.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["250ml Box", 350], ["500ml Box", 550]] }],
  ["zavii_blue_lagoon_limca", "Blue Lagoon", "Thanda blue lagoon flavour limca, fresh aur fizzy.", 150, "Cocktails", "/images/zavii/zavii-blue-lagoon.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_mint_limca", "Mint", "Mint wala refreshing thanda limca.", 150, "Cocktails", "/images/zavii/zavii-mint-limca.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_pina_colada_limca", "Pina Colada", "Pineapple-coconut style pina colada limca.", 150, "Cocktails", "/images/zavii/zavii-pina-colada.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_mango_limca", "Mango", "Mango flavour wala meetha thanda limca.", 150, "Cocktails", "/images/zavii/zavii-mango-cocktail.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_strawberry_limca", "Strawberry", "Strawberry flavour wala fresh fizzy limca.", 150, "Cocktails", "/images/zavii/zavii-strawberry-limca.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_fresh_lime", "Fresh Lime", "Fresh lime wala khatta-meetha refreshing drink.", 200, "Cocktails", "/images/zavii/zavii-fresh-lime-soda.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_drink_500ml", "Drink 500ml", "Thandi soft drink 500ml bottle.", 130, "Drinks", "/images/zavii/zavii-drink-500ml.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_drink_1_5ltr", "Drink 1.5 Ltr", "Family size soft drink 1.5 litre bottle.", 220, "Drinks", "/images/zavii/zavii-drink-1-5ltr.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_max_chicken_pizza", "Max Chicken Pizza", "Extra chicken aur melted cheese se loaded max pizza.", 450, "Pizza", "/images/zavii/zavii-max-chicken-pizza.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Small", 450], ["Medium", 750], ["Large", 1150]] }],
  ["zavii_very_veggie_pizza", "Very Veggie Pizza", "Capsicum, onion, sweetcorn, olives aur fresh sabziyon wala veggie pizza.", 450, "Pizza", "/images/zavii/zavii-very-veggie-pizza.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Small", 450], ["Medium", 750], ["Large", 1150]] }],
  ["zavii_crispy_tax_max_pizza", "Crispy Tax Max Pizza", "Crispy crunchy topping, jalapenos aur spicy chicken wala premium pizza.", 500, "Pizza", "/images/zavii/zavii-crispy-tax-max-pizza.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Small", 500], ["Medium", 800], ["Large", 1250]] }],
  ["zavii_patty_burger", "Patty Burger", "Crispy chicken patty, fresh lettuce aur house sauce wala burger.", 350, "Burgers", "/images/zavii/zavii-patty-burger.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_grilled_chicken_burger", "Grilled Chicken Burger", "Flame-grilled chicken, lettuce, tomato aur creamy sauce wala burger.", 400, "Burgers", "/images/zavii/zavii-grilled-chicken-burger-new.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_jalapeno_burger", "Jalapeno Burger", "Crispy chicken, melted cheese aur jalapeno slices wala spicy burger.", 500, "Burgers", "/images/zavii/zavii-jalapeno-burger.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_classic_beef_burger", "Classic Beef", "Juicy beef patty, cheese, onion aur pickles wala classic beef burger.", 500, "Beef Burgers", "/images/zavii/zavii-classic-beef-burger.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_grilled_sandwich", "Grilled Sandwich", "Grilled chicken aur melted cheese wala crispy grilled sandwich.", 500, "Sandwich", "/images/zavii/zavii-grilled-sandwich.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_egg_fried_rice", "Egg Fried Rice", "Wok-fried rice, egg aur fresh sabziyon ke saath.", 650, "Chinese", "/images/zavii/zavii-egg-fried-rice.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_mushroom_wrap", "Mushroom Wrap", "Chicken, mushrooms aur creamy sauce wala soft tortilla wrap.", 500, "Wraps", "/images/zavii/zavii-mushroom-wrap.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_pizza_fries", "Pizza Fries", "Cheese, pizza topping aur olives se loaded crispy fries.", 650, "Fries", "/images/zavii/zavii-pizza-fries.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_blueberry_limca", "Blueberry", "Blueberry flavour wala thanda fizzy limca.", 150, "Cocktails", "/images/zavii/zavii-blueberry-limca.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_fire_berry_limca", "Fire Berry", "Berry flavour wala tez thanda fizzy limca.", 150, "Cocktails", "/images/zavii/zavii-fire-berry-limca.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_lychee_limca", "Lychee", "Lychee flavour wala meetha thanda limca.", 150, "Cocktails", "/images/zavii/zavii-lychee-limca.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_pineapple_limca", "Pineapple", "Pineapple flavour wala fresh thanda limca.", 150, "Cocktails", "/images/zavii/zavii-pineapple-limca.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_peach_limca", "Peach", "Peach flavour wala halka meetha thanda limca.", 150, "Cocktails", "/images/zavii/zavii-peach-limca.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_mix_berry_limca", "Mix Berry", "Mixed berries wala thanda fizzy limca.", 150, "Cocktails", "/images/zavii/zavii-mix-berry-limca.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_tropical_thunder_limca", "Tropical Thunder", "Tropical fruits wala fresh thanda fizzy limca.", 150, "Cocktails", "/images/zavii/zavii-tropical-thunder-limca.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_can_250ml", "Can 250ml", "Thandi soft drink can 250ml.", 150, "Drinks", "/images/zavii/zavii-pepsi-can-250ml.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_drink_350ml", "Drink 350ml", "Thandi soft drink 350ml bottle.", 100, "Drinks", "/images/zavii/zavii-drink-350ml.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_drink_1ltr", "Drink 1 Ltr", "Soft drink 1 litre bottle.", 180, "Drinks", "/images/zavii/zavii-drink-1ltr.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_water_500ml", "Water 500ml", "Mineral water 500ml bottle.", 70, "Drinks", "/images/zavii/zavii-water-500ml.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_water_1_5ltr", "Water 1.5 Ltr", "Mineral water 1.5 litre bottle.", 100, "Drinks", "/images/zavii/zavii-water-1-5ltr.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_extra_topping_chicken", "Extra Topping Chicken", "Pizza par extra chicken topping, size choose karein.", 100, "Add-ons", "/images/zavii/zavii-extra-topping-chicken.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Small", 100], ["Medium", 150], ["Large", 200]] }],
  ["zavii_extra_topping_cheese", "Extra Topping Cheese", "Pizza par extra cheese topping, size choose karein.", 120, "Add-ons", "/images/zavii/zavii-extra-topping-cheese.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0, sizes: [["Small", 120], ["Medium", 180], ["Large", 240]] }],
  ["zavii_meal_drink_fries", "Meal Drink 350ml + Fries", "350ml drink ke saath crispy fries wala meal add-on.", 150, "Add-ons", "/images/zavii/zavii-meal-drink-fries.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_slice_cheese", "Slice Cheese", "Burger ya sandwich ke liye extra cheese slice.", 50, "Add-ons", "/images/zavii/zavii-slice-cheese.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_dip_signature", "Zavii's Signature Dip Sauce", "Chef special signature dip sauce.", 50, "Dip Sauces", "/images/zavii/zavii-dip-signature.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_dip_mayo_garlic", "Mayo Garlic Dip Sauce", "Creamy mayo garlic dip sauce.", 50, "Dip Sauces", "/images/zavii/zavii-dip-mayo-garlic.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_dip_thousand_island", "Thousand Island Dip Sauce", "Tangy thousand island dip sauce.", 50, "Dip Sauces", "/images/zavii/zavii-dip-thousand-island.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
  ["zavii_dip_creamy_garlic", "Creamy Garlic Dip Sauce", "Creamy garlic dip sauce, fries aur broast ke saath best.", 50, "Dip Sauces", "/images/zavii/zavii-dip-creamy-garlic.webp", "The Zavii's Cafe", true, { openingTime: "18:00", closingTime: "03:00", commission: 0 }],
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
