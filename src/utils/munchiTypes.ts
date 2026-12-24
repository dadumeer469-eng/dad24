export interface LocalMenuItem {
  name: string;
  price: number;
  type: "food" | "grocery";
  image?: string;
  restaurant?: string;
  category?: string;
  options?: string;
}

export interface LocalOrderItem {
  name: string;
  qty: number;
}

export interface LocalOrder {
  id: string;
  items: LocalOrderItem[];
  total: number;
  status: string;
  placedAtMs: number;
  payment: string;
  speed: string;
}

export interface MunchiOrder {
  items: { name: string; qty: number; type: "food" | "grocery" }[];
  address: { area: string; street: string };
  payment: "COD";
  phone?: string;
}

export interface MunchiOrderResult {
  ok: boolean;
  orderId?: string;
  message?: string;
  needsSignIn?: boolean;
  note?: string;
}
