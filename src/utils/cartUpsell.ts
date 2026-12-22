import type { Dish } from "../types";

/**
 * Cart upsell (Popular with your order / Complete Your Meal) ka
 * one-restaurant rule: ek order sirf ek restaurant se hota hai, rider
 * dusre restaurant se item nahi uthayega. Is liye cart ke andar sirf
 * usi restaurant ke item dikhenge jis ka cart hai. Agar us restaurant
 * ke item na milen to section khaali rahega — dusre restaurant se
 * kabhi nahi bhara jayega.
 */

export function normalizeRestaurantName(name?: string | null): string {
  return (name || "").trim().toLowerCase();
}

export function isSameRestaurant(
  dishRestaurantName: string | undefined | null,
  cartRestaurantName: string | undefined | null,
): boolean {
  const cartKey = normalizeRestaurantName(cartRestaurantName);
  if (!cartKey) return false;
  return normalizeRestaurantName(dishRestaurantName) === cartKey;
}

/** Generic checkout drinks (Cola Next waghera) kisi restaurant ki nahi
 *  hoti; ye sirf cart wale restaurant ke order ke saath jati hain aur
 *  add hone par usi restaurant ke naam par cart me parti hain. */
export function isGenericCheckoutDrink(dish: Pick<Dish, "id">): boolean {
  return typeof dish.id === "string" && dish.id.startsWith("drink_");
}

const DRINK_CATEGORIES = new Set([
  "drinks",
  "drink",
  "beverages",
  "cocktails",
  "shakes & drinks",
  "tea & chai",
]);

export function isDrinkDish(dish: Dish): boolean {
  return DRINK_CATEGORIES.has((dish.category || "").trim().toLowerCase());
}

const NON_POPULAR_CATEGORIES = new Set(["add-ons", "add ons", "dip sauces"]);

/** One-tap Add ke liye sirf wohi dish theek hai jis ka size/flavour/
 *  add-on choose na karna pare — warna cart me baghair size ke item
 *  chala jayega aur restaurant ko samajh nahi ayega kya banana hai. */
function isOneTapAddable(dish: Dish): boolean {
  return !(dish.sizes?.length || dish.flavors?.length || dish.addOns?.length);
}

function isCartUpsellCandidate(dish: Dish): boolean {
  return (
    dish.type === "food" &&
    dish.isAvailable !== false &&
    !isGenericCheckoutDrink(dish) &&
    isOneTapAddable(dish)
  );
}

function dedupeById(dishes: Dish[]): Dish[] {
  const seen = new Set<string>();
  return dishes.filter((d) =>
    seen.has(d.id) ? false : (seen.add(d.id), true),
  );
}

/** Cart wale restaurant ke popular item (bestseller pehle), max 6.
 *  Drink yahan nahi aati — us ke liye Complete Your Meal hai. */
export function sameRestaurantPopularDishes(
  dishes: Dish[],
  cartRestaurantName: string | undefined | null,
  limit = 6,
): Dish[] {
  if (!normalizeRestaurantName(cartRestaurantName)) return [];
  const available = dishes.filter(
    (d) =>
      isCartUpsellCandidate(d) &&
      isSameRestaurant(d.restaurantName, cartRestaurantName) &&
      !isDrinkDish(d) &&
      !NON_POPULAR_CATEGORIES.has((d.category || "").trim().toLowerCase()),
  );
  const bestsellers = available.filter((d) => d.isBestseller);
  const picks = [...bestsellers, ...available.filter((d) => !d.isBestseller)];
  return dedupeById(picks).slice(0, limit);
}

/** Cart wale restaurant ki apni drinks, max 8. Khaali ho to caller
 *  generic checkout drink cart wale restaurant se jor kar dikha sakta
 *  hai; dusre restaurant ki drink kabhi nahi. */
export function sameRestaurantDrinkDishes(
  dishes: Dish[],
  cartRestaurantName: string | undefined | null,
  limit = 8,
): Dish[] {
  if (!normalizeRestaurantName(cartRestaurantName)) return [];
  const available = dishes.filter(
    (d) =>
      isCartUpsellCandidate(d) &&
      isSameRestaurant(d.restaurantName, cartRestaurantName) &&
      isDrinkDish(d),
  );
  const bestsellers = available.filter((d) => d.isBestseller);
  const picks = [...bestsellers, ...available.filter((d) => !d.isBestseller)];
  return dedupeById(picks).slice(0, limit);
}

/** CartDrawer ki hifazati parat: parent jo bhi bhej de, screen par
 *  sirf cart wale restaurant ka item jayega. */
export function filterSameRestaurantDishes(
  dishes: Dish[],
  cartRestaurantName: string | undefined | null,
): Dish[] {
  if (!normalizeRestaurantName(cartRestaurantName)) return [];
  return dishes.filter(
    (d) =>
      d.isAvailable !== false &&
      !isGenericCheckoutDrink(d) &&
      isSameRestaurant(d.restaurantName, cartRestaurantName),
  );
}
