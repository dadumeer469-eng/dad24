import React from "react";
import { findRestaurantStatus, getShopOpenStatus } from "../utils/catalogNormalizer";
import {
  deliveryFeesForRestaurant,
  restaurantPriorityRank,
  restaurantHoursText,
} from "../config/siteConfig";
import type { DeliveryFeeOverride } from "../config/siteConfig";

// Directory landing pages (/restaurants and /hotels) for Dadu Food.
// REAL DATA ONLY — every restaurant, cuisine, description and dish keyword
// below was supplied by the owner. No invented restaurants, prices, ratings
// or hours. Delivery facts (25–35 min, Rs 70, COD,
// 4:00 PM – 12:00 AM, Station Road, Dadu) are the site's real facts.

export interface DirectoryRestaurant {
  name: string;
  slug: string;
  cuisines: string[];
  description: string;
  dishKeywords: string[];
  imageUrl?: string;
}

export const DIRECTORY_RESTAURANTS: DirectoryRestaurant[] = [
  {
    name: "The Zavii's Cafe",
    slug: "zavii-cafe",
    cuisines: ["Pizza", "Neon Burgers", "Chinese", "Steak", "Cocktails"],
    description:
      "Pizza, neon burgers, Chinese, steak, broast and cocktails — Gharebbad Muhala, Dawach St, Near Aiman's Spa & Salon, Dadu. Open 6 PM to 3 AM.",
    dishKeywords: ["Pizza", "Neon Burger", "Chinese", "Steak", "Cocktails", "Broast"],
    imageUrl: "/images/zavii-cafe-hero.webp",
  },
  {
    name: "D Pizza Food",
    slug: "d-pizza-food",
    cuisines: ["Pizza", "Broast", "BBQ", "Rolls"],
    description:
      "Pizza, lava pizza, broast, BBQ and rolls — Dadu's late-night fast food, open 4 PM to 12 AM.",
    dishKeywords: ["Lava Pizza", "Pizza", "Broast", "BBQ", "Zinger Burger"],
    imageUrl: "/images/d-pizza-food-hero.webp",
  },
  {
    name: "Puff & Stuff Cafe",
    slug: "puff-stuff-cafe",
    cuisines: ["Pizza", "BBQ", "Karahi", "Burgers"],
    description:
      "Pizza, BBQ tikka and kabab, chicken karahi and handi, biryani, burgers and rolls — open 3 PM to 1 AM.",
    dishKeywords: ["Pizza", "Chicken Karahi", "BBQ", "Biryani", "Zinger Burger"],
    imageUrl: "/images/puff-stuff-cafe-hero.webp", }, { name: "Foodpanda", slug: "foodpanda", cuisines: ["Pizza", "Burgers", "Broast", "Deals"], description: "Pizza, zinger burgers, broast, rolls and family deals in Dadu. Open 4 PM to 12 AM.", dishKeywords: ["Pizza", "Zinger Burger", "Broast", "Deals"], imageUrl: "/images/puff-stuff/puff_pizza_tikka.webp",
  },
];

/** Professional hero image for a listed restaurant, looked up by name (case-insensitive).
 *  Used by the restaurant cards in App.tsx so the Trending card and the restaurant-list
 *  card show the same picture. Returns undefined when the restaurant has no directory image. */
export function getDirectoryImageUrl(restaurantName: string): string | undefined {
  const key = restaurantName.trim().toLowerCase();
  return DIRECTORY_RESTAURANTS.find((r) => r.name.trim().toLowerCase() === key)?.imageUrl;
}

export interface DirectoryViewProps {
  kind: "restaurants" | "hotels";
  restaurants: DirectoryRestaurant[];
  /** Real dish counts computed in App.tsx from finalDishes, keyed by restaurant name. Omitted when unknown — never invented. */
  dishCounts?: Record<string, number>;
  /** Admin per-restaurant delivery-fee overrides (restaurantStatuses). */
  deliveryFeeOverrides?: Record<string, DeliveryFeeOverride>;
  onViewMenu: (restaurantName: string) => void;
  onGoHome: () => void;
  onGoToPartner: () => void;
}

const DirectoryView: React.FC<DirectoryViewProps> = ({
  kind,
  restaurants,
  dishCounts,
  deliveryFeeOverrides,
  onViewMenu,
  onGoHome,
  onGoToPartner,
}) => {
  const isHotels = kind === "hotels";
  const heading = isHotels ? "Hotels in Dadu" : "Restaurants in Dadu";
  const listLabel = isHotels ? "hotel" : "restaurant";

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-4 pt-3.5 space-y-4">
      {/* Intro — same card styling as the "About Dadu Food" / "We Deliver Across Dadu City" sections */}
      <section className="bg-white dark:bg-[#14141A] p-4 sm:p-5 rounded-2xl sm:rounded-3xl space-y-3 border border-[#E6E6EE] dark:border-[#272733] shadow-xs">
        <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight text-[#111118] dark:text-[#F5F5F8]">
          {heading}
        </h1>
        {isHotels ? (
          <p className="text-xs sm:text-sm text-[#5A5A6B] dark:text-[#A3A3B5] leading-relaxed">
            Looking for hotels in Dadu? No hotels are listed on Dadu Food yet —
            more Dadu hotels are joining soon. In the meantime, order food,
            groceries and medicines for home delivery across Dadu city in
            25–35 minutes with a delivery charge that depends on the restaurant: The Zavii's Cafe charges Rs 100 for orders below Rs 500 and Rs 50 for Rs 500 or more, D Pizza Food charges Rs 120 below Rs 500 and Rs 70 at Rs 500 or more, and Puff & Stuff Cafe charges Rs 200 below Rs 500 and Rs 150 at Rs 500 or more (no free delivery). Pay by Cash on
            Delivery or COD. Food is served from 4:00 PM to 12:00 AM
            every day in Dadu city.
          </p>
        ) : (
          <p className="text-xs sm:text-sm text-[#5A5A6B] dark:text-[#A3A3B5] leading-relaxed">
            The best restaurants in Dadu, in one place. Order food online from
            The Zavii&apos;s Cafe, D Pizza Food and Puff &amp; Stuff Cafe — pizza, lava pizza, broast,
            BBQ, chicken karahi, biryani, zinger burgers, Chinese, steak and cocktails delivered
            across Dadu city in 25–35 minutes. Delivery charge on every order depends on the restaurant: The Zavii's Cafe charges Rs 100 for orders below Rs 500 and Rs 50 for Rs 500 or more, D Pizza Food charges Rs 120 below Rs 500 and Rs 70 at Rs 500 or more, and Puff &amp; Stuff Cafe charges Rs 200 below Rs 500 and Rs 150 at Rs 500 or more — no free delivery. Dadu mein khana order karein — pay by Cash on
            Delivery or COD, and track your order live until it arrives.
            Food delivery Dadu families trust, every day in Dadu city —
            The Zavii&apos;s Cafe 6:00 PM to 3:00 AM, D Pizza Food 4:00 PM to
            12:00 AM, Puff &amp; Stuff Cafe 3:00 PM to 1:00 AM (Pakistan time).
          </p>
        )}
        {isHotels && (
          <p className="text-xs sm:text-sm text-[#5A5A6B] dark:text-[#A3A3B5] leading-relaxed">
            No hotels are listed on Dadu Food yet. More hotels in Dadu
            joining soon —{" "}
            <a
              href="/partner-with-us"
              onClick={(e) => {
                e.preventDefault();
                onGoToPartner();
              }}
              className="text-[#D70F64] dark:text-[#FF4D94] font-bold hover:underline"
            >
              list your hotel
            </a>{" "}
            on Dadu Food.
          </p>
        )}
      </section>

      {/* Restaurant / hotel cards */}
      <section aria-label={`${heading} list`}>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {[...restaurants]
            .sort((a, b) => {
              const aClosed = getShopOpenStatus(a.name).isOpen ? 0 : 1;
              const bClosed = getShopOpenStatus(b.name).isOpen ? 0 : 1;
              if (aClosed !== bClosed) return aClosed - bClosed;
              return restaurantPriorityRank(a.name) - restaurantPriorityRank(b.name);
            })
            .map((restaurant) => {
            const dishCount = dishCounts?.[restaurant.name];
            return (
              <article
                key={restaurant.slug}
                className="bg-white dark:bg-[#14141A] border border-[#E6E6EE] dark:border-[#272733] rounded-2xl sm:rounded-3xl overflow-hidden shadow-xs hover:shadow-md hover:border-[#D70F64]/40 transition-all flex flex-col"
              >
                <div className="p-4 sm:p-5 flex flex-col gap-3 flex-1">
                  <div>
                    <h2 className="font-extrabold text-base sm:text-lg tracking-tight text-[#111118] dark:text-[#F5F5F8] leading-tight">
                      {restaurant.name}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#5A5A6B] dark:text-[#A3A3B5] leading-relaxed mt-1">
                      {restaurant.description}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {restaurant.cuisines.map((cuisine) => (
                      <span
                        key={cuisine}
                        className="rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 px-2.5 py-1 text-[11px] sm:text-xs font-semibold text-zinc-700 dark:text-zinc-200"
                      >
                        {cuisine}
                      </span>
                    ))}
                  </div>
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#111118] dark:text-[#F5F5F8] mb-1.5">
                      Popular dishes
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {restaurant.dishKeywords.map((dish) => (
                        <span
                          key={dish}
                          className="rounded-full bg-[#D70F64]/10 dark:bg-[#D70F64]/15 border border-[#D70F64]/25 px-2.5 py-1 text-[11px] sm:text-xs font-bold text-[#D70F64] dark:text-[#FF4D94]"
                        >
                          {dish}
                        </span>
                      ))}
                    </div>
                  </div>
                  <p className="text-xs text-[#5A5A6B] dark:text-[#A3A3B5] leading-relaxed">
                    Delivery in 25–35 min · Delivery Rs{" "}
                    {deliveryFeesForRestaurant(
                      restaurant.name,
                      findRestaurantStatus(deliveryFeeOverrides, restaurant.name),
                    ).smallOrderFee}{" "}
                    (below Rs 500) / Rs{" "}
                    {deliveryFeesForRestaurant(
                      restaurant.name,
                      findRestaurantStatus(deliveryFeeOverrides, restaurant.name),
                    ).standardFee}{" "}
                    (Rs 500+) · Cash on
                    Delivery &amp; COD · {restaurantHoursText(restaurant.name)}
                    {typeof dishCount === "number" && dishCount > 0
                      ? ` · ${dishCount} dishes on the menu`
                      : ""}
                  </p>
                  <a
                    href={`/shop/${restaurant.slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onViewMenu(restaurant.name);
                    }}
                    className="mt-auto inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#D70F64] hover:bg-[#B80C54] text-white text-xs font-extrabold uppercase tracking-wider px-4 py-2.5 transition-colors cursor-pointer"
                  >
                    View menu
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* List your restaurant / hotel CTA */}
      <section className="bg-white dark:bg-[#14141A] p-4 sm:p-5 rounded-2xl sm:rounded-3xl space-y-2 border border-[#E6E6EE] dark:border-[#272733] shadow-xs">
        <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-[#111118] dark:text-[#F5F5F8]">
          {isHotels
            ? "List your hotel on Dadu Food"
            : "List your restaurant on Dadu Food"}
        </h2>
        <p className="text-xs sm:text-sm text-[#5A5A6B] dark:text-[#A3A3B5] leading-relaxed">
          {isHotels
            ? "Run a hotel in Dadu? Join Dadu Food and take online food orders from customers across Dadu city — zero upfront setup fee."
            : "Run a restaurant in Dadu? Join Dadu Food and take online food orders from customers across Dadu city — zero upfront setup fee."}{" "}
          <a
            href="/partner-with-us"
            onClick={(e) => {
              e.preventDefault();
              onGoToPartner();
            }}
            className="text-[#D70F64] dark:text-[#FF4D94] font-bold hover:underline"
          >
            Register your {listLabel}
          </a>
          .
        </p>
      </section>

      {/* Delivery info */}
      <section className="bg-white dark:bg-[#14141A] p-4 sm:p-5 rounded-2xl sm:rounded-3xl space-y-2 border border-[#E6E6EE] dark:border-[#272733] shadow-xs">
        <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-[#111118] dark:text-[#F5F5F8]">
          Delivery in Dadu
        </h2>
        <p className="text-xs sm:text-sm text-[#5A5A6B] dark:text-[#A3A3B5] leading-relaxed">
          Delivery takes 25–35 minutes across Dadu city. Delivery charge on
          every order, and it depends on the restaurant: The Zavii&apos;s Cafe
          charges Rs 100 if the order is below Rs 500 and Rs 50 if it is
          Rs 500 or more, D Pizza Food charges Rs 120 below Rs 500 and Rs 70
          at Rs 500 or more, and Puff &amp; Stuff Cafe charges Rs 200 below
          Rs 500 and Rs 150 at Rs 500 or more. There is no free delivery. Pay by Cash on Delivery or COD. Food hours:
          4:00 PM – 12:00 AM every day. Address: Station Road, Dadu, Sindh
          76200.
        </p>
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onGoHome();
          }}
          className="inline-block text-xs sm:text-sm font-extrabold text-[#D70F64] dark:text-[#FF4D94] hover:underline"
        >
          ← Back to Dadu Food home
        </a>
      </section>
    </div>
  );
};

export default DirectoryView;
