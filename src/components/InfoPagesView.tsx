import React, { useState } from "react";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import {
  ArrowLeft,
  Phone,
  MapPin,
  Clock,
  ShieldCheck,
  Store,
  Bike,
  Send,
  CheckCircle2,
  FileText,
  RefreshCcw,
} from "lucide-react";
import { db } from "../firebase";
import { useBackStackLayer } from "../hooks/useBackStack";
import { InfoPageSlug, DADU_FOOD_BUSINESS } from "../utils/seoManager";

interface InfoPagesViewProps {
  page: InfoPageSlug;
  onBack: () => void;
  onNavigate: (slug: InfoPageSlug) => void;
}

const NAV_LINKS: Array<{ slug: InfoPageSlug; label: string }> = [
  { slug: "about", label: "About Us" },
  { slug: "contact", label: "Contact" },
  { slug: "partner-with-us", label: "Partner" },
  { slug: "become-a-rider", label: "Become a Rider" },
  { slug: "terms", label: "Terms" },
  { slug: "privacy-policy", label: "Privacy" },
  { slug: "refund-policy", label: "Refunds" },
];

export const InfoPagesView: React.FC<InfoPagesViewProps> = ({
  page,
  onBack,
  onNavigate,
}) => {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  useBackStackLayer(submitted, "info-contact-submitted", () => setSubmitted(false));
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmitInquiry = async (e: React.FormEvent, topic: string) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !message.trim()) {
      setFormError("Please fill out your name, phone number, and details.");
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      await addDoc(collection(db, "contact_messages"), {
        name: name.trim(),
        phone: phone.trim(),
        message: message.trim(),
        topic,
        createdAt: serverTimestamp(),
      });
      setSubmitted(true);
      setName("");
      setPhone("");
      setMessage("");
    } catch {
      setFormError("Could not send your message right now. Please call us directly.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F4EE] dark:bg-[#0B0B0F] pb-20 transition-colors">
      <div className="sticky top-0 z-30 bg-[#FDFBF7]/95 dark:bg-[#14141A]/95 backdrop-blur-md border-b border-[#E8E2D6] dark:border-[#272733] px-4 py-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-black text-[#1F1B16] dark:text-[#F5F5F8] hover:text-[#D70F64] dark:hover:text-[#FF4D94]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dadu Food
        </button>
        <span className="text-xs font-black text-[#D70F64] dark:text-[#FF4D94] uppercase tracking-wider">
          {DADU_FOOD_BUSINESS.name}
        </span>
      </div>

      <div className="max-w-3xl mx-auto px-4 pt-5 space-y-6">
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {NAV_LINKS.map((item) => (
            <button
              key={item.slug}
              type="button"
              onClick={() => {
                setSubmitted(false);
                setFormError(null);
                onNavigate(item.slug);
              }}
              className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-black transition-all ${
                page === item.slug
                  ? "bg-[#D70F64] text-white shadow-sm"
                  : "bg-white dark:bg-[#14141A] text-[#5E554A] dark:text-[#A1A1B2] border border-[#E8E2D6] dark:border-[#272733] hover:border-[#D70F64]/40"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="bg-white dark:bg-[#14141A] rounded-3xl border border-[#E8E2D6] dark:border-[#272733] shadow-sm p-6 sm:p-8 space-y-5">
          {page === "about" && (
            <>
              <h1 className="text-2xl sm:text-3xl font-black text-[#1F1B16] dark:text-[#F5F5F8]">
                About {DADU_FOOD_BUSINESS.name}
              </h1>
              <p className="text-sm text-[#5E554A] dark:text-[#A1A1B2] leading-relaxed">
                Dadu Food is Dadu City&apos;s dedicated local food, grocery, and daily essentials
                delivery platform. We partner with Dadu&apos;s favorite restaurants, bakeries,
                fast-food spots, and local marts to bring fresh orders right to your doorstep.
              </p>
              <div className="grid sm:grid-cols-3 gap-3 pt-2">
                <div className="p-4 rounded-2xl bg-pink-50/70 dark:bg-[#D70F64]/10 border border-pink-100 dark:border-[#D70F64]/25">
                  <Clock className="w-5 h-5 text-[#D70F64] dark:text-[#FF4D94] mb-2" />
                  <p className="text-sm font-black text-[#1F1B16] dark:text-[#F5F5F8]">Fast Delivery</p>
                  <p className="text-xs text-[#5E554A] dark:text-[#A1A1B2] mt-1">
                    Average 25–35 min doorstep delivery across Dadu City.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-800/40">
                  <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mb-2" />
                  <p className="text-sm font-black text-[#1F1B16] dark:text-[#F5F5F8]">Trusted Local Riders</p>
                  <p className="text-xs text-[#5E554A] dark:text-[#A1A1B2] mt-1">
                    Live GPS tracking, in-app rider calling, and Cash on Delivery or Easypaisa payment.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-800/40">
                  <MapPin className="w-5 h-5 text-amber-600 dark:text-amber-400 mb-2" />
                  <p className="text-sm font-black text-[#1F1B16] dark:text-[#F5F5F8]">Built for Dadu</p>
                  <p className="text-xs text-[#5E554A] dark:text-[#A1A1B2] mt-1">
                    Serving {DADU_FOOD_BUSINESS.address} and surrounding city areas.
                  </p>
                </div>
              </div>
            </>
          )}

          {page === "terms" && (
            <>
              <div className="flex items-center gap-2 text-[#D70F64] dark:text-[#FF4D94]">
                <FileText className="w-5 h-5" />
                <span className="text-xs font-black uppercase">Legal</span>
              </div>
              <h1 className="text-2xl font-black text-[#1F1B16] dark:text-[#F5F5F8]">Terms &amp; Conditions</h1>
              <div className="space-y-3 text-sm text-[#5E554A] dark:text-[#A1A1B2] leading-relaxed">
                <p>
                  By placing an order on Dadu Food, you agree to provide an accurate delivery
                  address and reachable phone number within Dadu City limits.
                </p>
                <p>
                  Menu prices are set in collaboration with local partner restaurants and shops.
                  Delivery charge (depends on the restaurant — The Zavii's Cafe: Rs 100 for orders below Rs 500, Rs 50 for orders of Rs 500 or more; D Pizza Food: Rs 120 below Rs 500, Rs 70 at Rs 500 or more; Puff &amp; Stuff Cafe: Rs 200 below Rs 500, Rs 150 at Rs 500 or more; no free delivery) and any active voucher discounts are shown clearly before
                  order confirmation.
                </p>
                <p>
                  Repeated fake orders or refusal to receive confirmed Cash on Delivery orders may
                  result in account restrictions to protect our local riders and partner kitchens.
                </p>
              </div>
            </>
          )}

          {page === "privacy-policy" && (
            <>
              <div className="flex items-center gap-2 text-[#D70F64] dark:text-[#FF4D94]">
                <ShieldCheck className="w-5 h-5" />
                <span className="text-xs font-black uppercase">Privacy</span>
              </div>
              <h1 className="text-2xl font-black text-[#1F1B16] dark:text-[#F5F5F8]">Privacy Policy</h1>
              <div className="space-y-3 text-sm text-[#5E554A] dark:text-[#A1A1B2] leading-relaxed">
                <p>
                  We collect only the information needed to fulfill your orders: your name, phone
                  number or Google account email, saved delivery address, and optional GPS pin.
                </p>
                <p>
                  Your delivery location is shared strictly with the assigned rider during an active
                  delivery and is never sold to third-party advertisers.
                </p>
                <p>
                  You can request account or data deletion at any time by contacting Dadu Food
                  support via our Contact page or email support@dadufood.pk.
                </p>
              </div>
            </>
          )}

          {page === "refund-policy" && (
            <>
              <div className="flex items-center gap-2 text-[#D70F64] dark:text-[#FF4D94]">
                <RefreshCcw className="w-5 h-5" />
                <span className="text-xs font-black uppercase">Policy</span>
              </div>
              <h1 className="text-2xl font-black text-[#1F1B16] dark:text-[#F5F5F8]">Refund &amp; Cancellation Policy</h1>
              <div className="space-y-3 text-sm text-[#5E554A] dark:text-[#A1A1B2] leading-relaxed">
                <p>
                  Orders can be cancelled before the restaurant begins food preparation. Once
                  preparation starts, cancellation may not be possible.
                </p>
                <p>
                  If an item is missing, spilled, or incorrect, report it immediately via our
                  Contact page within 30 minutes of delivery for
                  a quick replacement or Easypaisa / wallet refund.
                </p>
              </div>
            </>
          )}

          {(page === "contact" || page === "partner-with-us" || page === "become-a-rider") && (
            <>
              <div className="flex items-center gap-2 text-[#D70F64] dark:text-[#FF4D94]">
                {page === "partner-with-us" ? (
                  <Store className="w-5 h-5" />
                ) : page === "become-a-rider" ? (
                  <Bike className="w-5 h-5" />
                ) : (
                  <Phone className="w-5 h-5" />
                )}
                <span className="text-xs font-black uppercase">
                  {page === "partner-with-us"
                    ? "Restaurant & Shop Partnership"
                    : page === "become-a-rider"
                    ? "Delivery Fleet"
                    : "Customer Support"}
                </span>
              </div>
              <h1 className="text-2xl font-black text-[#1F1B16] dark:text-[#F5F5F8]">
                {page === "partner-with-us"
                  ? "Partner Your Restaurant with Dadu Food"
                  : page === "become-a-rider"
                  ? "Become a Dadu Food Rider"
                  : "Contact Dadu Food"}
              </h1>
              <p className="text-sm text-[#5E554A] dark:text-[#A1A1B2]">
                {page === "partner-with-us"
                  ? "Grow your daily orders across Dadu City. Share your restaurant or store details below and our onboarding team will call you."
                  : page === "become-a-rider"
                  ? "Own a motorbike and know Dadu City streets well? Apply below to earn daily delivery payouts with flexible shifts."
                  : "Need help with an order? Send a message below and our team will get back to you."}
              </p>

              <div className="flex flex-wrap gap-3 text-xs font-bold text-[#1F1B16] dark:text-[#F5F5F8] bg-[#F7F4EE] dark:bg-[#1D1D26] p-3.5 rounded-2xl border border-[#E8E2D6] dark:border-[#272733]">
                <span className="flex items-center gap-1.5">
                  <Phone className="w-4 h-4 text-[#D70F64] dark:text-[#FF4D94]" />
                  {DADU_FOOD_BUSINESS.email}
                </span>
                <span className="flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#D70F64] dark:text-[#FF4D94]" />
                  {DADU_FOOD_BUSINESS.address}
                </span>
              </div>

              {submitted ? (
                <div className="p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200 flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <p className="text-sm font-black">Message Sent Successfully!</p>
                    <p className="text-xs font-medium">
                      Our Dadu Food team will get back to you shortly.
                    </p>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={(e) => handleSubmitInquiry(e, page)}
                  className="space-y-3 pt-1"
                >
                  <div className="grid sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your Full Name"
                      className="w-full px-3.5 py-3 rounded-xl border border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26] text-sm font-semibold text-[#1F1B16] dark:text-[#F5F5F8] placeholder:text-[#5E554A]/60 dark:placeholder:text-[#A1A1B2]/60 focus:outline-none focus:border-[#D70F64] focus:bg-white dark:focus:bg-[#1D1D26]"
                    />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Mobile / WhatsApp (03XX-XXXXXXX)"
                      className="w-full px-3.5 py-3 rounded-xl border border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26] text-sm font-semibold text-[#1F1B16] dark:text-[#F5F5F8] placeholder:text-[#5E554A]/60 dark:placeholder:text-[#A1A1B2]/60 focus:outline-none focus:border-[#D70F64] focus:bg-white dark:focus:bg-[#1D1D26]"
                    />
                  </div>
                  <textarea
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={
                      page === "partner-with-us"
                        ? "Tell us your restaurant/shop name, location in Dadu, and cuisine type..."
                        : page === "become-a-rider"
                        ? "Share your age, bike availability, and preferred shift timings..."
                        : "How can we help you today?"
                    }
                    className="w-full px-3.5 py-3 rounded-xl border border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26] text-sm font-semibold text-[#1F1B16] dark:text-[#F5F5F8] placeholder:text-[#5E554A]/60 dark:placeholder:text-[#A1A1B2]/60 focus:outline-none focus:border-[#D70F64] focus:bg-white dark:focus:bg-[#1D1D26]"
                  />
                  {formError && (
                    <p className="text-xs font-bold text-red-600 dark:text-red-400">{formError}</p>
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#D70F64] hover:bg-[#B80C54] text-white font-black text-sm flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.98]"
                  >
                    <Send className="w-4 h-4" />
                    {submitting ? "Sending..." : "Submit Request"}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default InfoPagesView;
