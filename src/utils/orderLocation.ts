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
 * In me order ke waqt permission prompt aata hi nahi, is liye pin sirf
 * tab li jati hai jab permission pehle se granted ho.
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
  // User hukm 24 Dec 2026: kisi bhi customer se current location nahi
  // mangni, kisi bhi step par. Order sirf naam/number/likhe address se
  // jata hai, WhatsApp me pin nahi jati.
  return null;
}
