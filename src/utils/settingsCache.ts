// TTL-aware localStorage cache for small settings docs.
//
// Settings (delivery_config, groceryDeliveryConfig, deal_config, ui_config,
// seo_config) change rarely — only when the admin edits them — but App.tsx
// re-reads them on EVERY page load AND on every tab-visible event (~6 reads
// per tab switch, multiplied across all open sessions). That steady drip is
// what keeps the free-tier Firestore quota (50,000 reads/day) under pressure
// even after the catalogue itself costs ~0 reads (7-day cache + delta +
// bundled lists). A 1-hour TTL cuts settings reads to ~6 per hour per
// device. Trade-off (honest): an admin edit takes up to 1 hour to reach a
// customer who already has a fresh cached copy — including the delivery fee
// shown at checkout, which comes from this cached state. The admin's
// "Refresh All Users" button busts the cache immediately (clearSettingsCache
// is called from the refresh-signal handler), so an edit he pushes with
// Refresh reaches everyone at once.
const SETTINGS_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours (admin Refresh busts immediately)
// Jo settings der se badalti hain un ka cache 24 ghante (free quota,
// user 22 Dec 2026). delivery_config (shop open/close, WhatsApp number)
// aur seo_config jaan boojh kar 6 ghante hi rakhe hain.
const SETTINGS_CACHE_TTL_BY_KEY_MS: Record<string, number> = {
  groceryDeliveryConfig: 24 * 60 * 60 * 1000,
  deal_config: 24 * 60 * 60 * 1000,
  ui_config: 24 * 60 * 60 * 1000,
  voice_config: 24 * 60 * 60 * 1000,
  app_version: 24 * 60 * 60 * 1000,
};
const PREFIX = "dadu_settings_cache:";

export function readSettingsCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { data: T; savedAt: number };
    if (!parsed || typeof parsed.savedAt !== "number") return null;
    const ttl = SETTINGS_CACHE_TTL_BY_KEY_MS[key] ?? SETTINGS_CACHE_TTL_MS;
    if (Date.now() - parsed.savedAt >= ttl) return null;
    return parsed.data as T;
  } catch {
    return null;
  }
}

export function writeSettingsCache<T>(key: string, data: T): void {
  try {
    localStorage.setItem(
      PREFIX + key,
      JSON.stringify({ data, savedAt: Date.now() }),
    );
  } catch {
    /* storage full/blocked — non-fatal, next load re-reads Firestore */
  }
}

const SETTINGS_CACHE_KEYS = [
  "delivery_config",
  "groceryDeliveryConfig",
  "deal_config",
  "ui_config",
  "seo_config",
  "voice_config",
  "app_version",
] as const;

/** Kya is device par pehle se settings cache maujood hai? Refresh-signal
 *  handler isi se faisla karta hai ke pehli dafa signal dekhne par bhi
 *  purana cache saaf karna hai ya nahi. */
export function hasSettingsCache(key: string): boolean {
  try {
    return localStorage.getItem(PREFIX + key) !== null;
  } catch {
    return false;
  }
}

/** Drop all settings cache entries (admin "Refresh All Users" signal). */
export function clearSettingsCache(): void {
  SETTINGS_CACHE_KEYS.forEach((key) => {
    try {
      localStorage.removeItem(PREFIX + key);
    } catch {
      /* ignore */
    }
  });
}
