// Dadu Food zero-investment mode (Dec 2026 plan).
// Single source of truth for user-facing fee/time/hours so every screen
// shows the same numbers. Admin panel data is NOT deleted; these flags
// only control what the user panel shows/charges.
export const DELIVERY_FEE_RS = 70;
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
