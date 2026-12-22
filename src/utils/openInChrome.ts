/**
 * Facebook in-app browser se Chrome me jana (user, 22 Dec 2026).
 *
 * Facebook ke andar GPS permission prompt aata hi nahi, is liye location
 * button dabane par site Android intent se Chrome me khulti hai jahan
 * GPS sahi chalta hai. Cart, naam, number aur address link ke saath
 * jate hain taake Chrome me wahi cart khule, dobara add na karna pare
 * (Facebook WebView aur Chrome ka localStorage alag hota hai).
 *
 * Chrome na ho to intent ka browser_fallback_url wahi link default
 * browser me khol deta hai — order rukta nahi, address likh kar bhi
 * order ho sakta hai.
 */

import { isInAppBrowser } from "./orderLocation";

export interface ChromeTransferPayload {
  v: 1;
  cart: Array<Record<string, unknown>>;
  guest: { name: string; phone: string; address: string };
  manual: { area: string; street: string } | null;
  cartDropped?: boolean;
}

const MAX_ENCODED_CHARS = 7000;

function encodePayload(payload: ChromeTransferPayload): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodePayload(encoded: string): ChromeTransferPayload | null {
  try {
    const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.cart)) return null;
    return parsed as ChromeTransferPayload;
  } catch {
    return null;
  }
}

/** Cart item ke sirf zaroori fields — link chhota rahe, tasveer na jaye. */
export function slimCartForTransfer(
  cartItems: Array<Record<string, any>>,
): Array<Record<string, unknown>> {
  return cartItems.slice(0, 50).map((item) => ({
    dishId: String(item.dishId || ""),
    baseDishId: item.baseDishId ? String(item.baseDishId) : undefined,
    name: String(item.name || "").slice(0, 120),
    price: Number(item.price) || 0,
    quantity: Math.min(99, Math.max(1, Number(item.quantity) || 1)),
    restaurantName: item.restaurantName
      ? String(item.restaurantName).slice(0, 80)
      : undefined,
    category: item.category ? String(item.category).slice(0, 60) : undefined,
    type: item.type ? String(item.type).slice(0, 40) : undefined,
    selectedSize: item.selectedSize
      ? String(item.selectedSize).slice(0, 60)
      : undefined,
    selectedFlavor: item.selectedFlavor
      ? String(item.selectedFlavor).slice(0, 60)
      : undefined,
    selectedAddOns: Array.isArray(item.selectedAddOns)
      ? item.selectedAddOns.slice(0, 20).map((a: any) => ({
          name: String(a?.name || "").slice(0, 60),
          price: Number(a?.price) || 0,
        }))
      : undefined,
    notes: item.notes ? String(item.notes).slice(0, 200) : undefined,
    unit: item.unit ? String(item.unit).slice(0, 30) : undefined,
  }));
}

/** Chrome se aaye hue cart ko mehfooz fields ke saath wapas banao. */
export function sanitizeTransferredCart(
  cart: Array<Record<string, unknown>>,
): Array<Record<string, unknown>> {
  return cart
    .filter(
      (item) =>
        item &&
        typeof item.name === "string" &&
        item.name.trim() &&
        typeof item.price === "number" &&
        item.price >= 0 &&
        item.price <= 100000,
    )
    .slice(0, 50)
    .map((item) => ({
      ...item,
      quantity: Math.min(
        99,
        Math.max(1, Math.floor(Number(item.quantity) || 1)),
      ),
    }));
}

export function isAndroidDevice(): boolean {
  try {
    return /Android/i.test(navigator.userAgent || "");
  } catch {
    return false;
  }
}

/**
 * Facebook in-app (Android) se Chrome kholo, cart/detail link ke saath.
 * True matlab Chrome khulne ki koshish ho gayi; false matlab ye rasta
 * yahan nahi chalega (Chrome/normal browser ya iPhone) — caller apna
 * aam GPS/address wala rasta chalaye, order na ruke.
 */
export function openInChromeFromInApp(
  payload: ChromeTransferPayload,
): boolean {
  try {
    if (!isInAppBrowser() || !isAndroidDevice()) return false;

    let encoded = encodePayload(payload);
    if (encoded.length > MAX_ENCODED_CHARS) {
      // Boht bara cart link me nahi samayega: naam/number/address phir
      // bhi le jao, Chrome me rehnumai dikhegi ke cart dobara bharna hai.
      encoded = encodePayload({ ...payload, cart: [], cartDropped: true });
    }

    const target = `${window.location.origin}${window.location.pathname}?fbchrome=1&d=${encoded}`;
    const intentUrl =
      `intent://${window.location.host}${window.location.pathname}` +
      `?fbchrome=1&d=${encoded}` +
      `#Intent;scheme=https;package=com.android.chrome;` +
      `S.browser_fallback_url=${encodeURIComponent(target)};end`;
    window.location.href = intentUrl;
    return true;
  } catch {
    return false;
  }
}

/**
 * Chrome me khulne par link se cart/detail nikalo aur link saaf kar do
 * taake refresh par dobara na lage aur link share ho to detail na jaye.
 */
export function takeChromeTransferFromUrl(): ChromeTransferPayload | null {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get("fbchrome") !== "1") return null;
    const encoded = url.searchParams.get("d") || "";
    url.searchParams.delete("fbchrome");
    url.searchParams.delete("d");
    window.history.replaceState(null, "", url.toString());
    return encoded ? decodePayload(encoded) : null;
  } catch {
    return null;
  }
}
