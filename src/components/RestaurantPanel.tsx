import React, { useEffect, useMemo, useRef, useState } from "react";
import { useBackStackLayer } from "../hooks/useBackStack";
import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from "firebase/auth";
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BellOff,
  Bike,
  CalendarDays,
  ChefHat,
  MapPin,
  PackageCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  EyeOff,
  ImagePlus,
  KeyRound,
  Loader2,
  LogOut,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Power,
  RefreshCw,
  Save,
  Search,
  Settings,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { auth, cleanObject, db } from "../firebase";
import ApkDownloadPopup from "./ApkDownloadPopup";
import type { Dish, Order, SystemSettings, UserProfile } from "../types";
import {
  formatTime12h,
  nowMinutesPKT,
  restaurantHoursPKT,
  restaurantHoursText,
} from "../config/siteConfig";
import { recordCatalogChange } from "../utils/catalogDelta";
import { resolveRestaurantWhatsAppNumber } from "../utils/whatsappOrder";
import {
  compressRestaurantImage,
  type CompressedRestaurantImage,
} from "../utils/imageCompressor";

/**
 * Restaurant Panel — restaurant ki apni ID se khulta hai (role "restaurant").
 *
 * Sirf ye kaam, is se zyada kuch nahi:
 *  1. Dukaan Khuli/Band (settings/delivery_config ke restaurantStatuses
 *     me apne naam ka isTemporarilyUnavailable).
 *  2. Apne orders: naya order aaye to ring wali ghanti, Order Accept,
 *     Banana Shuru, Rider Ko De Diya, Delivery Ho Gayi — status yahin
 *     se badalta hai (order WhatsApp par bhi aata rahega). Aaj/kal/
 *     hafta/mahina/total orders aur income bhi yahin dikhti hai.
 *  3. Apne items: price (size wale ki size price bhi), Chalu/Band, naya
 *     item ADD, naam/description/category/tasveer badalna, aur apna item
 *     DELETE (confirm ke saath). Save admin wale tareeke se hota hai:
 *     menu/{id} doc + catalog delta, taake customer ko tabdeeli jald
 *     dikhe. Bundled item ka menu doc pehle se na ho to poora item likh
 *     kar doc ban jata hai; bundled item delete ho to delta tombstone
 *     (a="delete") usay customer se chhupa deta hai. Tasveer upload
 *     browser me hi auto-compress hoti hai (640px, WebP/JPEG, target
 *     50KB se kam) aur data URL ban kar menu doc me save hoti hai —
 *     admin wali tasveeron ka bhi yehi tareeka hai, Storage nahi hai.
 *  4. Apna WhatsApp number dekhna/badlana.
 *  5. Apna password badalna (purana password de kar, Firebase Auth
 *     reauthenticate + updatePassword).
 *
 * Dusre restaurant ka kuch nahi dikhta: items aur orders apne
 * restaurantName se filter hote hain, aur firestore.rules bhi yehi
 * rok lagate hain (rules Firebase console se malik ko deploy karne hain).
 */

interface RestaurantPanelProps {
  currentUser: UserProfile;
  dishes: Dish[];
  deliverySettings: SystemSettings;
  onLogout: () => void;
  onClose: () => void;
}

interface ItemEdit {
  price: string;
  sizePrices: string[];
  isAvailable: boolean;
}

function orderMs(order: Order): number {
  const raw: any = order.createdAt;
  if (!raw) return 0;
  if (typeof raw.toDate === "function") return raw.toDate().getTime();
  if (typeof raw.seconds === "number") return raw.seconds * 1000;
  if (typeof raw === "number") return raw;
  if (typeof raw === "string") {
    const t = Date.parse(raw);
    return Number.isNaN(t) ? 0 : t;
  }
  return 0;
}

/** Pakistan time me aaj ki tareekh "2026-12-22" shakal me. */
function pktDateKey(ms: number): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Karachi",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toDateString();
  }
}

/** "18:00" -> 1080 (aadhi raat se minute). Ghalat shakal par null. */
function hhmmToMinutes(hhmm?: string | null): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || "").trim());
  if (!m) return null;
  return (Number(m[1]) % 24) * 60 + Number(m[2]);
}

/**
 * Timing ke andar hai ya nahi (Pakistan time). Aadhi raat paar wali
 * timing (masalan 6:00 PM – 3:00 AM, ya 4:00 PM – 12:00 AM) bhi sahi:
 * band hone ka waqt khulne se pehle ho to "khulne ke baad YA band
 * hone se pehle" wala hisab lagta hai. Maloom timing na ho to true —
 * purana behavior (sirf switch) rehta hai.
 */
function isWithinShopTiming(
  restaurantName: string,
  nowMin: number,
): boolean {
  const hours = restaurantHoursPKT(restaurantName);
  const openMin = hhmmToMinutes(hours?.open);
  const closeMin = hhmmToMinutes(hours?.close);
  if (openMin === null || closeMin === null || openMin === closeMin)
    return true;
  return openMin < closeMin
    ? nowMin >= openMin && nowMin < closeMin
    : nowMin >= openMin || nowMin < closeMin;
}

function formatOrderTime(ms: number): string {
  if (!ms) return "Time nahi likha";
  try {
    return new Intl.DateTimeFormat("en-PK", {
      timeZone: "Asia/Karachi",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

/** Order ki haalat — badge, rang aur agla button aik hi jagah se. */
function orderStatusInfo(status?: string): {
  key: string;
  label: string;
  cls: string;
  nextStatus?: string;
  nextLabel?: string;
} {
  const st = String(status || "pending").toLowerCase();
  if (st === "delivered" || st === "completed")
    return {
      key: "delivered",
      label: "Delivery Ho Gayi",
      cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    };
  if (st === "cancelled" || st === "canceled")
    return {
      key: "cancelled",
      label: "Cancel Ho Gaya",
      cls: "bg-zinc-100 text-zinc-500 border-zinc-200",
    };
  if (["out_for_delivery", "on_the_way", "picked_up", "dispatched"].includes(st))
    return {
      key: "out",
      label: "Rider Nikal Gaya",
      cls: "bg-blue-50 text-blue-700 border-blue-200",
      nextStatus: "delivered",
      nextLabel: "Delivery Ho Gayi",
    };
  if (st === "preparing")
    return {
      key: "preparing",
      label: "Ban Raha Hai",
      cls: "bg-amber-50 text-amber-800 border-amber-200",
      nextStatus: "out_for_delivery",
      nextLabel: "Order Tayyar — Rider Ko De Diya",
    };
  if (st === "accepted")
    return {
      key: "accepted",
      label: "Accept Ho Gaya",
      cls: "bg-amber-50 text-amber-800 border-amber-200",
      nextStatus: "preparing",
      nextLabel: "Banana Shuru Karein",
    };
  return {
    key: "new",
    label: "Naya Order",
    cls: "bg-pink-50 text-[#D70F64] border-pink-200",
    nextStatus: "accepted",
    nextLabel: "Order Accept Karein",
  };
}

function isPermissionError(err: any): boolean {
  return (
    err?.code === "permission-denied" ||
    String(err?.message || "").toLowerCase().includes("permission")
  );
}

const SAVE_ERROR =
  "Save nahi hua. Internet check karke dobara try karein. Agar phir bhi na ho to malik ko batayein — database ki ijazat (Firestore rules) lagani ho sakti hai.";

/** Price ki had: is se zyada likhe to ghalti samjho (masalan 50000 ki
 *  jagah 500000). firestore.rules me bhi yehi had hai. */
const MAX_ITEM_PRICE = 100000;
const MAX_NAME_LENGTH = 80;
const MAX_CATEGORY_LENGTH = 40;
const MAX_DESCRIPTION_LENGTH = 250;

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Naam/price ki jaanch — ghalti ho to Roman Urdu message, warna null. */
function validateNameAndPrice(name: string, priceRaw: string): string | null {
  const cleanName = name.trim();
  if (!cleanName) return "Item ka naam likhein. Naam ke baghair item nahi bane ga.";
  if (cleanName.length > MAX_NAME_LENGTH)
    return `Naam boht lamba hai. ${MAX_NAME_LENGTH} harf se chhota naam likhein.`;
  if (!priceRaw.trim()) return "Price likhein. Price ke baghair item nahi bane ga.";
  const price = Number(priceRaw);
  if (!Number.isFinite(price) || price <= 0)
    return "Price sahi likhein — Rs. 0 se zyada honi chahiye, masalan 350.";
  if (price > MAX_ITEM_PRICE)
    return `Price boht zyada likh di hai (Rs. ${price.toLocaleString("en-PK")}). Dobara parh kar sahi price likhein.`;
  return null;
}

/**
 * Menu doc me sirf wohi fields jo firestore.rules restaurant ko likhne
 * dete hain. Bundled item ka poora object phaila kar likhne se koi
 * extra field aa jaye to rules save rok dete hain — is liye fields
 * chun kar likhe jate hain.
 */
function pickMenuFields(dish: Dish, restaurantName: string): Record<string, any> {
  return cleanObject({
    id: dish.id,
    name: dish.name,
    description: dish.description || "",
    price: dish.price,
    discountPrice: dish.discountPrice,
    category: dish.category || "Khana",
    restaurantName,
    imageUrl: dish.imageUrl || "",
    isAvailable: dish.isAvailable !== false,
    isVeg: dish.isVeg,
    isBestseller: dish.isBestseller,
    isFeatured: dish.isFeatured,
    type: "food",
    position: dish.position,
    rating: dish.rating,
    reviewCount: dish.reviewCount,
    prepTime: dish.prepTime,
    openingTime: dish.openingTime,
    closingTime: dish.closingTime,
    commission: dish.commission,
    sizes: dish.sizes,
    flavors: dish.flavors,
    addOns: dish.addOns,
  });
}

interface ImagePickFieldProps {
  /** Abhi lagi hui tasveer (edit me purani, add me khali). */
  currentImageUrl?: string;
  /** Nayi chuni hui, compress shuda tasveer (preview ke liye). */
  picked: CompressedRestaurantImage | null;
  busy: boolean;
  error: string;
  onPick: (file: File) => void;
  onClearPicked: () => void;
}

/**
 * Tasveer chunne wala hissa: bare button se gallery khulti hai, pic
 * browser me auto-compress hoti hai, phir preview ke saath asal aur
 * naya size KB me likha dikhta hai — save se pehle hi pata chal jata
 * hai ke site par kitna load pare ga.
 */
function ImagePickField({
  currentImageUrl,
  picked,
  busy,
  error,
  onPick,
  onClearPicked,
}: ImagePickFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const previewUrl = picked?.dataUrl || currentImageUrl || "";
  return (
    <div>
      <span className="text-[13px] font-semibold text-zinc-600">Tasveer (pic)</span>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onPick(file);
        }}
      />
      {previewUrl ? (
        <div className="mt-1.5 flex items-start gap-2.5">
          <img
            src={previewUrl}
            alt=""
            className="w-20 h-20 rounded-xl object-cover bg-zinc-100 border border-zinc-200 shrink-0"
          />
          <div className="min-w-0 flex-1">
            {picked ? (
              <p className="text-[13px] font-semibold text-emerald-800 leading-snug">
                Nayi pic tayyar hai: {formatFileSize(picked.originalBytes)} se
                chhoti ho kar sirf {formatFileSize(picked.bytes)} reh gayi (
                {picked.width}×{picked.height}px). Site par load na ke barabar
                pare ga.
              </p>
            ) : (
              <p className="text-[13px] font-medium text-zinc-500 leading-snug">
                Ye abhi wali tasveer hai. Badalna ho to neeche wala button
                dabayein.
              </p>
            )}
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={busy}
                className="min-h-[42px] px-3.5 rounded-lg bg-[#D70F64] hover:bg-[#B80C54] text-white text-[13px] font-bold flex items-center gap-1.5 cursor-pointer active:scale-[0.97] transition disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ImagePlus className="w-4 h-4" />
                )}
                {busy ? "Pic chhoti ho rahi hai…" : "Dusri pic chunein"}
              </button>
              {picked && (
                <button
                  type="button"
                  onClick={onClearPicked}
                  disabled={busy}
                  className="min-h-[42px] px-3.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer active:scale-[0.97] transition disabled:opacity-60"
                >
                  <X className="w-4 h-4" />
                  Nayi pic hata dein
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="mt-1.5 w-full min-h-[54px] rounded-xl border border-dashed border-zinc-300 hover:border-[#D70F64] bg-zinc-50 text-zinc-700 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition disabled:opacity-60 px-4"
        >
          {busy ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <ImagePlus className="w-[18px] h-[18px] text-zinc-400" />
          )}
          {busy
            ? "Pic chhoti ho rahi hai…"
            : "Gallery se tasveer chunein (khud chhoti ho jayegi)"}
        </button>
      )}
      {error && (
        <p className="mt-2 text-sm font-bold text-red-700 leading-relaxed">{error}</p>
      )}
    </div>
  );
}

interface CategoryFieldProps {
  categories: string[];
  value: string;
  newValue: string;
  useNew: boolean;
  onChange: (patch: { value?: string; newValue?: string; useNew?: boolean }) => void;
}

/** Category: apne restaurant ki maujooda categories me se chunein, ya
 *  nayi category ka naam likh dein (customer page par wo khud ban
 *  jati hai, kyunke wahan categories items se banti hain). */
function CategoryField({ categories, value, newValue, useNew, onChange }: CategoryFieldProps) {
  return (
    <div>
      <label className="block">
        <span className="text-[13px] font-semibold text-zinc-600">Category</span>
        <select
          value={useNew ? "__new__" : value}
          onChange={(e) => {
            if (e.target.value === "__new__") onChange({ useNew: true });
            else onChange({ useNew: false, value: e.target.value });
          }}
          className="mt-1 w-full min-h-[48px] rounded-xl border border-zinc-300 px-3 text-[15px] font-semibold bg-white outline-none focus:border-[#D70F64] focus:ring-2 focus:ring-[#D70F64]/15"
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
          <option value="__new__">+ Nayi category likhein…</option>
        </select>
      </label>
      {useNew && (
        <label className="block mt-2.5">
          <span className="text-[13px] font-semibold text-zinc-600">
            Nayi category ka naam (masalan: BBQ, Nashta, Mithaas)
          </span>
          <input
            value={newValue}
            maxLength={MAX_CATEGORY_LENGTH}
            onChange={(e) => onChange({ newValue: e.target.value })}
            placeholder="Category ka naam likhein"
            className="mt-1 w-full min-h-[48px] rounded-xl border border-zinc-300 px-3 text-[15px] font-semibold outline-none focus:border-[#D70F64] focus:ring-2 focus:ring-[#D70F64]/15"
          />
        </label>
      )}
    </div>
  );
}

export default function RestaurantPanel({
  currentUser,
  dishes,
  deliverySettings,
  onLogout,
  onClose,
}: RestaurantPanelProps) {
  const restaurantName = (currentUser.restaurantName || "").trim();
  const nameKey = restaurantName.toLowerCase();

  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const noticeTimer = useRef<number | null>(null);
  const showNotice = (ok: boolean, text: string) => {
    setNotice({ ok, text });
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 6000);
  };

  // ---- Apni dukaan ki haalat (live settings/delivery_config se) ----
  const [ownStatus, setOwnStatus] = useState<any>(
    () => deliverySettings?.restaurantStatuses?.[restaurantName] || {},
  );
  const [settingsError, setSettingsError] = useState("");
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, "settings", "delivery_config"),
      (snap) => {
        const statuses = (snap.exists() ? snap.data().restaurantStatuses : {}) || {};
        const exact = statuses[restaurantName];
        if (exact) {
          setOwnStatus(exact);
          return;
        }
        const foundKey = Object.keys(statuses).find(
          (k) => k.trim().toLowerCase() === nameKey,
        );
        setOwnStatus(foundKey ? statuses[foundKey] : {});
      },
      (err) => {
        console.warn("[restaurant] settings listener:", err?.code || err);
        setSettingsError(
          "Dukaan ki haalat taaza nahi mil rahi. Internet check karein.",
        );
      },
    );
    return () => unsub();
  }, [restaurantName, nameKey]);

  // Switch ki halat: restaurant ne khud dukaan band ki hai ya nahi.
  // Toggle ka matlab sirf yehi hai — neeche asal halat is se alag hai.
  const isShopClosed = ownStatus?.isTemporarilyUnavailable === true;
  const [shopBusy, setShopBusy] = useState(false);
  const [confirmCloseShop, setConfirmCloseShop] = useState(false);

  // Asal halat = timing ke andar AND switch chalu. Timing se bahir
  // switch chalu ho to bhi dukaan band hai (site par bhi band dikhti
  // hai) — panel pehle sirf switch dekh kar "Khuli hai" keh deta tha.
  // Waqt Pakistan time ka hai aur har 30 second me taaza hota hai,
  // taake khulne/band hone ka waqt aate hi panel khud badal jaye.
  const [nowMinPKT, setNowMinPKT] = useState(() => nowMinutesPKT());
  useEffect(() => {
    const id = window.setInterval(() => setNowMinPKT(nowMinutesPKT()), 30000);
    return () => window.clearInterval(id);
  }, []);
  const withinTiming = isWithinShopTiming(restaurantName, nowMinPKT);
  const isEffectivelyOpen = withinTiming && !isShopClosed;
  const openingTimeText =
    formatTime12h(restaurantHoursPKT(restaurantName)?.open) || "";
  // Upar wale badge ki asal halat. Timing se bahir aur switch chalu ho
  // to kab khulegi ye bhi likha hai; switch band ho to sirf "Band hai"
  // (timing par khud nahi khulegi, is liye "khulegi" nahi likhte).
  const shopStateBadgeText = isEffectivelyOpen
    ? "Khuli hai"
    : !withinTiming && !isShopClosed && openingTimeText
      ? `Band hai · ${openingTimeText} khulegi`
      : "Band hai";

  /** Sirf apne restaurantStatuses hisse ko badlo — baaki sab waisa hi.
   *  Transaction is liye ke dusra restaurant/admin usi waqt kuch badle
   *  to us ka kaam na ure. */
  const updateOwnStatus = async (patch: Record<string, any>) => {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, "settings", "delivery_config");
      const snap = await tx.get(ref);
      const data = snap.exists() ? snap.data() : {};
      const statuses = { ...(data.restaurantStatuses || {}) };
      statuses[restaurantName] = {
        ...(statuses[restaurantName] || {}),
        ...patch,
      };
      tx.set(ref, { restaurantStatuses: statuses }, { merge: true });
    });
  };

  const handleShopToggle = async () => {
    if (shopBusy) return;
    if (!isShopClosed && !confirmCloseShop) {
      // Band karne se pehle saaf warning — ghalti se dab jaye to order ruk jayega.
      setConfirmCloseShop(true);
      return;
    }
    setShopBusy(true);
    try {
      await updateOwnStatus({ isTemporarilyUnavailable: !isShopClosed });
      setConfirmCloseShop(false);
      // Notice asal halat ke hisab se: timing se bahir switch chalu
      // karne se dukaan abhi nahi khulti, timing par khud khulegi.
      showNotice(
        true,
        !isShopClosed
          ? withinTiming
            ? "Dukaan BAND kar di gayi hai. Ab customer order nahi kar sakega."
            : "Dukaan BAND kar di gayi hai. Timing par bhi khud nahi khulegi, jab tak switch dobara chalu nahi karte."
          : withinTiming
            ? "Dukaan KHUL gayi hai. Ab order aa sakta hai."
            : `Switch chalu kar diya hai. Dukaan ${openingTimeText} par khud khul jayegi — abhi timing se bahir hai, order nahi aa sakta.`,
      );
    } catch (err) {
      console.error("[restaurant] shop toggle:", err);
      showNotice(false, SAVE_ERROR);
    } finally {
      setShopBusy(false);
    }
  };

  // ---- Apne orders ----
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState("");
  const [orderTab, setOrderTab] = useState<"today" | "old">("today");
  const [refreshTick, setRefreshTick] = useState(0);

  const belongsToMe = (order: Order): boolean => {
    const names = [
      ...((order as any).restaurantNames || []),
      (order as any).restaurantName || "",
      ...((order.items || []).map((it: any) => it?.restaurantName || "")),
    ];
    return names.some(
      (n) => typeof n === "string" && n.trim().toLowerCase() === nameKey,
    );
  };

  useEffect(() => {
    if (!restaurantName) return;
    setOrdersLoading(true);
    let cancelled = false;
    const byId = new Map<string, Order>();
    const publish = () => {
      if (cancelled) return;
      const list = [...byId.values()]
        .filter(belongsToMe)
        .sort((a, b) => orderMs(b) - orderMs(a));
      setOrders(list);
      setOrdersLoading(false);
    };

    // Naye orders par restaurantNames field hai — seedha apne orders.
    const unsub = onSnapshot(
      query(
        collection(db, "orders"),
        where("restaurantName", "==", restaurantName),
        limit(1000),
      ),
      (snap) => {
        snap.forEach((d) => byId.set(d.id, { ...d.data(), id: d.id } as Order));
        setOrdersError("");
        publish();
      },
      (err) => {
        console.warn("[restaurant] orders listener:", err?.code || err);
        if (!cancelled) {
          setOrdersLoading(false);
          setOrdersError(
            isPermissionError(err)
              ? "Orders dekhne ki ijazat nahi mili. Malik ko batayein — database ki ijazat (Firestore rules) lagani ho sakti hai."
              : "Orders nahi aa rahe. Internet check karke Refresh dabayein.",
          );
        }
      },
    );

    // Purane orders (is feature se pehle ke) par restaurantNames field
    // nahi hai, un ka restaurant items ke andar hai. Recent orders parh
    // kar sirf apne wale rakhe jate hain; ijazat na mile to ye chup
    // chaap ruk jata hai aur naye orders phir bhi dikhte hain.
    getDocs(
      query(collection(db, "orders"), orderBy("createdAt", "desc"), limit(200)),
    )
      .then((snap) => {
        snap.forEach((d) => {
          const order = { ...d.data(), id: d.id } as Order;
          if (belongsToMe(order)) byId.set(d.id, order);
        });
        publish();
      })
      .catch(() => {
        /* purane orders ki ijazat nahi — koi baat nahi */
      });

    return () => {
      cancelled = true;
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurantName, refreshTick]);

  const todayKey = pktDateKey(Date.now());
  const todayOrders = orders.filter((o) => pktDateKey(orderMs(o)) === todayKey);
  const oldOrders = orders.filter((o) => pktDateKey(orderMs(o)) !== todayKey);
  const shownOrders = orderTab === "today" ? todayOrders : oldOrders;

  // ---- Order aur income ki tafseel: aaj, kal, hafta, mahina, total ----
  // Cancel orders ginti/income me nahi aate. Income = kul sale
  // (delivery samait), jaisi pehle "Aaj ki Sale" me dikhti thi.
  const orderStats = (() => {
    const now = Date.now();
    const yesterdayKey = pktDateKey(now - 24 * 60 * 60 * 1000);
    const monthKey = todayKey.slice(0, 7);
    const weekStart = now - 7 * 24 * 60 * 60 * 1000;
    const buckets = {
      today: { count: 0, income: 0 },
      yesterday: { count: 0, income: 0 },
      week: { count: 0, income: 0 },
      month: { count: 0, income: 0 },
      total: { count: 0, income: 0 },
    };
    for (const o of orders) {
      if (orderStatusInfo(o.status).key === "cancelled") continue;
      const ms = orderMs(o);
      const key = ms ? pktDateKey(ms) : "";
      const amount = Number(o.grandTotal ?? o.totalPrice) || 0;
      const add = (b: { count: number; income: number }) => {
        b.count += 1;
        b.income += amount;
      };
      add(buckets.total);
      if (key === todayKey) add(buckets.today);
      if (key === yesterdayKey) add(buckets.yesterday);
      if (ms && ms >= weekStart) add(buckets.week);
      if (key.startsWith(monthKey)) add(buckets.month);
    }
    return buckets;
  })();

  // ---- Order status badalna: Accept -> Ban Raha -> Rider -> Delivery ----
  const [busyOrderId, setBusyOrderId] = useState("");
  const changeOrderStatus = async (order: Order, nextStatus: string) => {
    if (busyOrderId) return;
    setBusyOrderId(order.id);
    const stampField =
      nextStatus === "accepted"
        ? "acceptedAt"
        : nextStatus === "preparing"
          ? "preparingAt"
          : nextStatus === "out_for_delivery"
            ? "outForDeliveryAt"
            : "deliveredAt";
    try {
      await updateDoc(doc(db, "orders", order.id), {
        status: nextStatus,
        [stampField]: serverTimestamp(),
        ...(nextStatus === "delivered"
          ? { deliveryCompletedAt: serverTimestamp() }
          : {}),
        updatedAt: serverTimestamp(),
      });
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, status: nextStatus } : o)),
      );
      setRingingIds((prev) => prev.filter((id) => id !== order.id));
      showNotice(
        true,
        nextStatus === "accepted"
          ? "Order accept ho gaya. Ab banana shuru karein."
          : nextStatus === "preparing"
            ? "Order ban raha hai — customer ko bhi yehi dikhega."
            : nextStatus === "out_for_delivery"
              ? "Rider nikal gaya — order tayyar kar ke de diya gaya."
              : "Delivery ho gayi. Order mukammal!",
      );
    } catch (err: any) {
      console.warn("[restaurant] order status:", err?.code || err);
      showNotice(
        false,
        isPermissionError(err)
          ? "Status save nahi hua. Malik ko batayein — database ki ijazat (Firestore rules) update karni hogi."
          : "Status save nahi hua. Internet check karke dobara try karein.",
      );
    } finally {
      setBusyOrderId("");
    }
  };

  // ---- Naye order par ring wali ghanti (music nahi) ----
  // Pehli list baseline hai: purane orders par ghanti nahi bajti.
  // Sirf naya (accept na hua) order bajata hai; accept/delivery ho
  // jaye to ghanti khud band. Browser awaz tabhi deta hai jab page
  // par aik dafa click/tap ho chuka ho — banner phir bhi dikhta hai.
  const [ringOn, setRingOn] = useState<boolean>(() => {
    try {
      return localStorage.getItem("restaurant_ring_on") !== "off";
    } catch {
      return true;
    }
  });
  const [ringingIds, setRingingIds] = useState<string[]>([]);
  const seenOrderIdsRef = useRef<Set<string> | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const ringTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (ordersLoading) return;
    if (seenOrderIdsRef.current === null) {
      seenOrderIdsRef.current = new Set(orders.map((o) => o.id));
      return;
    }
    const fresh = orders.filter(
      (o) =>
        !seenOrderIdsRef.current!.has(o.id) &&
        orderStatusInfo(o.status).key === "new" &&
        Date.now() - orderMs(o) < 30 * 60 * 1000,
    );
    orders.forEach((o) => seenOrderIdsRef.current!.add(o.id));
    if (fresh.length > 0) {
      setRingingIds((prev) => [...new Set([...prev, ...fresh.map((o) => o.id)])]);
    }
    // Jo order accept/delivery ho gaya, us ki ghanti band.
    setRingingIds((prev) =>
      prev.filter((id) => {
        const o = orders.find((x) => x.id === id);
        return o && orderStatusInfo(o.status).key === "new";
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, ordersLoading]);

  const playRingBurst = () => {
    try {
      const Ctx =
        window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") void ctx.resume();
      const t0 = ctx.currentTime;
      const dur = 1.6;
      // Asli telephone ghanti: do sur (1050 + 1400 Hz) 20 dafa/sec
      // kat-kat kar bajte hain — music bilkul nahi.
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, t0);
      const osc1 = ctx.createOscillator();
      osc1.type = "sine";
      osc1.frequency.value = 1050;
      const osc2 = ctx.createOscillator();
      osc2.type = "sine";
      osc2.frequency.value = 1400;
      const am = ctx.createOscillator();
      am.type = "square";
      am.frequency.value = 20;
      const amGain = ctx.createGain();
      amGain.gain.value = 0.5;
      am.connect(amGain);
      amGain.connect(gain.gain);
      gain.gain.setValueAtTime(0.28, t0);
      gain.gain.setValueAtTime(0.28, t0 + dur - 0.08);
      gain.gain.linearRampToValueAtTime(0, t0 + dur);
      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc1.start(t0);
      osc2.start(t0);
      am.start(t0);
      osc1.stop(t0 + dur);
      osc2.stop(t0 + dur);
      am.stop(t0 + dur);
      if (navigator.vibrate) navigator.vibrate([400, 200, 400]);
    } catch {
      /* awaz na baje to banner phir bhi hai */
    }
  };

  useEffect(() => {
    const shouldRing = ringOn && ringingIds.length > 0;
    if (shouldRing && ringTimerRef.current === null) {
      playRingBurst();
      ringTimerRef.current = window.setInterval(playRingBurst, 2400);
    }
    if (!shouldRing && ringTimerRef.current !== null) {
      window.clearInterval(ringTimerRef.current);
      ringTimerRef.current = null;
    }
    return () => {
      if (ringTimerRef.current !== null) {
        window.clearInterval(ringTimerRef.current);
        ringTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ringOn, ringingIds.length]);

  const ringingOrders = orders.filter((o) => ringingIds.includes(o.id));

  // ---- Apne items ----
  const propDishes = useMemo(
    () =>
      dishes
        .filter(
          (d) =>
            (d.restaurantName || "").trim().toLowerCase() === nameKey &&
            d.type !== "service" &&
            d.type !== "grocery",
        )
        .sort((a, b) => (a.position || 0) - (b.position || 0)),
    [dishes, nameKey],
  );
  // Panel me add/edit/delete karne ke baad upar wali list (dishes prop)
  // page dobara khulne tak purani rehti hai — is liye apni tabdeeli
  // yahin upar laga kar dikhate hain (null = delete ho gaya).
  const [localOverrides, setLocalOverrides] = useState<
    Record<string, Dish | null>
  >({});
  const myDishes = useMemo(() => {
    const byId = new Map<string, Dish>();
    propDishes.forEach((d) => byId.set(d.id, d));
    Object.keys(localOverrides).forEach((id) => {
      const dish: Dish | null = localOverrides[id];
      if (dish) byId.set(id, dish);
      else byId.delete(id);
    });
    return [...byId.values()].sort(
      (a, b) => (a.position || 0) - (b.position || 0),
    );
  }, [propDishes, localOverrides]);
  const myCategories = useMemo(() => {
    const cats: string[] = [];
    myDishes.forEach((d) => {
      const cat = (d.category || "").trim();
      if (cat && !cats.includes(cat)) cats.push(cat);
    });
    return cats.length > 0 ? cats : ["Khana"];
  }, [myDishes]);
  const [itemSearch, setItemSearch] = useState("");
  const shownDishes = myDishes.filter((d) =>
    d.name.toLowerCase().includes(itemSearch.trim().toLowerCase()),
  );

  const [edits, setEdits] = useState<Record<string, ItemEdit>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  const editFor = (dish: Dish): ItemEdit =>
    edits[dish.id] || {
      price: String(dish.price ?? ""),
      sizePrices: (dish.sizes || []).map((s) => String(s.price ?? "")),
      isAvailable: dish.isAvailable !== false,
    };
  const setEdit = (dish: Dish, patch: Partial<ItemEdit>) =>
    setEdits((prev) => ({ ...prev, [dish.id]: { ...editFor(dish), ...patch } }));
  const isDirty = (dish: Dish): boolean => {
    const e = edits[dish.id];
    if (!e) return false;
    if (e.price !== String(dish.price ?? "")) return true;
    if (e.isAvailable !== (dish.isAvailable !== false)) return true;
    return e.sizePrices.some(
      (p, i) => p !== String(dish.sizes?.[i]?.price ?? ""),
    );
  };

  const handleSaveItem = async (dish: Dish) => {
    const edit = editFor(dish);
    const price = Math.round(Number(edit.price));
    if (!Number.isFinite(price) || price <= 0) {
      showNotice(false, `"${dish.name}" ki price sahi likhein (Rs. 0 se zyada).`);
      return;
    }
    if (price > MAX_ITEM_PRICE) {
      showNotice(
        false,
        `"${dish.name}" ki price boht zyada likh di hai (Rs. ${price.toLocaleString("en-PK")}). Dobara parh kar sahi price likhein.`,
      );
      return;
    }
    const sizes = (dish.sizes || []).map((s, i) => ({
      ...s,
      price: Math.round(Number(edit.sizePrices[i])),
    }));
    if (
      sizes.some(
        (s) => !Number.isFinite(s.price) || s.price <= 0 || s.price > MAX_ITEM_PRICE,
      )
    ) {
      showNotice(false, `"${dish.name}" ke har size ki price sahi likhein.`);
      return;
    }
    setSavingId(dish.id);
    try {
      const ref = doc(db, "menu", dish.id);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists()) {
          // Maujooda item: sirf price/size/Chalu-Band badlo, baaki
          // (naam, tasveer, tafseel) admin ke paas hi rahe.
          tx.update(ref, {
            price,
            ...(sizes.length > 0 ? { sizes } : {}),
            isAvailable: edit.isAvailable,
          });
        } else {
          // Bundled item ka menu doc abhi bana hi nahi — poora item
          // nayi price ke saath likho taake customer ko asar dikhe.
          tx.set(
            ref,
            pickMenuFields(
              {
                ...dish,
                price,
                ...(sizes.length > 0 ? { sizes } : {}),
                isAvailable: edit.isAvailable,
              },
              restaurantName,
            ),
          );
        }
      });
      // Admin wala delta tareeka: customer ka purana cache sirf yehi
      // item dobara parh kar naya rate dikha dega.
      recordCatalogChange("menu", dish.id, "upsert");
      setEdits((prev) => {
        const next = { ...prev };
        delete next[dish.id];
        return next;
      });
      setLocalOverrides((prev) => ({
        ...prev,
        [dish.id]: {
          ...dish,
          price,
          ...(sizes.length > 0 ? { sizes } : {}),
          isAvailable: edit.isAvailable,
          restaurantName,
        },
      }));
      setSavedId(dish.id);
      window.setTimeout(() => setSavedId((cur) => (cur === dish.id ? null : cur)), 3000);
      showNotice(true, `"${dish.name}" save ho gaya. Customer ko naya rate dikhega.`);
    } catch (err) {
      console.error("[restaurant] item save:", err);
      showNotice(false, SAVE_ERROR);
    } finally {
      setSavingId(null);
    }
  };

  // ---- Naya item ADD ----
  interface ItemFormState {
    name: string;
    price: string;
    category: string;
    newCategory: string;
    useNewCategory: boolean;
    description: string;
    image: CompressedRestaurantImage | null;
    imageBusy: boolean;
    imageError: string;
    error: string;
    saving: boolean;
  }
  const emptyItemForm = (): ItemFormState => ({
    name: "",
    price: "",
    category: myCategories[0] || "Khana",
    newCategory: "",
    useNewCategory: false,
    description: "",
    image: null,
    imageBusy: false,
    imageError: "",
    error: "",
    saving: false,
  });
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState<ItemFormState>(emptyItemForm);
  const patchAddForm = (patch: Partial<ItemFormState>) =>
    setAddForm((prev) => ({ ...prev, ...patch }));

  // ---- Panel ke hisse (tabs): ek waqt me ek hi hissa, confuse na ho ----
  const [activeTab, setActiveTab] = useState<
    "orders" | "items" | "add" | "settings"
  >("orders");
  // Orders aur Income upar jagah nahi legi — neeche "Order Detail"
  // button dabane par khulegi, dobara dabane par band ho jayegi.
  const [showOrderDetail, setShowOrderDetail] = useState(false);
  const goTab = (tab: "orders" | "items" | "add" | "settings") => {
    if (tab === "add" && !addOpen) {
      setAddForm(emptyItemForm());
      setAddOpen(true);
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const pickImageInto = async (
    file: File,
    patch: (patch: Partial<ItemFormState>) => void,
  ) => {
    patch({ imageBusy: true, imageError: "" });
    try {
      const compressed = await compressRestaurantImage(file);
      if (compressed.bytes > 85 * 1024) {
        patch({
          imageBusy: false,
          imageError:
            "Ye pic chhoti karne ke baad bhi boht bari hai. Koi aur pic chunein, ya is pic ka screenshot le kar wo lagayein.",
        });
        return;
      }
      patch({ image: compressed, imageBusy: false, imageError: "" });
    } catch (err: any) {
      patch({
        imageBusy: false,
        imageError:
          err?.message || "Pic nahi lagi. Koi aur pic chunein.",
      });
    }
  };

  const resolveCategory = (form: ItemFormState): string | null => {
    const cat = (form.useNewCategory ? form.newCategory : form.category).trim();
    if (!cat || cat.length > MAX_CATEGORY_LENGTH) return null;
    return cat;
  };

  const handleAddItem = async () => {
    const problem = validateNameAndPrice(addForm.name, addForm.price);
    if (problem) {
      patchAddForm({ error: problem });
      return;
    }
    const category = resolveCategory(addForm);
    if (!category) {
      patchAddForm({
        error:
          "Category ka naam likhein (boht lamba na ho), ya upar se maujooda category chunein.",
      });
      return;
    }
    if (addForm.imageBusy) {
      patchAddForm({ error: "Pic abhi chhoti ho rahi hai, aik lamha ruk kar phir dabayein." });
      return;
    }
    const price = Math.round(Number(addForm.price));
    const id = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const maxPosition = myDishes.reduce(
      (max, d) => Math.max(max, d.position || 0),
      0,
    );
    const newDish: Dish = {
      id,
      name: addForm.name.trim(),
      description: addForm.description.trim().slice(0, MAX_DESCRIPTION_LENGTH),
      price,
      category,
      restaurantName,
      imageUrl: addForm.image?.dataUrl || "",
      isAvailable: true,
      type: "food",
      position: maxPosition + 1,
    };
    patchAddForm({ saving: true, error: "" });
    try {
      // Admin wala hi tareeka: menu/{id} doc + catalog delta, taake
      // customer ko naya item bina poora menu dobara parhe dikh jaye.
      // Cart/order WhatsApp flow waisa hi rehta hai.
      await runTransaction(db, async (tx) => {
        tx.set(doc(db, "menu", id), pickMenuFields(newDish, restaurantName));
      });
      recordCatalogChange("menu", id, "upsert");
      setLocalOverrides((prev) => ({ ...prev, [id]: newDish }));
      setAddForm(emptyItemForm());
      setAddOpen(false);
      showNotice(
        true,
        `"${newDish.name}" add ho gaya. Customer ko menu me dikhega aur order WhatsApp par aayega.${
          newDish.imageUrl
            ? ""
            : " Tasveer nahi lagayi — baad me item par 'Naam / Tasveer Badlein' se laga sakte hain."
        }`,
      );
    } catch (err) {
      console.error("[restaurant] item add:", err);
      patchAddForm({ saving: false, error: SAVE_ERROR });
    }
  };

  // ---- Item ka naam / description / category / tasveer badalna ----
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<ItemFormState>(emptyItemForm);
  const patchEditForm = (patch: Partial<ItemFormState>) =>
    setEditForm((prev) => ({ ...prev, ...patch }));

  const openEditForm = (dish: Dish) => {
    if (editingId === dish.id) {
      setEditingId(null);
      return;
    }
    setConfirmDeleteId(null);
    setEditingId(dish.id);
    setEditForm({
      ...emptyItemForm(),
      name: dish.name || "",
      price: String(dish.price ?? ""),
      category: (dish.category || "").trim() || myCategories[0] || "Khana",
      description: dish.description || "",
    });
  };

  const handleSaveEdit = async (dish: Dish) => {
    const name = editForm.name.trim();
    if (!name) {
      patchEditForm({ error: "Naam khali nahi ho sakta. Item ka naam likhein." });
      return;
    }
    if (name.length > MAX_NAME_LENGTH) {
      patchEditForm({
        error: `Naam boht lamba hai. ${MAX_NAME_LENGTH} harf se chhota naam likhein.`,
      });
      return;
    }
    const category = resolveCategory(editForm);
    if (!category) {
      patchEditForm({
        error:
          "Category ka naam likhein (boht lamba na ho), ya upar se maujooda category chunein.",
      });
      return;
    }
    if (editForm.imageBusy) {
      patchEditForm({ error: "Pic abhi chhoti ho rahi hai, aik lamha ruk kar phir dabayein." });
      return;
    }
    // Purani description lambi ho aur restaurant ne usay chhua hi na ho
    // to waisi ki waisi rehne do — naam badalne par tafseel na kate.
    const descriptionUnchanged =
      editForm.description === (dish.description || "");
    const description = descriptionUnchanged
      ? dish.description || ""
      : editForm.description.trim();
    if (!descriptionUnchanged && description.length > MAX_DESCRIPTION_LENGTH) {
      patchEditForm({
        error: `Tafseel boht lambi hai. ${MAX_DESCRIPTION_LENGTH} harf se chhoti likhein.`,
      });
      return;
    }
    const imageUrl = editForm.image?.dataUrl || dish.imageUrl || "";
    patchEditForm({ saving: true, error: "" });
    try {
      const ref = doc(db, "menu", dish.id);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists()) {
          // Sirf ye chaar cheezein badlo — price/Chalu-Band upar wale
          // hisse se hota hai, baaki admin ke paas rehta hai.
          tx.update(ref, { name, description, category, imageUrl });
        } else {
          // Bundled item ka menu doc abhi bana hi nahi — poora item
          // nayi tafseel ke saath likho taake customer ko asar dikhe.
          tx.set(
            ref,
            pickMenuFields(
              { ...dish, name, description, category, imageUrl },
              restaurantName,
            ),
          );
        }
      });
      recordCatalogChange("menu", dish.id, "upsert");
      setLocalOverrides((prev) => ({
        ...prev,
        [dish.id]: { ...dish, name, description, category, imageUrl, restaurantName },
      }));
      setEditingId(null);
      showNotice(true, `"${name}" save ho gaya. Customer ko nayi tafseel dikhegi.`);
    } catch (err) {
      console.error("[restaurant] item edit:", err);
      patchEditForm({ saving: false, error: SAVE_ERROR });
    }
  };

  // ---- Apna item DELETE (confirm ke saath) ----
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDeleteItem = async (dish: Dish) => {
    if (deletingId) return;
    setDeletingId(dish.id);
    try {
      const ref = doc(db, "menu", dish.id);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        // Doc ho to delete karo. Bundled item ka doc hota hi nahi —
        // usay neeche wala delta tombstone customer se chhupata hai.
        if (snap.exists()) tx.delete(ref);
      });
      // Tombstone: customer ka cache aur bundled menu dono se item
      // hat jata hai (admin delete ka bhi yehi tareeka hai).
      recordCatalogChange("menu", dish.id, "delete");
      setLocalOverrides((prev) => ({ ...prev, [dish.id]: null }));
      setEdits((prev) => {
        const next = { ...prev };
        delete next[dish.id];
        return next;
      });
      setConfirmDeleteId(null);
      if (editingId === dish.id) setEditingId(null);
      showNotice(
        true,
        `"${dish.name}" delete ho gaya. Ab customer ko ye item nahi dikhega.`,
      );
    } catch (err) {
      console.error("[restaurant] item delete:", err);
      showNotice(false, SAVE_ERROR);
    } finally {
      setDeletingId(null);
    }
  };

  // ---- Apna password badalna ----
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordAgain, setNewPasswordAgain] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordDone, setPasswordDone] = useState(false);

  const handleChangePassword = async () => {
    setPasswordDone(false);
    if (!oldPassword) {
      setPasswordError("Pehle purana password likhein.");
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError("Naya password boht chhota hai — kam se kam 6 harf ka rakhein.");
      return;
    }
    if (newPassword !== newPasswordAgain) {
      setPasswordError(
        "Naya password dono jagah aik jaisa nahi likha. Dono khano me bilkul wahi password likhein.",
      );
      return;
    }
    if (newPassword === oldPassword) {
      setPasswordError("Naya password purane wala hi hai. Koi naya password rakhein.");
      return;
    }
    const user = auth.currentUser;
    const email = user?.email || currentUser.email || "";
    const hasPasswordLogin = (user?.providerData || []).some(
      (provider) => provider.providerId === "password",
    );
    if (user && !hasPasswordLogin) {
      setPasswordError(
        "Is ID ka password yahan se nahi badal sakta (ye ID password wali login se nahi bani). Malik ko batayein.",
      );
      return;
    }
    if (!user || !email) {
      setPasswordError(
        "Password yahan se nahi badal raha. Bahir nikal kar dobara login karein, phir try karein. Phir bhi na ho to malik ko batayein.",
      );
      return;
    }
    setPasswordBusy(true);
    setPasswordError("");
    try {
      // Pehle purana password verify karo, phir naya rakho.
      const credential = EmailAuthProvider.credential(email, oldPassword);
      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, newPassword);
      // Kuch purani IDs par password record me bhi likha hota tha —
      // wo purana password login me na chale, is liye hata do.
      // (Restaurant ID par aam tor par ye field hota hi nahi.)
      try {
        const profileSnap = await getDoc(doc(db, "users", user.uid));
        if (profileSnap.exists() && "password" in profileSnap.data()) {
          await updateDoc(doc(db, "users", user.uid), {
            password: deleteField(),
          });
        }
      } catch {
        /* ye safai best-effort hai, password badal chuka hai */
      }
      setOldPassword("");
      setNewPassword("");
      setNewPasswordAgain("");
      setPasswordDone(true);
      showNotice(
        true,
        "Password badal gaya. Agli dafa login me naya password likhein.",
      );
    } catch (err: any) {
      console.error("[restaurant] password change:", err?.code || err);
      const code = String(err?.code || "");
      if (
        code === "auth/wrong-password" ||
        code === "auth/invalid-credential" ||
        code === "auth/invalid-login-credentials"
      ) {
        setPasswordError(
          "Purana password galat hai. Wahi password likhein jis se abhi login kiya tha.",
        );
      } else if (code === "auth/weak-password") {
        setPasswordError("Naya password boht chhota hai — kam se kam 6 harf ka rakhein.");
      } else if (code === "auth/too-many-requests") {
        setPasswordError(
          "Boht zyada ghalat try ho gayi hain. Thodi der ruk kar phir try karein.",
        );
      } else if (code === "auth/network-request-failed") {
        setPasswordError("Internet nahi chal raha. Internet check karke dobara try karein.");
      } else if (code === "auth/requires-recent-login") {
        setPasswordError(
          "Bahir nikal kar dobara login karein, phir password badlein.",
        );
      } else {
        setPasswordError(
          "Password nahi badla. Internet check karke dobara try karein. Phir bhi na ho to malik ko batayein.",
        );
      }
    } finally {
      setPasswordBusy(false);
    }
  };

  // ---- Apna WhatsApp number ----
  const savedWhatsappRaw =
    ownStatus?.whatsapp || ownStatus?.whatsappNumber || ownStatus?.phone || "";
  const effectiveWhatsapp = resolveRestaurantWhatsAppNumber(
    restaurantName,
    deliverySettings,
  );
  const [whatsappInput, setWhatsappInput] = useState("");
  const [whatsappTouched, setWhatsappTouched] = useState(false);
  const [whatsappBusy, setWhatsappBusy] = useState(false);
  const [confirmWhatsapp, setConfirmWhatsapp] = useState(false);
  useBackStackLayer(activeTab !== "orders", "restaurant-panel-tab", () => setActiveTab("orders"));
  useBackStackLayer(addOpen, "restaurant-add-item", () => { setAddOpen(false); setActiveTab("items"); });
  useBackStackLayer(showOrderDetail, "restaurant-order-detail", () => setShowOrderDetail(false));
  useBackStackLayer(!!editingId, "restaurant-edit-item", () => setEditingId(null));
  useBackStackLayer(!!confirmDeleteId, "restaurant-delete-confirm", () => setConfirmDeleteId(null));
  useBackStackLayer(confirmCloseShop, "restaurant-close-shop-confirm", () => setConfirmCloseShop(false));
  useBackStackLayer(confirmWhatsapp, "restaurant-whatsapp-confirm", () => setConfirmWhatsapp(false));
  useEffect(() => {
    if (!whatsappTouched) {
      const digits = String(savedWhatsappRaw).replace(/\D/g, "");
      setWhatsappInput(
        digits.startsWith("92") && digits.length === 12
          ? "0" + digits.slice(2)
          : digits,
      );
    }
  }, [savedWhatsappRaw, whatsappTouched]);

  const whatsappDigits = whatsappInput.replace(/\D/g, "");
  const whatsappValid = /^03\d{9}$/.test(whatsappDigits);

  const handleSaveWhatsapp = async () => {
    if (!whatsappValid) {
      showNotice(
        false,
        "Number ghalat hai. 11 digit ka number likhein jo 03 se shuru ho, masalan 03001234567.",
      );
      return;
    }
    if (!confirmWhatsapp) {
      setConfirmWhatsapp(true);
      return;
    }
    setWhatsappBusy(true);
    try {
      await updateOwnStatus({
        whatsapp: whatsappDigits,
        whatsappNumber: whatsappDigits,
        phone: whatsappDigits,
      });
      setConfirmWhatsapp(false);
      setWhatsappTouched(false);
      showNotice(
        true,
        `WhatsApp number ${whatsappDigits} save ho gaya. Ab order isi number par aayega.`,
      );
    } catch (err) {
      console.error("[restaurant] whatsapp save:", err);
      showNotice(false, SAVE_ERROR);
    } finally {
      setWhatsappBusy(false);
    }
  };

  const panelTabs = [
    { id: "orders" as const, label: "Orders", Icon: ClipboardList, badge: todayOrders.length },
    { id: "items" as const, label: "Mere Items", Icon: UtensilsCrossed, badge: 0 },
    { id: "add" as const, label: "Naya Item", Icon: Plus, badge: 0 },
    { id: "settings" as const, label: "Settings", Icon: Settings, badge: 0 },
  ];

  if (!restaurantName) {
    return (
      <div className="min-h-screen bg-zinc-100 flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full bg-white rounded-2xl border border-zinc-200 shadow-[0_1px_3px_rgba(0,0,0,0.05)] p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-amber-50 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6 text-amber-500" />
          </div>
          <h1 className="text-lg font-bold tracking-tight text-zinc-900">
            Is ID ke saath restaurant ka naam nahi likha
          </h1>
          <p className="text-sm text-zinc-600 leading-relaxed">
            Malik ko batayein ke Admin Panel ke "Restaurant ID" hisse se is ID
            par restaurant ka naam likhein. Us ke baghair panel nahi khulega.
          </p>
          <button
            type="button"
            onClick={onLogout}
            className="w-full min-h-[52px] bg-[#D70F64] hover:bg-[#B80C54] text-white rounded-xl font-bold text-[15px] cursor-pointer active:scale-[0.98] transition"
          >
            Bahir Niklein
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-100 text-zinc-900 font-sans pb-24 sm:pb-10">
      <ApkDownloadPopup restaurantName={restaurantName} />
      {/* Upar wala hissa: naam, Khuli/Band halat, timing, Bahir Niklein */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-zinc-200">
        <div className="max-w-3xl mx-auto px-3 sm:px-4 py-2 flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2.5">
            <div
              aria-hidden="true"
              className="w-8 h-8 rounded-lg bg-[#D70F64]/10 text-[#D70F64] flex items-center justify-center text-sm font-bold shrink-0"
            >
              {restaurantName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-[15px] font-bold tracking-tight truncate">
                  {restaurantName}
                </h1>
                <span
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                    isEffectivelyOpen
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-red-50 text-red-700"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isEffectivelyOpen ? "bg-emerald-500" : "bg-red-500"
                    }`}
                  />
                  {shopStateBadgeText}
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 font-medium flex items-center gap-1 truncate">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                Timing: {restaurantHoursText(restaurantName)} (Pakistan time)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="shrink-0 min-h-[40px] px-3 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer active:scale-[0.97] transition"
          >
            <LogOut className="w-4 h-4" />
            Bahir Niklein
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-3 sm:px-4 pt-3 space-y-3">
        {notice && (
          <div
            role="status"
            className={`fixed left-3 right-3 bottom-20 sm:left-auto sm:right-4 sm:bottom-4 sm:max-w-sm z-[130] rounded-xl px-3.5 py-2.5 text-[13px] font-semibold leading-snug flex items-start gap-2 border shadow-xl ${
              notice.ok
                ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                : "bg-red-50 text-red-900 border-red-200"
            }`}
          >
            {notice.ok ? (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            )}
            <span>{notice.text}</span>
          </div>
        )}
        {ringingOrders.length > 0 && (
          <div className="fixed left-3 right-3 bottom-20 sm:left-auto sm:right-4 sm:bottom-4 sm:w-[380px] z-[140] rounded-2xl bg-gradient-to-br from-[#D70F64] to-[#8f0a45] text-white shadow-2xl p-4 border border-pink-300/40">
            <p className="text-lg font-extrabold flex items-center gap-2">
              <Bell className="w-6 h-6 animate-bounce" />
              Naya Order Aaya Hai!
            </p>
            <p className="mt-1 text-[13px] font-medium text-pink-100 leading-snug">
              {ringingOrders[0].userName || "Customer"} · Rs.{" "}
              {(
                Number(ringingOrders[0].grandTotal ?? ringingOrders[0].totalPrice) || 0
              ).toLocaleString("en-PK")}
              {ringingOrders.length > 1
                ? ` · aur ${ringingOrders.length - 1} naya order bhi hai`
                : ""}
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={busyOrderId === ringingOrders[0].id}
                onClick={() => changeOrderStatus(ringingOrders[0], "accepted")}
                className="flex-1 min-h-[46px] rounded-xl bg-white text-[#D70F64] text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition disabled:opacity-60"
              >
                {busyOrderId === ringingOrders[0].id ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-5 h-5" />
                )}
                Order Accept Karein
              </button>
              <button
                type="button"
                onClick={() => {
                  setRingingIds([]);
                  goTab("orders");
                }}
                className="min-h-[46px] px-4 rounded-xl bg-white/15 border border-white/40 text-sm font-bold cursor-pointer active:scale-[0.98] transition"
              >
                Order Dekho
              </button>
            </div>
          </div>
        )}
        {settingsError && (
          <div className="rounded-xl px-3.5 py-2.5 text-[13px] font-semibold bg-amber-50 text-amber-900 border border-amber-200">
            {settingsError}
          </div>
        )}

        {/* Dukaan Khuli/Band switch — Orders aur Income yahan nahi,
            neeche "Order Detail" button se khulti hai */}
        <section className="bg-white rounded-2xl border border-zinc-200 shadow-[0_1px_3px_rgba(0,0,0,0.05)] overflow-hidden">
          {/* APK income yahan se parhti hai — chhupa hai, jagah nahi leta */}
          <span
            aria-hidden="true"
            className="hidden"
            data-panel-stats={`today:${orderStats.today.count}:${orderStats.today.income}|yesterday:${orderStats.yesterday.count}:${orderStats.yesterday.income}|week:${orderStats.week.count}:${orderStats.week.income}|month:${orderStats.month.count}:${orderStats.month.income}|total:${orderStats.total.count}:${orderStats.total.income}`}
          />
          <div className="px-3.5 py-2.5 sm:px-4">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-bold flex items-center gap-1.5">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isEffectivelyOpen ? "bg-emerald-500" : "bg-red-500"
                    }`}
                  />
                  {isEffectivelyOpen
                    ? "Dukaan Khuli hai"
                    : !withinTiming && !isShopClosed && openingTimeText
                      ? `Dukaan Band hai · ${openingTimeText} khulegi`
                      : "Dukaan Band hai"}
                </p>
                <p className="text-xs text-zinc-500 font-medium mt-0.5 leading-snug">
                  {isShopClosed
                    ? "Customer order nahi kar sakta. Kholne ke liye switch dabayein."
                    : withinTiming
                      ? "Timing ke andar order aa sakta hai. Band karne ke liye switch dabayein."
                      : `Switch chalu hai — dukaan ${openingTimeText} par khud khul jayegi. Abhi timing se bahir hai, customer order nahi kar sakta.`}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={!isShopClosed}
                aria-label={isShopClosed ? "Dukaan kholein" : "Dukaan band karein"}
                onClick={handleShopToggle}
                disabled={shopBusy}
                className={`relative shrink-0 w-14 h-8 rounded-full cursor-pointer transition-colors duration-200 active:scale-[0.97] disabled:opacity-60 ${
                  isShopClosed ? "bg-red-500" : "bg-emerald-500"
                }`}
              >
                <span
                  className={`absolute top-1 w-6 h-6 rounded-full bg-white shadow flex items-center justify-center transition-all duration-200 ${
                    isShopClosed ? "left-1" : "left-7"
                  }`}
                >
                  {shopBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin text-zinc-500" />
                  ) : (
                    <Power
                      className={`w-4 h-4 ${
                        isShopClosed ? "text-red-500" : "text-emerald-600"
                      }`}
                    />
                  )}
                </span>
              </button>
            </div>
            {confirmCloseShop && !isShopClosed && (
              <div className="mt-3 rounded-xl bg-red-50 border border-red-200 px-3.5 py-3">
                <p className="text-sm font-semibold text-red-900 leading-relaxed">
                  {withinTiming
                    ? "Pakka band karna hai? Band karte hi customer order nahi kar sakega aur koi naya order nahi aayega, jab tak aap dobara dukaan nahi kholte."
                    : `Pakka band karna hai? Abhi timing se bahir hai, lekin switch band karne se dukaan ${openingTimeText} par bhi khud nahi khulegi, jab tak aap switch dobara chalu nahi karte.`}
                </p>
                <div className="mt-3 flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={handleShopToggle}
                    disabled={shopBusy}
                    className="flex-1 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-[15px] font-bold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition disabled:opacity-60"
                  >
                    {shopBusy ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Power className="w-5 h-5" />
                    )}
                    Haan, pakka BAND kar dein
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmCloseShop(false)}
                    className="min-h-[44px] px-5 rounded-xl bg-white border border-zinc-300 text-zinc-900 text-sm font-bold cursor-pointer active:scale-[0.98] transition"
                  >
                    Nahi, khuli rehne dein
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Bare screen par tabs upar; mobile par neeche chipki patti hai */}
        <nav
          aria-label="Panel ke hisse"
          className="hidden sm:grid grid-cols-5 gap-1 bg-white border border-zinc-200 rounded-2xl p-1.5 shadow-[0_1px_3px_rgba(0,0,0,0.05)] sticky top-[53px] z-10"
        >
          {panelTabs.map(({ id, label, Icon, badge }) => (
            <button
              key={id}
              type="button"
              onClick={() => goTab(id)}
              aria-current={activeTab === id ? "page" : undefined}
              className={`min-h-[42px] rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition ${
                activeTab === id
                  ? "bg-[#D70F64] text-white"
                  : "text-zinc-600 hover:bg-zinc-50"
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
              {label}
              {badge > 0 && (
                <span
                  className={`min-w-5 h-5 px-1 rounded-full text-[11px] font-bold flex items-center justify-center ${
                    activeTab === id
                      ? "bg-white text-[#D70F64]"
                      : "bg-[#D70F64] text-white"
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowOrderDetail((v) => !v)}
            aria-expanded={showOrderDetail}
            className={`min-h-[42px] rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition ${
              showOrderDetail
                ? "bg-[#D70F64] text-white"
                : "text-zinc-600 hover:bg-zinc-50"
            }`}
          >
            <BarChart3 className="w-[18px] h-[18px]" />
            Order Detail
          </button>
        </nav>

        {/* 2. Orders */}
        {activeTab === "orders" && (
        <section className="bg-white rounded-2xl border border-zinc-200 p-3.5 sm:p-4 shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[15px] font-bold tracking-tight text-zinc-900 flex items-center gap-1.5">
              <UtensilsCrossed className="w-[18px] h-[18px] text-zinc-400" />
              Mere Orders
            </h2>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                aria-pressed={ringOn}
                onClick={() => {
                  const next = !ringOn;
                  setRingOn(next);
                  try {
                    localStorage.setItem(
                      "restaurant_ring_on",
                      next ? "on" : "off",
                    );
                  } catch {
                    /* ignore */
                  }
                  if (next) playRingBurst();
                }}
                className={`min-h-[40px] px-3 rounded-lg text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer active:scale-[0.97] transition ${
                  ringOn
                    ? "bg-pink-50 text-[#D70F64] border border-pink-200"
                    : "bg-zinc-100 text-zinc-500"
                }`}
              >
                {ringOn ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                Ghanti {ringOn ? "ON" : "OFF"}
              </button>
              <button
                type="button"
                onClick={() => setRefreshTick((t) => t + 1)}
                className="min-h-[40px] px-3 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer active:scale-[0.97] transition"
              >
                <RefreshCw className="w-4 h-4" />
                Refresh
              </button>
            </div>
          </div>
          <p className="text-xs text-zinc-500 font-medium mt-0.5 leading-snug">
            Naya order aaye to ghanti bajegi. Order Accept karein, phir
            Banana Shuru, Rider Ko De Diya aur Delivery Ho Gayi dabate
            jayein — customer ko bhi yehi haalat dikhegi. Order WhatsApp
            par bhi aata rahega.
          </p>

          <div className="mt-3 grid grid-cols-2 gap-1 bg-zinc-100 rounded-xl p-1">
            <button
              type="button"
              onClick={() => setOrderTab("today")}
              className={`min-h-[40px] rounded-lg text-[13px] font-bold cursor-pointer active:scale-[0.98] transition ${
                orderTab === "today"
                  ? "bg-white text-[#D70F64] shadow-sm"
                  : "text-zinc-600"
              }`}
            >
              Aaj ke Orders ({todayOrders.length})
            </button>
            <button
              type="button"
              onClick={() => setOrderTab("old")}
              className={`min-h-[40px] rounded-lg text-[13px] font-bold cursor-pointer active:scale-[0.98] transition ${
                orderTab === "old"
                  ? "bg-white text-[#D70F64] shadow-sm"
                  : "text-zinc-600"
              }`}
            >
              Purane Orders ({oldOrders.length})
            </button>
          </div>


          {ordersLoading ? (
            <p className="mt-4 text-[13px] font-semibold text-zinc-500 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Orders aa rahe hain…
            </p>
          ) : ordersError ? (
            <p className="mt-4 text-[13px] font-semibold text-red-700 leading-relaxed">
              {ordersError}
            </p>
          ) : shownOrders.length === 0 ? (
            <div className="py-8 text-center">
              <div className="w-11 h-11 rounded-full bg-zinc-100 flex items-center justify-center mx-auto">
                <ClipboardList className="w-5 h-5 text-zinc-400" />
              </div>
              <p className="mt-2.5 text-sm font-bold text-zinc-800">
                {orderTab === "today"
                  ? "Aaj abhi koi order nahi aaya"
                  : "Purana koi order nahi hai"}
              </p>
              <p className="mt-0.5 text-xs text-zinc-500 font-medium">
                Order aate hi yahan dikhega, WhatsApp par bhi aayega.
              </p>
            </div>
          ) : (
            <ul className="mt-3 space-y-2">
              {shownOrders.map((order) => {
                const myItems = (order.items || []).filter(
                  (it: any) =>
                    (it?.restaurantName || "").trim().toLowerCase() === nameKey,
                );
                const itemsToShow = myItems.length > 0 ? myItems : order.items || [];
                const total = Number(order.grandTotal ?? order.totalPrice) || 0;
                const phone = order.userPhone || order.phone || "";
                const info = orderStatusInfo(order.status);
                const address =
                  order.userAddress ||
                  order.address ||
                  order.deliveryAddress ||
                  "";
                const mapsLink =
                  (order as any).location?.googleMapsLink ||
                  ((order as any).userCoords?.latitude
                    ? `https://maps.google.com/?q=${(order as any).userCoords.latitude},${(order as any).userCoords.longitude}`
                    : "");
                const itemsText = itemsToShow
                  .map(
                    (it: any) =>
                      `${it.quantity || 1} x ${it.name}${it.selectedSize ? ` (${it.selectedSize})` : ""}`,
                  )
                  .join(", ");
                return (
                  <li
                    key={order.id}
                    data-order-card="1"
                    data-order-id={order.id}
                    data-order-status={String(order.status || "pending")}
                    data-order-name={order.userName || (order as any).name || "Customer"}
                    data-order-phone={phone}
                    data-order-address={address}
                    data-order-total={total}
                    data-order-items={itemsText}
                    data-order-location={mapsLink}
                    className={`rounded-xl border bg-white p-3 ${
                      info.key === "new"
                        ? "border-pink-300 ring-2 ring-pink-100"
                        : info.key === "delivered"
                          ? "border-emerald-200"
                          : "border-zinc-200"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-zinc-900 truncate">
                          {order.userName || (order as any).name || "Customer"}
                        </p>
                        {phone && (
                          <a
                            href={`tel:${phone}`}
                            className="text-[13px] font-semibold text-[#D70F64] flex items-center gap-1 mt-0.5"
                          >
                            <Phone className="w-3.5 h-3.5" /> {phone}
                          </a>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-zinc-900">
                          Rs. {total.toLocaleString("en-PK")}
                        </p>
                        <p className="text-[11px] font-medium text-zinc-400 mt-0.5">
                          {formatOrderTime(orderMs(order))}
                        </p>
                        <span
                          className={`mt-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${info.cls}`}
                        >
                          {info.key === "new" && <Bell className="w-3 h-3" />}
                          {info.key === "preparing" && <ChefHat className="w-3 h-3" />}
                          {info.key === "out" && <Bike className="w-3 h-3" />}
                          {info.key === "delivered" && (
                            <PackageCheck className="w-3 h-3" />
                          )}
                          {info.label}
                        </span>
                      </div>
                    </div>
                    <ul className="mt-2 space-y-0.5 border-t border-zinc-100 pt-2">
                      {itemsToShow.map((it: any, i: number) => (
                        <li
                          key={i}
                          className="text-[13px] font-medium text-zinc-700 leading-snug flex items-baseline justify-between gap-3"
                        >
                          <span className="min-w-0">
                            <span className="font-bold text-zinc-900">
                              {it.quantity || 1} ×
                            </span>{" "}
                            {it.name}
                            {it.selectedSize ? ` (${it.selectedSize})` : ""}
                            {it.selectedFlavor ? ` — ${it.selectedFlavor}` : ""}
                          </span>
                          <span className="text-zinc-500 shrink-0">
                            Rs.{" "}
                            {(
                              (Number(it.price) || 0) * (Number(it.quantity) || 1)
                            ).toLocaleString("en-PK")}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {address && (
                      <p className="mt-2 text-[12px] font-medium text-zinc-500 leading-snug flex items-start gap-1">
                        <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-zinc-400" />
                        <span>
                          Pata: {address}
                          {mapsLink && (
                            <>
                              {" · "}
                              <a
                                href={mapsLink}
                                target="_blank"
                                rel="noreferrer"
                                className="font-bold text-[#D70F64]"
                              >
                                Location kholo
                              </a>
                            </>
                          )}
                        </span>
                      </p>
                    )}
                    {info.nextStatus && info.nextLabel ? (
                      <button
                        type="button"
                        disabled={busyOrderId === order.id}
                        onClick={() =>
                          changeOrderStatus(order, info.nextStatus!)
                        }
                        className={`mt-3 w-full min-h-[48px] rounded-xl text-[15px] font-extrabold text-white flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition disabled:opacity-60 ${
                          info.key === "new"
                            ? "bg-[#D70F64] hover:bg-[#B80C54]"
                            : info.key === "out"
                              ? "bg-emerald-600 hover:bg-emerald-700"
                              : "bg-zinc-900 hover:bg-zinc-700"
                        }`}
                      >
                        {busyOrderId === order.id ? (
                          <Loader2 className="w-5 h-5 animate-spin" />
                        ) : info.key === "new" ? (
                          <CheckCircle2 className="w-5 h-5" />
                        ) : info.key === "accepted" ? (
                          <ChefHat className="w-5 h-5" />
                        ) : info.key === "preparing" ? (
                          <Bike className="w-5 h-5" />
                        ) : (
                          <PackageCheck className="w-5 h-5" />
                        )}
                        {info.nextLabel}
                      </button>
                    ) : info.key === "delivered" ? (
                      <p className="mt-3 rounded-xl bg-emerald-50 border border-emerald-100 px-3 py-2.5 text-[13px] font-bold text-emerald-700 flex items-center gap-1.5">
                        <PackageCheck className="w-4 h-4" />
                        Delivery ho gayi — order mukammal hai.
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        )}

        {/* 3. Items: price, Chalu/Band, naam/tasveer, delete */}
        {activeTab === "items" && (
        <section className="bg-white rounded-2xl border border-zinc-200 p-3.5 sm:p-4 shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[15px] font-bold tracking-tight text-zinc-900 flex items-center gap-1.5">
              <UtensilsCrossed className="w-[18px] h-[18px] text-zinc-400" />
              Mere Items ({myDishes.length})
            </h2>
            <button
              type="button"
              onClick={() => goTab("add")}
              className="shrink-0 min-h-[40px] px-3.5 rounded-lg bg-[#D70F64] hover:bg-[#B80C54] text-white text-[13px] font-bold flex items-center gap-1 cursor-pointer active:scale-[0.97] transition"
            >
              <Plus className="w-4 h-4" />
              Naya Item
            </button>
          </div>
          <p className="text-xs text-zinc-500 font-medium mt-0.5 leading-snug">
            Price badal kar <b>Save</b> dabayein. Jo cheez khatam ho jaye
            us ka switch <b>Band</b> karke <b>Save</b> dabayein, tabhi
            customer ko Band dikhega.
          </p>

          <label className="mt-3 flex items-center gap-2 rounded-xl border border-zinc-300 px-3 min-h-[44px] bg-white focus-within:border-[#D70F64] focus-within:ring-2 focus-within:ring-[#D70F64]/15">
            <Search className="w-4 h-4 text-zinc-400 shrink-0" />
            <input
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
              placeholder="Item ka naam likh kar dhoondein"
              className="w-full outline-none text-base sm:text-sm font-medium bg-transparent placeholder:text-zinc-400"
            />
          </label>

          {myDishes.length === 0 ? (
            <div className="py-8 text-center">
              <div className="w-11 h-11 rounded-full bg-zinc-100 flex items-center justify-center mx-auto">
                <UtensilsCrossed className="w-5 h-5 text-zinc-400" />
              </div>
              <p className="mt-2.5 text-sm font-bold text-zinc-800">
                Abhi koi item nahi hai
              </p>
              <p className="mt-0.5 text-xs text-zinc-500 font-medium leading-relaxed px-4">
                Pehla item add karein. Agar items hone chahiye thay to page
                dobara kholein, ya malik ko batayein.
              </p>
              <button
                type="button"
                onClick={() => goTab("add")}
                className="mt-4 min-h-[46px] px-5 rounded-xl bg-[#D70F64] hover:bg-[#B80C54] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-[0.98] transition"
              >
                <Plus className="w-4 h-4" />
                Pehla Item Add Karein
              </button>
            </div>
          ) : shownDishes.length === 0 ? (
            <p className="py-6 text-center text-[13px] font-semibold text-zinc-500">
              Is naam ka koi item nahi mila.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {shownDishes.map((dish) => {
                const edit = editFor(dish);
                const dirty = isDirty(dish);
                const saving = savingId === dish.id;
                return (
                  <li
                    key={dish.id}
                    className={`rounded-xl border p-3 ${
                      edit.isAvailable
                        ? "border-zinc-200 bg-white"
                        : "border-zinc-200 bg-zinc-50"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {dish.imageUrl ? (
                        <img
                          src={dish.imageUrl}
                          alt=""
                          loading="lazy"
                          className={`w-11 h-11 rounded-lg object-cover shrink-0 bg-zinc-100 ${
                            edit.isAvailable ? "" : "opacity-50 grayscale"
                          }`}
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-zinc-100 flex items-center justify-center shrink-0">
                          <UtensilsCrossed className="w-4 h-4 text-zinc-400" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-bold leading-tight truncate ${
                            edit.isAvailable ? "text-zinc-900" : "text-zinc-500"
                          }`}
                        >
                          {dish.name}
                        </p>
                        <p className="text-[11px] font-medium text-zinc-400 mt-0.5 flex items-center gap-1.5">
                          <span className="truncate">{dish.category}</span>
                          {!edit.isAvailable && (
                            <span className="shrink-0 rounded-full bg-red-50 text-red-700 px-1.5 py-px text-[10px] font-bold">
                              Band hai
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="shrink-0 flex flex-col items-center gap-0.5">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={edit.isAvailable}
                          aria-label={`${dish.name} ${edit.isAvailable ? "band karein" : "chalu karein"}`}
                          onClick={() =>
                            setEdit(dish, { isAvailable: !edit.isAvailable })
                          }
                          className={`relative w-12 h-7 rounded-full cursor-pointer transition-colors duration-200 active:scale-[0.97] ${
                            edit.isAvailable ? "bg-emerald-500" : "bg-zinc-300"
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-all duration-200 ${
                              edit.isAvailable ? "left-[22px]" : "left-0.5"
                            }`}
                          />
                        </button>
                        <span
                          className={`text-[10px] font-bold ${
                            edit.isAvailable ? "text-emerald-600" : "text-zinc-400"
                          }`}
                        >
                          {edit.isAvailable ? "Chalu" : "Band"}
                        </span>
                      </div>
                    </div>

                    {/* Price boxes get the full card width so the whole
                        number (e.g. 1150) and label (Medium/Large) always
                        show; Save lives in the action row below instead of
                        squeezing this row. */}
                    <div
                      className="mt-2.5 grid w-full gap-1.5"
                      style={{
                        gridTemplateColumns: `repeat(${Math.max(2, Math.min(4, 1 + (dish.sizes?.length || 0)))}, minmax(0, 1fr))`,
                      }}
                    >
                      <label className="block min-w-0">
                        <span className="block text-[11px] leading-4 font-semibold text-zinc-500 truncate">
                          Price
                        </span>
                        <input
                          inputMode="numeric"
                          value={edit.price}
                          onChange={(e) =>
                            setEdit(dish, {
                              price: e.target.value.replace(/[^\d]/g, ""),
                            })
                          }
                          className="mt-0.5 w-full min-w-0 min-h-[42px] rounded-lg border border-zinc-300 px-1 text-center text-[15px] font-bold tabular-nums outline-none focus:border-[#D70F64] focus:ring-2 focus:ring-[#D70F64]/15"
                        />
                      </label>
                      {(dish.sizes || []).map((size, i) => (
                        <label key={size.name} className="block min-w-0">
                          <span className="block text-[11px] leading-4 font-semibold text-zinc-500 truncate">
                            {size.name}
                          </span>
                          <input
                            inputMode="numeric"
                            value={edit.sizePrices[i] ?? ""}
                            onChange={(e) => {
                              const next = [...edit.sizePrices];
                              next[i] = e.target.value.replace(/[^\d]/g, "");
                              setEdit(dish, { sizePrices: next });
                            }}
                            className="mt-0.5 w-full min-w-0 min-h-[42px] rounded-lg border border-zinc-300 px-1 text-center text-[15px] font-bold tabular-nums outline-none focus:border-[#D70F64] focus:ring-2 focus:ring-[#D70F64]/15"
                          />
                        </label>
                      ))}
                    </div>

                    <div className="mt-2 grid grid-cols-[1.3fr_1.25fr_0.8fr] gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSaveItem(dish)}
                        disabled={!dirty || saving}
                        className={`min-w-0 min-h-[42px] px-1 rounded-lg text-xs min-[400px]:text-[13px] font-bold flex items-center justify-center gap-1 whitespace-nowrap transition ${
                          dirty
                            ? "bg-[#D70F64] hover:bg-[#B80C54] text-white cursor-pointer active:scale-[0.97]"
                            : savedId === dish.id
                              ? "bg-emerald-50 text-emerald-700 cursor-not-allowed"
                              : "bg-zinc-100 text-zinc-400 cursor-not-allowed"
                        }`}
                      >
                        {saving ? (
                          <Loader2 className="w-3.5 h-3.5 min-[400px]:w-4 min-[400px]:h-4 shrink-0 animate-spin" />
                        ) : savedId === dish.id ? (
                          <CheckCircle2 className="w-3.5 h-3.5 min-[400px]:w-4 min-[400px]:h-4 shrink-0" />
                        ) : (
                          <Save className="w-3.5 h-3.5 min-[400px]:w-4 min-[400px]:h-4 shrink-0" />
                        )}
                        {saving
                          ? "Save…"
                          : savedId === dish.id
                            ? "Save ho gaya"
                            : "Save karein"}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditForm(dish)}
                        className={`min-w-0 min-h-[42px] px-1 rounded-lg text-xs min-[400px]:text-[13px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer active:scale-[0.98] transition ${
                          editingId === dish.id
                            ? "bg-zinc-900 text-white"
                            : "bg-zinc-100 hover:bg-zinc-200 text-zinc-800"
                        }`}
                      >
                        <Pencil className="w-3.5 h-3.5 shrink-0 max-[399px]:hidden" />
                        Naam / Tasveer
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setConfirmDeleteId(
                            confirmDeleteId === dish.id ? null : dish.id,
                          );
                        }}
                        className="min-w-0 min-h-[42px] px-1 rounded-lg bg-white border border-red-200 hover:bg-red-50 text-red-600 text-xs min-[400px]:text-[13px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer active:scale-[0.98] transition"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0 max-[399px]:hidden" />
                        Delete
                      </button>
                    </div>

                    {confirmDeleteId === dish.id && (
                      <div className="mt-2.5 rounded-xl bg-red-50 border border-red-200 p-3">
                        <p className="text-sm font-bold text-red-900 leading-relaxed">
                          Pakka delete karna hai? <b>"{dish.name}"</b> customer
                          ko bilkul nahi dikhega aur ye wapas nahi aayega. Agar
                          sirf aaj khatam hua hai to delete na karein — upar
                          wala <b>Band</b> button dabayein.
                        </p>
                        <div className="mt-3 flex flex-col sm:flex-row gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(dish)}
                            disabled={deletingId === dish.id}
                            className="flex-1 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-[15px] font-bold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition disabled:opacity-60"
                          >
                            {deletingId === dish.id ? (
                              <Loader2 className="w-5 h-5 animate-spin" />
                            ) : (
                              <Trash2 className="w-5 h-5" />
                            )}
                            {deletingId === dish.id
                              ? "Delete ho raha hai…"
                              : "Haan, pakka delete kar dein"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            disabled={deletingId === dish.id}
                            className="min-h-[44px] px-5 rounded-xl bg-white border border-zinc-300 text-zinc-900 text-sm font-bold cursor-pointer active:scale-[0.98] transition disabled:opacity-60"
                          >
                            Nahi, rehne dein
                          </button>
                        </div>
                      </div>
                    )}

                    {editingId === dish.id && (
                      <div className="mt-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-3 space-y-3">
                        <h3 className="text-sm font-bold text-zinc-900 flex items-center gap-1.5">
                          <Pencil className="w-[18px] h-[18px] text-zinc-400" />
                          Naam / Tasveer Badlein
                        </h3>
                        <label className="block">
                          <span className="text-[13px] font-semibold text-zinc-600">
                            Item ka naam *
                          </span>
                          <input
                            value={editForm.name}
                            maxLength={MAX_NAME_LENGTH}
                            onChange={(e) =>
                              patchEditForm({ name: e.target.value, error: "" })
                            }
                            className="mt-1 w-full min-h-[48px] rounded-xl border border-zinc-300 bg-white px-3 text-[15px] font-semibold outline-none focus:border-[#D70F64] focus:ring-2 focus:ring-[#D70F64]/15"
                          />
                        </label>
                        <CategoryField
                          categories={
                            myCategories.includes(editForm.category)
                              ? myCategories
                              : [editForm.category, ...myCategories]
                          }
                          value={editForm.category}
                          newValue={editForm.newCategory}
                          useNew={editForm.useNewCategory}
                          onChange={(patch) =>
                            patchEditForm({
                              ...(patch.value !== undefined
                                ? { category: patch.value }
                                : {}),
                              ...(patch.newValue !== undefined
                                ? { newCategory: patch.newValue }
                                : {}),
                              ...(patch.useNew !== undefined
                                ? { useNewCategory: patch.useNew }
                                : {}),
                              error: "",
                            })
                          }
                        />
                        <label className="block">
                          <span className="text-[13px] font-semibold text-zinc-600">
                            Chhoti si tafseel (description)
                          </span>
                          <textarea
                            value={editForm.description}
                            maxLength={MAX_DESCRIPTION_LENGTH}
                            rows={2}
                            onChange={(e) =>
                              patchEditForm({
                                description: e.target.value,
                                error: "",
                              })
                            }
                            className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-[15px] font-medium outline-none focus:border-[#D70F64] focus:ring-2 focus:ring-[#D70F64]/15 resize-none"
                          />
                        </label>
                        <ImagePickField
                          currentImageUrl={dish.imageUrl}
                          picked={editForm.image}
                          busy={editForm.imageBusy}
                          error={editForm.imageError}
                          onPick={(file) => pickImageInto(file, patchEditForm)}
                          onClearPicked={() =>
                            patchEditForm({ image: null, imageError: "" })
                          }
                        />
                        <p className="text-xs font-semibold text-zinc-500 leading-relaxed">
                          Price badalna ho to upar price wale khane se badal kar
                          Save dabayein.
                        </p>
                        {editForm.error && (
                          <p className="rounded-xl bg-red-50 border border-red-200 px-3 py-2.5 text-[13px] font-semibold text-red-900 leading-snug">
                            {editForm.error}
                          </p>
                        )}
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(dish)}
                            disabled={editForm.saving || editForm.imageBusy}
                            className="flex-1 min-h-[46px] rounded-xl bg-[#D70F64] hover:bg-[#B80C54] text-white text-[15px] font-bold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition disabled:opacity-60"
                          >
                            {editForm.saving ? (
                              <Loader2 className="w-5 h-5 animate-spin" />
                            ) : (
                              <Save className="w-5 h-5" />
                            )}
                            {editForm.saving
                              ? "Save ho raha hai…"
                              : "Tabdeeli Save Karein"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            disabled={editForm.saving}
                            className="min-h-[46px] px-5 rounded-xl bg-white border border-zinc-300 text-zinc-900 text-sm font-bold cursor-pointer active:scale-[0.98] transition disabled:opacity-60"
                          >
                            Band karein
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        )}

        {/* 4. Naya Item */}
        {activeTab === "add" && (
        <section className="bg-white rounded-2xl border border-zinc-200 p-3.5 sm:p-4 shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
          <h2 className="text-[15px] font-bold tracking-tight text-zinc-900 flex items-center gap-1.5">
            <Plus className="w-[18px] h-[18px] text-zinc-400" />
            Naya Item Add Karein
          </h2>
          <p className="text-xs text-zinc-500 font-medium mt-0.5 leading-snug">
            Naam aur price lazmi hai. Tasveer lagane se customer zyada order
            karta hai — pic khud chhoti ho kar save hogi.
          </p>
          {addOpen ? (
            <div className="mt-3 space-y-3">
              <label className="block">
                <span className="text-[13px] font-semibold text-zinc-600">
                  Item ka naam *
                </span>
                <input
                  value={addForm.name}
                  maxLength={MAX_NAME_LENGTH}
                  onChange={(e) => patchAddForm({ name: e.target.value, error: "" })}
                  placeholder="Masalan: Chicken Shawarma"
                  className="mt-1 w-full min-h-[48px] rounded-xl border border-zinc-300 bg-white px-3 text-[15px] font-semibold outline-none focus:border-[#D70F64] focus:ring-2 focus:ring-[#D70F64]/15"
                />
              </label>
              <label className="block">
                <span className="text-[13px] font-semibold text-zinc-600">
                  Price (Rs.) *
                </span>
                <input
                  inputMode="numeric"
                  value={addForm.price}
                  onChange={(e) =>
                    patchAddForm({
                      price: e.target.value.replace(/[^\d]/g, "").slice(0, 6),
                      error: "",
                    })
                  }
                  placeholder="Masalan: 350"
                  className="mt-1 w-full min-h-[48px] rounded-xl border border-zinc-300 bg-white px-3 text-[15px] font-semibold outline-none focus:border-[#D70F64] focus:ring-2 focus:ring-[#D70F64]/15"
                />
              </label>
              <CategoryField
                categories={myCategories}
                value={addForm.category}
                newValue={addForm.newCategory}
                useNew={addForm.useNewCategory}
                onChange={(patch) =>
                  patchAddForm({
                    ...(patch.value !== undefined ? { category: patch.value } : {}),
                    ...(patch.newValue !== undefined
                      ? { newCategory: patch.newValue }
                      : {}),
                    ...(patch.useNew !== undefined
                      ? { useNewCategory: patch.useNew }
                      : {}),
                    error: "",
                  })
                }
              />
              <label className="block">
                <span className="text-[13px] font-semibold text-zinc-600">
                  Chhoti si tafseel (description) — na likhein to bhi chalega
                </span>
                <textarea
                  value={addForm.description}
                  maxLength={MAX_DESCRIPTION_LENGTH}
                  rows={2}
                  onChange={(e) =>
                    patchAddForm({ description: e.target.value, error: "" })
                  }
                  placeholder="Masalan: Garam paratha, chicken, sauce aur salad ke saath"
                  className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-[15px] font-medium outline-none focus:border-[#D70F64] focus:ring-2 focus:ring-[#D70F64]/15 resize-none"
                />
              </label>
              <ImagePickField
                picked={addForm.image}
                busy={addForm.imageBusy}
                error={addForm.imageError}
                onPick={(file) => pickImageInto(file, patchAddForm)}
                onClearPicked={() => patchAddForm({ image: null, imageError: "" })}
              />
              <p className="text-xs font-semibold text-zinc-500 leading-relaxed">
                Tasveer lagane se customer zyada order karta hai. Pic kitni bhi
                bari ho, yahan khud chhoti ho kar save hogi — site slow nahi
                hogi.
              </p>
              {addForm.error && (
                <p className="rounded-xl bg-red-50 border border-red-200 px-3 py-2.5 text-[13px] font-semibold text-red-900 leading-snug">
                  {addForm.error}
                </p>
              )}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={handleAddItem}
                  disabled={addForm.saving || addForm.imageBusy}
                  className="flex-1 min-h-[50px] rounded-xl bg-[#D70F64] hover:bg-[#B80C54] text-white text-[15px] font-bold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition disabled:opacity-60"
                >
                  {addForm.saving ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Plus className="w-5 h-5" />
                  )}
                  {addForm.saving ? "Item add ho raha hai…" : "Item Add Kar Dein"}
                </button>
                <button
                  type="button"
                  onClick={() => { setAddOpen(false); setActiveTab("items"); }}
                  disabled={addForm.saving}
                  className="min-h-[50px] px-5 rounded-xl bg-white border border-zinc-300 text-zinc-900 text-[15px] font-bold cursor-pointer active:scale-[0.98] transition disabled:opacity-60"
                >
                  Band karein
                </button>
              </div>
            </div>
          ) : (
            <div className="py-8 text-center">
              <div className="w-11 h-11 rounded-full bg-emerald-50 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              </div>
              <p className="mt-2.5 text-sm font-bold text-zinc-800">
                Item add ho gaya hai
              </p>
              <p className="mt-0.5 text-xs text-zinc-500 font-medium">
                Customer ko menu me dikhega aur order WhatsApp par aayega.
              </p>
              <div className="mt-4 flex flex-col sm:flex-row gap-2 justify-center">
                <button
                  type="button"
                  onClick={() => goTab("add")}
                  className="min-h-[46px] px-5 rounded-xl bg-[#D70F64] hover:bg-[#B80C54] text-white text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition"
                >
                  <Plus className="w-4 h-4" />
                  Aur Item Add Karein
                </button>
                <button
                  type="button"
                  onClick={() => goTab("items")}
                  className="min-h-[46px] px-5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-sm font-bold cursor-pointer active:scale-[0.98] transition"
                >
                  Mere Items Dekhein
                </button>
              </div>
            </div>
          )}
        </section>
        )}

        {/* 5. Settings: WhatsApp number + password */}
        {activeTab === "settings" && (
          <>
        <section className="bg-white rounded-2xl border border-zinc-200 p-3.5 sm:p-4 shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
          <h2 className="text-[15px] font-bold tracking-tight text-zinc-900 flex items-center gap-1.5">
            <MessageCircle className="w-5 h-5 text-zinc-400" />
            Mera WhatsApp Number
          </h2>
          <p className="text-xs text-zinc-500 font-medium mt-0.5 leading-snug">
            Customer ka order isi number par WhatsApp hota hai.
            {effectiveWhatsapp && (
              <>
                {" "}
                Abhi order{" "}
                <b className="text-zinc-900">
                  0{effectiveWhatsapp.replace(/^92/, "")}
                </b>{" "}
                par jata hai.
              </>
            )}
          </p>
          <div className="mt-2.5 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-[13px] font-semibold text-amber-900 leading-snug flex items-start gap-2">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>
              Khabardar: ghalat number likha to order kisi aur ke paas jayega
              aur aap ko pata bhi nahi chalega. Number do dafa parh kar
              Save karein.
            </span>
          </div>
          <label className="block mt-4">
            <span className="text-[13px] font-semibold text-zinc-600">
              WhatsApp number (11 digit, 03 se shuru)
            </span>
            <input
              inputMode="tel"
              value={whatsappInput}
              onChange={(e) => {
                setWhatsappInput(e.target.value.replace(/[^\d]/g, "").slice(0, 11));
                setWhatsappTouched(true);
                setConfirmWhatsapp(false);
              }}
              placeholder="03001234567"
              className={`mt-1 w-full min-h-[48px] rounded-xl border px-3.5 text-base font-bold tracking-wide outline-none focus:ring-2 focus:ring-[#D70F64]/15 ${
                whatsappInput.length > 0 && !whatsappValid
                  ? "border-red-400 bg-red-50"
                  : "border-zinc-300 focus:border-[#D70F64]"
              }`}
            />
          </label>
          {whatsappInput.length > 0 && !whatsappValid && (
            <p className="mt-2 text-sm font-bold text-red-700">
              Ye number sahi nahi lag raha — 11 digit hone chahiyein aur 03
              se shuru hona chahiye.
            </p>
          )}
          {confirmWhatsapp && whatsappValid && (
            <div className="mt-2.5 rounded-xl bg-red-50 border border-red-200 px-3 py-2.5 text-[13px] font-semibold text-red-900 leading-snug">
              Pakka yehi number hai: <b>{whatsappDigits}</b>? Is ke baad har
              order isi number par aayega.
            </div>
          )}
          <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={handleSaveWhatsapp}
              disabled={!whatsappValid || whatsappBusy}
              className={`flex-1 min-h-[48px] rounded-xl text-[15px] font-bold text-white flex items-center justify-center gap-2 transition ${
                whatsappValid
                  ? confirmWhatsapp
                    ? "bg-red-600 hover:bg-red-700 cursor-pointer active:scale-[0.98]"
                    : "bg-[#D70F64] hover:bg-[#B80C54] cursor-pointer active:scale-[0.98]"
                  : "bg-zinc-300 cursor-not-allowed"
              }`}
            >
              {whatsappBusy ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Save className="w-5 h-5" />
              )}
              {confirmWhatsapp ? "Haan, yehi number save karein" : "Number Save karein"}
            </button>
            {confirmWhatsapp && (
              <button
                type="button"
                onClick={() => setConfirmWhatsapp(false)}
                className="min-h-[48px] px-5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-sm font-bold cursor-pointer active:scale-[0.98] transition"
              >
                Nahi, dobara dekhta hoon
              </button>
            )}
          </div>
        </section>

        {/* Password badalna */}
        <section className="bg-white rounded-2xl border border-zinc-200 p-3.5 sm:p-4 shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
          <h2 className="text-[15px] font-bold tracking-tight text-zinc-900 flex items-center gap-1.5">
            <KeyRound className="w-[18px] h-[18px] text-zinc-400" />
            Mera Password Badlein
          </h2>
          <p className="text-xs text-zinc-500 font-medium mt-0.5 leading-snug">
            Pehle purana password likhein, phir naya password do dafa likhein
            taake ghalti na ho. Naya password kam se kam 6 harf ka ho.
          </p>

          <div className="mt-3 space-y-3">
            <label className="block">
              <span className="text-[13px] font-semibold text-zinc-600">
                Purana password
              </span>
              <input
                type={showPasswords ? "text" : "password"}
                autoComplete="current-password"
                value={oldPassword}
                onChange={(e) => {
                  setOldPassword(e.target.value);
                  setPasswordError("");
                  setPasswordDone(false);
                }}
                placeholder="Purana password likhein"
                className="mt-1 w-full min-h-[48px] rounded-xl border border-zinc-300 px-3.5 text-[15px] font-semibold outline-none focus:border-[#D70F64] focus:ring-2 focus:ring-[#D70F64]/15"
              />
            </label>
            <label className="block">
              <span className="text-[13px] font-semibold text-zinc-600">
                Naya password (kam se kam 6 harf)
              </span>
              <input
                type={showPasswords ? "text" : "password"}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setPasswordError("");
                  setPasswordDone(false);
                }}
                placeholder="Naya password likhein"
                className="mt-1 w-full min-h-[48px] rounded-xl border border-zinc-300 px-3.5 text-[15px] font-semibold outline-none focus:border-[#D70F64] focus:ring-2 focus:ring-[#D70F64]/15"
              />
            </label>
            <label className="block">
              <span className="text-[13px] font-semibold text-zinc-600">
                Naya password dobara likhein (wahi wala)
              </span>
              <input
                type={showPasswords ? "text" : "password"}
                autoComplete="new-password"
                value={newPasswordAgain}
                onChange={(e) => {
                  setNewPasswordAgain(e.target.value);
                  setPasswordError("");
                  setPasswordDone(false);
                }}
                placeholder="Naya password dobara likhein"
                className={`mt-1 w-full min-h-[48px] rounded-xl border px-3.5 text-[15px] font-semibold outline-none focus:ring-2 focus:ring-[#D70F64]/15 ${
                  newPasswordAgain.length > 0 && newPassword !== newPasswordAgain
                    ? "border-red-400 bg-red-50"
                    : "border-zinc-300 focus:border-[#D70F64]"
                }`}
              />
            </label>
            {newPasswordAgain.length > 0 && newPassword !== newPasswordAgain && (
              <p className="text-sm font-bold text-red-700">
                Naya password dono jagah aik jaisa nahi hai. Dono khano me
                bilkul wahi likhein.
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowPasswords((v) => !v)}
              className="min-h-[40px] px-3.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer active:scale-[0.97] transition"
            >
              {showPasswords ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
              {showPasswords ? "Password chhupayein" : "Password dikhayein"}
            </button>
          </div>

          {passwordError && (
            <p className="mt-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2.5 text-[13px] font-semibold text-red-900 leading-snug">
              {passwordError}
            </p>
          )}
          {passwordDone && (
            <p className="mt-3 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2.5 text-[13px] font-semibold text-emerald-900 leading-snug flex items-start gap-2">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <span>
                Password badal gaya hai. Agli dafa login me naya password
                likhein. Naya password kisi ko na batayein.
              </span>
            </p>
          )}

          <button
            type="button"
            onClick={handleChangePassword}
            disabled={passwordBusy}
            className="mt-3 w-full min-h-[48px] rounded-xl bg-[#D70F64] hover:bg-[#B80C54] text-white text-[15px] font-bold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition disabled:opacity-60"
          >
            {passwordBusy ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <KeyRound className="w-5 h-5" />
            )}
            {passwordBusy ? "Password badal raha hai…" : "Password Badal Dein"}
          </button>
        </section>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] rounded-xl bg-white border border-zinc-300 text-zinc-800 text-[13px] font-semibold cursor-pointer active:scale-[0.98] transition"
          >
            Site dekhein (customer wali)
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="min-h-[46px] rounded-xl bg-white border border-red-200 text-red-600 text-[13px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition"
          >
            <LogOut className="w-4 h-4" />
            Bahir Niklein
          </button>
        </div>
        <p className="text-center text-[11px] font-medium text-zinc-400 leading-relaxed px-2 pb-1">
          Kuch samajh na aaye ya save na ho to malik ko batayein. Dukaan ki
          timing badalna malik ke paas hai — item, tasveer, WhatsApp number
          aur password aap khud badal sakte hain.
        </p>
          </>
        )}
      </main>

      {/* Order Detail — neeche wale button se khulti hai, dobara
          dabane (ya X se) band ho jati hai. Upar jagah nahi leti. */}
      {showOrderDetail && (
        <section
          aria-label="Orders aur Income detail"
          className="fixed left-3 right-3 bottom-[78px] sm:left-auto sm:right-4 sm:bottom-4 sm:w-[540px] z-40 max-h-[72vh] overflow-y-auto rounded-2xl bg-white border border-zinc-200 shadow-2xl"
        >
          <div className="px-3.5 pt-3 sm:px-4 flex items-center justify-between gap-2">
            <p className="text-[13px] font-bold text-zinc-900 flex items-center gap-1.5">
              <CalendarDays className="w-4 h-4 text-[#D70F64]" />
              Orders aur Income
            </p>
            <p className="hidden sm:block text-[11px] font-medium text-zinc-400">
              Sale delivery samait · cancel shamil nahi
            </p>
            <button
              type="button"
              onClick={() => setShowOrderDetail(false)}
              aria-label="Order Detail band karein"
              className="shrink-0 w-8 h-8 rounded-lg bg-zinc-100 hover:bg-zinc-200 flex items-center justify-center cursor-pointer active:scale-[0.97] transition"
            >
              <X className="w-4 h-4 text-zinc-600" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 px-3.5 py-3 sm:px-4">
            {(
              [
                ["Aaj ke Orders", orderStats.today, true],
                ["Kal ke Orders", orderStats.yesterday, false],
                ["Is Hafta (7 din)", orderStats.week, false],
                ["Is Mahina", orderStats.month, false],
                ["Total (sab)", orderStats.total, false],
              ] as const
            ).map(([label, stat, highlight]) => (
              <div
                key={label}
                className={`rounded-xl border px-3 py-2.5 ${
                  highlight
                    ? "border-pink-200 bg-pink-50/70"
                    : "border-zinc-100 bg-zinc-50/70"
                }`}
              >
                <p className="text-[11px] font-semibold text-zinc-500 leading-tight">
                  {label}
                </p>
                <p className="text-xl leading-6 font-bold tracking-tight text-zinc-900">
                  {ordersLoading ? "…" : stat.count}
                  <span className="text-[11px] font-semibold text-zinc-400"> orders</span>
                </p>
                <p className="text-[13px] font-bold text-emerald-700 leading-tight">
                  Rs. {stat.income.toLocaleString("en-PK")}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Mobile par neeche chipki tab patti — angutha asaan */}
      <nav
        aria-label="Panel ke hisse"
        className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-zinc-200 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 px-1.5 py-1.5">
          {panelTabs.map(({ id, label, Icon, badge }) => (
            <button
              key={id}
              type="button"
              onClick={() => goTab(id)}
              aria-current={activeTab === id ? "page" : undefined}
              className={`relative min-h-[54px] rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-[0.97] transition ${
                activeTab === id
                  ? "bg-[#D70F64]/10 text-[#D70F64]"
                  : "text-zinc-500"
              }`}
            >
              <span className="relative">
                <Icon className="w-5 h-5" />
                {badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-4 h-4 px-0.5 rounded-full bg-[#D70F64] text-white text-[10px] font-bold flex items-center justify-center">
                    {badge}
                  </span>
                )}
              </span>
              <span className="text-[11px] font-bold leading-none">{label}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowOrderDetail((v) => !v)}
            aria-expanded={showOrderDetail}
            className={`relative min-h-[54px] rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-[0.97] transition ${
              showOrderDetail
                ? "bg-[#D70F64]/10 text-[#D70F64]"
                : "text-zinc-500"
            }`}
          >
            <BarChart3 className="w-5 h-5" />
            <span className="text-[10px] font-bold leading-none whitespace-nowrap">
              Order Detail
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
}
