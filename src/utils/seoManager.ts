import type { Dish, SystemSettings } from "../types";

export type InfoPageSlug =
  | "about"
  | "terms"
  | "privacy-policy"
  | "refund-policy"
  | "contact"
  | "partner-with-us"
  | "become-a-rider";

export const DADU_FOOD_BUSINESS = {
  name: "Dadu Food",
  tagline: "Fast food, pizza, burgers, BBQ & grocery delivery in Dadu City, Sindh — delivered hot in 25–35 minutes.",
  phone: "",
  phoneDisplay: "",
  openingHoursDisplay: "Daily 4:00 PM – 12:00 AM",
  whatsapp: "",
  email: "support@dadufood.pk",
  address: "Station Road, Dadu, Sindh 76200, Pakistan",
  url: "https://www.dadufood.store",
};

export function slugifyShop(name: string): string {
  // The Zavii's Cafe ka slug owner ke mutabiq zavii-cafe hai
  // (aam rule se the-zavii-s-cafe banta tha).
  if (String(name || "").trim().toLowerCase() === "the zavii's cafe") {
    return "zavii-cafe";
  }
  return String(name || "")
    .toLowerCase()
    .trim()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export interface SyncSeoInput {
  pageType: "home" | "shop" | "grocery" | "pharmacy" | "restaurants" | "hotels" | "info";
  infoSlug?: InfoPageSlug;
  shopName?: string;
  shopDishes?: Dish[];
  deliverySettings?: SystemSettings;
  adminSeoOverride?: { siteTitle?: string; siteDescription?: string };
}

function setMetaContent(selector: string, content: string) {
  if (typeof document === "undefined") return;
  const el = document.querySelector<HTMLMetaElement>(selector);
  if (el) el.setAttribute("content", content);
}

export function syncPageSeo(input: SyncSeoInput): void {
  if (typeof document === "undefined") return;

  let title = input.adminSeoOverride?.siteTitle || "Food Delivery in Dadu | Dadu Food — 25–35 Min";
  let description =
    input.adminSeoOverride?.siteDescription ||
    "Food delivery in Dadu, Sindh — pizza, zinger burgers, BBQ, rolls & groceries delivered in 25–35 min. Cash on Delivery & Easypaisa.";

  if (input.pageType === "shop" && input.shopName) {
    title = `${input.shopName} Menu & Delivery in Dadu | Dadu Food`;
    description = `Order online from ${input.shopName} in Dadu City via Dadu Food. Fresh delivery in 25–35 minutes.`;
  } else if (input.pageType === "grocery") {
    title = "Grocery Delivery in Dadu | Dadu Food Mart";
    description = "Order atta, rice, cooking oil, tea, milk, snacks & household groceries online in Dadu City.";
  } else if (input.pageType === "pharmacy") {
    title = "Medicine & Pharmacy Delivery in Dadu | Dadu Food";
    description = "Essential OTC medicines delivered to your doorstep in Dadu City. Delivery charge Rs. 120 for orders below Rs. 300, Rs. 70 for Rs. 300 or more.";
  } else if (input.pageType === "restaurants") {
    title = "Restaurants in Dadu | Dadu Food";
    description = "Browse local restaurants in Dadu City delivering pizza, burgers, BBQ & rolls.";
  } else if (input.pageType === "hotels") {
    title = "Hotels & Desi Food in Dadu | Dadu Food";
    description = "Order desi BBQ and fast food from popular hotels in Dadu City.";
  } else if (input.pageType === "info" && input.infoSlug) {
    const labelMap: Record<InfoPageSlug, string> = {
      about: "About Dadu Food",
      terms: "Terms & Conditions | Dadu Food",
      "privacy-policy": "Privacy Policy | Dadu Food",
      "refund-policy": "Refund & Cancellation Policy | Dadu Food",
      contact: "Contact Dadu Food",
      "partner-with-us": "Partner With Dadu Food",
      "become-a-rider": "Become a Rider | Dadu Food",
    };
    title = labelMap[input.infoSlug] || title;
  }

  document.title = title;
  setMetaContent('meta[name="description"]', description);
  setMetaContent('meta[property="og:title"]', title);
  setMetaContent('meta[property="og:description"]', description);
  setMetaContent('meta[name="twitter:title"]', title);
  setMetaContent('meta[name="twitter:description"]', description);
}
