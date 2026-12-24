export const ORDER_FOLLOWUP_STORAGE_KEY = "dadu_order_followups";
export const ORDER_FOLLOWUP_DELAY_MS = 2 * 60 * 1000;

export type OrderFollowupStatus = "pending" | "answered" | "reported";

export interface OrderFollowupItem {
  name: string;
  quantity: number;
  price: number;
  restaurantName?: string;
}

export interface OrderFollowupRestaurant {
  name: string;
  phone: string;
}

export interface OrderFollowup {
  orderId: string;
  placedAt: number;
  status: OrderFollowupStatus;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  total: number;
  items: OrderFollowupItem[];
  restaurants: OrderFollowupRestaurant[];
}

export function isOrderFollowupDue(placedAt: number, now: number): boolean {
  return now - placedAt >= ORDER_FOLLOWUP_DELAY_MS;
}

export function readOrderFollowups(): OrderFollowup[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(ORDER_FOLLOWUP_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (record): record is OrderFollowup =>
        record &&
        typeof record === "object" &&
        typeof record.orderId === "string" &&
        typeof record.placedAt === "number" &&
        ["pending", "answered", "reported"].includes(record.status),
    );
  } catch (error) {
    console.error("Could not read order follow-ups from local storage:", error);
    return [];
  }
}

export function writeOrderFollowups(records: OrderFollowup[]): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(ORDER_FOLLOWUP_STORAGE_KEY, JSON.stringify(records));
    return true;
  } catch (error) {
    console.error("Could not save order follow-ups to local storage:", error);
    return false;
  }
}

export function saveOrderFollowup(record: OrderFollowup): { records: OrderFollowup[]; saved: boolean } {
  const records = readOrderFollowups();
  if (!records.some((item) => item.orderId === record.orderId)) {
    records.push(record);
  }
  return { records, saved: writeOrderFollowups(records) };
}

export function setOrderFollowupStatus(
  orderId: string,
  status: Exclude<OrderFollowupStatus, "pending">,
): { records: OrderFollowup[]; saved: boolean } {
  const records = readOrderFollowups().map((record) =>
    record.orderId === orderId ? { ...record, status } : record,
  );
  return { records, saved: writeOrderFollowups(records) };
}
