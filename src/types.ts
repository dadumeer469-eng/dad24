export type UserRole = "buyer" | "customer" | "rider" | "admin" | "staff" | "restaurant";

export interface SavedAddressEntry {
  label: string;
  address: string;
  area?: string;
  street?: string;
  lat?: number;
  lng?: number;
  coords?: { lat: number; lng: number } | { latitude: number; longitude: number };
}

export interface UserProfile {
  uid: string;
  firebaseUid?: string;
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
  area?: string;
  street?: string;
  role: UserRole;
  /** Sirf role "restaurant" ke liye: ye ID kis restaurant ki hai
   *  (exact naam, masalan "The Zavii's Cafe"). Panel aur rules isi se
   *  tay karte hain ke banda sirf apna restaurant dekhe/badle. */
  restaurantName?: string;
  status?: "verified" | "locked" | "blocked" | "pending" | string;
  verified?: boolean;
  isBlacklisted?: boolean;
  needsUnblockAlert?: boolean;
  ordersCount?: number;
  totalOrders?: number;
  loyaltyCoins?: number;
  coinsCollected?: number;
  voucherSubsidyCollected?: number;
  totalDiscountSubsidyCollected?: number;
  password?: string;
  photoURL?: string;
  savedAddresses?: SavedAddressEntry[];
  savedLocation?: {
    lat: number;
    lng: number;
    area?: string;
    street?: string;
  };
  riderCoords?: { latitude: number; longitude: number; updatedAt?: any };
  riderOnline?: boolean;
  isOnline?: boolean;
  vehicleType?: string;
  lastSettledAt?: any;
  createdAt?: any;
  updatedAt?: any;
  [key: string]: any;
}

export interface DishSize {
  name: string;
  price: number;
  imageUrl?: string;
}

export interface DishFlavor {
  name: string;
  price?: number;
  originalPrice?: number;
  extraPrice?: number;
  imageUrl?: string;
  isPopular?: boolean;
}

export interface DishAddOn {
  name: string;
  price: number;
  originalPrice?: number;
  imageUrl?: string;
}

export interface Dish {
  id: string;
  name: string;
  description?: string;
  price: number;
  discountPrice?: number;
  category: string;
  restaurantName?: string;
  imageUrl: string;
  isAvailable?: boolean;
  isVeg?: boolean;
  isBestseller?: boolean;
  isFeatured?: boolean;
  type?: "food" | "grocery" | "service" | string;
  position?: number;
  rating?: number;
  reviewCount?: number;
  prepTime?: string;
  openingTime?: string;
  closingTime?: string;
  sizes?: DishSize[];
  flavors?: DishFlavor[];
  addOns?: DishAddOn[];
  [key: string]: any;
}

export interface OrderItem {
  dishId: string;
  baseDishId?: string;
  name: string;
  price: number;
  quantity: number;
  imageUrl?: string;
  restaurantName?: string;
  category?: string;
  type?: string;
  selectedSize?: string;
  selectedFlavor?: string;
  selectedAddOns?: Array<{ name: string; price: number }>;
  notes?: string;
  unit?: string;
  [key: string]: any;
}

export interface Order {
  id: string;
  orderNumber?: string;
  userId: string;
  userName?: string;
  userPhone?: string;
  phone?: string;
  userAddress?: string;
  address?: string;
  deliveryAddress?: string;
  area?: string;
  street?: string;
  items: OrderItem[];
  /** Order kis restaurant ka hai (items se nikala gaya; one-restaurant-
   *  per-order rule ki wajah se aam tor par aik hi). Restaurant panel
   *  isi field se apne orders dhoondta hai. Purane orders me ye field
   *  nahi hai — un ka restaurant items ke andar hai. */
  restaurantName?: string;
  restaurantNames?: string[];
  subtotal?: number;
  totalPrice: number;
  grandTotal?: number;
  deliveryFee?: number;
  siteTax?: number;
  discount?: number;
  voucherCode?: string;
  voucherDiscount?: number;
  voucherSubsidy?: number;
  coinsRedeemed?: number;
  coinsDiscount?: number;
  tipAmount?: number;
  status:
    | "pending"
    | "payment_pending"
    | "confirmed"
    | "accepted"
    | "preparing"
    | "picked_up"
    | "on_the_way"
    | "delivered"
    | "completed"
    | "cancelled"
    | string;
  paymentMethod?: "COD" | "Easypaisa" | string;
  paymentReceiptUrl?: string;
  paymentVerified?: boolean;
  speed?: "standard" | "express" | string;
  orderType?: "food" | "grocery" | "medicine" | "service" | string;
  isGrocery?: boolean;
  riderId?: string;
  riderName?: string;
  riderPhone?: string;
  riderCoords?: { latitude: number; longitude: number };
  riderEtaMinutes?: number;
  riderSettled?: boolean;
  userCoords?: { latitude: number; longitude: number };
  location?: { area?: string; street?: string; lat?: number; lng?: number; googleMapsLink?: string };
  deliveryInstructions?: string;
  instructions?: string;
  rating?: number;
  riderRating?: number;
  reviewComment?: string;
  createdAt?: any;
  updatedAt?: any;
  deliveryCompletedAt?: any;
  [key: string]: any;
}

export interface FoodCategory {
  id: string;
  name: string;
  emoji?: string;
  subtitle?: string;
  color?: string;
  imageUrl?: string;
  bgImageUrl?: string;
  isAvailable?: boolean;
  position?: number;
  count?: number;
}

export interface GroceryCategory {
  id: string;
  name: string;
  emoji?: string;
  subtitle?: string;
  imageUrl?: string;
  color?: string;
  isAvailable?: boolean;
  position?: number;
}

export interface GroceryProduct {
  id: string;
  name: string;
  description?: string;
  price: number;
  discountPrice?: number;
  categoryId: string;
  unit?: string;
  stock: number;
  imageUrl: string;
  extraImages?: string[];
  isAvailable?: boolean;
  isFeatured?: boolean;
  position?: number;
  brand?: string;
  [key: string]: any;
}

export interface GroceryOrderItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  imageUrl: string;
  unit?: string;
  categoryId?: string;
  [key: string]: any;
}

export interface GroceryDeliveryConfig {
  baseDeliveryFee: number;
  freeDeliveryAboveAmount: number;
  allowMixedCart?: boolean;
  doubleFeeBelowAmount?: number;
  medicineDeliveryFee?: number;
  [key: string]: any;
}

export interface GroceryOrder extends Order {
  isGrocery?: boolean;
}

export interface Banner {
  id: string;
  title?: string;
  subtitle?: string;
  detail?: string;
  restaurantName?: string;
  imageUrl: string;
  link?: string;
  isActive?: boolean;
  position?: number;
  [key: string]: any;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type?: string;
  orderId?: string;
  read?: boolean;
  isRead?: boolean;
  createdAt?: any;
  [key: string]: any;
}

export interface RestaurantStatusConfig {
  isClosed?: boolean;
  isTemporarilyUnavailable?: boolean;
  /** Admin switch (22 Dec 2026): true ho to restaurant home par kahin
   *  nahi dikhta — card, Saare Items, deals, search sab se gayab.
   *  Store ke andar (direct link) menu/order waisa hi chalta hai.
   *  Restaurant band nahi hota, sirf home se chhup jata hai. */
  hideFromHome?: boolean;
  openingTime?: string;
  closingTime?: string;
  imageUrl?: string;
  bgImageUrl?: string;
  deliveryFee?: number;
  /** Admin-set per-restaurant delivery charge: subtotal Rs. 500 se kam. */
  deliveryFeeSmallOrder?: number;
  /** Admin-set per-restaurant delivery charge: subtotal Rs. 500 ya zyada. */
  deliveryFeeStandard?: number;
  minOrder?: number;
  deliveryTime?: string;
  rating?: number;
  reviewCount?: number;
  coords?: { lat: number; lng: number };
  address?: string;
  phone?: string;
  /** Restaurant ka apna WhatsApp number (order isi par jata hai).
   *  Restaurant panel se badla ja sakta hai; whatsappOrder.ts
   *  whatsapp -> whatsappNumber -> phone ki tartib se parhta hai. */
  whatsapp?: string;
  whatsappNumber?: string;
  [key: string]: any;
}

export interface SystemSettings {
  deliveryFee?: number;
  foodDeliveryFee?: number;
  groceryDeliveryFee?: number;
  medicineDeliveryFee?: number;
  freeDeliveryAboveAmount?: number;
  doubleFeeBelowAmount?: number;
  siteTax?: number;
  nightSurchargeAmount?: number;
  nightSurchargeStartHour?: number;
  deliveryTimeText?: string;
  firstOrderFreeDelivery?: boolean;
  orderingEnabled?: boolean;
  isMaintenanceMode?: boolean;
  maintenanceMessage?: string;
  voiceOrderEnabled?: boolean;
  chatAgentEnabled?: boolean;
  loyaltyEnabled?: boolean;
  coinsPerOrder?: number;
  coinValuePkr?: number;
  minCoinsToRedeem?: number;
  easypaisaTitle?: string;
  easypaisaNumber?: string;
  whatsappNumber?: string;
  deliveryAreas?: string[];
  baseLocationCoords?: { lat: number; lng: number };
  maxDeliveryRadiusKm?: number;
  restaurantStatus?: RestaurantStatusConfig;
  restaurantStatuses?: Record<string, RestaurantStatusConfig>;
  announcement?: {
    id: string;
    active: boolean;
    title?: string;
    message?: string;
    description?: string;
    imageUrl?: string;
    [key: string]: any;
  };
  [key: string]: any;
}

export interface Voucher {
  id: string;
  code: string;
  title?: string;
  description?: string;
  discountType: "percentage" | "fixed" | "free_delivery";
  discountValue: number;
  maxDiscountAmount?: number;
  minOrderAmount?: number;
  applicableType?: "all" | "food_only" | "grocery_only" | "restaurant";
  applicableRestaurant?: string;
  isActive: boolean;
  expiresAt?: any;
  usageLimit?: number;
  usedCount?: number;
  perUserLimit?: number;
  usedBy?: Record<string, number> | string[];
  redeemedBy?: string[];
  assignedToUsers?: string[];
  assignedUserIds?: string[];
  isPrivate?: boolean;
  createdAt?: any;
  updatedAt?: any;
  [key: string]: any;
}

export function isVoucherExpired(voucher?: Voucher | null): boolean {
  const raw = voucher?.expiresAt ?? voucher?.expiryDate;
  if (!raw) return false;
  let expiryMs = 0;
  if (typeof raw === "number") {
    expiryMs = raw;
  } else if (typeof raw === "string") {
    expiryMs = Date.parse(raw);
  } else if (raw instanceof Date) {
    expiryMs = raw.getTime();
  } else if (typeof raw?.toMillis === "function") {
    expiryMs = raw.toMillis();
  } else if (typeof raw?.seconds === "number") {
    expiryMs = raw.seconds * 1000;
  }
  if (!expiryMs || Number.isNaN(expiryMs)) return false;
  return Date.now() > expiryMs;
}

export function canUserUseVoucher(
  voucher: Voucher | null | undefined,
  userId?: string | null,
): { allowed: boolean; reason?: string } {
  if (!voucher) return { allowed: false, reason: "Invalid voucher code." };
  if (!voucher.isActive) return { allowed: false, reason: "This voucher is currently inactive." };
  if (isVoucherExpired(voucher)) return { allowed: false, reason: "This voucher has expired." };

  if (typeof voucher.usageLimit === "number" && voucher.usageLimit > 0) {
    if ((voucher.usedCount || 0) >= voucher.usageLimit) {
      return { allowed: false, reason: "This voucher has reached its redemption limit." };
    }
  }

  const assignedList = [
    ...(Array.isArray(voucher.assignedToUsers) ? voucher.assignedToUsers : []),
    ...(Array.isArray(voucher.assignedUserIds) ? voucher.assignedUserIds : []),
  ].filter(Boolean);

  if (assignedList.length > 0 || voucher.isPrivate) {
    if (!userId || !assignedList.includes(userId)) {
      return { allowed: false, reason: "This exclusive voucher is assigned to specific accounts." };
    }
  }

  if (userId) {
    const perUserLimit = typeof voucher.perUserLimit === "number" && voucher.perUserLimit > 0 ? voucher.perUserLimit : 1;
    let userUses = 0;
    if (Array.isArray(voucher.usedBy)) {
      userUses = voucher.usedBy.filter((u) => u === userId).length;
    } else if (voucher.usedBy && typeof voucher.usedBy === "object") {
      userUses = Number(voucher.usedBy[userId] || 0);
    }
    if (Array.isArray(voucher.redeemedBy)) {
      userUses = Math.max(userUses, voucher.redeemedBy.filter((u) => u === userId).length);
    }
    // Order par usage inhi fields me likha jata hai — ye bhi ginna lazmi hai
    if (voucher.userUsageCount && typeof voucher.userUsageCount === "object") {
      userUses = Math.max(userUses, Number(voucher.userUsageCount[userId] || 0));
    }
    if (Array.isArray(voucher.usedUserIds)) {
      userUses = Math.max(userUses, voucher.usedUserIds.filter((u: string) => u === userId).length);
    }
    if (userUses >= perUserLimit) {
      return { allowed: false, reason: "You have already used this voucher." };
    }
  }

  return { allowed: true };
}

export function calculateVoucherDiscount(voucher: Voucher | null | undefined, subtotal: number): number {
  if (!voucher || !voucher.isActive || isVoucherExpired(voucher)) return 0;
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  if (voucher.minOrderAmount && safeSubtotal < voucher.minOrderAmount) return 0;

  if (voucher.discountType === "percentage") {
    let disc = Math.round((safeSubtotal * (Number(voucher.discountValue) || 0)) / 100);
    if (voucher.maxDiscountAmount && voucher.maxDiscountAmount > 0) {
      disc = Math.min(disc, voucher.maxDiscountAmount);
    }
    return Math.min(safeSubtotal, Math.max(0, disc));
  }

  if (voucher.discountType === "fixed") {
    return Math.min(safeSubtotal, Math.max(0, Math.round(Number(voucher.discountValue) || 0)));
  }

  return 0;
}

export function getUserCoins(
  user?: UserProfile | null,
  _settings?: SystemSettings | null,
): number {
  if (!user) return 0;
  const raw = user.loyaltyCoins ?? user.coinsCollected ?? 0;
  return Math.max(0, Math.floor(Number(raw) || 0));
}
