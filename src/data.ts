import type { Dish, FoodCategory } from "./types";

export const DEFAULT_FOOD_CATEGORIES: FoodCategory[] = [
  { id: "cat_all", name: "All", emoji: "🍽️", subtitle: "Sab Kuch", color: "from-[#D70F64] to-[#f22c80]", isAvailable: true, position: 0 },
  { id: "cat_pizza", name: "Pizza", emoji: "🍕", subtitle: "Hot Pizzas", color: "from-pink-500 to-rose-600", isAvailable: true, position: 1 },
  { id: "cat_burgers", name: "Burgers", emoji: "🍔", subtitle: "Zesty Burgers", color: "from-amber-500 to-pink-600", isAvailable: true, position: 2 },
  { id: "cat_broast", name: "Broast", emoji: "🍗", subtitle: "Crispy Broast", color: "from-yellow-500 to-amber-600", isAvailable: true, position: 3 },
  { id: "cat_rolls", name: "Rolls & Wraps", emoji: "🌯", subtitle: "Tasty Rolls", color: "from-pink-500 to-pink-600", isAvailable: true, position: 4 },
  { id: "cat_pasta", name: "Pasta", emoji: "🍝", subtitle: "Creamy Pasta", color: "from-yellow-600 to-orange-600", isAvailable: true, position: 5 },
  { id: "cat_lazania", name: "Lasagna", emoji: "🫓", subtitle: "Cheesy Lasagna", color: "from-pink-600 to-rose-700", isAvailable: true, position: 6 },
  { id: "cat_fries", name: "Fries", emoji: "🍟", subtitle: "Loaded Fries", color: "from-amber-400 to-yellow-600", isAvailable: true, position: 7 },
  { id: "cat_paratha", name: "Paratha", emoji: "🫓", subtitle: "Hot Parathas", color: "from-amber-600 to-orange-700", isAvailable: true, position: 8 },
  { id: "cat_sandwich", name: "Sandwich", emoji: "🥪", subtitle: "Grilled Sandwiches", color: "from-yellow-500 to-orange-500", isAvailable: true, position: 9 },
  { id: "cat_specials", name: "Specials", emoji: "⭐", subtitle: "Dadu Premium", color: "#D70F64", isAvailable: true, position: 10 },
];

export const CHECKOUT_DRINKS: Dish[] = [
  {
    id: "drink_cola_next_345ml",
    name: "Cola Next 345ml",
    description: "Chilled carbonated soft drink",
    price: 80,
    category: "Drinks",
    restaurantName: "Dadu Food Beverages",
    imageUrl: "/images/grocery/cola-next-345ml.jpg",
    isAvailable: true,
    type: "food",
  },
  {
    id: "drink_cola_next_1l",
    name: "Cola Next 1 Litre",
    description: "Chilled family pack soft drink",
    price: 160,
    category: "Drinks",
    restaurantName: "Dadu Food Beverages",
    imageUrl: "/images/grocery/cola-next-1l.jpg",
    isAvailable: true,
    type: "food",
  },
  {
    id: "drink_fizup_next_345ml",
    name: "Fizup Next 345ml",
    description: "Refreshing lemon-lime soda",
    price: 80,
    category: "Drinks",
    restaurantName: "Dadu Food Beverages",
    imageUrl: "/images/grocery/fizup-next-345ml.jpg",
    isAvailable: true,
    type: "food",
  },
  {
    id: "drink_mineral_water_500ml",
    name: "Mineral Water 500ml",
    description: "Chilled pure drinking water",
    price: 60,
    category: "Drinks",
    restaurantName: "Dadu Food Beverages",
    imageUrl: "/images/grocery/nestle-water-500ml.jpg",
    isAvailable: true,
    type: "food",
  },
];

export function getDefaultRestaurantImage(restaurantName?: string): string {
  const lower = String(restaurantName || "").toLowerCase();
  if (lower.includes("pizza")) return "/images/dishes/pizza.jpg";
  if (lower.includes("bilal") || lower.includes("hotel") || lower.includes("biryani")) {
    return "/images/dishes/biryani.jpg";
  }
  if (lower.includes("tasty") || lower.includes("burger")) {
    return "/images/dishes/zinger-burger.jpg";
  }
  return "/images/dishes/pizza.jpg";
}
