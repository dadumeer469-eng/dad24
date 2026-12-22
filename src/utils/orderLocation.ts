/**
 * Order ke waqt current pin location (user, 22 Dec 2026).
 *
 * Jab bhi customer order kare, ek baar current location li jati hai taake
 * WhatsApp message me maps pin link jaye aur rider ko ghar mil jaye.
 * Location na mile / permission na ho to order bilkul nahi rukta — sirf
 * likha hua pata jata hai. Is liye ye helper kabhi reject nahi karta aur
 * har haal me short timeout ke andar wapas aa jata hai.
 *
 * Facebook / Instagram / Messenger in-app browser me permission prompt
 * aata hi nahi: wahan sirf tab location li jati hai jab permission pehle
 * se granted ho, warna foran aage barh jate hain taake order atke nahi.
 */

export interface OrderCoords {
  latitude: number;
  longitude: number;
}

/**
 * Facebook / Instagram / Messenger (aur Threads) ka in-app browser.
 * Sirf inhi pehchane hue in-app browsers ko gate bypass milta hai;
 * Chrome / normal browser is pattern me nahi aata.
 * Note: facebookexternalhit jaisa social bot is me nahi aata (wo gate
 * me isSearchBot me alag se hai, SEO ke liye).
 */
export function isMetaInAppBrowser(userAgent: string): boolean {
  return /FBAN|FBAV|FB_IAB|FB4A|FBIOS|Instagram|Messenger|Orca-Android|Barcelona|Threads/i.test(
    userAgent || "",
  );
}

export function isInAppBrowser(): boolean {
  try {
    return isMetaInAppBrowser(navigator.userAgent || "");
  } catch {
    return false;
  }
}

// Permissions API bhi latak sakti hai (khaas taur par in-app WebView me),
// is liye us ka intezaar bhi sakht had me rakha hai.
const PERMISSION_CHECK_MS = 800;
// Order par zyada intezaar nahi: itni der me pin na mile to likhe pate
// ke saath order aage barh jata hai.
const GPS_TIMEOUT_MS = 3500;
const GPS_WATCHDOG_MS = 4000;

function validCoords(lat: unknown, lng: unknown): OrderCoords | null {
  if (
    typeof lat !== "number" ||
    typeof lng !== "number" ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180 ||
    (lat === 0 && lng === 0)
  ) {
    return null;
  }
  return { latitude: lat, longitude: lng };
}

async function permissionState(): Promise<string | null> {
  try {
    const permissions = (navigator as any).permissions;
    if (!permissions?.query) return null;
    const perm = await Promise.race([
      permissions.query({ name: "geolocation" }),
      new Promise<null>((resolve) =>
        setTimeout(() => resolve(null), PERMISSION_CHECK_MS),
      ),
    ]);
    return typeof perm?.state === "string" ? perm.state : null;
  } catch {
    return null;
  }
}

/**
 * Ek baar current location, short timeout ke saath. Guest aur login
 * dono ke liye yehi rasta hai. Na mile to null — caller likhe pate ke
 * saath order aage barhaye, order roke nahi.
 */
export async function getCurrentOrderCoords(): Promise<OrderCoords | null> {
  try {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      return null;
    }
    const perm = await permissionState();
    if (perm === "denied") return null;
    // In-app browser me prompt nahi aayega; pehle se granted na ho to
    // intezaar kiye baghair order aage barhao.
    if (isInAppBrowser() && perm !== "granted") return null;

    return await new Promise<OrderCoords | null>((resolve) => {
      let settled = false;
      const finish = (coords: OrderCoords | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(watchdog);
        resolve(coords);
      };
      const watchdog = setTimeout(() => finish(null), GPS_WATCHDOG_MS);
      try {
        navigator.geolocation.getCurrentPosition(
          (pos) => finish(validCoords(pos.coords.latitude, pos.coords.longitude)),
          () => finish(null),
          {
            enableHighAccuracy: false,
            timeout: GPS_TIMEOUT_MS,
            // Ek minute tak ki cached current location chalegi; is se
            // purani pin current nahi kehlayegi.
            maximumAge: 60000,
          },
        );
      } catch {
        finish(null);
      }
    });
  } catch {
    return null;
  }
}
