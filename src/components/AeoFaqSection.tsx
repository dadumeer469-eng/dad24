import React from "react";
import { ChevronRight } from "lucide-react";

/**
 * AEO sawal-jawab (user, 23 Dec 2026) — Dadu city ke asal sawal,
 * asal menu prices ke saath (src/data/localDishes.ts se verify):
 *  Pizza small: D Pizza Food Rs. 350, Puff & Stuff Cafe Rs. 450,
 *    The Zavii's Cafe Rs. 450.
 *  Zinger Burger: D Pizza Food Rs. 250, Puff & Stuff Cafe Rs. 350,
 *    The Zavii's Cafe Rs. 400.
 *  Crunch Burger: The Zavii's Cafe Rs. 400.
 * Har sawal me "Dadu Food" aur "delivery" lazmi hai (SEO/AEO rule).
 * Yehi sawal-jawab FAQPage JSON-LD me bhi jate hain, aur
 * scripts/prerender-routes.mjs ke FAQS me bhi yehi copy hai —
 * ek jagah badlo to dusri jagah bhi badlo.
 */
export const AEO_FAQS: { question: string; answer: string }[] = [
  {
    question: "Dadu me pizza kahan milega — Dadu Food pizza delivery?",
    answer:
      "Dadu Food delivery par Dadu city me pizza teen restaurant se milta hai: D Pizza Food par Small Pizza Rs. 350, Puff & Stuff Cafe par Tikka/Fajita/Malai Boti Pizza Small Rs. 450, aur The Zavii's Cafe par Chicken Tikka Pizza Small Rs. 450 se shuru hai. Dadu Food pizza delivery se garam pizza seedha aap ke ghar pahunchega, Cash on Delivery ya Easypaisa par.",
  },
  {
    question: "Zinger burger price in Dadu — Dadu Food zinger delivery?",
    answer:
      "Dadu Food delivery par zinger burger price in Dadu ye hai: D Pizza Food Zinger Burger Rs. 250, Puff & Stuff Cafe Zinger Burger Rs. 350, aur The Zavii's Cafe Zinger Burger Rs. 400. Dadu Food zinger delivery me crispy zinger garam aur fresh ghar par milega.",
  },
  {
    question: "Crunch burger price in Dadu — Dadu Food crunch burger delivery?",
    answer:
      "Dadu Food delivery par Crunch Burger The Zavii's Cafe ka hai aur is ki price Rs. 400 hai. Dadu Food crunch burger delivery se golden crispy chicken, house sauce aur fresh lettuce wala burger seedha ghar par order karein.",
  },
  {
    question: "Food delivery Dadu me kaise order karein — Dadu Food delivery order?",
    answer:
      "Dadu Food delivery se food delivery Dadu me order karna asaan hai: dadufood.store kholein, restaurant chunein, khana cart me add karein, naam, number aur pata likhein — order seedha restaurant ke WhatsApp par jata hai. Payment Cash on Delivery ya Easypaisa se karein. Dadu Food delivery aam tor par 25–35 minute me khana ghar pahuncha deti hai.",
  },
  {
    question: "Dadu Food delivery charge kitna hai?",
    answer:
      "Dadu Food delivery charge har restaurant ka apna hai aur har order par lagta hai, free delivery nahi hai. The Zavii's Cafe par Rs. 500 se kam order par delivery Rs. 100, Rs. 500 ya zyada par Rs. 50. D Pizza Food par Rs. 500 se kam order par delivery Rs. 120, Rs. 500 ya zyada par Rs. 70. Puff & Stuff Cafe par Rs. 500 se kam order par delivery Rs. 200, Rs. 500 ya zyada par Rs. 150. Dadu Food delivery charge checkout par total ke saath saaf dikhta hai.",
  },
  {
    question: "Dadu Food delivery minimum order kitna hai?",
    answer:
      "Dadu Food delivery par minimum order Rs. 400 hai — ye rule teeno restaurant (The Zavii's Cafe, Puff & Stuff Cafe aur D Pizza Food) par lagta hai. Rs. 400 se kam ka khana cart me ho to kuch aur add karna hoga, phir Dadu Food delivery order ho jayega.",
  },
  {
    question: "Dadu Food food delivery timings kya hain?",
    answer:
      "Dadu Food food delivery ke timings Pakistan time ke hisaab se hain: Puff & Stuff Cafe 3:00 PM – 1:00 AM, D Pizza Food 4:00 PM – 12:00 AM, aur The Zavii's Cafe 6:00 PM – 3:00 AM. Restaurant khula ho to Dadu Food delivery par us ka poora menu order kar sakte hain.",
  },
  {
    question: "Dadu Food grocery delivery in Dadu — grocery delivery kab milegi?",
    answer:
      "Dadu Food grocery delivery ka section dadufood.store par hai jahan atta, rice, cooking oil, tea, milk aur roz-marra ki grocery items dikhte hain. Dadu Food grocery delivery ordering abhi locked hai aur jald khulegi; tab tak Dadu Food food delivery se restaurant ka khana order karein.",
  },
  {
    question: "Dadu Food medicine delivery in Dadu — medicine delivery kaise hogi?",
    answer:
      "Dadu Food medicine delivery ka Medicine & Pharmacy section dadufood.store par hai jahan zaroori dawaaiyan dikhti hain. Dadu Food medicine delivery ordering abhi locked hai aur jald khulegi; dawaai hamesha doctor ya pharmacist ki hidayat ke mutabiq istemal karein. Tab tak Dadu Food food delivery se khana order karein.",
  },
];

const FAQ_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: AEO_FAQS.map((f) => ({
    "@type": "Question",
    name: f.question,
    acceptedAnswer: { "@type": "Answer", text: f.answer },
  })),
};

/**
 * Click par khulne wala AEO FAQ — har sawal band rehta hai, tap karne
 * par jawab khulta hai, taake home lamba na lage.
 */
export default function AeoFaqSection() {
  return (
    <section
      className="max-w-7xl mx-auto px-3.5 sm:px-4 mt-6"
      aria-label="Dadu Food delivery — aam sawal jawab"
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSON_LD) }}
      />
      <div className="bg-white dark:bg-[#14141A] p-4 sm:p-5 rounded-2xl sm:rounded-3xl border border-[#e8e2d6] dark:border-[#272733] shadow-xs">
        <h2 className="text-sm sm:text-base font-semibold tracking-tight text-[#111118] dark:text-[#F5F5F8]">
          Dadu Food Delivery — Aam Sawal Jawab
        </h2>
        <p className="text-[11px] sm:text-xs font-medium text-[#6E6E80] dark:text-[#A1A1B2] mt-1 mb-3">
          Pizza, zinger, crunch burger, delivery charge aur minimum order — sawal par tap karein, jawab khul jayega.
        </p>
        <div className="divide-y divide-[#e8e2d6] dark:divide-[#272733]">
          {AEO_FAQS.map((faq) => (
            <details key={faq.question} className="group">
              <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 py-3 text-left [&::-webkit-details-marker]:hidden">
                <span className="text-xs sm:text-sm font-bold text-[#111118] dark:text-[#F5F5F8] leading-snug">
                  {faq.question}
                </span>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-[#D70F64] transition-transform duration-200 group-open:rotate-90 dark:text-[#FF4D94]"
                  aria-hidden="true"
                />
              </summary>
              <p className="pb-3 pr-6 text-xs sm:text-sm leading-relaxed text-[#5A5A6B] dark:text-[#A3A3B5]">
                {faq.answer}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
