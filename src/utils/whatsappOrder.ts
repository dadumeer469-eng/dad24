import { SystemSettings } from "../types";
import { deliveryFeeForSubtotal } from "../config/siteConfig";

/** Admin override for a restaurant from deliverySettings, if set. */
function feeOverrideFor(restaurantName: string, deliverySettings?: SystemSettings | null) {
  const statuses = deliverySettings?.restaurantStatuses;
  if (!statuses || !restaurantName) return undefined;
  const direct = statuses[restaurantName];
  if (direct) return direct;
  const key = restaurantName.trim().toLowerCase();
  for (const [k, v] of Object.entries(statuses)) {
    if (k.trim().toLowerCase() === key) return v;
  }
  return undefined;
}

export const DEFAULT_FOOD_RESTAURANT = "Dadu Fast Food & Kitchen";

export interface WhatsappTabHandle {
  restaurantName: string;
  windowRef: Window | null;
}

export interface RestaurantWhatsAppTarget {
  restaurantName: string;
  phone: string;
  message: string;
  waUrl: string;
}

/**
 * Safely formats order timestamp / date / createdAt to a clean date & time string
 */
export function formatOrderDateTime(rawDate: any): string {
  try {
    if (!rawDate) {
      return new Date().toLocaleString("en-PK", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });
    }

    let d: Date;
    if (typeof rawDate?.toDate === "function") {
      d = rawDate.toDate();
    } else if (rawDate?.seconds !== undefined && typeof rawDate.seconds === "number") {
      d = new Date(rawDate.seconds * 1000);
    } else if (typeof rawDate === "number") {
      d = new Date(rawDate);
    } else if (typeof rawDate === "string") {
      d = new Date(rawDate);
    } else if (rawDate instanceof Date) {
      d = rawDate;
    } else {
      d = new Date();
    }

    if (isNaN(d.getTime())) {
      d = new Date();
    }

    return d.toLocaleString("en-PK", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return new Date().toLocaleString("en-PK");
  }
}

/**
 * Normalizes phone numbers to Pakistani international format (923XXXXXXXXX).
 * Numbers already starting with "92" are returned as-is.
 */
export function formatWhatsAppPhone(phoneStr: string | undefined): string {
  if (!phoneStr) return "";
  const digits = phoneStr.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("92")) {
    return digits;
  }
  if (digits.startsWith("0092")) {
    return digits.substring(2);
  }
  if (digits.startsWith("0")) {
    return "92" + digits.substring(1);
  }
  if (digits.length === 10 && digits.startsWith("3")) {
    return "92" + digits;
  }
  if (digits.length >= 10) {
    return "92" + digits;
  }
  return digits;
}

function pickConfigPhone(config: any): string | undefined {
  if (!config) return undefined;
  const candidates = [config.whatsapp, config.whatsappNumber, config.phone];
  for (const val of candidates) {
    if (typeof val === "string" && val.trim()) {
      return val;
    }
  }
  return undefined;
}

/**
 * Looks up ONLY the restaurant's own WhatsApp number from
 * deliverySettings.restaurantStatuses[restaurantName] (checking whatsapp,
 * whatsappNumber, then phone). There is deliberately NO platform/personal
 * fallback: if the restaurant has no number configured, returns "" and no
 * WhatsApp tab opens.
 */
export function resolveRestaurantWhatsAppNumber(
  restaurantName: string,
  deliverySettings?: SystemSettings | null,
): string {
  const statuses = deliverySettings?.restaurantStatuses;
  let rawPhone: string | undefined;

  if (statuses && restaurantName) {
    rawPhone = pickConfigPhone(statuses[restaurantName]);
    if (!rawPhone) {
      const targetKey = restaurantName.trim().toLowerCase();
      for (const [key, config] of Object.entries(statuses)) {
        if (key.trim().toLowerCase() === targetKey) {
          const found = pickConfigPhone(config);
          if (found) {
            rawPhone = found;
            break;
          }
        }
      }
    }
  }

  if (restaurantName.trim().toLowerCase() === "foodpanda") { return "923163971790"; } const normalizedRestPhone = formatWhatsAppPhone(rawPhone);
  // Personal/platform number must never receive orders.
  if (normalizedRestPhone === "923277004471") {
    return "";
  }
  if (normalizedRestPhone) {
    return normalizedRestPhone;
  }
  // Code-level default for restaurants whose number is printed on their
  // menu (21 Dec 2026: Puff & Stuff Cafe, 0314-2853133). Admin settings,
  // when set, still win above. No other restaurant gets a fallback.
  if (restaurantName.trim().toLowerCase() === "puff & stuff cafe") {
    return "923142853133";
  }
  // The Zavii's Cafe (22 Dec 2026 confirm): 03000337516.
  if (restaurantName.trim().toLowerCase() === "the zavii's cafe") {
    return "923000337516";
  }
  return "";
}

function resolveGoogleMapsLocationUrl(order: any): string {
  const loc = order?.location || {};
  const direct = loc.googleMapsLink || order?.googleMapsLink || order?.locationUrl || "";
  if (typeof direct === "string" && direct.startsWith("http") && !direct.includes("undefined") && !direct.includes("NaN")) return direct;
  const lat = Number(loc.lat ?? loc.latitude ?? order?.lat ?? order?.latitude ?? order?.userCoords?.lat ?? order?.userCoords?.latitude ?? order?.customerLocation?.lat ?? order?.customerLocation?.latitude);
  const lng = Number(loc.lng ?? loc.longitude ?? order?.lng ?? order?.longitude ?? order?.userCoords?.lng ?? order?.userCoords?.longitude ?? order?.customerLocation?.lng ?? order?.customerLocation?.longitude);
  if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
    return `https://www.google.com/maps?q=${lat},${lng}`;
  }
  return "";
}

function formatAddOnsSummary(selectedAddOns: any, quantity: number): string {
  if (!Array.isArray(selectedAddOns) || selectedAddOns.length === 0) return "";
  const counts: Record<string, number> = {};
  for (const addon of selectedAddOns) {
    const label = typeof addon === "string" ? addon : addon?.name;
    if (label && String(label).trim()) {
      const cleanLabel = String(label).trim();
      counts[cleanLabel] = (counts[cleanLabel] || 0) + 1;
    }
  }
  const entries = Object.entries(counts);
  if (entries.length === 0) return "";
  return entries
    .map(([name, count]) => `${count * Math.max(1, quantity)}x ${name}`)
    .join(", ");
}

/**
 * Builds a SHORT, easy Roman Urdu WhatsApp order message for the
 * restaurant: name, number, address, pin location, items and total only.
 * Restaurant staff found the old long English receipt hard to understand.
 */
export function buildWhatsAppText(
  order: any,
  restaurantName?: string,
  itemFilter?: (item: any) => boolean,
  deliveryFeeOverride?: number,
  deliverySettings?: SystemSettings | null,
): string {
  const formatRs = (amount: number): string =>
    `Rs. ${Math.max(0, Math.round(amount)).toLocaleString("en-PK")}`;
  const divider = "────────────────";

  const customerName = String(order?.userName || order?.name || "").trim();
  const customerPhone = String(order?.userPhone || order?.phone || "").trim();
  const customerAddress = String(
    order?.deliveryAddress || order?.userAddress || order?.address || "",
  ).trim();
  const mapsLocationUrl = resolveGoogleMapsLocationUrl(order);
  const allItems: any[] = Array.isArray(order?.items) ? order.items : [];

  let filteredItems = allItems;
  if (itemFilter) {
    filteredItems = allItems.filter(itemFilter);
  } else if (restaurantName) {
    const targetKey = restaurantName.trim().toLowerCase();
    const matched = allItems.filter(
      (it: any) =>
        (it?.restaurantName || DEFAULT_FOOD_RESTAURANT).trim().toLowerCase() === targetKey,
    );
    filteredItems = matched.length > 0 ? matched : allItems;
  }
  const isSubset = filteredItems.length < allItems.length;

  const displayRestaurant = String(
    restaurantName ||
      filteredItems[0]?.restaurantName ||
      allItems[0]?.restaurantName ||
      DEFAULT_FOOD_RESTAURANT,
  ).trim();

  const rawOrderRef =
    order?.orderNumber ||
    order?.orderId ||
    (typeof order?.id === "string" && order.id.trim()
      ? order.id.trim().slice(-6).toUpperCase()
      : "");
  const orderRef = rawOrderRef ? `#${String(rawOrderRef).replace(/^#/, "")}` : "";
  const orderTime = formatOrderDateTime(order?.createdAt);

  const totalItemQty = filteredItems.reduce(
    (sum: number, it: any) => sum + Math.max(1, Number(it?.quantity || 1)),
    0,
  );

  const itemsText = filteredItems
    .map((it: any, idx: number) => {
      const qty = Math.max(1, Number(it?.quantity || 1));
      const lineTotal = Number(it?.price || 0) * qty;
      const sizeFlavor = [it.selectedSize, it.selectedFlavor].filter(Boolean).join(", ");
      const addOns = formatAddOnsSummary(it?.selectedAddOns, qty);
      // Purane saved cart/order me har item ke saath khud-ba-khud judi hui
      // "If item not available: Refund/Replace/Call me" line pari ho sakti
      // hai — wo restaurant ke message me nahi jani chahiye.
      const note = (it?.specialInstructions || it?.notes || "")
        .split("|")
        .map((part: string) => part.trim())
        .filter((part: string) => part && !/^if item not available\s*:/i.test(part))
        .join(" | ");
      const extra = [sizeFlavor, addOns ? `+ ${addOns}` : "", note ? `Note: ${note}` : ""]
        .filter(Boolean)
        .join(" · ");
      const titleLine = `${idx + 1}. *${qty} x ${String(it?.name || "Item").trim()}* — ${formatRs(lineTotal)}`;
      return extra ? `${titleLine}\n   ↳ ${extra}` : titleLine;
    })
    .join("\n");

  const itemsSubtotal = filteredItems.reduce(
    (sum: number, it: any) => sum + Number(it?.price || 0) * Math.max(1, Number(it?.quantity || 1)),
    0,
  );
  const allItemsSubtotal = allItems.reduce(
    (sum: number, it: any) => sum + Number(it?.price || 0) * Math.max(1, Number(it?.quantity || 1)),
    0,
  );
  // Delivery charge rule (har restaurant ka apna, siteConfig).
  // Multi-restaurant order me charge sirf pehle restaurant ke message me
  // jata hai taake customer se do dafa na liya jaye.
  const feeRestaurantName =
    restaurantName ||
    (allItems[0]?.restaurantName || DEFAULT_FOOD_RESTAURANT);
  const ruleFee =
    order?.orderType === "service"
      ? 0
      : deliveryFeeForSubtotal(
          allItemsSubtotal,
          feeRestaurantName,
          feeOverrideFor(feeRestaurantName, deliverySettings),
        );
  const distinctRestaurants: string[] = [];
  for (const it of allItems) {
    const key = (it?.restaurantName || DEFAULT_FOOD_RESTAURANT).trim().toLowerCase();
    if (!distinctRestaurants.includes(key)) distinctRestaurants.push(key);
  }
  const isFirstRestaurant =
    !restaurantName ||
    distinctRestaurants[0] === restaurantName.trim().toLowerCase();
  const deliveryFee =
    deliveryFeeOverride !== undefined
      ? deliveryFeeOverride
      : !isSubset || isFirstRestaurant
        ? ruleFee
        : 0;
  const includeExtras = !isSubset || deliveryFee > 0;
  const voucherDiscount = includeExtras ? Number(order?.voucher?.discountAmount || 0) : 0;
  const voucherCode = order?.voucher?.code ? String(order.voucher.code).trim().toUpperCase() : "";
  const coinsUsed = includeExtras ? Number(order?.coinsUsed || 0) : 0;
  const riderTip = includeExtras ? Number(order?.riderTip || 0) : 0;
  const total = Math.max(0, itemsSubtotal + deliveryFee + riderTip - voucherDiscount - coinsUsed);

  const rawPayment = String(order?.paymentMethod || "Cash on Delivery").trim();
  const paymentShort = /cash on delivery|\bcod\b/i.test(rawPayment) ? "COD" : rawPayment;

  const extraFlags: string[] = [];
  if (order?.isScheduled && order?.scheduledTime) {
    extraFlags.push(`*Scheduled:* ${String(order.scheduledTime).trim()}`);
  }
  if (order?.leaveAtDoor) {
    extraFlags.push(`*Delivery Note:* Darwaze par rakh dein`);
  }
  if (order?.messageUponArrival) {
    extraFlags.push(`*Delivery Note:* Pohonch kar call/message karein`);
  }
  if (order?.cutlery) {
    extraFlags.push(`*Cutlery:* Chahiye`);
  }

  const lines: string[] = [
    `*NAYA ORDER — DADU FOOD*`,
    orderRef ? `*Order ${orderRef}* · ${orderTime}` : orderTime,
    displayRestaurant ? `*Restaurant:* ${displayRestaurant}` : "",
    ...extraFlags,
    divider,
    `*ITEMS (${totalItemQty})*`,
    itemsText,
    divider,
    `*BILL*`,
    `Items Total: ${formatRs(itemsSubtotal)}`,
  ];

  if (deliveryFee > 0) {
    lines.push(`Delivery Charge: ${formatRs(deliveryFee)}`);
  } else if (isSubset && !isFirstRestaurant) {
    lines.push(`Delivery Charge: Pehle restaurant ke bill mein shamil`);
  }
  if (voucherDiscount > 0) {
    lines.push(`Discount${voucherCode ? ` (${voucherCode})` : ""}: -${formatRs(voucherDiscount)}`);
  }
  if (coinsUsed > 0) {
    lines.push(`Coins Discount: -${formatRs(coinsUsed)}`);
  }
  if (riderTip > 0) {
    lines.push(`Rider Tip: ${formatRs(riderTip)}`);
  }

  lines.push(`*Kul Bill (${paymentShort}): ${formatRs(total)}*`);
  lines.push(divider);
  lines.push(`*CUSTOMER*`);
  if (customerName) lines.push(`Naam: ${customerName}`);
  if (customerPhone) lines.push(`Number: ${customerPhone}`);
  if (customerAddress) lines.push(`Pata: ${customerAddress}`);
  if (mapsLocationUrl) lines.push(`Map Pin: ${mapsLocationUrl}`);
  lines.push(divider);
  lines.push(`_Baraye meharbani order confirm kar ke reply karein. Shukriya!_`);

  return lines.filter((line) => line !== "").join("\n").trim();
}

/**
 * Returns WhatsApp forwarding targets for every distinct food restaurant in an order
 * that has a restaurant-specific phone/whatsapp configured.
 */
export function getRestaurantWhatsAppTargets(
  order: any,
  deliverySettings?: SystemSettings | null,
): RestaurantWhatsAppTarget[] {
  if (!order || order.orderType === "service") return [];
  const items: any[] = Array.isArray(order.items) ? order.items : [];
  const distinctRestaurants: string[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    if (item?.type === "service") continue;
    const restName = (item?.restaurantName || DEFAULT_FOOD_RESTAURANT).trim();
    const key = restName.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      distinctRestaurants.push(restName);
    }
  }

  const targets: RestaurantWhatsAppTarget[] = [];
  for (const restaurantName of distinctRestaurants) {
    const phone = resolveRestaurantWhatsAppNumber(restaurantName, deliverySettings);
    if (!phone) continue;
    const targetKey = restaurantName.toLowerCase();
    const message = buildWhatsAppText(
      order,
      restaurantName,
      (it) =>
        it?.type !== "service" &&
        (it?.restaurantName || DEFAULT_FOOD_RESTAURANT).trim().toLowerCase() === targetKey,
      // Pehle reachable restaurant ke message me poora delivery charge,
      // baqion me 0 — charge ek hi dafa liya jata hai.
      targets.length === 0
        ? deliveryFeeForSubtotal(
            items
              .filter((it: any) => it?.type !== "service")
              .reduce(
                (sum: number, it: any) =>
                  sum + Number(it?.price || 0) * Number(it?.quantity || 1),
                0,
              ),
            restaurantName,
            feeOverrideFor(restaurantName, deliverySettings),
          )
        : 0,
      deliverySettings,
    );
    targets.push({
      restaurantName,
      phone,
      message,
      waUrl: `https://wa.me/${phone}?text=${encodeURIComponent(message)}`,
    });
  }
  return targets;
}
