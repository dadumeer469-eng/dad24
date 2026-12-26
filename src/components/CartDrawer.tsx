import React, { useState, useEffect, useRef } from "react";
import MapLocationPickerModal from "./MapLocationPickerModal";
import { AnimatePresence, motion, useDragControls } from "motion/react";
import { springSmooth, usePrefersReducedMotion } from "../utils/motion";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { useBackStackLayer } from "../hooks/useBackStack";
import { UserProfile, OrderItem, Dish, getUserCoins, Voucher, calculateVoucherDiscount, isVoucherExpired, canUserUseVoucher } from "../types";
import { X, ShoppingBag, MapPin, Phone, User, AlertTriangle, ShieldCheck, Heart, Edit2, Compass, Coins, Ticket, CheckCircle, Tag, ChevronDown, Gift, Check, Loader2, Info } from "lucide-react";
import { CHECKOUT_DRINKS } from "../data";
import { filterSameRestaurantDishes } from "../utils/cartUpsell";
import { LazyImage } from "./LazyImage";
import UserVouchersModal from "./UserVouchersModal";
import { doc, setDoc } from "firebase/firestore";
import { db, handleFirestoreError } from "../firebase";
import { getSavedAddresses, saveRecentAddress, SavedAddressEntry } from "../utils/savedAddresses";
import { RollingPrice } from "./CartMotionEffects";
import { DEFAULT_FOOD_RESTAURANT, WhatsappTabHandle } from "../utils/whatsappOrder";
import { deliveryFeeForSubtotal, deliveryFeesForRestaurant, deliveryFeeRuleTextForRestaurant, SMALL_ORDER_THRESHOLD_RS, MIN_ORDER_RS, MIN_ORDER_TEXT } from "../config/siteConfig";
import { trackInitiateCheckout } from "../utils/metaPixel";
import { isInAppBrowser } from "../utils/orderLocation";
import { useBodyScrollLock } from "../utils/useBodyScrollLock";
import { preloadVoices, playVoice } from "../utils/voiceGuide";

/**
 * Cart ki delivery wali line, progress bar ke saath.
 * Har restaurant ka apna charge (siteConfig): Zavii Rs. 500 se
 * kam Rs. 100, Rs. 500+ Rs. 50; D Pizza Rs. 500 se kam Rs. 120,
 * Rs. 500+ Rs. 70; Puff & Stuff Rs. 500 se kam Rs. 200, Rs. 500+
 * Rs. 150. Khali cart par kuch nahi.
 * Bar transform (scaleX) se bharta hai, layout nahi hilta — kamzor phone
 * par bhi naram chalta hai.
 */
function DeliveryFeeProgress({ subtotal, smallOrderFee, standardFee }: { subtotal: number; smallOrderFee: number; standardFee: number }) {
  if (!subtotal || subtotal <= 0) return null;
  const reached = subtotal >= SMALL_ORDER_THRESHOLD_RS;
  const remaining = Math.max(0, SMALL_ORDER_THRESHOLD_RS - subtotal);
  const pct = Math.min(100, Math.round((subtotal / SMALL_ORDER_THRESHOLD_RS) * 100));
  return (
    <div
      className={`rounded-2xl border p-3.5 ${
        reached
          ? "bg-emerald-50/95 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50"
          : "bg-[#F7F4EE] dark:bg-[#1D1D26] border-[#E8E2D6] dark:border-[#272733]"
      }`}
      role="status"
      aria-label={
        reached
          ? `Delivery sirf Rs. ${standardFee} lag rahi hai`
          : `Aur Rs. ${remaining} add karein, delivery Rs. ${smallOrderFee} se Rs. ${standardFee} ho jayegi`
      }
    >
      <div className="flex items-start gap-2.5">
        <span
          className={`mt-0.5 flex w-8 h-8 shrink-0 items-center justify-center rounded-full ${
            reached
              ? "bg-emerald-600 text-white"
              : "bg-[#D70F64] text-white"
          }`}
        >
          {reached ? (
            <Check className="w-4 h-4" strokeWidth={3} aria-hidden="true" />
          ) : (
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p
            className={`text-[13px] font-black leading-snug ${
              reached
                ? "text-emerald-800 dark:text-emerald-200"
                : "text-zinc-900 dark:text-zinc-100"
            }`}
          >
            {reached ? (
              <>Delivery sirf Rs. {standardFee} lag rahi hai</>
            ) : (
              <>
                Aur Rs. {remaining} add karein, delivery Rs.{" "}
                {smallOrderFee} se Rs. {standardFee} ho
                jayegi
              </>
            )}
          </p>
          <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
            Rs. {SMALL_ORDER_THRESHOLD_RS}+ par delivery sirf Rs. {standardFee}
            {reached
              ? ` · Rs. ${SMALL_ORDER_THRESHOLD_RS} poora ho gaya`
              : ` · Abhi khana Rs. ${subtotal} ka hai`}
          </p>
          <div
            className="mt-2.5 h-2 rounded-full bg-black/[0.07] dark:bg-white/10 overflow-hidden"
            aria-hidden="true"
          >
            <div
              className={`h-full w-full origin-left rounded-full transition-transform duration-500 ease-out ${
                reached
                  ? "bg-emerald-500"
                  : "bg-gradient-to-r from-[#E21B70] to-[#D70F64]"
              }`}
              style={{ transform: `scaleX(${pct / 100})` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[10px] font-black tabular-nums text-zinc-400 dark:text-zinc-500">
            <span>Rs. {subtotal}</span>
            <span>Rs. {SMALL_ORDER_THRESHOLD_RS}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// Guest checkout (CEO improvement): bina login order — naam/number/address
// phone me save rehta hai taake agli dafa bhara mile, account/PIN majboori nahi.
const GUEST_CHECKOUT_KEY = "dadu_guest_checkout";
function loadGuestCheckout(): { name: string; phone: string; address: string } {
  try {
    const raw = localStorage.getItem(GUEST_CHECKOUT_KEY);
    if (!raw) return { name: "", phone: "", address: "" };
    const parsed = JSON.parse(raw);
    return {
      name: typeof parsed?.name === "string" ? parsed.name : "",
      phone: typeof parsed?.phone === "string" ? parsed.phone : "",
      address: typeof parsed?.address === "string" ? parsed.address : "",
    };
  } catch {
    return { name: "", phone: "", address: "" };
  }
}
function saveGuestCheckout(info: { name: string; phone: string; address: string }) {
  try {
    localStorage.setItem(GUEST_CHECKOUT_KEY, JSON.stringify(info));
  } catch {
    // ignore storage failures
  }
}

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cartItems: OrderItem[];
  onUpdateQuantity: (dishId: string, quantity: number) => void;
  onRemoveItem: (dishId: string) => void;
  currentUser: UserProfile | null;
  onOpenAuth: () => void;
  deliveryFee: number; // Stored inside Firestore settings!
  isRiderRangeExceeded?: boolean; // Customer beyond the admin-set rider range — delivery fee doubles (matches App's saved order total)
  isFirstOrderFreeDelivery?: boolean; // New user's first order ships FREE (food/grocery/medicine)
  onPlaceOrder: (details: {
    name: string;
    phone: string;
    location: { area: string; street: string; lat?: number; lng?: number; googleMapsLink?: string };
    paymentMethod: "Cash on Delivery" | "Pay on Appointment";
    paymentReceiptUrl?: string;
    orderType: "food" | "service";
    userCoords?: { latitude: number; longitude: number };
    coinsUsed?: number;
    riderTip?: number;
    isScheduled?: boolean;
    scheduledTime?: string;
    deliverySpeed?: "standard" | "priority";
    leaveAtDoor?: boolean;
    messageUponArrival?: boolean;
    cutlery?: boolean;
    voucher?: { code: string; discountAmount: number };
    whatsappTabs?: WhatsappTabHandle[];
  }) => Promise<void>;
  onAddDrink: (drink: any) => void;
  popularDishes?: Dish[];
  drinkDishes?: Dish[];
  onAddPopularDish?: (dish: Dish) => void;
  userCoords?: { latitude: number; longitude: number } | null;
  systemSettings?: any;
  allVouchers?: Voucher[];
  onRequireLocation?: () => void;
  onOrderLocationCheck?: () => void;
}

export default function CartDrawer({
  isOpen,
  onClose,
  cartItems,
  onUpdateQuantity,
  onRemoveItem,
  currentUser,
  onOpenAuth,
  deliveryFee,
  isRiderRangeExceeded,
  isFirstOrderFreeDelivery,
  onPlaceOrder,
  onAddDrink,
  popularDishes = [],
  drinkDishes = [],
  onAddPopularDish,
  userCoords,
  systemSettings,
  allVouchers = [],
  onRequireLocation,
  onOrderLocationCheck,
}: CartDrawerProps) {
  useBodyScrollLock(isOpen);
  // WhatsApp se wapas aao to screen lock na rahe: submitting khul jaye.
  useEffect(() => {
    const unlock = () => { setSubmitting(false); document.body.style.overflow = isOpen ? "hidden" : ""; };
    window.addEventListener("pageshow", unlock);
    document.addEventListener("visibilitychange", unlock);
    return () => { window.removeEventListener("pageshow", unlock); document.removeEventListener("visibilitychange", unlock); };
  }, [isOpen]);
  const [submitting, setSubmitting] = useState(false);
  const [useCoins, setUseCoins] = useState(false);
  const [appliedVoucher, setAppliedVoucher] = useState<Voucher | null>(null);
  const [voucherInputCode, setVoucherInputCode] = useState("");
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [isVouchersModalOpen, setIsVouchersModalOpen] = useState(false);
  const [isBenefitsOpen, setIsBenefitsOpen] = useState(false);

  // Customer Name, Phone, Payment, Schedule, Tip & Address states
  const [nameInput, setNameInput] = useState(() => currentUser?.name || loadGuestCheckout().name);
  const [phoneInput, setPhoneInput] = useState(() => currentUser?.phone || loadGuestCheckout().phone);
      const [paymentReceiptUrl, setPaymentReceiptUrl] = useState<string | null>(null);
  const [riderTip, setRiderTip] = useState<number>(0);
  const [isScheduled, setIsScheduled] = useState<boolean>(false);
  const [scheduledTime, setScheduledTime] = useState<string>("Today, +1 Hour");
  // Foodpanda-style delivery speed + delivery preferences
  const [deliverySpeed, setDeliverySpeed] = useState<"standard" | "priority">("standard");
  const [leaveAtDoor, setLeaveAtDoor] = useState<boolean>(false);
  const [messageUponArrival, setMessageUponArrival] = useState<boolean>(false);
  const [cutlery, setCutlery] = useState<boolean>(false);
  const [locationTimedOut, setLocationTimedOut] = useState<boolean>(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  // 3-step wizard: 1 Basket, 2 Delivery, 3 Payment (Foodpanda-style — one
  // step at a time, so the user never scrolls through every checkout section).
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  useBackStackLayer(isVouchersModalOpen, "food-cart-vouchers", () => setIsVouchersModalOpen(false));
  useBackStackLayer(isBenefitsOpen, "food-cart-benefits", () => setIsBenefitsOpen(false));
  useBackStackLayer(wizardStep > 1, "food-checkout-step", () => {
    setWizardStep((step) => (step === 3 ? 2 : 1));
    return wizardStep === 3;
  });
  // One-restaurant rule: cart ke upsell sections me sirf cart wale
  // restaurant ke item. Parent jo bhi bhej de, yahan dobara filter
  // hota hai taake dusre restaurant ka item screen par aa hi na sake.
  const cartRestaurantName = cartItems[0]?.restaurantName;
  const sameRestaurantPopularDishes = filterSameRestaurantDishes(
    popularDishes,
    cartRestaurantName,
  );
  const sameRestaurantDrinkDishes = filterSameRestaurantDishes(
    drinkDishes,
    cartRestaurantName,
  );
  // Drink pehle restaurant ki apni; agar us ki apni drink hai hi nahi
  // tabhi generic checkout drink, woh bhi cart wale restaurant ke naam
  // par jor kar — order usi restaurant ke saath jayega, rider ko dusri
  // jagah nahi jana parega. Cart ka restaurant maloom na ho to kuch nahi.
  const completeMealDrinks: Dish[] = !cartRestaurantName
    ? []
    : true /* sirf usi restaurant ke items, generic drinks nahi */
      ? sameRestaurantDrinkDishes
      : CHECKOUT_DRINKS.map((drink) => ({
          ...drink,
          restaurantName: cartRestaurantName,
        }));
  const hasOwnRestaurantDrinks = sameRestaurantDrinkDishes.length > 0;

  const [isEditingAddress, setIsEditingAddress] = useState(!currentUser?.address);
  useBackStackLayer(isEditingAddress && !!currentUser?.address, "food-checkout-address-edit", () => setIsEditingAddress(false));
  const [addressInput, setAddressInput] = useState(() => currentUser?.address || loadGuestCheckout().address);

  const [liveCoords, setLiveCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [liveLocState, setLiveLocState] = useState<"idle" | "locating" | "done" | "error" | "denied">("idle");
  const [showLocPopup, setShowLocPopup] = useState(false);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const handleUseLiveLocation = () => {
    if (!navigator.geolocation) { setLiveLocState("error"); return; }
    setLiveLocState("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => { setLiveCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }); setLiveLocState("done"); },
      (err) => setLiveLocState(err && err.code === 1 ? "denied" : "error"),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  };
  const speakSindhiLocation = (denied?: boolean) => {
    try {
      const a = new Audio(denied ? "/dadu-voice-location-denied.mp3" : "/dadu-voice-location.mp3");
      a.play().catch(() => {});
    } catch (e) { /* voice is best-effort */ }
  };
  useEffect(() => {
    if (wizardStep !== 2) return;
    if (liveCoords || userCoords) { setShowLocPopup(false); try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {} return; }
    setShowLocPopup(true);
    speakSindhiLocation(liveLocState === "denied");
    if (liveLocState !== "denied" && liveLocState !== "locating") handleUseLiveLocation();
    const t = setInterval(() => { setShowLocPopup(true); speakSindhiLocation(liveLocState === "denied"); }, 14000);
    return () => { clearInterval(t); try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {} };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wizardStep, liveCoords, userCoords, liveLocState]);

  // Guest ki typed detail har change par save: Facebook se Chrome jana
  // pare to naam/number/address link ke saath waisa hi chala jaye.
  useEffect(() => {
    if (currentUser) return;
    saveGuestCheckout({
      name: nameInput.trim(),
      phone: phoneInput.replace(/\D/g, ""),
      address: addressInput.trim(),
    });
  }, [currentUser, nameInput, phoneInput, addressInput]);
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [addressSaveSuccess, setAddressSaveSuccess] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [addressLabel, setAddressLabel] = useState<SavedAddressEntry["label"]>("Ghar");
  const [savedAddresses, setSavedAddresses] = useState<SavedAddressEntry[]>([]);

  // Geolocation timeout fallback (never stay stuck on "Locating...")
  React.useEffect(() => {
    if (!isOpen || userCoords) {
      setLocationTimedOut(false);
      return;
    }
    const timer = setTimeout(() => {
      setLocationTimedOut(true);
    }, 3500);
    return () => clearTimeout(timer);
  }, [isOpen, userCoords]);

  // If the user already has a saved address, show it (not the edit form)
  // when the drawer opens. The initial state is computed once at mount —
  // usually before the profile has loaded — so without this a logged-in
  // user with a saved address would always land in edit mode.
  React.useEffect(() => {
    if (isOpen && currentUser?.address) {
      setIsEditingAddress(false);
    }
  }, [isOpen, currentUser?.address]);

  React.useEffect(() => {
    if (currentUser?.name && !nameInput) {
      setNameInput(currentUser.name);
    }
    if (currentUser?.phone && !phoneInput) {
      setPhoneInput(currentUser.phone);
    }
    if (currentUser?.address && !addressInput) {
      setAddressInput(currentUser.address);
    }
    if (currentUser?.uid) {
      const stored = getSavedAddresses(currentUser.uid);
      if (stored.length === 0 && currentUser.address) {
        setSavedAddresses(saveRecentAddress(currentUser.uid, currentUser.address, "Ghar"));
      } else {
        setSavedAddresses(stored);
      }
    } else {
      setSavedAddresses([]);
      const guest = loadGuestCheckout();
      if (guest.name && !nameInput) setNameInput(guest.name);
      if (guest.phone && !phoneInput) setPhoneInput(guest.phone);
      if (guest.address && !addressInput) setAddressInput(guest.address);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser]);

  const handleStartEditAddress = () => {
    setAddressInput(currentUser?.address || addressInput || "");
    setIsEditingAddress(true);
    setAddressError(null);
    setAddressSaveSuccess(false);
  };

  const handleQuickSelectSavedAddress = async (entry: SavedAddressEntry) => {
    if (!currentUser) return;
    setAddressInput(entry.address);
    setAddressLabel(entry.label);
    setAddressError(null);
    if (currentUser.address?.trim().toLowerCase() === entry.address.trim().toLowerCase()) {
      setIsEditingAddress(false);
      return;
    }
    try {
      setIsSavingAddress(true);
      const updatedData: any = {
        address: entry.address,
        savedLocation: {
          area: entry.address.split(",")[0]?.trim() || entry.address,
          street: entry.address,
          ...(typeof currentUser.savedLocation?.lat === "number" &&
          typeof currentUser.savedLocation?.lng === "number"
            ? {
                lat: currentUser.savedLocation.lat,
                lng: currentUser.savedLocation.lng,
              }
            : {}),
        }
      };
      await setDoc(doc(db, "users", currentUser.uid), updatedData, { merge: true });
      setSavedAddresses(saveRecentAddress(currentUser.uid, entry.address, entry.label));
      setIsEditingAddress(false);
      setAddressSaveSuccess(true);
      setTimeout(() => setAddressSaveSuccess(false), 3000);
    } catch (err: any) {
      console.error("Failed to switch saved address:", err);
      setAddressError(handleFirestoreError(err) || "Failed to update address.");
    } finally {
      setIsSavingAddress(false);
    }
  };

  const handleSaveAddress = async () => {
    if (!currentUser) return;
    const trimmed = addressInput.trim();
    if (!trimmed) {
      setAddressError("Please enter a valid address.");
      return;
    }
    if (trimmed.length < 5) {
      setAddressError("Address must be at least 5 characters long.");
      return;
    }

    try {
      setIsSavingAddress(true);
      setAddressError(null);

      const updatedData: any = {
        uid: currentUser.uid,
        name: nameInput.trim() || currentUser.name || "Dadu Customer",
        address: trimmed,
        savedLocation: {
          area: trimmed.split(",")[0]?.trim() || trimmed,
          street: trimmed,
          ...(typeof currentUser.savedLocation?.lat === "number" &&
          typeof currentUser.savedLocation?.lng === "number"
            ? {
                lat: currentUser.savedLocation.lat,
                lng: currentUser.savedLocation.lng,
              }
            : {}),
        }
      };

      await setDoc(doc(db, "users", currentUser.uid), updatedData, { merge: true });
      setSavedAddresses(saveRecentAddress(currentUser.uid, trimmed, addressLabel));
      setIsEditingAddress(false);
      setCheckoutError(null);
      setAddressSaveSuccess(true);
      setTimeout(() => setAddressSaveSuccess(false), 3500);
    } catch (err: any) {
      console.error("Failed to save address to Firebase:", err);
      setAddressError(handleFirestoreError(err) || "Failed to update address in database.");
    } finally {
      setIsSavingAddress(false);
    }
  };

  React.useEffect(() => {
    if (!isOpen || cartItems.length === 0) {
      setWizardStep(1);
      setUseCoins(false);
      setAppliedVoucher(null);
      setVoucherInputCode("");
      setVoucherError(null);
      setIsBenefitsOpen(false);
    }
  }, [isOpen, cartItems.length]);

  // Focus trap + ESC to close (a11y fix 27 Nov 2026). Must sit above the
  // `if (!isOpen) return null` below so the hook order never changes.
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, isOpen, onClose);

  // Wizard always starts on the Basket step when the drawer opens.
  React.useEffect(() => {
    if (isOpen) setWizardStep(1);
  }, [isOpen]);

  /* Bottom sheet (mobile) / side drawer (desktop): band hone par bhi
     naram exit animation chale, is liye early return nahi — neeche
     AnimatePresence isOpen ko sambhalta hai. */
  const reducedMotion = usePrefersReducedMotion();
  const sheetDragControls = useDragControls();
  const [isMobileSheet, setIsMobileSheet] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 768,
  );
  React.useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const onChange = () => setIsMobileSheet(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Checkout steps slide: aage jao to dayein se, peeche aao to bayein se.
  const prevWizardStepRef = useRef(wizardStep);
  const [stepDirection, setStepDirection] = useState(1);
  const stepScrollRef = useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    if (prevWizardStepRef.current !== wizardStep) {
      setStepDirection(wizardStep > prevWizardStepRef.current ? 1 : -1);
      prevWizardStepRef.current = wizardStep;
      stepScrollRef.current?.scrollTo({ top: 0 });
    }
  }, [wizardStep]);

  const totalFoodItemsPrice = cartItems.reduce((acc, item) => acc + item.price * item.quantity, 0); useEffect(() => { if (totalFoodItemsPrice >= MIN_ORDER_RS) setCheckoutError((e) => (e && e.includes(MIN_ORDER_TEXT) ? null : e)); }, [totalFoodItemsPrice]); // FIX: minimum poora hote hi purani warning khud hat jaye
  
  // Checking if there are only services or foods in the cart
  const hasFood = cartItems.some((item) => item.type === "food");
  const hasService = cartItems.some((item) => item.type === "service");

  // Delivery charge rule: koi order free nahi, charge cart wale
  // restaurant ke hisaab se (Zavii Rs. 100/50, D Pizza Rs. 120/70, Puff Rs. 200/150,
  // admin override systemSettings.restaurantStatuses se). First order,
  // bara order, raat, priority, range — kisi par bhi charge
  // free/double/extra nahi hota. Site tax aur night surcharge bhi band
  // hain taake total = items + delivery charge hi rahe.
  const cartFeeOverride = cartRestaurantName
    ? systemSettings?.restaurantStatuses?.[cartRestaurantName]
    : undefined;
  const cartDeliveryFees = deliveryFeesForRestaurant(cartRestaurantName, cartFeeOverride);
  const finalDeliveryFee = hasFood
    ? deliveryFeeForSubtotal(totalFoodItemsPrice, cartRestaurantName, cartFeeOverride)
    : 0;
  const siteTax = 0;
  const nightSurcharge = 0;
  const orderingEnabled = systemSettings?.orderingEnabled !== false;
  const tipOptions = (Array.isArray(systemSettings?.tipOptions) && systemSettings.tipOptions.length > 0
    ? systemSettings.tipOptions
    : [0, 50, 100, 200, 300]) as number[];
  // Priority extra fee band hai — delivery charge sirf upar wala rule hai.
  const speedOptions = [
    { id: "standard" as const, label: "Standard", eta: "40-50 min", feeNote: "Standard", enabled: true },
  ];
  const effectiveSpeed = "standard" as const;
  const showDeliveryPreferences =
    systemSettings?.leaveAtDoorEnabled !== false ||
    systemSettings?.messageOnArrivalEnabled !== false ||
    systemSettings?.cutleryEnabled !== false;

  // Base total before any discounts (items + delivery + night surcharge + site tax + optional rider tip)
  const baseOrderTotal = totalFoodItemsPrice + finalDeliveryFee + nightSurcharge + siteTax + riderTip;

  // Voucher discount
  let voucherDiscount = 0;
  if (appliedVoucher) {
    voucherDiscount = calculateVoucherDiscount(appliedVoucher, totalFoodItemsPrice);
  }

  const userCoins = getUserCoins(currentUser, systemSettings);
  const isLoyaltyEnabledForFood = false && (systemSettings?.loyaltyEnabled !== false) && (systemSettings?.loyaltyAllowOnFood !== false);
  const maxAllowedCoinsByAdmin = systemSettings?.loyaltyMaxSpendCoins ?? 50;

  const maxCoinsUsable = isLoyaltyEnabledForFood ? Math.min(
    userCoins,
    maxAllowedCoinsByAdmin,
    Math.floor(baseOrderTotal)
  ) : 0;

  // Mutually Exclusive Benefit: Only voucher OR coins (not both)
  const coinsDeducted = (useCoins && !appliedVoucher) ? maxCoinsUsable : 0;
  const totalBenefitDiscount = appliedVoucher ? voucherDiscount : coinsDeducted;

  let grandTotal = Math.max(0, totalFoodItemsPrice + finalDeliveryFee + nightSurcharge + siteTax + riderTip - totalBenefitDiscount);

  // Discount Rs. 0 reh jaye (masalan quantity kam karke min-order se neeche)
  // to voucher khud hata do, warna order par voucher zaya gin liya jata hai.
  useEffect(() => {
    if (appliedVoucher && totalFoodItemsPrice > 0 && voucherDiscount <= 0) {
      setAppliedVoucher(null);
      setVoucherError("Voucher is order par nahi lag raha (discount Rs. 0) — voucher hata diya gaya hai, zaya nahi hoga.");
    }
  }, [appliedVoucher, totalFoodItemsPrice, voucherDiscount]);

  // Real-time Order Reward Calculation (from Admin Loyalty Settings)
  const loyaltyEarnVal = systemSettings?.loyaltyEarnCoins ?? 15;
  const loyaltyEarnEnabled = false && (systemSettings?.loyaltyEnabled !== false) && (loyaltyEarnVal > 0);
  const loyaltyMinOrder = systemSettings?.loyaltyMinOrderForEarn ?? 100;
  const loyaltyEarnType = systemSettings?.loyaltyEarnType ?? "fixed";

  let estimatedCoinsEarned = 0;
  if (loyaltyEarnEnabled && grandTotal >= loyaltyMinOrder) {
    if (loyaltyEarnType === "fixed") {
      estimatedCoinsEarned = Math.floor(loyaltyEarnVal);
    } else {
      estimatedCoinsEarned = Math.floor(grandTotal * (loyaltyEarnVal / 100));
    }
  }

  // Meta Pixel InitiateCheckout — checkout asal me tab shuru hota hai jab
  // banda Basket se Delivery step par jaye. Ek drawer-open par ek dafa;
  // peeche aakar dobara aage jane par duplicate nahi. Total delivery
  // samet wahi grandTotal hai jo screen par dikhta hai.
  const initiateCheckoutFiredRef = useRef(false);
  React.useEffect(() => {
    if (!isOpen) {
      initiateCheckoutFiredRef.current = false;
      return;
    }
    if (wizardStep >= 2 && cartItems.length > 0 && !initiateCheckoutFiredRef.current) {
      initiateCheckoutFiredRef.current = true;
      trackInitiateCheckout(
        cartItems.map((item) => ({
          id: item.baseDishId || item.dishId,
          name: item.name,
          price: item.price,
          quantity: item.quantity,
        })),
        grandTotal,
      );
    }
  }, [isOpen, wizardStep, cartItems, grandTotal]);

  // Voucher application logic
  const handleApplyVoucher = (codeOrVoucher: string | Voucher) => {
    let targetVoucher: Voucher | undefined;
    if (typeof codeOrVoucher === "string") {
      const code = codeOrVoucher.trim().toUpperCase();
      if (!code) {
        setVoucherError("Please enter a voucher code.");
        return;
      }
      targetVoucher = allVouchers.find((v) => v.code.toUpperCase() === code);
    } else {
      targetVoucher = codeOrVoucher;
    }

    setVoucherError(null);

    if (!targetVoucher) {
      setVoucherError("Invalid voucher code.");
      return;
    }

    // Check comprehensive voucher validity & per-user limit
    const eligibility = canUserUseVoucher(targetVoucher, currentUser?.uid);
    if (!eligibility.allowed) {
      setVoucherError(eligibility.reason || "This voucher cannot be used.");
      return;
    }

    if (targetVoucher.applicableType === "grocery_only") {
      setVoucherError("This voucher is only valid on Grocery orders.");
      return;
    }

    if (targetVoucher.applicableType === "restaurant" && targetVoucher.applicableRestaurant) {
      const matchRest = cartItems.some(
        (i) => i.restaurantName?.toLowerCase() === targetVoucher?.applicableRestaurant?.toLowerCase()
      );
      if (!matchRest) {
        setVoucherError(`This voucher is valid only for ${targetVoucher.applicableRestaurant}.`);
        return;
      }
    }

    if (targetVoucher.minOrderAmount && totalFoodItemsPrice < targetVoucher.minOrderAmount) {
      setVoucherError(`Minimum food order of Rs. ${targetVoucher.minOrderAmount} required.`);
      return;
    }

    // Exclusive Benefit: Turn off coins if applied
    if (useCoins) {
      setUseCoins(false);
    }

    setAppliedVoucher(targetVoucher);
    setVoucherInputCode(targetVoucher.code);
    setVoucherError(null);
    setIsBenefitsOpen(true);
  };

  const handleRemoveVoucher = () => {
    setAppliedVoucher(null);
    setVoucherInputCode("");
    setVoucherError(null);
  };

  const handleToggleCoins = () => {
    if (!useCoins) {
      // Switching to Coins: Remove any applied voucher for mutual exclusivity
      if (appliedVoucher) {
        setAppliedVoucher(null);
        setVoucherInputCode("");
        setVoucherError(null);
      }
      setUseCoins(true);
    } else {
      setUseCoins(false);
    }
  };


  const [paymentMethod, setPaymentMethod] = useState<"COD">("COD");
  const [deliveryTried, setDeliveryTried] = useState(false);
  const lastVoicePromptRef = useRef("");
  /* voice cached in utils/voiceGuide */
  const oldDeliveryAddress = (savedAddresses[0]?.address || currentUser?.address || loadGuestCheckout().address || "").trim();
  // Recorded Sindhi voice files (user 24 Dec): Delivery step par khud
  // chalti hain, koi button/label nahi. Naam -> address -> number ->
  // ready, jo cheez reh gayi ho usi ki awaz, ek dafa har step par.
  // Files public/ me hain: voice-naam/address/number/ready.mp3
  React.useEffect(() => {
    if (wizardStep !== 2) { /* voice finishes, no overlap */ lastVoicePromptRef.current = ""; return; } preloadVoices();
    const cleanPhone = phoneInput.replace(/\D/g, "");
    let key = "ready";
    if (!nameInput.trim()) key = "naam";
    else if (addressInput.trim().length < 6) key = "address";
    else if (!/^03\d{9}$/.test(cleanPhone)) key = "number";
    if (lastVoicePromptRef.current === key) return;
    const timer = window.setTimeout(() => {
      lastVoicePromptRef.current = key;
      try {
        /* voice finishes, no overlap */
        playVoice(({ naam: '/dadu-voice-03-naam.mp3', address: '/dadu-voice-04-address.mp3', number: '/dadu-voice-05-number.mp3', ready: '/dadu-voice-07-order-whatsapp.mp3' } as Record<string, string>)[key] || `/voice-${key}.mp3`);
        /* cached */
        /* playVoice cancels previous */
      } catch {}
    }, 50);
    return () => window.clearTimeout(timer);
  }, [wizardStep, nameInput, addressInput, phoneInput]);

  // 3-step wizard navigation (mirrors GroceryCartDrawer).
  // Delivery-step validation uses this drawer's own rules/messages
  // (name, address >= 4 chars, GPS or manual address >= 6 chars, 11-digit phone).
  const validateDeliveryStep = (): string | null => {
    const trimmedName = (nameInput.trim() || currentUser?.name || "").trim();
    if (!trimmedName) return "Naam likhein — khali hai.";
    const currentAddr = (addressInput.trim() || currentUser?.address || "").trim();
    if (!currentAddr || currentAddr.length < 4) return "Ghar ka poora pata likhein — khali hai.";
    const hasManualAddress = currentAddr.length >= 6;
    if (!userCoords && !hasManualAddress) {
      setIsEditingAddress(true);
        return "Ghar ka poora pata likhein.";
    }
    const cleanPhone = (phoneInput || currentUser?.phone || "").replace(/\D/g, "");
    if (!/^03\d{9}$/.test(cleanPhone)) return "Sahi 11 digit mobile number likhein, masalan 03XXXXXXXXX.";
    return null;
  };

  const handleNextFromBasket = () => {
    if (cartItems.length === 0) return;
    if (hasFood && totalFoodItemsPrice < MIN_ORDER_RS) {
        try { playVoice('/dadu-voice-minimum-order.mp3'); } catch {}
      setCheckoutError(
        `${MIN_ORDER_TEXT} Abhi Rs. ${totalFoodItemsPrice} hai, Rs. ${MIN_ORDER_RS - totalFoodItemsPrice} ka aur add karein.`,
      );
      return;
    }
    setCheckoutError(null);
    setWizardStep(2);
  };

  const handleNextFromDelivery = () => {
    const err = validateDeliveryStep();
    if (err) {
      setCheckoutError(err);
      return;
    }
    setCheckoutError(null);
    if (!currentUser) {
      saveGuestCheckout({
        name: nameInput.trim(),
        phone: phoneInput.replace(/\D/g, ""),
        address: addressInput.trim(),
      });
    }
    setWizardStep(3);
  };

  const handleBackToBasket = () => {
    setCheckoutError(null);
    setWizardStep(1);
  };

  const handleBackToDelivery = () => {
    setCheckoutError(null);
    setWizardStep(2);
  };

  // Handles auto checkout detail mapping
  const handleSubmitOrder = async (e: React.FormEvent) => { setDeliveryTried(true); try { /* voice finishes, no overlap */ } catch {}
    e.preventDefault();
    setCheckoutError(null);
    if (cartItems.length === 0) return;
    if (hasFood && totalFoodItemsPrice < MIN_ORDER_RS) {
        try { playVoice('/dadu-voice-minimum-order.mp3'); } catch {}
      setCheckoutError(
        `${MIN_ORDER_TEXT} Abhi Rs. ${totalFoodItemsPrice} hai, Rs. ${MIN_ORDER_RS - totalFoodItemsPrice} ka aur add karein.`,
      );
      setWizardStep(1);
      return;
    }

    const trimmedName = (nameInput.trim() || currentUser?.name || "").trim();
    if (!trimmedName) {
      setCheckoutError("Naam likhein — khali hai.");
      setWizardStep(2);
      return;
    }

    const currentAddr = (addressInput.trim() || currentUser?.address || "").trim();
    if (!currentAddr || currentAddr.length < 4) {
      setIsEditingAddress(true);
      setCheckoutError("Ghar ka poora pata likhein — khali hai.");
      setWizardStep(2);
      return;
    }

    setSubmitting(true);

    const finalName = trimmedName;
    const cleanPhoneInput = (phoneInput || currentUser?.phone || "").replace(/\D/g, "");
    if (!/^03\d{9}$/.test(cleanPhoneInput)) {
      playVoice("/dadu-voice-galat-number-sahi-dalo.mp3"); setCheckoutError("Sahi 11 digit mobile number likhein, masalan 03XXXXXXXXX.");
      setSubmitting(false);
      setWizardStep(2);
      return;
    }
    const finalPhone = cleanPhoneInput;

    // Guest ki maloomat phone me save — agli dafa bhari milegi.
    if (!currentUser) {
      saveGuestCheckout({ name: finalName, phone: finalPhone, address: currentAddr });
    }

    // Auto-save address if updated (login user)
    if (currentUser && currentAddr !== currentUser.address) {
      const parts = currentAddr.split(",");
      const areaPart = parts[0]?.trim() || currentAddr;
      const streetPart = parts.slice(1).join(",")?.trim() || currentAddr;
      setDoc(doc(db, "users", currentUser.uid), {
        name: finalName,
        address: currentAddr,
        savedLocation: {
          area: areaPart,
          street: streetPart,
          ...(typeof currentUser.savedLocation?.lat === "number" &&
          typeof currentUser.savedLocation?.lng === "number"
            ? {
                lat: currentUser.savedLocation.lat,
                lng: currentUser.savedLocation.lng,
              }
            : {}),
        }
      }, { merge: true }).catch(console.warn);
    }

    const parts = currentAddr.split(",");
    const finalArea = parts[0]?.trim() || currentAddr;
    const finalStreet = parts.slice(1).join(",")?.trim() || "Dadu";

    const orderTypeValue = hasService && !hasFood ? "service" : "food";
    const paymentMethodValue =
      orderTypeValue === "service" && paymentMethod === "COD" ? "Pay on Appointment" : "Cash on Delivery";

    // Strict location requirement: must have GPS coords OR valid entered/saved address
    const hasManualAddress = currentAddr.length >= 6;
    if (!userCoords && !hasManualAddress) {
      setCheckoutError("Ghar ka poora pata likhein.");
      setSubmitting(false);
        setWizardStep(2);
      return;
    }

    

    // Popup-blocker safety: open one blank tab per distinct restaurant in the
    // cart synchronously so mobile/desktop browsers permit wa.me navigation.
    // Facebook/Instagram in-app browser me blank tab NAHI kholte — wahan
    // order seedha isi view se WhatsApp par jata hai, warna blank page
    // par ruk kar user ko lagta hai kuch ho hi nahi raha.
    const whatsappTabs: WhatsappTabHandle[] = [];
    if (orderTypeValue === "food" && !isInAppBrowser()) {
      const seenRestaurants = new Set<string>();
      for (const item of cartItems) {
        if (item.type === "service") continue;
        const restName = (item.restaurantName || DEFAULT_FOOD_RESTAURANT).trim();
        const key = restName.toLowerCase();
        if (!seenRestaurants.has(key)) {
          seenRestaurants.add(key);
          let windowRef: Window | null = null;
          try {
            windowRef = window.open("", "_blank");
            if (windowRef) {
              try {
                const safeName = restName.replace(/[<>&"']/g, "");
                windowRef.document.title = `Opening WhatsApp — ${safeName}`;
                windowRef.document.body.innerHTML =
                  '<div style="font-family:system-ui,-apple-system,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#0f172a;color:#fff;text-align:center;padding:24px;"><p style="font-size:18px;font-weight:700;margin:0 0 8px;">Order confirm ho raha hai...</p><p style="font-size:14px;color:#94a3b8;margin:0;">WhatsApp par ' +
                  safeName +
                  ' ka order open kiya ja raha hai...</p></div>';
              } catch {
                // Ignore restricted document access
              }
            }
          } catch {
            windowRef = null;
          }
          whatsappTabs.push({ restaurantName: restName, windowRef });
        }
      }
    }

    const closePreopenedWhatsappTabs = () => {
      for (const entry of whatsappTabs) {
        try {
          if (entry.windowRef && !entry.windowRef.closed) {
            entry.windowRef.close();
          }
        } catch {
          // Ignore already-closed or cross-origin tab errors
        }
      }
    };

    // Pin location sirf wahi jo pehle se maloom hai (delivery step par
    // background me li gayi GPS, ya saved location). Order dabane par
    // GPS ka intezaar BILKUL nahi — pehle yahan await hota tha aur
    // WhatsApp 2-3 second baad khulta tha. Pin na ho to likha hua
    // pata jata hai, order nahi rukta. Sheher ke center ki nakli pin
    // kabhi nahi bhejte, warna rider ghalat jagah pahunchega.
    const activeCoords: { latitude: number; longitude: number } | undefined = liveCoords || userCoords || undefined;

    try {
      await onPlaceOrder({
        name: finalName,
        phone: finalPhone,
        location: {
          area: finalArea,
          street: finalStreet,
          lat: activeCoords?.latitude,
          lng: activeCoords?.longitude,
          googleMapsLink: activeCoords && Number.isFinite(activeCoords.latitude) && Number.isFinite(activeCoords.longitude) ? `https://www.google.com/maps?q=${activeCoords.latitude},${activeCoords.longitude}` : ""
        },
        paymentMethod: paymentMethodValue,
        orderType: orderTypeValue,
        userCoords: activeCoords || undefined,
        coinsUsed: useCoins ? coinsDeducted : undefined,
        riderTip: riderTip > 0 ? riderTip : undefined,
        isScheduled: isScheduled || undefined,
        scheduledTime: isScheduled ? scheduledTime : undefined,
        deliverySpeed: hasFood ? effectiveSpeed : undefined,
        leaveAtDoor: leaveAtDoor || undefined,
        messageUponArrival: messageUponArrival || undefined,
        cutlery: cutlery || undefined,
        voucher: appliedVoucher ? {
          code: appliedVoucher.code,
          discountAmount: voucherDiscount,
        } : undefined,
        whatsappTabs: whatsappTabs.length > 0 ? whatsappTabs : undefined,
      });
      setPaymentReceiptUrl(null);
    } catch (err) {
      closePreopenedWhatsappTabs();
      console.error(err);
      // Previously the order just silently failed (spinner stopped, no
      // message) — surface it so the user can retry instead of wondering.
      // Prefer a descriptive error (e.g. ordering paused) when one is given.
      setCheckoutError(
        err instanceof Error && err.message
          ? err.message
          : "Order place nahi ho saka. Please dobara try karein.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
    <motion.div
      ref={dialogRef}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      onClick={(e) => {
        // Bahir (andhere par) tap = band.
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[9000] pointer-events-auto flex items-end justify-center md:items-stretch md:justify-end bg-black/65"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-drawer-heading"
        tabIndex={-1}
        initial={
          reducedMotion
            ? false
            : isMobileSheet
              ? { y: "100%" }
              : { x: "100%", opacity: 0.92 }
        }
        animate={{ x: 0, y: 0, opacity: 1 }}
        exit={
          reducedMotion
            ? { opacity: 0 }
            : isMobileSheet
              ? { y: "100%" }
              : { x: "100%", opacity: 0.92 }
        }
        transition={reducedMotion ? { duration: 0 } : springSmooth}
        drag={false}
        dragControls={sheetDragControls}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.45 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 110 || info.velocity.y > 520) onClose();
        }}
        className="w-full max-w-md bg-[#FDFBF7] dark:bg-[#14141A] text-[#1F1B16] dark:text-[#F5F5F8] h-[92dvh] md:h-full rounded-t-3xl md:rounded-none flex flex-col shadow-2xl border-t md:border-t-0 md:border-l border-[#E8E2D6] dark:border-[#272733] will-change-transform overflow-hidden"
      >
        {/* Kheenchne wala handle (sirf mobile sheet par) */}
        <div
          onPointerDown={(e) => sheetDragControls.start(e)}
          className="md:hidden pt-2.5 pb-1 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing shrink-0 bg-[#FDFBF7] dark:bg-[#14141A]"
          aria-hidden="true"
        >
          <span className="w-11 h-1.5 rounded-full bg-[#D8D0C2] dark:bg-[#272733]" />
        </div>

        {/* Banner with close — header pakad kar bhi sheet kheench sakte hain */}
        <div
          onPointerDown={(e) => {
            if (
              isMobileSheet &&
              !(e.target as Element).closest("button")
            ) {
              sheetDragControls.start(e);
            }
          }}
          className="relative z-20 pointer-events-auto p-4 border-b border-[#E8E2D6] dark:border-[#272733] bg-[#FDFBF7] dark:bg-[#14141A] flex items-center justify-between shadow-xs shrink-0"
        >
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[#D70F64]" />
            <h3 id="cart-drawer-heading" className="font-extrabold text-sm tracking-wide text-[#1F1B16] dark:text-[#F5F5F8] uppercase">Your Food Cart</h3>
          </div>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onClose(); }}
            onPointerDown={(e) => e.stopPropagation()}
            aria-label="Close cart"
            className="relative z-30 pointer-events-auto touch-manipulation w-12 h-12 shrink-0 flex items-center justify-center hover:bg-[#F7F4EE] dark:hover:bg-[#1D1D26] rounded-full transition-all duration-300 active:scale-[0.97] active:brightness-110 cursor-pointer text-[#5E554A] dark:text-[#A1A1B2] hover:text-[#1F1B16] dark:hover:text-[#F5F5F8] focus-visible:outline-2 focus-visible:outline-[#D70F64]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3-step wizard progress: Basket -> Delivery -> Payment.
            Completed steps are tappable to go back; future steps are locked. */}
        {cartItems.length > 0 && (
          <div className="px-4 py-2.5 bg-[#FDFBF7] dark:bg-[#14141A] border-b border-[#E8E2D6] dark:border-[#272733]">
            <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider">
              {([
                { n: 1 as const, label: "1. Basket" },
                { n: 2 as const, label: "2. Delivery" },
                              ]).map((s, i) => {
                const done = wizardStep > s.n;
                const current = wizardStep === s.n;
                return (
                  <React.Fragment key={s.n}>
                    {i > 0 && (
                      <div className={`flex-1 h-[2px] mx-2 transition-colors duration-300 ${wizardStep > i ? "bg-[#D70F64]" : "bg-zinc-300 dark:bg-zinc-700"}`} />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (done) {
                          setCheckoutError(null);
                          setWizardStep(s.n);
                        }
                      }}
                      disabled={!done}
                      aria-label={s.label}
                      aria-current={current ? "step" : undefined}
                      className={`flex items-center gap-1.5 transition-all duration-300 ${done ? "text-emerald-600 dark:text-emerald-400 cursor-pointer" : current ? "text-[#FF4D94] cursor-default" : "text-zinc-700 dark:text-zinc-300 cursor-default"}`}
                    >
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] transition-all duration-300 ${done ? "bg-emerald-500 text-white" : current ? "bg-[#D70F64] text-white" : "bg-zinc-200 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400"}`}>
                        {done ? "✓" : s.n}
                      </span>
                      <span>{s.label}</span>
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        )}

        {/* List of items inside the drawer — step badle to poora content
            direction ke hisab se slide hota hai. */}
        <div
          ref={stepScrollRef}
          className="flex-1 overflow-y-auto overscroll-contain p-4 bg-[#F7F4EE] dark:bg-[#0B0B0F]"
        >
          <motion.div
            key={cartItems.length === 0 ? "empty" : wizardStep}
            initial={
              reducedMotion
                ? false
                : { opacity: 0, x: stepDirection * 28 }
            }
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-4 will-change-transform"
          >
          
          {cartItems.length === 0 ? (
            <div className="text-center py-16 px-6 space-y-3">
              <span className="mx-auto flex w-16 h-16 items-center justify-center rounded-full bg-[#EFE9DF] dark:bg-[#1D1D26] border border-[#E8E2D6] dark:border-[#272733]">
                <ShoppingBag className="w-7 h-7 text-[#D70F64] dark:text-[#FF4D94]" aria-hidden="true" />
              </span>
              <p className="text-base font-black text-[#1F1B16] dark:text-[#F5F5F8]">
                Cart abhi khali hai
              </p>
              <p className="text-xs font-medium text-[#5E554A] dark:text-[#A1A1B2] leading-relaxed max-w-[280px] mx-auto">
                Pasandeeda khana chunein — 40-50 min me ghar par, paisay khana
                milne par (COD).
              </p>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] bg-[#D70F64] hover:bg-[#C2145E] transition-[background-color,transform] duration-180 active:scale-[0.97] text-white font-black text-xs uppercase tracking-wider py-3 px-7 rounded-full cursor-pointer shadow-[0_8px_20px_rgba(215,15,100,0.30)]"
              >
                Khana dekhein
              </button>
            </div>
          ) : wizardStep === 1 ? (
            <div className="space-y-3">
              {hasFood && <DeliveryFeeProgress subtotal={totalFoodItemsPrice} smallOrderFee={cartDeliveryFees.smallOrderFee} standardFee={cartDeliveryFees.standardFee} />}
              {cartItems.filter((item) => item.quantity > 0).map((item, idx) => (
                <div key={`${item.dishId}-${idx}`} className="bg-[#FDFBF7] dark:bg-[#14141A] border border-[#E8E2D6] dark:border-[#272733] p-3.5 rounded-2xl shadow-xs transition-transform duration-300 md:hover:-translate-y-0.5">
                  <div className="flex gap-3">
                    {/* Dish thumbnail — bigger, Foodpanda-style. Only renders
                        when the item carries a photo (items added before this
                        change have none and simply show no thumbnail). */}
                    {item.imageUrl && (
                      <LazyImage
                        src={item.imageUrl}
                        alt={item.name}
                        className="w-16 h-16 rounded-xl overflow-hidden shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      {/* Name (up to 2 lines, never a "Fa..." stub) + remove */}
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-extrabold text-[15px] leading-snug text-zinc-900 dark:text-zinc-100 line-clamp-2">
                          {item.name}
                          {item.type === "service" && (
                            <span className="ml-2 align-middle bg-amber-100 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-900/40 text-amber-600 dark:text-amber-500 text-[9px] font-black uppercase px-2 py-0.5 rounded-sm">
                              Service
                            </span>
                          )}
                        </span>
                        <button
                          onClick={() => onRemoveItem(item.dishId)}
                          aria-label={`Remove ${item.name} from cart`}
                          className="w-7 h-7 shrink-0 flex items-center justify-center text-zinc-400 dark:text-zinc-500 hover:text-[#E21B70] rounded-lg transition-all duration-300 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E21B70]"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      {item.selectedAddOns && item.selectedAddOns.length > 0 && (
                        <div className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium mt-1">
                          Add-ons: {Object.entries(item.selectedAddOns.reduce((acc, curr) => {
                            acc[curr.name] = (acc[curr.name] || 0) + 1;
                            return acc;
                          }, {} as Record<string, number>)).map(([name, count]) => `${Number(count) * (item.quantity || 1)}x ${name}`).join(', ')}
                        </div>
                      )}
                      {item.specialInstructions && (
                        <div className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium mt-1 italic">
                          Note: {item.specialInstructions}
                        </div>
                      )}
                      {/* Restaurant — one clean line, never wrapped into a column */}
                      <div className="text-[11px] text-[#E21B70] dark:text-[#FF4D94] font-extrabold tracking-wide uppercase flex items-center gap-1 select-none mt-1">
                        <span className="shrink-0">🏪</span>
                        <span className="truncate">{item.restaurantName || "Dadu Fast Food & Kitchen"}</span>
                      </div>
                      {/* Bottom row: line total (bold pink) + unit price, stepper right.
                          The stepper sits on its own row now, so it can never
                          squeeze the name into a stub again. */}
                      <div className="flex items-center justify-between gap-2 mt-2">
                        <span className="min-w-0 flex flex-wrap items-baseline gap-x-1.5">
                          <span className="text-[15px] font-black text-[#E21B70] dark:text-[#FF4D94]">
                            Rs. {item.price * (item.quantity || 1)}
                          </span>
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-bold whitespace-nowrap">
                            Rs. {item.price} each
                          </span>
                        </span>
                        <div className="flex items-center gap-1 select-none shrink-0 bg-[#F7F4EE] dark:bg-[#1D1D26] border border-[#E8E2D6] dark:border-[#272733] p-0.5 rounded-full">
                          <button
                            onClick={() => onUpdateQuantity(item.dishId, item.quantity - 1)}
                            aria-label={`Decrease quantity of ${item.name}`}
                            className="w-8 h-8 rounded-full text-base bg-[#FDFBF7] dark:bg-[#14141A] border border-[#E8E2D6] dark:border-[#272733] text-[#1F1B16] dark:text-[#F5F5F8] font-extrabold flex items-center justify-center cursor-pointer hover:bg-[#EFE9DF] dark:hover:bg-[#272733] focus-visible:outline-2 focus-visible:outline-[#D70F64] transition-transform duration-150 active:scale-90"
                          >
                            -
                          </button>
                          <span className="text-sm font-black min-w-5 text-center tabular-nums text-[#1F1B16] dark:text-[#F5F5F8]">{item.quantity}</span>
                          <button
                            onClick={() => onUpdateQuantity(item.dishId, item.quantity + 1)}
                            aria-label={`Increase quantity of ${item.name}`}
                            className="w-8 h-8 rounded-full text-base bg-[#D70F64] text-white font-extrabold flex items-center justify-center cursor-pointer hover:bg-[#B80C54] focus-visible:outline-2 focus-visible:outline-[#D70F64] transition-transform duration-150 active:scale-90"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {/* Complete Your Meal — cart wale restaurant ki apni drinks;
              apni na hon tabhi generic drink usi restaurant ke order
              ke saath. Dusre restaurant ki drink kabhi nahi. */}
          {cartItems.length > 0 && wizardStep === 1 && completeMealDrinks.length > 0 && (
            <div className="bg-gradient-to-br from-[#E21B70]/5 to-white dark:to-zinc-900 border border-[#E21B70]/15 p-4 rounded-3xl mt-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-[#E21B70] flex items-center gap-1.5">
                  <span className="text-base">🥤</span> Complete Your Meal
                </span>
                <span className="bg-[#E21B70]/10 text-[#E21B70] text-[8px] font-black uppercase px-2 py-0.5 rounded-full">
                  {hasOwnRestaurantDrinks ? "Same Restaurant" : "Checkout Exclusive"}
                </span>
              </div>
              <p className="text-[10px] text-zinc-500 dark:text-zinc-400 font-semibold leading-tight">
                {cartRestaurantName} se hi add karein — ek order, ek restaurant. (Served chilled)
              </p>

              <div className="flex gap-3 overflow-x-auto pb-1 pr-3 scrollbar-none snap-x snap-mandatory">
                {completeMealDrinks.map((drink) => {
                  const alreadyInCart = cartItems.find(item => item.dishId === drink.id);
                  const drinkPrice = drink.discountPrice && drink.discountPrice > 0 ? drink.discountPrice : drink.price;
                  return (
                    <div 
                      key={drink.id} 
                      className="bg-[#FDFBF7] dark:bg-[#14141A] border border-[#E8E2D6] dark:border-[#272733] rounded-2xl p-2.5 w-36 shrink-0 flex flex-col justify-between gap-2 snap-start hover:border-[#D70F64]/40 transition-transform duration-200 md:hover:-translate-y-0.5"
                    >
                      <div className="relative h-20 rounded-xl overflow-hidden bg-[#EFE9DF] dark:bg-[#1D1D26] shrink-0">
                        <LazyImage 
                          src={drink.imageUrl} 
                          alt={drink.name} 
                          className="w-full h-full"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute top-1 left-1 bg-black/75 text-[9px] font-black tabular-nums text-white px-1.5 py-0.5 rounded">
                          Rs. {drinkPrice}
                        </div>
                      </div>
                      
                      <div className="space-y-1 min-w-0 flex-1">
                        <h5 className="font-extrabold text-[11px] text-zinc-900 dark:text-zinc-100 truncate leading-tight">{drink.name}</h5>
                        <p className="text-[9px] text-zinc-500 dark:text-zinc-500 font-semibold truncate leading-none">{drink.restaurantName}</p>
                      </div>

                      {alreadyInCart ? (
                        <div className="flex items-center justify-between bg-[#E21B70]/10 border border-[#E21B70]/20 p-1 rounded-xl text-xs">
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(drink.id, alreadyInCart.quantity - 1)}
                            aria-label={`Decrease quantity of ${drink.name}`}
                            className="w-10 h-10 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 font-extrabold flex items-center justify-center cursor-pointer hover:bg-zinc-200 dark:hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-[#E21B70] transition-transform duration-180 active:scale-[0.97] active:brightness-110"
                          >
                            -
                          </button>
                          <span className="text-[10px] font-black text-zinc-800 dark:text-zinc-200 transition-all duration-200">{alreadyInCart.quantity}</span>
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(drink.id, alreadyInCart.quantity + 1)}
                            aria-label={`Increase quantity of ${drink.name}`}
                            className="w-10 h-10 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 font-extrabold flex items-center justify-center cursor-pointer hover:bg-zinc-200 dark:hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-[#E21B70] transition-transform duration-180 active:scale-[0.97] active:brightness-110"
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onAddDrink(drink)}
                          className="w-full min-h-[44px] bg-[#E21B70] hover:bg-[#C2145E] text-white py-1.5 rounded-xl font-black text-[9px] uppercase tracking-wider transition-transform duration-180 cursor-pointer text-center hover:scale-[1.02] active:scale-[0.97] active:brightness-110 relative overflow-hidden after:content-[''] after:absolute after:inset-0 after:rounded-[inherit] after:bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.45)_0%,rgba(255,255,255,0)_65%)] after:opacity-0 after:scale-50 after:transition-all after:duration-300 after:pointer-events-none active:after:opacity-100 active:after:scale-125 active:after:duration-100"
                        >
                          + Add Drink
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Delivery asaan: Naam, Ghar pata, Number. COD, seedha WhatsApp. Location nahi. */}
{cartItems.length > 0 && wizardStep === 2 && (
  <div className="space-y-4">
    <div className="flex items-center justify-between gap-2">
      <h4 className="text-sm font-black text-zinc-900 dark:text-zinc-100">Delivery</h4>
      {/* Voice guide ka koi button/label nahi (user 24 Dec): recorded
          awaz Delivery step par khud chalti hai. */}
    </div>
    <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">Sirf naam, ghar ka pata aur mobile number likhein.</p>
    <div className="space-y-1.5">
      <label className="text-xs font-black text-zinc-700 dark:text-zinc-200">Naam *</label>
      <input type="text" value={nameInput} onChange={(e) => { setNameInput(e.target.value); if (checkoutError) setCheckoutError(null); }} placeholder="Apna naam likhein" className={`w-full min-h-[52px] px-3.5 rounded-2xl bg-[#FDFBF7] dark:bg-[#1D1D26] border-2 outline-none text-sm font-bold text-[#1F1B16] dark:text-[#F5F5F8] ${deliveryTried && !nameInput.trim() ? 'border-red-500' : 'border-[#E8E2D6] dark:border-[#272733] focus:border-[#D70F64]'}`} />
      {deliveryTried && !nameInput.trim() && <p className="text-xs font-bold text-red-600">Naam likhein — khali hai</p>}
    </div>
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-black text-[#5E554A] dark:text-[#A1A1B2]">Ghar ka pata *</label>
        {oldDeliveryAddress && oldDeliveryAddress !== addressInput.trim() && (
          <button type="button" title={oldDeliveryAddress} onClick={() => { setAddressInput(oldDeliveryAddress); if (checkoutError) setCheckoutError(null); }} className="text-[11px] font-black text-[#D70F64] dark:text-[#FF4D94] underline underline-offset-2">Purana pata</button>
        )}
      </div>
      <textarea value={addressInput} onChange={(e) => { setAddressInput(e.target.value); if (checkoutError) setCheckoutError(null); }} placeholder="Ghar ka poora pata likhein: ghar number, gali, ilaqa, Dadu" rows={6} className={`w-full px-3.5 py-3 rounded-2xl bg-[#FDFBF7] dark:bg-[#1D1D26] border-2 outline-none text-sm font-bold text-[#1F1B16] dark:text-[#F5F5F8] leading-relaxed ${deliveryTried && addressInput.trim().length < 6 ? 'border-red-500' : 'border-[#E8E2D6] dark:border-[#272733] focus:border-[#D70F64]'}`} />
      {deliveryTried && addressInput.trim().length < 6 && <p className="text-xs font-bold text-red-600">Ghar ka poora pata likhein — khali hai</p>}
    </div>
    
              <div className="space-y-1.5">
                <button type="button" onClick={handleUseLiveLocation} disabled={liveLocState === "locating"} className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#F8BBD0] bg-[#FFF0F5] px-3 py-2.5 text-xs font-black text-[#D70F64] transition active:scale-[0.99] disabled:opacity-60">
                  <MapPin size={15} />
                  {liveLocState === "locating" ? "Location li ja rahi hai..." : liveCoords ? "Live location lag gayi hai - dobara lene ke liye dabayein" : "Apni live location lagayein (optional)"}
                </button>
                <p className="text-[11px] font-semibold leading-snug text-[#8A7D6B]">
                  {liveCoords ? "Rider ko aapki location pin WhatsApp par mil jayegi. Likha pata bhi sath jayega." : liveLocState === "error" ? "Location nahi mili - koi baat nahi, upar likha pata hi kaafi hai." : "Chahein to location bhej dein taake rider asaani se pohanch jaye, warna likha pata hi kaafi hai."}
                </p>
              </div>
<div className="space-y-1.5">
      <label className="text-xs font-black text-[#5E554A] dark:text-[#A1A1B2]">Mobile number *</label>
      <input type="tel" inputMode="numeric" value={phoneInput} onChange={(e) => { let digits = e.target.value.replace(/\D/g, ''); if (digits.startsWith('92')) digits = '0' + digits.slice(2); setPhoneInput(digits.slice(0, 11)); if (checkoutError) setCheckoutError(null); }} placeholder="03XX-XXXXXXX" className={`w-full min-h-[52px] px-3.5 rounded-2xl bg-[#FDFBF7] dark:bg-[#1D1D26] border-2 outline-none text-sm font-bold text-[#1F1B16] dark:text-[#F5F5F8] ${deliveryTried && !/^03\d{9}$/.test(phoneInput.replace(/\D/g, '')) ? 'border-red-500' : 'border-[#E8E2D6] dark:border-[#272733] focus:border-[#D70F64]'}`} />
      {deliveryTried && !/^03\d{9}$/.test(phoneInput.replace(/\D/g, '')) && <p className="text-xs font-bold text-red-600">Sahi 11 digit mobile number likhein</p>}
    </div>
    <div className="rounded-2xl border border-[#E8E2D6] dark:border-[#272733] bg-[#FDFBF7] dark:bg-[#14141A] p-3.5 space-y-2">
      <div className="flex items-center justify-between text-xs font-semibold text-[#5E554A] dark:text-[#A1A1B2]">
        <span>Items subtotal</span>
        <span className="font-bold tabular-nums text-[#1F1B16] dark:text-[#F5F5F8]">
          Rs. {totalFoodItemsPrice.toLocaleString("en-PK")}
        </span>
      </div>
      <div className="flex items-center justify-between text-xs font-semibold text-[#5E554A] dark:text-[#A1A1B2]">
        <span>Delivery charge</span>
        <span className="font-bold tabular-nums text-[#1F1B16] dark:text-[#F5F5F8]">
          Rs. {Math.max(0, grandTotal - totalFoodItemsPrice).toLocaleString("en-PK")}
        </span>
      </div>
      <div className="pt-2 border-t border-[#E8E2D6] dark:border-[#272733] flex items-center justify-between">
        <span className="text-xs font-extrabold uppercase tracking-wider text-[#1F1B16] dark:text-[#F5F5F8]">
          Total (COD)
        </span>
        <span className="text-base font-extrabold tabular-nums text-[#D70F64] dark:text-[#FF4D94]">
          Rs. {grandTotal.toLocaleString("en-PK")}
        </span>
      </div>
      <p className="text-[11px] font-medium text-[#5E554A] dark:text-[#A1A1B2] leading-snug">
        Paisay khana milne par dein. Send dabane se order seedha restaurant ke WhatsApp par chala jayega.
      </p>
    </div>
  </div>
)}
{/* Diagnostic Visitation Note for Pure Home Services ordered to omit Food terms */}
          {cartItems.length > 0 && wizardStep === 2 && hasService && (
            <div className="bg-amber-100 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-900/40 text-amber-600 dark:text-amber-500 text-xs p-3.5 rounded-3xl mt-4 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
              <div>
                <span className="font-extrabold block">Visitation &amp; Checkup Note:</span>
                <p className="text-[10.5px] text-[#5E554A] dark:text-[#A1A1B2] mt-1 leading-relaxed font-semibold">
                  The Rs. 500 charge is purely the diagnostic/visitation fee (Aane ke charges). Complete material and secondary repair estimates will be evaluated and quoted on-site by the technician once they inspect the job at your home.
                </p>
              </div>
            </div>
          )}

          </motion.div></div>
        {/* Sticky wizard footer — Back / Next / Submit always visible, never scrolled away */}
        {cartItems.length > 0 && (
          <div className="relative z-20 pointer-events-auto p-4 bg-[#FDFBF7] dark:bg-[#14141A] border-t border-[#E8E2D6] dark:border-[#272733] space-y-3 shrink-0">
            {checkoutError && (
              <div className="p-3 bg-rose-500/15 border border-rose-500/30 rounded-xl text-xs text-rose-500 dark:text-rose-300 font-bold flex items-center gap-2 micro-toast-in">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{checkoutError}</span>
              </div>
            )}
            {!orderingEnabled && (
              <div className="p-3 bg-amber-500/15 border border-amber-500/30 rounded-xl text-xs text-amber-600 dark:text-amber-300 font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Ordering abhi band hai — aap poora menu dekh sakte hain. Order jald hi dobara shuru ho jayega.</span>
              </div>
            )}
            {wizardStep === 1 && (
              <div className="space-y-2.5">
                <div className="flex justify-between text-xs text-[#5E554A] dark:text-[#A1A1B2] font-semibold">
                  <span>Items Subtotal:</span>
                  <span className="text-[#1F1B16] dark:text-[#F5F5F8] font-extrabold tabular-nums">
                    <RollingPrice value={totalFoodItemsPrice} prefix="Rs. " />
                  </span>
                </div>
                {hasFood && totalFoodItemsPrice < MIN_ORDER_RS && (
                  <p className="text-[11px] font-bold text-amber-600 dark:text-amber-300">
                    {MIN_ORDER_TEXT} Rs. {MIN_ORDER_RS - totalFoodItemsPrice} ka aur add karein.
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleNextFromBasket}
                  className="w-full min-h-[48px] btn-pink relative overflow-hidden after:content-[''] after:absolute after:inset-0 after:rounded-[inherit] after:bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.45)_0%,rgba(255,255,255,0)_65%)] after:opacity-0 after:scale-50 after:transition-all after:duration-300 after:pointer-events-none active:after:opacity-100 active:after:scale-125 active:after:duration-100 text-white py-3.5 rounded-2xl font-black uppercase text-xs tracking-wider shadow-md transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.97] active:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E21B70]"
                >
                  Proceed to Delivery →
                </button>
              </div>
            )}
            
      {showLocPopup && wizardStep === 2 && !liveCoords && !userCoords && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[#FFF0F5] text-[#D70F64]">
              <MapPin size={32} />
            </div>
            <h3 className="text-lg font-black text-[#2B2118]">Mehrbani kare penhji location on kayo</h3>
            <p className="mt-2 text-sm font-semibold leading-relaxed text-[#5E554A]">Taake rider tawhaan taaein pohanchi saghe. Chrome jo Allow wala button dabayein.</p>
            {liveLocState === "denied" && (
              <div className="mt-4 rounded-2xl border border-[#F8BBD0] bg-[#FFF0F5] px-3.5 py-3 text-left text-[13px] font-semibold leading-relaxed text-[#8A0A3F]">
                <p className="font-black">Location band aahe — Chrome dobara permission nahi kholendo.</p>
                <p className="mt-1">1. Mathay address bar me <b>lock / tune icon</b> te tap kayo.</p>
                <p>2. <b>Permissions</b> me <b>Location</b> ko <b>Allow</b> kayo.</p>
                <p>3. Poe wapas achi <b>Location On Kayo</b> dabayein.</p>
                <p className="mt-2 font-black">Ya map te penhje ghar te tap kare pin lagayein:</p>
                <button type="button" onClick={() => setShowMapPicker(true)} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#D70F64] px-3 py-2.5 text-xs font-black text-white">
                  <MapPin size={15} /> Map Par Ghar Ki Pin Lagayein
                </button>
              </div>
            )}
            <button type="button" onClick={() => { speakSindhiLocation(liveLocState === "denied"); handleUseLiveLocation(); }} disabled={liveLocState === "locating"} className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#D70F64] px-4 py-3.5 text-sm font-black text-white transition active:scale-[0.99] disabled:opacity-60">
              <MapPin size={17} />
              {liveLocState === "locating" ? "Location li ja rahi hai..." : "Location On Kayo"}
            </button>
            <button type="button" onClick={() => { setShowLocPopup(false); try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {} setWizardStep(1); }} className="mt-3 w-full rounded-2xl border border-[#E8DDD2] bg-white px-4 py-2.5 text-xs font-black text-[#5E554A]">Wapas basket par wanjho</button>
          </div>
        </div>
      )}
<MapLocationPickerModal isOpen={showMapPicker} onClose={() => setShowMapPicker(false)} initialLat={userCoords?.latitude ?? null} initialLng={userCoords?.longitude ?? null} title="Dadu Food — Ghar Ki Pin Lagayein" onSaveLocation={(lat, lng) => { setLiveCoords({ latitude: lat, longitude: lng }); setLiveLocState("done"); setShowMapPicker(false); setShowLocPopup(false); }} />
      {wizardStep === 2 && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleBackToBasket}
                  aria-label="Back to basket"
                  className="relative z-30 pointer-events-auto touch-manipulation min-h-[52px] px-6 rounded-2xl border border-[#E8E2D6] dark:border-[#272733] text-[#1F1B16] dark:text-[#F5F5F8] font-black uppercase text-xs tracking-wider bg-[#F7F4EE] dark:bg-[#1D1D26] hover:bg-[#EFE9DF] dark:hover:bg-[#272733] transition-all duration-300 active:scale-[0.97] active:brightness-110 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E21B70]"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  onClick={handleSubmitOrder} disabled={submitting}
                  className="flex-1 min-h-[48px] btn-pink relative overflow-hidden after:content-[''] after:absolute after:inset-0 after:rounded-[inherit] after:bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.45)_0%,rgba(255,255,255,0)_65%)] after:opacity-0 after:scale-50 after:transition-all after:duration-300 after:pointer-events-none active:after:opacity-100 active:after:scale-125 active:after:duration-100 text-white py-3.5 rounded-2xl font-black uppercase text-xs tracking-wider shadow-md transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.97] active:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E21B70]"
                >
                  SEND
                </button>
              </div>
            )}
            </div>)}</motion.div>{/* USER VOUCHERS MODAL */}
      <UserVouchersModal
        isOpen={isVouchersModalOpen}
        onClose={() => setIsVouchersModalOpen(false)}
        vouchers={allVouchers}
        currentUser={currentUser}
        cartType="food"
        cartSubtotal={totalFoodItemsPrice}
        cartRestaurant={cartItems[0]?.restaurantName}
        onApplyVoucher={(v) => {
          handleApplyVoucher(v);
          setIsVouchersModalOpen(false);
        }}
      />
    </motion.div>
      )}
    </AnimatePresence>
  );
}
