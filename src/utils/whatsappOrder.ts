import { SystemSettings } from "../types";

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

  const normalizedRestPhone = formatWhatsAppPhone(rawPhone);
  // Personal/platform number must never receive orders.
  if (!normalizedRestPhone || normalizedRestPhone === "923277004471") {
    return "";
  }
  return normalizedRestPhone;
}

function resolveGoogleMapsLocationUrl(order: any): string {
  const directLink = order?.location?.googleMapsLink;
  if (typeof directLink === "string" && directLink.trim()) {
    return directLink.trim();
  }
  const lat = order?.location?.lat ?? order?.userCoords?.latitude;
  const lng = order?.location?.lng ?? order?.userCoords?.longitude;
  if (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng)
  ) {
    return `https://maps.google.com/?q=${lat},${lng}`;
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
 * Builds a SHORT, easy Sindhi (Roman) WhatsApp order message for the
 * restaurant: name, number, address, pin location, items and total only.
 * Restaurant staff found the old long English receipt hard to understand.
 */
export function buildWhatsAppText(
  order: any,
  restaurantName?: string,
  itemFilter?: (item: any) => boolean,
): string {
  const customerName = order?.userName || order?.name || "";
  const customerPhone = order?.userPhone || order?.phone || "";
  const customerAddress =
    order?.deliveryAddress || order?.userAddress || order?.address || "";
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

  const itemsText = filteredItems
    .map((it: any) => {
      const qty = Number(it?.quantity || 1);
      const lineTotal = Number(it?.price || 0) * qty;
      const sizeFlavor = [it.selectedSize, it.selectedFlavor].filter(Boolean).join(", ");
      const addOns = formatAddOnsSummary(it?.selectedAddOns, qty);
      const note = (it?.specialInstructions || it?.notes || "").trim();
      const extra = [sizeFlavor, addOns ? `+ ${addOns}` : "", note].filter(Boolean).join(" | ");
      return `${qty} x ${it.name}${extra ? ` (${extra})` : ""} - Rs. ${lineTotal}`;
    })
    .join("\n");

  const itemsSubtotal = filteredItems.reduce(
    (sum: number, it: any) => sum + Number(it?.price || 0) * Number(it?.quantity || 1),
    0,
  );
  const total = isSubset
    ? itemsSubtotal
    : Number(order?.grandTotal || 0) ||
      itemsSubtotal + Number(order?.deliveryFee || 0);
  const deliveryFee = Number(order?.deliveryFee || 0);

  const lines = [
    "Assalamualaikum, naya order aayo aahe.",
    customerName ? `Naalo: ${customerName}` : "",
    customerPhone ? `Number: ${customerPhone}` : "",
    customerAddress ? `Pato: ${customerAddress}` : "",
    mapsLocationUrl ? `Location: ${mapsLocationUrl}` : "",
    "",
    itemsText,
    "",
    `Kul paisa: Rs. ${total}${!isSubset && deliveryFee > 0 ? ` (delivery Rs. ${deliveryFee} samet)` : ""}`,
  ];
  return lines.filter((line, i) => line !== "" || lines[i - 1] !== "").join("\n").trim();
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
