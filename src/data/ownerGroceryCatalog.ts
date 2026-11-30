import type { GroceryCategory, GroceryProduct } from "../types";

export const OWNER_CATALOG_SYNCED_AT = Date.parse("2026-11-28T00:00:00Z");

export const GROCERY_CATEGORY_VISUALS: Record<
  string,
  { accentBg: string; accentText: string; badge: string }
> = {
  gcat_rashan: { accentBg: "bg-amber-50", accentText: "text-amber-700 dark:text-amber-300", badge: "Rashan" },
  gcat_oil_ghee: { accentBg: "bg-yellow-50", accentText: "text-yellow-700 dark:text-yellow-300", badge: "Oil & Ghee" },
  gcat_spices: { accentBg: "bg-orange-50", accentText: "text-orange-700 dark:text-orange-300", badge: "Spices" },
  gcat_bakery: { accentBg: "bg-rose-50", accentText: "text-rose-700 dark:text-rose-300", badge: "Bakery" },
  gcat_dairy: { accentBg: "bg-sky-50", accentText: "text-sky-700 dark:text-sky-300", badge: "Dairy" },
  gcat_tea_coffee: { accentBg: "bg-emerald-50", accentText: "text-emerald-700 dark:text-emerald-300", badge: "Tea & Chai" },
  gcat_snacks_beverages: { accentBg: "bg-pink-50", accentText: "text-pink-700 dark:text-pink-300", badge: "Snacks" },
  gcat_personal_care: { accentBg: "bg-purple-50", accentText: "text-purple-700 dark:text-purple-300", badge: "Personal Care" },
  gcat_cleaning_laundry: { accentBg: "bg-cyan-50", accentText: "text-cyan-700 dark:text-cyan-300", badge: "Cleaning" },
  gcat_mother_baby: { accentBg: "bg-fuchsia-50", accentText: "text-fuchsia-700 dark:text-fuchsia-300", badge: "Baby Care" },
  gcat_feminine_care: { accentBg: "bg-rose-50", accentText: "text-rose-700 dark:text-rose-300", badge: "Care" },
  gcat_medicine: { accentBg: "bg-emerald-50", accentText: "text-emerald-700 dark:text-emerald-300", badge: "Pharmacy" },
  gcat_ronin: { accentBg: "bg-slate-100", accentText: "text-slate-700 dark:text-slate-300", badge: "Accessories" },
};

export const OWNER_GROCERY_CATEGORIES: GroceryCategory[] = [
  { id: "gcat_rashan", name: "Atta, Rice & Rashan", emoji: "🌾", isAvailable: true, position: 1 },
  { id: "gcat_oil_ghee", name: "Cooking Oil & Ghee", emoji: "🫙", isAvailable: true, position: 2 },
  { id: "gcat_spices", name: "Spices & Masalas", emoji: "🌶️", isAvailable: true, position: 3 },
  { id: "gcat_bakery", name: "Bakery & Breakfast", emoji: "🍞", isAvailable: true, position: 4 },
  { id: "gcat_dairy", name: "Milk & Dairy", emoji: "🥛", isAvailable: true, position: 5 },
  { id: "gcat_tea_coffee", name: "Tea & Coffee", emoji: "☕", isAvailable: true, position: 6 },
  { id: "gcat_snacks_beverages", name: "Snacks & Drinks", emoji: "🧃", isAvailable: true, position: 7 },
  { id: "gcat_personal_care", name: "Personal Care", emoji: "🧼", isAvailable: true, position: 8 },
  { id: "gcat_cleaning_laundry", name: "Cleaning & Laundry", emoji: "🧴", isAvailable: true, position: 9 },
  { id: "gcat_mother_baby", name: "Baby Care", emoji: "🍼", isAvailable: true, position: 10 },
  { id: "gcat_feminine_care", name: "Feminine Care", emoji: "🌸", isAvailable: true, position: 11 },
  { id: "gcat_medicine", name: "Medicine & Pharmacy", emoji: "💊", isAvailable: true, position: 12 },
  { id: "gcat_ronin", name: "Ronin Accessories", emoji: "🎧", isAvailable: true, position: 13 },
];

export const OWNER_GROCERY_PRODUCTS: GroceryProduct[] = [
  { id: "owner_atta_10kg", name: "Chakki Fresh Atta 10kg", categoryId: "gcat_rashan", price: 1350, unit: "10 kg", stock: 25, imageUrl: "", isAvailable: true, position: 1 },
  { id: "owner_basmati_rice_1kg", name: "Super Kernel Basmati Rice", categoryId: "gcat_rashan", price: 360, unit: "1 kg", stock: 40, imageUrl: "", isAvailable: true, position: 2 },
  { id: "owner_sugar_1kg", name: "White Sugar (Cheeni)", categoryId: "gcat_rashan", price: 165, unit: "1 kg", stock: 50, imageUrl: "", isAvailable: true, position: 3 },
  { id: "owner_dalda_oil_1l", name: "Dalda Cooking Oil Pouch", categoryId: "gcat_oil_ghee", price: 540, unit: "1 Litre", stock: 30, imageUrl: "", isAvailable: true, position: 4 },
  { id: "owner_mezan_ghee_1kg", name: "Mezan Banaspati Ghee", categoryId: "gcat_oil_ghee", price: 530, unit: "1 kg", stock: 30, imageUrl: "", isAvailable: true, position: 5 },
  { id: "owner_tapal_danedar_430g", name: "Tapal Danedar Tea", categoryId: "gcat_tea_coffee", price: 790, unit: "430g", stock: 35, imageUrl: "", isAvailable: true, position: 6 },
  { id: "owner_olpers_milk_1l", name: "Olper's Full Cream Milk", categoryId: "gcat_dairy", price: 310, unit: "1 Litre", stock: 60, imageUrl: "", isAvailable: true, position: 7 },
  { id: "owner_national_biryani", name: "National Sindhi Biryani Masala", categoryId: "gcat_spices", price: 130, unit: "50g", stock: 40, imageUrl: "", isAvailable: true, position: 8 },
  { id: "owner_dawn_bread_large", name: "Dawn Milky Bread Large", categoryId: "gcat_bakery", price: 190, unit: "Large", stock: 20, imageUrl: "", isAvailable: true, position: 9 },
  { id: "owner_surf_excel_1kg", name: "Surf Excel Washing Powder", categoryId: "gcat_cleaning_laundry", price: 580, unit: "1 kg", stock: 25, imageUrl: "", isAvailable: true, position: 10 },
  { id: "owner_panadol_strip", name: "Panadol 500mg Tablets (1 Strip)", categoryId: "gcat_medicine", price: 45, unit: "10 Tabs", stock: 80, imageUrl: "", isAvailable: true, position: 11 },
  { id: "owner_panadol_extra", name: "Panadol Extra Tablets (1 Strip)", categoryId: "gcat_medicine", price: 55, unit: "10 Tabs", stock: 60, imageUrl: "", isAvailable: true, position: 12 },
  { id: "owner_disprin_strip", name: "Disprin 300mg Soluble (1 Strip)", categoryId: "gcat_medicine", price: 35, unit: "10 Tabs", stock: 70, imageUrl: "", isAvailable: true, position: 13 },
  { id: "owner_ors_sachet", name: "ORS Nimkol Hydration Sachet", categoryId: "gcat_medicine", price: 40, unit: "1 Sachet", stock: 90, imageUrl: "", isAvailable: true, position: 14 },
  { id: "owner_brufen_400", name: "Brufen 400mg Tablets (1 Strip)", categoryId: "gcat_medicine", price: 65, unit: "10 Tabs", stock: 50, imageUrl: "", isAvailable: true, position: 15 },
];
