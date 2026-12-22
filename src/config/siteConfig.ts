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
  "Kam se kam Rs. 400 ka order hoga. Delivery charge har order par lagega: Rs. 500 se kam order par Rs. 120, Rs. 500 ya zyada par Rs. 70. Free delivery nahi hai.";
export const DELIVERY_FEE_RULE_SHORT =
  "Delivery Rs. 120 (order Rs. 500 se kam) \u00b7 Rs. 70 (Rs. 500 ya zyada)";

/**
 * THE delivery charge rule (user, 22 Dec 2026) — single source of truth.
 * Minimum order Rs. 400. Koi order free nahi: har delivery order par
 * charge lagega. Items subtotal Rs. 500 se kam -> Rs. 120;
 * Rs. 500 ya zyada -> Rs. 70.
 * First order / bara order / grocery / medicine — sab par yehi rule.
 * Empty cart (subtotal 0) par koi order nahi banta, is liye 0.
 */
export function deliveryFeeForSubtotal(itemsSubtotal: number): number {
  const subtotal = Number(itemsSubtotal) || 0;
  if (subtotal <= 0) return 0;
  return subtotal < SMALL_ORDER_THRESHOLD_RS
    ? SMALL_ORDER_DELIVERY_FEE_RS
    : DELIVERY_FEE_RS;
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
  "puff & stuff cafe": { open: "15:00", close: "01:00", text: "3:00 PM – 1:00 AM" },
  "the zavii's cafe": { open: "18:00", close: "03:00", text: "6:00 PM – 3:00 AM" },
};

/** Tartib me sab se upar wala restaurant (owner hukm 22 Dec 2026:
 *  Zavii's Cafe ne khud rabta kiya, value zyada di). Khule huon me
 *  ye pehle, band walon me bhi ye pehle — lekin khula restaurant
 *  band wale se hamesha upar rahega. */
export const PRIORITY_RESTAURANT_NAME = "the zavii's cafe";

export function restaurantPriorityRank(restaurantName?: string | null): number {
  return (restaurantName || "").trim().toLowerCase() === PRIORITY_RESTAURANT_NAME ? 0 : 1;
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

/** Site par maujood teen restaurant (exact naam — menu items ke
 *  restaurantName aur settings ke restaurantStatuses ki keys yehi hain).
 *  Restaurant ID banate waqt malik inhi me se chunta hai taake naam ki
 *  ghalti se panel khali na ho jaye. */
export const RESTAURANT_NAMES = [
  "The Zavii's Cafe",
  "Puff & Stuff Cafe",
  "D Pizza Food",
] as const;
