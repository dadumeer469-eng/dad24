// Dadu Food zero-investment mode (Dec 2026 plan).
// Single source of truth for user-facing fee/time/hours so every screen
// shows the same numbers. Admin panel data is NOT deleted; these flags
// only control what the user panel shows/charges.
export const DELIVERY_FEE_RS = 70; // standard fee (order Rs. 500 ya zyada)
export const SMALL_ORDER_THRESHOLD_RS = 500;
export const SMALL_ORDER_DELIVERY_FEE_RS = 120; // order Rs. 500 se kam
export const MIN_ORDER_RS = 400; // is se kam order nahi hoga (user, 22 Dec 2026)
export const MIN_ORDER_TEXT =
  "Kam se kam Rs. 400 ka order hoga — kuch aur add karein.";
export const DELIVERY_FEE_RULE_TEXT =
  "Kam se kam Rs. 400 ka order hoga. Delivery charge har order par lagega: The Zavii's Cafe par Rs. 500 se kam order par Rs. 100, Rs. 500 ya zyada par Rs. 50. D Pizza Food par Rs. 500 se kam order par Rs. 120, Rs. 500 ya zyada par Rs. 70. Puff & Stuff Cafe par Rs. 500 se kam order par Rs. 200, Rs. 500 ya zyada par Rs. 150. Free delivery nahi hai.";
export const DELIVERY_FEE_RULE_SHORT =
  "Delivery (Rs. 500 se kam / Rs. 500+): Zavii Rs. 100/50 \u00b7 D Pizza Rs. 120/70 \u00b7 Puff Rs. 200/150";

/**
 * Har restaurant ka apna delivery charge (user, 23 Dec 2026).
 * smallOrderFee = items subtotal Rs. 500 se kam; standardFee = Rs. 500+.
 * The Zavii's Cafe: Rs. 500 se kam Rs. 100, Rs. 500+ Rs. 50.
 * D Pizza Food waisa hi: Rs. 500 se kam Rs. 120, Rs. 500+ Rs. 70.
 * Puff & Stuff Cafe: kam se kam Rs. 150, zyada se zyada Rs. 200 —
 * is liye chhote order par Rs. 200, Rs. 500+ par Rs. 150.
 * Admin panel se har restaurant ke ye dono charge badle ja sakte hain
 * (restaurantStatuses[name].deliveryFeeSmallOrder / deliveryFeeStandard);
 * admin value set ho to wohi jeet-ti hai, warna ye default lagta hai.
 */
export interface RestaurantDeliveryFees {
  smallOrderFee: number;
  standardFee: number;
}
export const RESTAURANT_DELIVERY_FEES: Record<string, RestaurantDeliveryFees> = {
  "puff & stuff cafe": { smallOrderFee: 200, standardFee: 150 },
  "the zavii's cafe": { smallOrderFee: 100, standardFee: 50 },
  "d pizza food": { smallOrderFee: 120, standardFee: 70 }, "foodpanda": { smallOrderFee: 120, standardFee: 70 },
};
export const DEFAULT_DELIVERY_FEES: RestaurantDeliveryFees = {
  smallOrderFee: SMALL_ORDER_DELIVERY_FEE_RS,
  standardFee: DELIVERY_FEE_RS,
};

/** Admin override (restaurantStatuses entry) — dono me se jo set ho. */
export interface DeliveryFeeOverride {
  deliveryFeeSmallOrder?: number | string | null;
  deliveryFeeStandard?: number | string | null;
}

export function deliveryFeesForRestaurant(
  restaurantName?: string | null,
  override?: DeliveryFeeOverride | null,
): RestaurantDeliveryFees {
  const base =
    RESTAURANT_DELIVERY_FEES[(restaurantName || "").trim().toLowerCase()] ||
    DEFAULT_DELIVERY_FEES;
  const small = Number(override?.deliveryFeeSmallOrder);
  const standard = Number(override?.deliveryFeeStandard);
  return {
    smallOrderFee:
      Number.isFinite(small) && small > 0 ? small : base.smallOrderFee,
    standardFee:
      Number.isFinite(standard) && standard > 0 ? standard : base.standardFee,
  };
}

/** Ek restaurant ki delivery line, masalan cart/footer ke liye. */
export function deliveryFeeRuleTextForRestaurant(
  restaurantName?: string | null,
  override?: DeliveryFeeOverride | null,
): string {
  const fees = deliveryFeesForRestaurant(restaurantName, override);
  const who = restaurantName?.trim() ? `${restaurantName.trim()} par ` : "";
  return `Kam se kam Rs. ${MIN_ORDER_RS} ka order hoga. ${who}delivery charge: Rs. ${SMALL_ORDER_THRESHOLD_RS} se kam order par Rs. ${fees.smallOrderFee}, Rs. ${SMALL_ORDER_THRESHOLD_RS} ya zyada par Rs. ${fees.standardFee}. Free delivery nahi hai.`;
}
export function deliveryFeeShortTextForRestaurant(
  restaurantName?: string | null,
  override?: DeliveryFeeOverride | null,
): string {
  const fees = deliveryFeesForRestaurant(restaurantName, override);
  return `Rs. ${SMALL_ORDER_THRESHOLD_RS}+ par delivery sirf Rs. ${fees.standardFee}`;
}

/**
 * THE delivery charge rule (user, 22-23 Dec 2026) — single source of truth.
 * Minimum order Rs. 400 sab restaurant par. Koi order free nahi.
 * Charge restaurant ke hisaab se (upar RESTAURANT_DELIVERY_FEES):
 * subtotal Rs. 500 se kam -> smallOrderFee; Rs. 500 ya zyada -> standardFee.
 * Restaurant na diya jaye (grocery/medicine) to aam rule Rs. 120 / Rs. 70.
 * Empty cart (subtotal 0) par koi order nahi banta, is liye 0.
 */
export function deliveryFeeForSubtotal(
  itemsSubtotal: number,
  restaurantName?: string | null,
  override?: DeliveryFeeOverride | null,
): number {
  const subtotal = Number(itemsSubtotal) || 0;
  if (subtotal <= 0) return 0;
  const fees = deliveryFeesForRestaurant(restaurantName, override);
  return subtotal < SMALL_ORDER_THRESHOLD_RS
    ? fees.smallOrderFee
    : fees.standardFee;
}
export const DELIVERY_TIME_TEXT = "25–35 min";
export const OPEN_HOUR_PKT = 16; // 4 PM Pakistan time
export const CLOSE_HOUR_PKT = 0; // 12 AM Pakistan time (midnight)
// Bonus / coin / referral: system stays in code + admin, but OFF for users.
export const LOYALTY_COINS_ENABLED = false;
export const REFERRAL_BONUS_ENABLED = false;
// Sections with no real service yet stay hidden from the user panel.
export const HIDE_GROCERY_FROM_USERS = true;
// Grocery lock (user, Dec 2026): items stay VISIBLE with a lock badge,
// but cannot be added to cart or ordered until this is set false.
export const GROCERY_LOCKED = true;
export const GROCERY_LOCK_TEXT = "Locked — jald aa raha hai";
export const HIDE_BIRYANI_CLAIMS = true;
// Order goes straight to restaurant WhatsApp; we cannot know delivery
// progress, so live tracking/ETA is OFF. User only sees order history
// (what they ordered). Flip to true to restore tracking UI.
export const ORDER_TRACKING_ENABLED = false;

export function nowMinutesPKT(date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Karachi",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(date);
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
    const m = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
    return h * 60 + m;
  } catch {
    return date.getHours() * 60 + date.getMinutes();
  }
}

/** Ordering window: 4 PM – 12 AM Pakistan time. */
export function isOrderingOpenPKT(date = new Date()): boolean {
  const now = nowMinutesPKT(date);
  return now >= OPEN_HOUR_PKT * 60; // 16:00..23:59; midnight onwards closed
}
export const ORDERING_HOURS_TEXT = "4:00 PM – 12:00 AM";

/**
 * Asal restaurant timing (Pakistan time) — single source of truth.
 * Admin/Firestore me purani setting (masalan subah 09:00) pari ho to bhi
 * user ko yehi time dikhega aur ordering yehi time par khulegi.
 * D Pizza Food: 4:00 PM – 12:00 AM. Puff & Stuff Cafe: 3:00 PM – 1:00 AM.
 * The Zavii's Cafe: 6:00 PM – 3:00 AM (22 Dec 2026 confirm).
 */
export const RESTAURANT_HOURS_PKT: Record<string, { open: string; close: string; text: string }> = {
  "d pizza food": { open: "16:00", close: "00:00", text: "4:00 PM – 12:00 AM" },
  "foodpanda": { open: "16:00", close: "00:00", text: "4:00 PM - 12:00 AM" }, "puff & stuff cafe": { open: "15:00", close: "01:00", text: "3:00 PM – 1:00 AM" },
  "the zavii's cafe": { open: "18:00", close: "03:00", text: "6:00 PM – 3:00 AM" },
};

/** Tartib: Foodpanda pehle, Zavii dusra, dusre restaurant baad me (owner hukm 24 Dec 2026).
 *  Khule huon me
 *  Foodpanda pehle aur Zavii dusra, band walon me bhi yehi tartib — lekin khula restaurant
 *  band wale se hamesha upar rahega. */
export const PRIORITY_RESTAURANT_NAME = "foodpanda";

export function restaurantPriorityRank(restaurantName?: string | null): number {
  const name = (restaurantName || "").trim().toLowerCase(); return name === PRIORITY_RESTAURANT_NAME ? 0 : name === "the zavii's cafe" ? 1 : 2;
}

export function restaurantHoursPKT(restaurantName?: string | null) {
  if (!restaurantName) return undefined;
  return RESTAURANT_HOURS_PKT[restaurantName.trim().toLowerCase()];
}

/** "16:00" -> "4:00 PM", "09:00" -> "9:00 AM", "00:00" -> "12:00 AM". */
export function formatTime12h(hhmm?: string | null): string | undefined {
  if (!hhmm) return undefined;
  const raw = String(hhmm).trim();
  if (/\b(AM|PM)$/i.test(raw)) return raw.toUpperCase().replace(/\s*(AM|PM)$/i, " $1");
  const m = /^(\d{1,2}):(\d{2})/.exec(raw);
  if (!m) return undefined;
  const h24 = Number(m[1]) % 24;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${m[2]} ${suffix}`;
}

/**
 * Card par "Opens ..." ke liye sahi time. Maloom restaurant ka asal
 * 4:00 PM force hota hai; baaki ke liye diya gaya time 12-hour format me.
 */
export function openingTimeDisplay(
  restaurantName?: string | null,
  fallbackRaw?: string | null,
): string {
  const forced = restaurantHoursPKT(restaurantName);
  if (forced) return formatTime12h(forced.open) || "4:00 PM";
  return formatTime12h(fallbackRaw) || "4:00 PM";
}

/** Restaurant ki timing line, masalan "4:00 PM – 1:00 AM". */
export function restaurantHoursText(restaurantName?: string | null): string {
  return restaurantHoursPKT(restaurantName)?.text || ORDERING_HOURS_TEXT;
}

/** Minutes remaining until restaurant closes (Pakistan time UTC+5).
 *  Returns null if outside open hours or unknown. Used for "Jald band" badge. */
export function minutesUntilRestaurantClose(restaurantName?: string | null): number | null {
  const hrs = restaurantHoursPKT(restaurantName);
  if (!hrs) return null;
  const parseMin = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    return (h % 24) * 60 + (m || 0);
  };
  const openMin = parseMin(hrs.open);
  let closeMin = parseMin(hrs.close);
  if (closeMin <= openMin) closeMin += 24 * 60; // overnight (e.g. 16:00 -> 00:00 or 18:00 -> 03:00)

  const pktNow = new Date(Date.now() + 5 * 60 * 60 * 1000);
  let nowMin = pktNow.getUTCHours() * 60 + pktNow.getUTCMinutes();
  if (nowMin < openMin && closeMin >= 24 * 60) nowMin += 24 * 60;

  if (nowMin < openMin || nowMin >= closeMin) return null;
  return closeMin - nowMin;
}

/** Site par maujood teen restaurant (exact naam — menu items ke
 *  restaurantName aur settings ke restaurantStatuses ki keys yehi hain).
 *  Restaurant ID banate waqt malik inhi me se chunta hai taake naam ki
 *  ghalti se panel khali na ho jaye. */
export const RESTAURANT_NAMES = [
  "Foodpanda",
  "The Zavii's Cafe", "Puff & Stuff Cafe",
  "D Pizza Food",
] as const;
