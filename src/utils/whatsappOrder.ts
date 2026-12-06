import { SystemSettings } from "../types";
import { formatOrderId } from "./catalogNormalizer";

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
 * Looks up the restaurant's WhatsApp number from deliverySettings.restaurantStatuses[restaurantName]
 * (checking whatsapp, whatsappNumber, then phone), falling back to deliverySettings.whatsappNumber.
 * Returns "" if neither is configured.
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
  if (normalizedRestPhone) {
    return normalizedRestPhone;
  }

  return formatWhatsAppPhone(deliverySettings?.whatsappNumber);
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
 * Builds the readable WhatsApp receipt/order text containing customer name, phone,
 * address, Google Maps location link, ordered items with variants/add-ons/notes,
 * delivery preferences, and total bill.
 */
export function buildWhatsAppText(
  order: any,
  restaurantName?: string,
  itemFilter?: (item: any) => boolean,
): string {
  const orderIdShort = formatOrderId(order?.id).replace(/^#/, "");
  const customerName = order?.userName || order?.name || "Valued Customer";
  const customerPhone = order?.userPhone || order?.phone || "";
  const customerAddress =
    order?.deliveryAddress || order?.userAddress || order?.address || "Dadu Address";
  const mapsLocationUrl = resolveGoogleMapsLocationUrl(order);
  const allItems: any[] = Array.isArray(order?.items) ? order.items : [];
  const createdAtFormatted = formatOrderDateTime(
    order?.createdAt || order?.date || order?.timestamp || order?.updatedAt,
  );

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

  const distinctRestaurants = Array.from(
    new Set(
      allItems
        .map((it: any) => (it?.restaurantName || DEFAULT_FOOD_RESTAURANT).trim())
        .filter(Boolean),
    ),
  );
  const isMultiRestaurantSubset = Boolean(
    (restaurantName || itemFilter) &&
      (distinctRestaurants.length > 1 || filteredItems.length < allItems.length),
  );

  const filteredSubtotal = filteredItems.reduce(
    (sum: number, it: any) => sum + Number(it?.price || 0) * Number(it?.quantity || 1),
    0,
  );

  const itemsListText = filteredItems
    .map((it: any) => {
      const qty = Number(it?.quantity || 1);
      const lineTotal = Number(it?.price || 0) * qty;
      const showRestTag = !restaurantName && distinctRestaurants.length > 1 && it?.restaurantName;
      const mainLine = `• *${qty}x ${it.name}* - Rs. ${lineTotal}${
        it.selectedSize ? ` (${it.selectedSize})` : ""
      }${it.selectedFlavor ? ` (${it.selectedFlavor})` : ""}${
        showRestTag ? ` [${it.restaurantName}]` : ""
      }`;
      const details: string[] = [];
      const addOnsSummary = formatAddOnsSummary(it?.selectedAddOns, qty);
      if (addOnsSummary) {
        details.push(`   + Add-ons: ${addOnsSummary}`);
      }
      const itemNote = (it?.specialInstructions || it?.notes || "").trim();
      if (itemNote) {
        details.push(`   📝 Note: ${itemNote}`);
      }
      return details.length > 0 ? `${mainLine}\n${details.join("\n")}` : mainLine;
    })
    .join("\n");

  const preferenceParts: string[] = [];
  if (order?.isScheduled && order?.scheduledTime) {
    preferenceParts.push(`⏰ *Scheduled Time:* ${order.scheduledTime}`);
  }
  if (order?.deliverySpeed === "priority") {
    preferenceParts.push("⚡ *Delivery Speed:* Priority");
  }
  const deliveryNotes: string[] = [];
  if (order?.leaveAtDoor) deliveryNotes.push("Leave at door");
  if (order?.messageUponArrival) deliveryNotes.push("Message on arrival");
  if (order?.cutlery) deliveryNotes.push("Include cutlery");
  if (deliveryNotes.length > 0) {
    preferenceParts.push(`📌 *Instructions:* ${deliveryNotes.join(", ")}`);
  }
  const preferencesBlock = preferenceParts.length > 0 ? `${preferenceParts.join("\n")}\n` : "";

  const vDisc = order?.voucher?.discountAmount || 0;
  const cDisc = order?.coinsUsed || 0;
  const riderTip = Number(order?.riderTip || 0);
  const headerLine = restaurantName
    ? `🧾 *${restaurantName}* 🍽️`
    : `🧾 *DADU FOOD & GROCERY RECEIPT* 🛍️`;

  const totalsBlock = isMultiRestaurantSubset
    ? `💵 *Items Subtotal:* Rs. ${filteredSubtotal}`
    : `💵 *Items Subtotal:* Rs. ${order?.totalPrice ?? filteredSubtotal}
🛵 *Delivery Fee:* Rs. ${order?.deliveryFee || 0}
${riderTip > 0 ? `🙏 *Rider Tip:* Rs. ${riderTip}\n` : ""}${
        vDisc > 0 ? `🎟️ *Voucher Discount:* -Rs. ${vDisc}\n` : ""
      }${
        cDisc > 0 ? `🪙 *Loyalty Coins Discount:* -Rs. ${cDisc}\n` : ""
      }💰 *GRAND TOTAL (Cash to Pay):* *Rs. ${order?.grandTotal || 0}*`;

  const paymentLabel =
    order?.paymentMethod === "COD" || order?.paymentMethod === "cod"
      ? "Cash On Delivery (COD)"
      : order?.paymentMethod || "COD";

  return `${headerLine}
━━━━━━━━━━━━━━━━━━━━━
🆔 *Order ID:* #${orderIdShort}
📅 *Date:* ${createdAtFormatted}
👤 *Customer:* ${customerName}
📞 *Phone:* ${customerPhone}
📍 *Address:* ${customerAddress}
${mapsLocationUrl ? `🗺️ *Location (Map):* ${mapsLocationUrl}\n` : ""}${
    order?.riderName ? `🛵 *Rider:* ${order.riderName}\n` : ""
  }${order?.riderPhone ? `📱 *Rider Contact:* ${order.riderPhone}\n` : ""}${preferencesBlock}
🛒 *ORDER ITEMS:*
-------------------------------------
${itemsListText}

-------------------------------------
${totalsBlock}
💳 *Payment:* ${paymentLabel}
━━━━━━━━━━━━━━━━━━━━━
JazakAllah for ordering with Dadu Food! 🙏
For help or inquiries, contact us on WhatsApp.`;
}

/**
 * Returns WhatsApp forwarding targets for every distinct food restaurant in an order
 * that has either a restaurant-specific phone/whatsapp or a platform fallback whatsappNumber.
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
