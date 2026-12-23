import React, { useState, useEffect, useRef } from "react";
import { AnimatePresence, motion, useDragControls } from "motion/react";
import { springSmooth, usePrefersReducedMotion } from "../utils/motion";
import { useFocusTrap } from "../hooks/useFocusTrap";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapContainer, TileLayer, Marker, useMap } from "react-leaflet";
import { UserProfile, OrderItem, Dish, getUserCoins, Voucher, calculateVoucherDiscount, isVoucherExpired, canUserUseVoucher } from "../types";
import { X, ShoppingBag, MapPin, Phone, User, AlertTriangle, ShieldCheck, Heart, Edit2, Compass, Coins, Ticket, CheckCircle, Tag, ChevronDown, Gift, Check, Loader2, Info } from "lucide-react";
import { CHECKOUT_DRINKS } from "../data";
import { filterSameRestaurantDishes } from "../utils/cartUpsell";
import { LazyImage } from "./LazyImage";
import UserVouchersModal from "./UserVouchersModal";
import { doc, setDoc } from "firebase/firestore";
import { db, handleFirestoreError } from "../firebase";
import { getSavedAddresses, saveRecentAddress, SavedAddressEntry } from "../utils/savedAddresses";
import EasypaisaPaymentBox from "./EasypaisaPaymentBox";
import { RollingPrice } from "./CartMotionEffects";
import { DEFAULT_FOOD_RESTAURANT, WhatsappTabHandle } from "../utils/whatsappOrder";
import { deliveryFeeForSubtotal, deliveryFeesForRestaurant, deliveryFeeRuleTextForRestaurant, SMALL_ORDER_THRESHOLD_RS, MIN_ORDER_RS, MIN_ORDER_TEXT } from "../config/siteConfig";
import { trackInitiateCheckout } from "../utils/metaPixel";
import { isInAppBrowser } from "../utils/orderLocation";
import { useBodyScrollLock } from "../utils/useBodyScrollLock";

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
          ? "bg-emerald-50/90 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900/50"
          : "bg-zinc-50/90 dark:bg-white/[0.04] backdrop-blur-md border-zinc-200 dark:border-white/10"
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
              ? "bg-emerald-500 text-white"
              : "bg-zinc-900 dark:bg-white text-white dark:text-zinc-900"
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

const OSM_TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const CART_PIN_ICON = L.divIcon({
  html: `<div style="width:32px;height:32px;background:#E21B70;border-radius:9999px;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 10px rgba(0,0,0,.3);border:2px solid #fff"><svg style="width:18px;height:18px;fill:#fff" viewBox="0 0 24 24"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg></div>`,
  className: "",
  iconSize: [32, 32],
  iconAnchor: [16, 16],
});

// The cart slides in with an animation; re-measure the map once it settles
// so Leaflet tiles fill the box instead of rendering blank/grey.
function InvalidateSizeOnMount() {
  const map = useMap();
  useEffect(() => {
    const t = window.setTimeout(() => map.invalidateSize(), 350);
    return () => window.clearTimeout(t);
  }, [map]);
  return null;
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
    paymentMethod: "COD" | "Easypaisa" | "Pay on Appointment";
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
  const [paymentMethod, setPaymentMethod] = useState<"COD" | "Easypaisa">(() => {
    const saved = localStorage.getItem("dadu_preferred_payment");
    return saved === "Easypaisa" ? "Easypaisa" : "COD";
  });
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
    : sameRestaurantDrinkDishes.length > 0
      ? sameRestaurantDrinkDishes
      : CHECKOUT_DRINKS.map((drink) => ({
          ...drink,
          restaurantName: cartRestaurantName,
        }));
  const hasOwnRestaurantDrinks = sameRestaurantDrinkDishes.length > 0;

  const [isEditingAddress, setIsEditingAddress] = useState(!currentUser?.address);
  const [addressInput, setAddressInput] = useState(() => currentUser?.address || loadGuestCheckout().address);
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

  const totalFoodItemsPrice = cartItems.reduce((acc, item) => acc + item.price * item.quantity, 0);
  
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
    { id: "standard" as const, label: "Standard", eta: "25–35 min", feeNote: "Standard", enabled: true },
  ];
  const effectiveSpeed = "standard" as const;
  const showDeliveryPreferences =
    systemSettings?.leaveAtDoorEnabled !== false ||
    systemSettings?.messageOnArrivalEnabled !== false ||
    systemSettings?.cutleryEnabled !== false;
  const easypaisaTitle = systemSettings?.easypaisaTitle || "Ghulam Murtaza";
  const easypaisaNumber = systemSettings?.easypaisaNumber || "03277004471";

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

  // 3-step wizard navigation (mirrors GroceryCartDrawer).
  // Delivery-step validation uses this drawer's own rules/messages
  // (name, address >= 4 chars, GPS or manual address >= 6 chars, 11-digit phone).
  const validateDeliveryStep = (): string | null => {
    const trimmedName = (nameInput.trim() || currentUser?.name || "").trim();
    if (!trimmedName) return "Apna naam enter karein (Please enter your name).";
    const currentAddr = (addressInput.trim() || currentUser?.address || "").trim();
    if (!currentAddr || currentAddr.length < 4) return "Ghar ya shop ka delivery address enter karein.";
    const hasManualAddress = currentAddr.length >= 6;
    if (!userCoords && !hasManualAddress) {
      setIsEditingAddress(true);
      onRequireLocation?.();
      return "Aapka order sahi address par pahunche, is liye location zaroori hai. Apni location on karein ya complete Dadu address enter karein.";
    }
    const cleanPhone = (phoneInput || currentUser?.phone || "").replace(/\D/g, "");
    if (!/^03\d{9}$/.test(cleanPhone)) return "Mobile number sahi nahi hai — 11 digit ka number likhein, masalan 03XXXXXXXXX.";
    return null;
  };

  const handleNextFromBasket = () => {
    if (cartItems.length === 0) return;
    if (hasFood && totalFoodItemsPrice < MIN_ORDER_RS) {
      setCheckoutError(
        `${MIN_ORDER_TEXT} Abhi Rs. ${totalFoodItemsPrice} hai, Rs. ${MIN_ORDER_RS - totalFoodItemsPrice} ka aur add karein.`,
      );
      return;
    }
    setCheckoutError(null);
    onOrderLocationCheck?.();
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
  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    if (cartItems.length === 0) return;
    if (hasFood && totalFoodItemsPrice < MIN_ORDER_RS) {
      setCheckoutError(
        `${MIN_ORDER_TEXT} Abhi Rs. ${totalFoodItemsPrice} hai, Rs. ${MIN_ORDER_RS - totalFoodItemsPrice} ka aur add karein.`,
      );
      setWizardStep(1);
      return;
    }

    const trimmedName = (nameInput.trim() || currentUser?.name || "").trim();
    if (!trimmedName) {
      setCheckoutError("Apna naam enter karein (Please enter your name).");
      setWizardStep(2);
      return;
    }

    const currentAddr = (addressInput.trim() || currentUser?.address || "").trim();
    if (!currentAddr || currentAddr.length < 4) {
      setIsEditingAddress(true);
      setCheckoutError("Ghar ya shop ka delivery address enter karein.");
      setWizardStep(2);
      return;
    }

    setSubmitting(true);

    const finalName = trimmedName;
    const cleanPhoneInput = (phoneInput || currentUser?.phone || "").replace(/\D/g, "");
    if (!/^03\d{9}$/.test(cleanPhoneInput)) {
      setCheckoutError("Mobile number sahi nahi hai — 11 digit ka number likhein, masalan 03XXXXXXXXX.");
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
    const paymentMethodValue: "COD" | "Easypaisa" | "Pay on Appointment" =
      orderTypeValue === "service" && paymentMethod === "COD" ? "Pay on Appointment" : paymentMethod;

    // Strict location requirement: must have GPS coords OR valid entered/saved address
    const hasManualAddress = currentAddr.length >= 6;
    if (!userCoords && !hasManualAddress) {
      setCheckoutError("Aapka order sahi address par pahunche, is liye location zaroori hai. Apni location on karein ya complete Dadu address enter karein.");
      setSubmitting(false);
      onRequireLocation?.();
      setWizardStep(2);
      return;
    }

    // Strict Easypaisa receipt upload requirement
    if (paymentMethod === "Easypaisa" && !paymentReceiptUrl) {
      setCheckoutError("Easypaisa payment receipt screenshot/photo upload karna zaroori hai.");
      setSubmitting(false);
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
    let activeCoords: { latitude: number; longitude: number } | undefined =
      userCoords || undefined;
    if (
      !activeCoords &&
      typeof currentUser?.savedLocation?.lat === "number" &&
      typeof currentUser?.savedLocation?.lng === "number" &&
      // Purane code ki save ki hui nakli default pin asal ghar nahi hai.
      !(
        currentUser.savedLocation.lat === 26.7341 &&
        currentUser.savedLocation.lng === 67.7795
      )
    ) {
      activeCoords = {
        latitude: currentUser.savedLocation.lat,
        longitude: currentUser.savedLocation.lng,
      };
    }

    try {
      await onPlaceOrder({
        name: finalName,
        phone: finalPhone,
        location: {
          area: finalArea,
          street: finalStreet,
          lat: activeCoords?.latitude,
          lng: activeCoords?.longitude,
          googleMapsLink: activeCoords ? `https://maps.google.com/?q=${activeCoords.latitude},${activeCoords.longitude}` : undefined
        },
        paymentMethod: paymentMethodValue,
        paymentReceiptUrl: paymentMethod === "Easypaisa" ? (paymentReceiptUrl || undefined) : undefined,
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
      className="fixed inset-0 z-50 flex items-end justify-center md:items-stretch md:justify-end bg-black/60 backdrop-blur-[2px]"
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
        drag={isMobileSheet && !reducedMotion ? "y" : false}
        dragControls={sheetDragControls}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.45 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 110 || info.velocity.y > 520) onClose();
        }}
        className="w-full max-w-md bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 h-[92dvh] md:h-full rounded-t-3xl md:rounded-none flex flex-col shadow-2xl border-t md:border-t-0 md:border-l border-zinc-200 dark:border-zinc-800 will-change-transform overflow-hidden"
      >
        {/* Kheenchne wala handle (sirf mobile sheet par) */}
        <div
          onPointerDown={(e) => sheetDragControls.start(e)}
          className="md:hidden pt-2.5 pb-1 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing shrink-0 bg-white dark:bg-zinc-950"
          aria-hidden="true"
        >
          <span className="w-11 h-1.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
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
          className="p-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex items-center justify-between shadow-xs shrink-0"
        >
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[#D70F64]" />
            <h3 id="cart-drawer-heading" className="font-extrabold text-sm tracking-wide text-zinc-900 dark:text-zinc-100 uppercase">Your Food Cart</h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Close cart"
            className="w-11 h-11 shrink-0 flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-850 rounded-full transition-all duration-300 active:scale-[0.97] active:brightness-110 cursor-pointer text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-[#E21B70]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3-step wizard progress: Basket -> Delivery -> Payment.
            Completed steps are tappable to go back; future steps are locked. */}
        {cartItems.length > 0 && (
          <div className="px-4 py-2.5 bg-white dark:bg-zinc-950 border-b border-zinc-200/80 dark:border-zinc-800/80">
            <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider">
              {([
                { n: 1 as const, label: "1. Basket" },
                { n: 2 as const, label: "2. Delivery" },
                { n: 3 as const, label: "3. Payment" },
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
          className="flex-1 overflow-y-auto overscroll-contain p-4 bg-white dark:bg-zinc-950"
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
              <span className="mx-auto flex w-16 h-16 items-center justify-center rounded-full bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/10">
                <ShoppingBag className="w-7 h-7 text-[#D70F64]" aria-hidden="true" />
              </span>
              <p className="text-base font-black text-zinc-900 dark:text-zinc-100">
                Cart abhi khali hai
              </p>
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 leading-relaxed max-w-[280px] mx-auto">
                Pasandeeda khana chunein — 25–35 min me ghar par, paisay khana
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
                <div key={`${item.dishId}-${idx}`} className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-3.5 rounded-2xl shadow-xs transition-transform duration-300 md:hover:-translate-y-0.5">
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
                        <div className="flex items-center gap-1 select-none shrink-0 bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-0.5 rounded-full">
                          <button
                            onClick={() => onUpdateQuantity(item.dishId, item.quantity - 1)}
                            aria-label={`Decrease quantity of ${item.name}`}
                            className="w-8 h-8 rounded-full text-base bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 font-extrabold flex items-center justify-center cursor-pointer hover:bg-zinc-200 dark:hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-[#E21B70] transition-transform duration-180 active:scale-95"
                          >
                            -
                          </button>
                          <span className="text-sm font-black min-w-5 text-center text-zinc-800 dark:text-zinc-200 transition-all duration-200">{item.quantity}</span>
                          <button
                            onClick={() => onUpdateQuantity(item.dishId, item.quantity + 1)}
                            aria-label={`Increase quantity of ${item.name}`}
                            className="w-8 h-8 rounded-full text-base bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 font-extrabold flex items-center justify-center cursor-pointer hover:bg-zinc-200 dark:hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-[#E21B70] transition-transform duration-180 active:scale-95"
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

          {/* Popular with your order — sirf cart wale restaurant ke item.
              Us ke item na hon to section chhupa rahega, dusre
              restaurant se kabhi nahi bharega. */}
          {cartItems.length > 0 && wizardStep === 1 && sameRestaurantPopularDishes.length > 0 && onAddPopularDish && (
            <div className="bg-gradient-to-br from-[#E21B70]/5 to-white dark:to-zinc-900 border border-[#E21B70]/15 p-4 rounded-3xl mt-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-[#E21B70] flex items-center gap-1.5">
                  <span className="text-base">🔥</span> Popular with your order
                </span>
                <span className="bg-[#E21B70]/10 text-[#E21B70] text-[8px] font-black uppercase px-2 py-0.5 rounded-full">
                  Bestsellers
                </span>
              </div>
              <p className="text-[10px] text-zinc-500 dark:text-zinc-400 font-semibold leading-tight">
                {cartRestaurantName} ke popular items — tap + to add one to your order.
              </p>

              <div className="flex gap-3 overflow-x-auto pb-1 pr-3 scrollbar-none snap-x snap-mandatory">
                {sameRestaurantPopularDishes.map((dish, idx) => {
                  const alreadyInCart = cartItems.find(item => item.dishId === dish.id || item.baseDishId === dish.id);
                  const price = dish.discountPrice && dish.discountPrice > 0 && dish.discountPrice < dish.price ? dish.discountPrice : dish.price;
                  return (
                    <div
                      key={`${dish.id}-${idx}`}
                      className="bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-2.5 w-36 shrink-0 flex flex-col justify-between gap-2 snap-start hover:border-[#E21B70]/30 transition-all duration-300 md:hover:-translate-y-0.5"
                    >
                      <div className="relative h-20 rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-900 shrink-0">
                        <LazyImage
                          src={dish.imageUrl}
                          alt={dish.name}
                          className="w-full h-full"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute top-1 left-1 bg-black/60 backdrop-blur-xs text-[8px] font-black text-white px-1.5 py-0.5 rounded">
                          Rs. {price}
                        </div>
                      </div>

                      <div className="space-y-1 min-w-0 flex-1">
                        <h5 className="font-extrabold text-[11px] text-zinc-900 dark:text-zinc-100 truncate leading-tight">{dish.name}</h5>
                        <p className="text-[9px] text-zinc-500 dark:text-zinc-400 font-semibold truncate leading-none">{dish.restaurantName}</p>
                      </div>

                      {alreadyInCart ? (
                        <div className="flex items-center justify-between bg-[#E21B70]/10 border border-[#E21B70]/20 p-1 rounded-xl text-xs">
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(dish.id, alreadyInCart.quantity - 1)}
                            aria-label={`Decrease quantity of ${dish.name}`}
                            className="w-10 h-10 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 font-extrabold flex items-center justify-center cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-[#E21B70] transition-transform duration-180 active:scale-[0.97] active:brightness-110"
                          >
                            -
                          </button>
                          <span className="text-[10px] font-black text-zinc-800 dark:text-zinc-200 transition-all duration-200">{alreadyInCart.quantity}</span>
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(dish.id, alreadyInCart.quantity + 1)}
                            aria-label={`Increase quantity of ${dish.name}`}
                            className="w-10 h-10 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 font-extrabold flex items-center justify-center cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-[#E21B70] transition-transform duration-180 active:scale-[0.97] active:brightness-110"
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onAddPopularDish(dish)}
                          className="w-full min-h-[44px] bg-[#E21B70] hover:bg-[#C2145E] text-white py-1.5 rounded-xl font-black text-[9px] uppercase tracking-wider transition-transform duration-180 cursor-pointer text-center hover:scale-[1.02] active:scale-[0.97] active:brightness-110 relative overflow-hidden after:content-[''] after:absolute after:inset-0 after:rounded-[inherit] after:bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.45)_0%,rgba(255,255,255,0)_65%)] after:opacity-0 after:scale-50 after:transition-all after:duration-300 after:pointer-events-none active:after:opacity-100 active:after:scale-125 active:after:duration-100"
                        >
                          + Add Dish
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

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
                      className="bg-white dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-2.5 w-36 shrink-0 flex flex-col justify-between gap-2 snap-start hover:border-[#E21B70]/30 transition-all duration-300 md:hover:-translate-y-0.5"
                    >
                      <div className="relative h-20 rounded-xl overflow-hidden bg-white dark:bg-zinc-900 shrink-0">
                        <LazyImage 
                          src={drink.imageUrl} 
                          alt={drink.name} 
                          className="w-full h-full"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute top-1 left-1 bg-black/60 backdrop-blur-xs text-[8px] font-black text-white px-1.5 py-0.5 rounded">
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

          {/* Checkout address inputs flow */}
          {cartItems.length > 0 && wizardStep === 2 && (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4 rounded-3xl mt-6 space-y-4 shadow-3xs">
              <h4 className="text-xs font-black uppercase tracking-wider text-zinc-700 dark:text-zinc-300 border-b border-zinc-200 dark:border-zinc-800 pb-2 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#E21B70]" />
                Delivery Information Details
              </h4>

              <div className="space-y-2.5 pt-2">
                {currentUser ? (
                  <div className="space-y-3">
                    <div className="bg-white dark:bg-zinc-950 p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                      <span className="text-[10px] font-black uppercase text-zinc-500 dark:text-zinc-400 tracking-wider block">Customer Name</span>
                      <input
                        type="text"
                        value={nameInput}
                        onChange={(e) => {
                          setNameInput(e.target.value);
                          if (checkoutError) setCheckoutError(null);
                        }}
                        placeholder="Apna naam likhein (e.g. Ali Ahmed)..."
                        className="w-full bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 focus:border-[#E21B70] rounded-lg px-2.5 py-1.5 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none font-bold"
                      />
                    </div>

                    <div className="bg-white dark:bg-zinc-950 p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase text-zinc-500 dark:text-zinc-400 tracking-wider flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#E21B70]" />
                          Delivery Address
                        </span>
                        {!isEditingAddress && (
                          <button
                            type="button"
                            onClick={handleStartEditAddress}
                            className="flex items-center gap-1 text-[11px] font-black text-[#E21B70] hover:text-[#ff2b7f] hover:underline transition-all duration-300 active:scale-[0.97] cursor-pointer"
                          >
                            <Edit2 className="w-3 h-3" />
                            {currentUser.address ? "Change Address" : "Add Address"}
                          </button>
                        )}
                      </div>

                      {addressSaveSuccess && (
                        <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold flex items-center gap-1.5 animate-fade-in">
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          Address updated in database successfully!
                        </div>
                      )}

                      {isEditingAddress ? (
                        <div className="space-y-2 pt-1 animate-fade-in">
                          {/* Quick Address Tag Selector */}
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {(["Ghar", "Dukan / Office", "Hostel", "Other"] as SavedAddressEntry["label"][]).map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => setAddressLabel(tag)}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition-all duration-300 active:scale-[0.97] active:brightness-110 cursor-pointer border ${
                                  addressLabel === tag
                                    ? "bg-[#E21B70] text-white border-[#E21B70]"
                                    : "bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-white"
                                }`}
                              >
                                {tag === "Ghar" ? "🏠 Ghar" : tag === "Dukan / Office" ? "🏪 Dukan / Office" : tag === "Hostel" ? "🎓 Hostel" : "📍 Other"}
                              </button>
                            ))}
                          </div>
                          <textarea
                            value={addressInput}
                            onChange={(e) => {
                              setAddressInput(e.target.value);
                              if (addressError) setAddressError(null);
                              if (checkoutError) setCheckoutError(null);
                            }}
                            placeholder="Enter full delivery address (House/Shop #, Street, Area, Dadu)..."
                            rows={3}
                            className="w-full bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 focus:border-[#E21B70] rounded-xl p-2.5 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none resize-none font-medium leading-relaxed"
                          />
                          {addressError && (
                            <p className="text-[10.5px] text-rose-400 font-semibold">{addressError}</p>
                          )}
                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setIsEditingAddress(false);
                                setAddressError(null);
                              }}
                              disabled={isSavingAddress}
                              className="min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-bold text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 transition-all duration-300 active:scale-[0.97] active:brightness-110 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={handleSaveAddress}
                              disabled={isSavingAddress}
                              className="min-h-[44px] px-4 py-1.5 rounded-lg text-xs font-black text-white bg-[#E21B70] hover:bg-[#C2145E] shadow-md shadow-[#E21B70]/20 transition-all duration-300 active:scale-[0.97] active:brightness-110 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 relative overflow-hidden after:content-[''] after:absolute after:inset-0 after:rounded-[inherit] after:bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.45)_0%,rgba(255,255,255,0)_65%)] after:opacity-0 after:scale-50 after:transition-all after:duration-300 after:pointer-events-none active:after:opacity-100 active:after:scale-125 active:after:duration-100"
                            >
                              {isSavingAddress ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  Saving...
                                </>
                              ) : (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  Save & Update
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      ) : currentUser.address ? (
                        <p className="text-xs text-zinc-800 dark:text-zinc-200 font-bold leading-normal bg-zinc-200/70 dark:bg-zinc-900/60 p-2 rounded-lg border border-zinc-200 dark:border-zinc-850">
                          {currentUser.address}
                        </p>
                      ) : (
                        <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-bold space-y-1">
                          <p>No address assigned yet!</p>
                          <button
                            type="button"
                            onClick={handleStartEditAddress}
                            className="text-[11px] underline font-black text-rose-600 dark:text-white cursor-pointer"
                          >
                            + Click here to add your delivery address
                          </button>
                        </div>
                      )}

                      {/* 1-Tap Saved Recent Addresses */}
                      {savedAddresses.length > 0 && (
                        <div className="pt-1.5 space-y-1.5 border-t border-zinc-200/80 dark:border-zinc-800/80">
                          <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-500 block">
                            1-Tap Saved Addresses
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {savedAddresses.map((entry, idx) => {
                              const isActive =
                                (currentUser.address || "").trim().toLowerCase() ===
                                entry.address.trim().toLowerCase();
                              const icon =
                                entry.label === "Ghar"
                                  ? "🏠"
                                  : entry.label === "Dukan / Office"
                                    ? "🏪"
                                    : entry.label === "Hostel"
                                      ? "🎓"
                                      : "📍";
                              return (
                                <button
                                  key={`${entry.label}-${idx}`}
                                  type="button"
                                  disabled={isSavingAddress}
                                  onClick={() => handleQuickSelectSavedAddress(entry)}
                                  title={entry.address}
                                  className={`max-w-full text-left px-2.5 py-1.5 rounded-xl text-[10.5px] font-bold transition-all duration-300 active:scale-[0.97] active:brightness-110 cursor-pointer flex items-center gap-1.5 border ${
                                    isActive
                                      ? "bg-[#E21B70]/15 border-[#E21B70]/60 text-pink-700 dark:text-pink-200"
                                      : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600"
                                  }`}
                                >
                                  <span>{icon}</span>
                                  <span className="font-black text-zinc-900 dark:text-white shrink-0">{entry.label}:</span>
                                  <span className="truncate max-w-[140px] text-zinc-500 dark:text-zinc-400">{entry.address}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="bg-[#E21B70]/10 border border-[#E21B70]/30 p-3 rounded-xl">
                      <p className="text-xs font-black text-zinc-900 dark:text-zinc-100">Login ki zaroorat nahi hai</p>
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-400 font-semibold mt-0.5">
                        Sirf naam, mobile number aur address likhein — order WhatsApp par chala jayega, paisay ghar par (COD).
                      </p>
                      <button
                        type="button"
                        onClick={onOpenAuth}
                        className="text-[11px] font-black text-[#E21B70] hover:underline cursor-pointer mt-1"
                      >
                        Pehle se account hai? Login karein
                      </button>
                    </div>
                    <div className="bg-white dark:bg-zinc-950 p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                      <span className="text-[10px] font-black uppercase text-zinc-500 dark:text-zinc-400 tracking-wider block">Aapka Naam *</span>
                      <input
                        type="text"
                        value={nameInput}
                        onChange={(e) => {
                          setNameInput(e.target.value);
                          if (checkoutError) setCheckoutError(null);
                        }}
                        placeholder="Apna naam likhein (e.g. Ali Ahmed)..."
                        className="w-full bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 focus:border-[#E21B70] rounded-lg px-2.5 py-2 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none font-bold"
                      />
                    </div>
                    <div className="bg-white dark:bg-zinc-950 p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                      <span className="text-[10px] font-black uppercase text-zinc-500 dark:text-zinc-400 tracking-wider flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#E21B70]" />
                        Delivery Address *
                      </span>
                      <textarea
                        value={addressInput}
                        onChange={(e) => {
                          setAddressInput(e.target.value);
                          if (checkoutError) setCheckoutError(null);
                        }}
                        placeholder="Ghar/shop ka poora address likhein (House/Shop #, Street, Area, Dadu)..."
                        rows={3}
                        className="w-full bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 focus:border-[#E21B70] rounded-xl p-2.5 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none resize-none font-medium leading-relaxed"
                      />
                    </div>
                  </div>
                )}

                {userCoords ? (
                  <div className="bg-white dark:bg-zinc-950 border border-emerald-500/30 rounded-xl overflow-hidden relative">
                    {/* Real Map Preview (Leaflet + OpenStreetMap) */}
                    <div className="h-24 w-full relative overflow-hidden">
                      <MapContainer
                        center={[userCoords.latitude, userCoords.longitude]}
                        zoom={15}
                        zoomControl={false}
                        dragging={false}
                        scrollWheelZoom={false}
                        doubleClickZoom={false}
                        touchZoom={false}
                        keyboard={false}
                        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 0 }}
                      >
                        <TileLayer url={OSM_TILE_URL} attribution={OSM_ATTRIBUTION} />
                        <Marker position={[userCoords.latitude, userCoords.longitude]} icon={CART_PIN_ICON} />
                        <InvalidateSizeOnMount />
                      </MapContainer>
                    </div>
                    <div className="p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-bold text-[10px] uppercase tracking-wider mb-1">
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                            Location coordinates attached
                          </div>
                          <p className="text-zinc-800 dark:text-zinc-200 text-xs font-bold">{currentUser?.savedLocation?.area || currentUser?.address?.split(',')[0]?.trim() || "Location detected"}</p>
                          <p className="text-zinc-500 dark:text-zinc-400 text-[10px]">{currentUser?.savedLocation?.street || currentUser?.address?.split(',')[1]?.trim() || "Auto-filled"}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-3.5 rounded-xl flex flex-col items-center text-center gap-2">
                    <MapPin className={`w-5 h-5 ${locationTimedOut ? "text-[#E21B70]" : "text-zinc-500 dark:text-zinc-400 animate-pulse"}`} />
                    <p className="text-zinc-800 dark:text-zinc-200 text-xs font-bold">
                      {locationTimedOut
                        ? "GPS unavailable — proceed smoothly with your manual Dadu address!"
                        : "Checking optional GPS signal..."}
                    </p>
                    <button
                      type="button"
                      onClick={handleStartEditAddress}
                      className="text-[11px] font-black text-[#E21B70] hover:underline cursor-pointer"
                    >
                      Enter / Edit Delivery Address Manually
                    </button>
                  </div>
                )}

                {/* Editable Contact Phone Number */}
                <div className="bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-3.5 rounded-xl space-y-2">
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#E21B70]" /> Contact Phone Number *
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={phoneInput}
                    onChange={(e) => {
                      let digits = e.target.value.replace(/\D/g, "");
                      if (digits.startsWith("92")) digits = "0" + digits.slice(2);
                      setPhoneInput(digits.slice(0, 11));
                    }}
                    placeholder="03XX-XXXXXXX"
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 text-xs font-bold focus:outline-none focus:border-[#E21B70]"
                  />
                </div>

                {/* Delivery Timing / Speed / Preferences / Rider Tip sections removed (owner request) — defaults stay ASAP, standard, tip Rs. 0, preferences off. */}
              </div>

            </div>
          )}

          {/* Diagnostic Visitation Note for Pure Home Services ordered to omit Food terms */}
          {cartItems.length > 0 && wizardStep === 2 && hasService && (
            <div className="bg-amber-100 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-900/40 text-amber-600 dark:text-amber-500 text-xs p-3.5 rounded-3xl mt-4 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
              <div>
                <span className="font-extrabold block">⚠️ Visitation & Checkup Note:</span>
                <p className="text-[10.5px] text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed font-semibold">
                  The Rs. 500 charge is purely the diagnostic/visitation fee (Aane ke charges). Complete material and secondary repair estimates will be evaluated and quoted on-site by the technician once they inspect the job at your home.
                </p>
              </div>
            </div>
          )}

          {/* Step 3 — Payment: method + receipt, offers, pricing summary */}
          {cartItems.length > 0 && wizardStep === 3 && (
            <div className="space-y-4">
              {/* Payment Method Selector (ONLY Cash on Delivery & Easypaisa) */}
              <div className="bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-3.5 rounded-xl space-y-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
                  Payment Method
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(["COD", "Easypaisa"] as const).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => {
                        setPaymentMethod(method);
                        setCheckoutError(null);
                        localStorage.setItem("dadu_preferred_payment", method);
                      }}
                      aria-pressed={paymentMethod === method}
                      className={`min-h-[44px] py-2.5 px-3 rounded-xl text-xs font-extrabold border transition-all duration-300 active:scale-[0.97] active:brightness-110 cursor-pointer ${
                        paymentMethod === method
                          ? "bg-[#D70F64] border-[#D70F64] text-white shadow-sm"
                          : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600"
                      }`}
                    >
                      {method === "COD" ? "💵 Cash on Delivery" : "📱 Easypaisa"}
                    </button>
                  ))}
                </div>
                {paymentMethod === "Easypaisa" && (
                  <EasypaisaPaymentBox
                    receiptUrl={paymentReceiptUrl}
                    onReceiptChange={setPaymentReceiptUrl}
                    amount={grandTotal}
                    accountTitle={easypaisaTitle}
                    accountNumber={easypaisaNumber}
                  />
                )}
              </div>
              {hasFood && <DeliveryFeeProgress subtotal={totalFoodItemsPrice} smallOrderFee={cartDeliveryFees.smallOrderFee} standardFee={cartDeliveryFees.standardFee} />}

              {/* 1-TAP AUTO-APPLY BEST VOUCHER BANNER */}
              {!appliedVoucher && (() => {
                const eligibleFoodVouchers = allVouchers
                  .filter((v) => {
                    const elig = canUserUseVoucher(v, currentUser?.uid);
                    if (!elig.allowed) return false;
                    if (v.applicableType === "grocery_only") return false;
                    if (v.applicableType === "restaurant" && v.applicableRestaurant) {
                      const matchRest = cartItems.some(
                        (i) => i.restaurantName?.toLowerCase() === v.applicableRestaurant?.toLowerCase()
                      );
                      if (!matchRest) return false;
                    }
                    if (v.minOrderAmount && totalFoodItemsPrice < v.minOrderAmount) return false;
                    return calculateVoucherDiscount(v, totalFoodItemsPrice) > 0;
                  })
                  .sort(
                    (a, b) =>
                      calculateVoucherDiscount(b, totalFoodItemsPrice) -
                      calculateVoucherDiscount(a, totalFoodItemsPrice)
                  );

                const bestVoucher = eligibleFoodVouchers[0];
                if (!bestVoucher) return null;
                const bestSave = calculateVoucherDiscount(bestVoucher, totalFoodItemsPrice);

                return (
                  <div className="bg-gradient-to-r from-[#E21B70]/20 via-pink-600/15 to-amber-500/15 border border-[#E21B70]/40 rounded-2xl p-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-xl bg-[#E21B70] text-white flex items-center justify-center shrink-0 shadow-sm">
                        <Ticket className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-black text-zinc-900 dark:text-white truncate">
                          Save Rs. {bestSave} with <span className="font-mono text-[#D70F64] dark:text-pink-300">{bestVoucher.code}</span>
                        </p>
                        <p className="text-[9.5px] text-zinc-700 dark:text-zinc-300 truncate">
                          {bestVoucher.successMessage || "Instant promo discount available!"}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleApplyVoucher(bestVoucher)}
                      className="bg-[#E21B70] hover:bg-[#C2145E] text-white text-[10px] font-black uppercase tracking-wider px-3 py-1.5 rounded-xl shrink-0 shadow-md shadow-[#E21B70]/25 cursor-pointer transition-all duration-300 active:scale-[0.97] active:brightness-110 relative overflow-hidden after:content-[''] after:absolute after:inset-0 after:rounded-[inherit] after:bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.45)_0%,rgba(255,255,255,0)_65%)] after:opacity-0 after:scale-50 after:transition-all after:duration-300 after:pointer-events-none active:after:opacity-100 active:after:scale-125 active:after:duration-100"
                    >
                      1-Tap Apply
                    </button>
                  </div>
                );
              })()}

              {/* BENEFIT / OFFERS & DISCOUNTS COLLAPSIBLE BOX */}
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden transition-all duration-300">
                {/* Box Click Trigger */}
                <button
                  type="button"
                  onClick={() => setIsBenefitsOpen(!isBenefitsOpen)}
                  aria-expanded={isBenefitsOpen}
                  className="w-full min-h-[48px] p-3 flex items-center justify-between gap-2.5 text-left hover:bg-zinc-100/70 dark:hover:bg-zinc-850/60 transition cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#E21B70]/20 via-pink-500/10 to-amber-500/20 border border-[#E21B70]/30 flex items-center justify-center shrink-0 shadow-inner">
                      <Tag className="w-4 h-4 text-[#E21B70]" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-black text-zinc-900 dark:text-white tracking-wide">
                          Offers & Benefits
                        </span>
                        {(appliedVoucher || (useCoins && coinsDeducted > 0)) ? (
                          <span className="bg-emerald-500/20 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-[9px] font-black px-2 py-0.5 rounded-full animate-pulse">
                            Rs. {voucherDiscount + coinsDeducted} Saved
                          </span>
                        ) : (
                          <span className="bg-[#E21B70]/15 border border-[#E21B70]/25 text-[#D70F64] dark:text-pink-400 text-[9px] font-extrabold px-1.5 py-0.5 rounded-md">
                            Vouchers & Coins
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium truncate mt-0.5">
                        {appliedVoucher && useCoins
                          ? `Voucher: ${appliedVoucher.code} + 🪙 ${coinsDeducted} Coins Active`
                          : appliedVoucher
                          ? `Applied: ${appliedVoucher.code} (-Rs. ${voucherDiscount})`
                          : useCoins
                          ? `🪙 ${coinsDeducted} Coins Applied (-Rs. ${coinsDeducted})`
                          : "Tap to apply voucher code or redeem coins"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 hidden sm:inline">
                      {isBenefitsOpen ? "Close" : "Open"}
                    </span>
                    <div className={`w-6 h-6 rounded-full bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center text-zinc-500 dark:text-zinc-400 transition-transform duration-300 ${isBenefitsOpen ? "rotate-180 text-white bg-[#E21B70]" : ""}`}>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </div>
                  </div>
                </button>

                {/* Inside Benefit Box (Shown when open) */}
                {isBenefitsOpen && (
                  <div className="p-3 pt-2.5 border-t border-zinc-200 dark:border-zinc-800 space-y-3 bg-zinc-100/70 dark:bg-zinc-950/60">
                    {/* VOUCHER / DISCOUNT CODE SECTION */}
                    <div className="bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs font-black text-[#D70F64] dark:text-pink-400">
                          <Ticket className="w-3.5 h-3.5 text-[#E21B70]" />
                          <span>Promo Voucher</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsVouchersModalOpen(true)}
                          className="text-[10.5px] font-black text-[#E21B70] hover:text-[#C2145E] dark:hover:text-pink-300 underline cursor-pointer"
                        >
                          View My Vouchers 🎟️
                        </button>
                      </div>

                      {appliedVoucher ? (
                        <div className="bg-pink-500/10 border border-[#E21B70]/30 rounded-xl p-2.5 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-black text-xs text-zinc-900 dark:text-white">{appliedVoucher.code}</span>
                                <span className="bg-[#E21B70] text-white text-[9px] font-black px-1.5 py-0.2 rounded-md">
                                  Rs. {voucherDiscount} OFF
                                </span>
                              </div>
                              <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block">{appliedVoucher.title}</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={handleRemoveVoucher}
                            className="text-xs text-rose-400 hover:text-rose-500 dark:hover:text-rose-300 font-bold px-2 py-1 bg-rose-500/10 rounded-lg cursor-pointer transition-transform duration-180 active:scale-[0.97] active:brightness-110"
                          >
                            Remove
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2">
                            <div className="relative flex-1">
                              <Tag className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                              <input
                                type="text"
                                placeholder="ENTER PROMO CODE"
                                value={voucherInputCode}
                                onChange={(e) => setVoucherInputCode(e.target.value.toUpperCase())}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleApplyVoucher(voucherInputCode);
                                  }
                                }}
                                className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl pl-8 pr-3 py-2 text-xs font-mono font-bold text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-[#E21B70] uppercase"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => handleApplyVoucher(voucherInputCode)}
                              className="min-h-[44px] bg-[#E21B70] hover:bg-[#C2145E] text-white text-xs font-black px-3.5 py-2 rounded-xl transition-all duration-300 active:scale-[0.97] active:brightness-110 cursor-pointer relative overflow-hidden after:content-[''] after:absolute after:inset-0 after:rounded-[inherit] after:bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.45)_0%,rgba(255,255,255,0)_65%)] after:opacity-0 after:scale-50 after:transition-all after:duration-300 after:pointer-events-none active:after:opacity-100 active:after:scale-125 active:after:duration-100"
                            >
                              Apply
                            </button>
                          </div>
                          {voucherError && (
                            <p className="text-[10px] text-rose-400 font-semibold">{voucherError}</p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Policy banner for 1 offer limit */}
                    <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[9.5px] text-zinc-500 dark:text-zinc-400">
                      <Info className="w-3 h-3 text-[#D70F64] dark:text-pink-400 shrink-0" />
                      <span>Ek order par sirf 1 offer lag sakti hai (Voucher <strong>ya</strong> Coin Discount).</span>
                    </div>

                    {/* Coin Benefit Section - Rendered ONLY if enabled by admin and user has coins */}
                    {isLoyaltyEnabledForFood && maxAllowedCoinsByAdmin > 0 && userCoins > 0 && (
                      <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/15 to-amber-600/10 border border-amber-500/30 rounded-xl p-3 space-y-2.5 animate-fade-in text-left shadow-sm">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0 shadow-inner">
                              <Coins className="w-4 h-4 text-amber-600 dark:text-amber-400 animate-pulse" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-black text-amber-600 dark:text-amber-300 truncate">
                                  🪙 Coin Benefit Discount
                                </span>
                                <span className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-full ${useCoins && !appliedVoucher ? 'bg-amber-400 text-zinc-950' : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'}`}>
                                  {useCoins && !appliedVoucher ? `Rs. ${maxCoinsUsable} OFF` : 'OFF'}
                                </span>
                              </div>
                              <span className="text-[10px] text-amber-600/90 dark:text-amber-400/90 font-bold block truncate mt-0.5">
                                Wallet: <span className="font-mono font-black text-amber-600 dark:text-amber-300">{userCoins} Coins</span> (1 Coin = Rs. 1)
                              </span>
                            </div>
                          </div>

                          {/* Toggle Switch */}
                          <button
                            type="button"
                            onClick={handleToggleCoins}
                            role="switch"
                            aria-checked={useCoins && !appliedVoucher}
                            aria-label="Use coins for discount"
                            className={`w-11 h-6 rounded-full transition-colors duration-300 relative cursor-pointer outline-none shrink-0 border ${
                              useCoins && !appliedVoucher ? "bg-amber-500 border-amber-400 shadow-md shadow-amber-500/20" : "bg-zinc-200 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700"
                            }`}
                          >
                            <span
                              className={`absolute top-0.5 left-0.5 w-4.5 h-4.5 rounded-full bg-white shadow-md transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center justify-center text-[9px] font-black ${
                                useCoins && !appliedVoucher ? "transform translate-x-5 text-amber-600" : "text-zinc-500 dark:text-zinc-500"
                              }`}
                            >
                              {useCoins && !appliedVoucher ? "✓" : ""}
                            </span>
                          </button>
                        </div>

                        {/* Admin settings info row */}
                        <div className="pt-2 border-t border-amber-500/20 flex items-center justify-between text-[10px] text-amber-600/80 dark:text-amber-300/80 font-semibold">
                          <span>
                            ⚡ Admin Max Limit: <strong className="text-amber-600 dark:text-amber-300 font-mono">Rs. {maxAllowedCoinsByAdmin}</strong>
                          </span>
                          <span className="text-amber-600 dark:text-amber-400 font-bold">
                            {useCoins && !appliedVoucher ? `Applied: Rs. ${coinsDeducted}` : `Available: Rs. ${maxCoinsUsable}`}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Real-time Loyalty Cashback Earning Banner - Rendered ONLY if enabled by admin */}
                    {loyaltyEarnEnabled && loyaltyEarnVal > 0 && (
                      <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-between text-left text-xs animate-fade-in shadow-xs">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-500/35 flex items-center justify-center shrink-0">
                            <Coins className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 animate-bounce" />
                          </div>
                          <div>
                            {grandTotal >= loyaltyMinOrder ? (
                              <>
                                <span className="text-xs font-black text-emerald-600 dark:text-emerald-300 block">
                                  🎉 Cashback: <span className="text-emerald-700 dark:text-emerald-200 font-mono font-black">+{estimatedCoinsEarned} Coins</span>
                                </span>
                                <span className="text-[10px] text-emerald-600/90 dark:text-emerald-400/90 font-medium block mt-0.5">
                                  {loyaltyEarnType === "fixed" 
                                    ? `Flat ${loyaltyEarnVal} Coins (Rs. ${estimatedCoinsEarned} Cashback)` 
                                    : `${loyaltyEarnVal}% Cashback on Order (Rs. ${estimatedCoinsEarned})`}
                                </span>
                              </>
                            ) : (
                              <>
                                <span className="text-xs font-black text-amber-600 dark:text-amber-300 block">
                                  💡 Rs. {loyaltyMinOrder - Math.floor(grandTotal)} Ka Aur Order Karein
                                </span>
                                <span className="text-[10px] text-amber-600/90 dark:text-amber-400/90 font-medium block mt-0.5">
                                  Min order Rs. {loyaltyMinOrder} par +{loyaltyEarnType === 'fixed' ? `${loyaltyEarnVal} Coins` : `${loyaltyEarnVal}% Coins`} cashback!
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-1.5 text-xs text-zinc-500 dark:text-zinc-400 font-semibold mt-4">
                <div className="flex justify-between">
                  <span>Items Subtotal:</span>
                  <span className="text-zinc-900 dark:text-zinc-100 font-extrabold font-mono">Rs. {totalFoodItemsPrice}</span>
                </div>

                {appliedVoucher && voucherDiscount > 0 && (
                  <div className="flex justify-between text-[#D70F64] dark:text-pink-400">
                    <span>Voucher Discount ({appliedVoucher.code}):</span>
                    <span className="font-extrabold font-mono">- Rs. {voucherDiscount}</span>
                  </div>
                )}

                {useCoins && coinsDeducted > 0 && (
                  <div className="flex justify-between text-amber-600 dark:text-amber-400">
                    <span>Coin Benefit Discount:</span>
                    <span className="font-extrabold font-mono">- Rs. {coinsDeducted}</span>
                  </div>
                )}

                <div className="flex justify-between">
                  <span>Delivery Charge:</span>
                  <span className="text-zinc-900 dark:text-zinc-100 font-extrabold">
                    {hasFood ? (
                      <span className="font-mono">Rs. {finalDeliveryFee}</span>
                    ) : (
                      <span className="font-mono">Rs. 0 (Home Service)</span>
                    )}
                  </span>
                </div>
                {hasFood && (
                  <p className="text-[10.5px] leading-snug text-zinc-400 dark:text-zinc-500">{deliveryFeeRuleTextForRestaurant(cartRestaurantName, cartFeeOverride)}</p>
                )}
                {nightSurcharge > 0 && (
                  <div className="flex justify-between">
                    <span>Night Surcharge +Rs. {nightSurcharge}</span>
                    <span className="text-zinc-900 dark:text-zinc-100 font-extrabold font-mono">Rs. {nightSurcharge}</span>
                  </div>
                )}
                {siteTax > 0 && (
                  <div className="flex justify-between">
                    <span>Site Tax:</span>
                    <span className="text-zinc-900 dark:text-zinc-100 font-extrabold font-mono">Rs. {siteTax}</span>
                  </div>
                )}
                {riderTip > 0 && (
                  <div className="flex justify-between">
                    <span>Rider Tip:</span>
                    <span className="text-zinc-900 dark:text-zinc-100 font-extrabold font-mono">Rs. {riderTip}</span>
                  </div>
                )}
                <div className="flex justify-between text-zinc-900 dark:text-zinc-100 text-sm font-black border-t border-zinc-200 dark:border-zinc-800 pt-2.5">
                  <span>Grand Total ({paymentMethod}):</span>
                  <span className="text-[#D70F64] text-base font-bold font-mono">
                    <RollingPrice value={grandTotal} prefix="Rs. " />
                  </span>
                </div>
              </div>
            </div>
          )}
          </motion.div>
        </div>

        {/* Sticky wizard footer — Back / Next / Submit always visible, never scrolled away */}
        {cartItems.length > 0 && (
          <div className="p-4 bg-white dark:bg-zinc-950 border-t border-zinc-200 dark:border-zinc-800 space-y-3 shrink-0">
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
                <div className="flex justify-between text-xs text-zinc-500 dark:text-zinc-400 font-semibold">
                  <span>Items Subtotal:</span>
                  <span className="text-zinc-900 dark:text-zinc-100 font-extrabold font-mono">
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
            {wizardStep === 2 && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleBackToBasket}
                  aria-label="Back to basket"
                  className="min-h-[48px] px-5 rounded-2xl border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 font-black uppercase text-xs tracking-wider bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all duration-300 active:scale-[0.97] active:brightness-110 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E21B70]"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  onClick={handleNextFromDelivery}
                  className="flex-1 min-h-[48px] btn-pink relative overflow-hidden after:content-[''] after:absolute after:inset-0 after:rounded-[inherit] after:bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.45)_0%,rgba(255,255,255,0)_65%)] after:opacity-0 after:scale-50 after:transition-all after:duration-300 after:pointer-events-none active:after:opacity-100 active:after:scale-125 active:after:duration-100 text-white py-3.5 rounded-2xl font-black uppercase text-xs tracking-wider shadow-md transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.97] active:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E21B70]"
                >
                  Proceed to Payment →
                </button>
              </div>
            )}
            {wizardStep === 3 && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleBackToDelivery}
                  aria-label="Back to delivery details"
                  className="min-h-[48px] px-5 rounded-2xl border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 font-black uppercase text-xs tracking-wider bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all duration-300 active:scale-[0.97] active:brightness-110 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E21B70]"
                >
                  ← Back
                </button>
                <button
                  onClick={handleSubmitOrder}
                  disabled={submitting || !orderingEnabled}
                  aria-busy={submitting}
                  className="flex-1 min-h-[48px] btn-pink relative overflow-hidden after:content-[''] after:absolute after:inset-0 after:rounded-[inherit] after:bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.45)_0%,rgba(255,255,255,0)_65%)] after:opacity-0 after:scale-50 after:transition-all after:duration-300 after:pointer-events-none active:after:opacity-100 active:after:scale-125 active:after:duration-100 text-white py-3.5 rounded-2xl font-black uppercase text-xs tracking-wider shadow-md transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75 active:scale-[0.97] active:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E21B70]"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Placing Order...
                    </>
                  ) : !orderingEnabled ? (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      Ordering Band Hai
                    </>
                  ) : paymentMethod === "Easypaisa" ? (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>Submit Easypaisa Order • <RollingPrice value={grandTotal} prefix="Rs. " /></span>
                    </>
                  ) : isScheduled ? (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>Schedule Order • <RollingPrice value={grandTotal} prefix="Rs. " /></span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>Place Order • <RollingPrice value={grandTotal} prefix="Rs. " /></span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}

      </motion.div>

      {/* USER VOUCHERS MODAL */}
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
