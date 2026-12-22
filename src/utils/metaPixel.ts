/**
 * Meta Pixel (user, 22 Dec 2026) — ad se aane walon ka order tak ka
 * safar naapne ke liye: PageView, ViewContent, AddToCart,
 * InitiateCheckout, Purchase.
 *
 * Halka rakha gaya hai:
 *  - Script pehle paint ko nahi rokti; browser idle ho tab load hoti hai
 *    (ya pehle asal event par, jo pehle ho). Events tab tak queue me
 *    rehte hain, gum nahi hote.
 *  - Ye file sirf App ke andar se bulai jati hai, aur App tabhi render
 *    hoti hai jab Dadu-only gate banda ko andar aane de. Lock screen
 *    par pixel bilkul nahi chalta.
 *  - /admin aur /restaurant par bhi nahi chalta (staff screens hain).
 *  - Koi personal data nahi jata: naam, number, address, location —
 *    kuch nahi. Sirf item id/naam/category, price, total, currency PKR.
 *  - Pixel block ho ya load fail ho jaye to site ka koi kaam nahi
 *    rukta; har call try/catch me hai.
 */

const META_PIXEL_ID = "930488346289139";
const CURRENCY = "PKR";

type FbqFn = ((...args: unknown[]) => void) & {
  queue?: unknown[][];
  loaded?: boolean;
  version?: string;
  callMethod?: (...args: unknown[]) => void;
  push?: unknown;
};

declare global {
  interface Window {
    fbq?: FbqFn;
    _fbq?: FbqFn;
  }
}

let initialized = false;
let scriptRequested = false;
let lastPageViewPath = "";

function isStaffRoute(): boolean {
  try {
    const p = window.location.pathname.replace(/^\/+|\/+$/g, "");
    return p === "admin" || p === "restaurant";
  } catch {
    return false;
  }
}

function isBot(): boolean {
  try {
    return /bot|crawl|spider|facebookexternalhit|whatsapp|telegrambot|slackbot|discordbot/i.test(
      navigator.userAgent || "",
    );
  } catch {
    return false;
  }
}

function canRun(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof document !== "undefined" &&
    !isStaffRoute() &&
    !isBot()
  );
}

/** fbq ka queue wala stub — asal script aane se pehle ke events sambhalta hai. */
function ensureStub(): FbqFn | null {
  try {
    if (window.fbq) return window.fbq;
    const fbq: FbqFn = function (...args: unknown[]) {
      if (fbq.callMethod) {
        fbq.callMethod(...args);
      } else {
        (fbq.queue = fbq.queue || []).push(args);
      }
    } as FbqFn;
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = "2.0";
    fbq.queue = [];
    window.fbq = fbq;
    if (!window._fbq) window._fbq = fbq;
    return fbq;
  } catch {
    return null;
  }
}

function loadScriptNow() {
  if (scriptRequested || !canRun()) return;
  scriptRequested = true;
  try {
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://connect.facebook.net/en_US/fbevents.js";
    const first = document.getElementsByTagName("script")[0];
    if (first?.parentNode) {
      first.parentNode.insertBefore(script, first);
    } else {
      document.head.appendChild(script);
    }
  } catch {
    // Pixel na chale to site bilkul waisi hi chalti rahegi.
  }
}

/** Script idle time par load karo taake pehla paint / slow net na ruke. */
function scheduleScriptLoad() {
  try {
    const ric = (window as any).requestIdleCallback as
      | ((cb: () => void, opts?: { timeout: number }) => void)
      | undefined;
    if (typeof ric === "function") {
      ric(() => loadScriptNow(), { timeout: 2500 });
    } else {
      window.setTimeout(loadScriptNow, 1500);
    }
  } catch {
    window.setTimeout(loadScriptNow, 1500);
  }
}

function currentPath(): string {
  try {
    return window.location.pathname + window.location.search;
  } catch {
    return "/";
  }
}

function trackPageView() {
  if (!canRun()) return;
  const path = currentPath();
  if (path === lastPageViewPath) return;
  lastPageViewPath = path;
  const fbq = ensureStub();
  if (!fbq) return;
  try {
    fbq("track", "PageView");
  } catch {
    // ignore
  }
}

/**
 * App ke andar se ek dafa bulao (gate pass hone ke baad hi App render
 * hoti hai, is liye lock screen par ye kabhi nahi chalega).
 * SPA route badalne par PageView khud dobara fire hota hai.
 */
export function initMetaPixel() {
  if (initialized || !canRun()) return;
  initialized = true;
  const fbq = ensureStub();
  if (!fbq) return;
  try {
    fbq("init", META_PIXEL_ID);
  } catch {
    return;
  }
  trackPageView();
  scheduleScriptLoad();

  // SPA navigation (pushState/replaceState/popstate) par naya PageView,
  // ek hi path par duplicate nahi.
  try {
    const origPush = window.history.pushState.bind(window.history);
    const origReplace = window.history.replaceState.bind(window.history);
    window.history.pushState = (...args: Parameters<History["pushState"]>) => {
      const result = origPush(...args);
      trackPageView();
      return result;
    };
    window.history.replaceState = (
      ...args: Parameters<History["replaceState"]>
    ) => {
      const result = origReplace(...args);
      trackPageView();
      return result;
    };
    window.addEventListener("popstate", trackPageView);
  } catch {
    // history patch na ho to sirf pehla PageView jayega, site theek rahegi
  }
}

export interface PixelItem {
  id?: string;
  name?: string;
  category?: string;
  price?: number;
  quantity?: number;
}

function contentsOf(items: PixelItem[]) {
  return items
    .filter((item) => item && item.id)
    .map((item) => ({
      id: String(item.id),
      quantity: Math.max(1, Math.round(item.quantity || 1)),
      item_price:
        typeof item.price === "number" && item.price > 0
          ? item.price
          : undefined,
    }));
}

function trackEvent(
  event: string,
  params: Record<string, unknown>,
  flushNow = false,
) {
  if (!initialized) initMetaPixel();
  if (!canRun()) return;
  const fbq = ensureStub();
  if (!fbq) return;
  try {
    fbq("track", event, params);
  } catch {
    // ignore — pixel ki wajah se order/cart kabhi nahi rukega
  }
  // Asal event (add/checkout/purchase) par script foran load kar lo taake
  // banda WhatsApp par chala jaye to event queue me atka na reh jaye.
  if (flushNow) loadScriptNow();
}

/** Item/dish detail khulne par. */
export function trackViewContent(item: PixelItem) {
  if (!item?.id) return;
  trackEvent("ViewContent", {
    content_ids: [String(item.id)],
    content_name: item.name || undefined,
    content_category: item.category || undefined,
    content_type: "product",
    value:
      typeof item.price === "number" && item.price > 0
        ? item.price
        : undefined,
    currency: CURRENCY,
  });
}

/** Cart me item dalne par (selected size/add-ons wali asal price ke saath). */
export function trackAddToCart(item: PixelItem) {
  if (!item?.id) return;
  const quantity = Math.max(1, Math.round(item.quantity || 1));
  const price =
    typeof item.price === "number" && item.price > 0 ? item.price : undefined;
  trackEvent(
    "AddToCart",
    {
      content_ids: [String(item.id)],
      content_name: item.name || undefined,
      content_category: item.category || undefined,
      content_type: "product",
      contents: contentsOf([{ ...item, quantity }]),
      value: price !== undefined ? price * quantity : undefined,
      currency: CURRENCY,
    },
    true,
  );
}

/** Checkout shuru hone par (delivery step), cart total ke saath. */
export function trackInitiateCheckout(items: PixelItem[], total: number) {
  if (!items.length) return;
  trackEvent(
    "InitiateCheckout",
    {
      content_ids: items.filter((i) => i.id).map((i) => String(i.id)),
      content_type: "product",
      contents: contentsOf(items),
      num_items: items.reduce(
        (sum, i) => sum + Math.max(1, Math.round(i.quantity || 1)),
        0,
      ),
      value: total > 0 ? total : undefined,
      currency: CURRENCY,
    },
    true,
  );
}

/**
 * Order WhatsApp par bhejne par, kul total (delivery samet) ke saath.
 * Guest aur login dono par chalta hai; naam/number/address nahi jata.
 */
export function trackPurchase(items: PixelItem[], total: number) {
  if (!items.length || !(total > 0)) return;
  trackEvent(
    "Purchase",
    {
      content_ids: items.filter((i) => i.id).map((i) => String(i.id)),
      content_type: "product",
      contents: contentsOf(items),
      num_items: items.reduce(
        (sum, i) => sum + Math.max(1, Math.round(i.quantity || 1)),
        0,
      ),
      value: total,
      currency: CURRENCY,
    },
    true,
  );
}
