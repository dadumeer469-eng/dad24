import React, { useEffect, useMemo, useRef, useState } from "react";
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
  CheckCircle2,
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
  Store,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { auth, cleanObject, db } from "../firebase";
import type { Dish, Order, SystemSettings, UserProfile } from "../types";
import { restaurantHoursText } from "../config/siteConfig";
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
 *  2. Apne orders dekhna (order WhatsApp par hi jata hai, ye sirf record hai).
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
      <span className="text-xs font-black text-zinc-600">Tasveer (pic)</span>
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
        <div className="mt-1.5 flex items-start gap-3">
          <img
            src={previewUrl}
            alt=""
            className="w-24 h-24 rounded-2xl object-cover bg-zinc-100 border border-zinc-200 shrink-0"
          />
          <div className="min-w-0 flex-1">
            {picked ? (
              <p className="text-sm font-bold text-emerald-800 leading-relaxed">
                Nayi pic tayyar hai: {formatFileSize(picked.originalBytes)} se
                chhoti ho kar sirf {formatFileSize(picked.bytes)} reh gayi (
                {picked.width}×{picked.height}px). Site par load na ke barabar
                pare ga.
              </p>
            ) : (
              <p className="text-sm font-semibold text-zinc-600 leading-relaxed">
                Ye abhi wali tasveer hai. Badalna ho to neeche wala button
                dabayein.
              </p>
            )}
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={busy}
                className="min-h-[48px] px-4 rounded-2xl bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-black flex items-center gap-2 cursor-pointer active:scale-[0.97] transition disabled:opacity-60"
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
                  className="min-h-[48px] px-4 rounded-2xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-sm font-black flex items-center gap-1.5 cursor-pointer active:scale-[0.97] transition disabled:opacity-60"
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
          className="mt-1.5 w-full min-h-[64px] rounded-2xl border-2 border-dashed border-zinc-300 hover:border-[#D70F64] bg-[#fffafc] text-zinc-800 text-base font-black flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition disabled:opacity-60 px-4"
        >
          {busy ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <ImagePlus className="w-5 h-5 text-[#D70F64]" />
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
        <span className="text-xs font-black text-zinc-600">Category</span>
        <select
          value={useNew ? "__new__" : value}
          onChange={(e) => {
            if (e.target.value === "__new__") onChange({ useNew: true });
            else onChange({ useNew: false, value: e.target.value });
          }}
          className="mt-1 w-full min-h-[52px] rounded-xl border border-zinc-300 px-3 text-base font-bold bg-white outline-none focus:border-[#D70F64]"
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
          <span className="text-xs font-black text-zinc-600">
            Nayi category ka naam (masalan: BBQ, Nashta, Mithaas)
          </span>
          <input
            value={newValue}
            maxLength={MAX_CATEGORY_LENGTH}
            onChange={(e) => onChange({ newValue: e.target.value })}
            placeholder="Category ka naam likhein"
            className="mt-1 w-full min-h-[52px] rounded-xl border border-zinc-300 px-3 text-base font-bold outline-none focus:border-[#D70F64]"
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

  const isShopClosed = ownStatus?.isTemporarilyUnavailable === true;
  const [shopBusy, setShopBusy] = useState(false);
  const [confirmCloseShop, setConfirmCloseShop] = useState(false);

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
      showNotice(
        true,
        !isShopClosed
          ? "Dukaan BAND kar di gayi hai. Ab customer order nahi kar sakega."
          : "Dukaan KHUL gayi hai. Ab order aa sakta hai.",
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
        limit(200),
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
  const todayTotal = todayOrders.reduce(
    (sum, o) => sum + (Number(o.grandTotal ?? o.totalPrice) || 0),
    0,
  );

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

  if (!restaurantName) {
    return (
      <div className="min-h-screen bg-[#f7f4ee] flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full bg-white rounded-3xl border border-zinc-200 p-6 text-center space-y-4">
          <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
          <h1 className="text-lg font-black text-zinc-900">
            Is ID ke saath restaurant ka naam nahi likha
          </h1>
          <p className="text-sm text-zinc-600 leading-relaxed">
            Malik ko batayein ke Admin Panel ke "Restaurant ID" hisse se is ID
            par restaurant ka naam likhein. Us ke baghair panel nahi khulega.
          </p>
          <button
            type="button"
            onClick={onLogout}
            className="w-full min-h-[52px] bg-zinc-900 text-white rounded-2xl font-black text-sm cursor-pointer"
          >
            Bahir Niklein
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f7f4ee] text-[#1f1b16] font-sans pb-16">
      {/* Upar wala hissa: naam, timing, Bahir Niklein */}
      <header className="sticky top-0 z-20 bg-[#1c1218] text-white shadow-md">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Store className="w-5 h-5 text-[#FF4D94] shrink-0" />
              <h1 className="text-lg sm:text-xl font-black tracking-tight truncate">
                {restaurantName}
              </h1>
            </div>
            <p className="text-xs text-zinc-300 font-semibold mt-1 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              Timing: {restaurantHoursText(restaurantName)} (Pakistan time)
            </p>
            <p className="text-[11px] text-zinc-400 font-medium mt-0.5">
              Timing badalna malik ke paas hai.
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="shrink-0 min-h-[48px] px-4 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/20 text-sm font-black flex items-center gap-2 cursor-pointer active:scale-[0.97] transition"
          >
            <LogOut className="w-4 h-4" />
            Bahir Niklein
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-4 space-y-5">
        {notice && (
          <div
            role="status"
            className={`rounded-2xl px-4 py-3.5 text-sm font-bold leading-relaxed flex items-start gap-2.5 border ${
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
        {settingsError && (
          <div className="rounded-2xl px-4 py-3 text-sm font-bold bg-amber-50 text-amber-900 border border-amber-200">
            {settingsError}
          </div>
        )}

        {/* 1. Dukaan Khuli / Band */}
        <section className="bg-white rounded-3xl border border-zinc-200 p-4 sm:p-5 shadow-sm">
          <h2 className="text-base font-black flex items-center gap-2">
            <Power className="w-5 h-5 text-[#D70F64]" />
            Dukaan Khuli hai ya Band?
          </h2>
          <p className="text-sm text-zinc-600 font-medium mt-1 leading-relaxed">
            {isShopClosed
              ? "Abhi dukaan BAND hai — customer order nahi kar sakta."
              : "Abhi dukaan KHULI hai — timing ke andar order aa sakta hai."}
          </p>
          {confirmCloseShop && !isShopClosed && (
            <div className="mt-3 rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-bold text-red-900 leading-relaxed">
              Pakka band karna hai? Band karte hi customer order nahi kar
              sakega aur koi naya order nahi aayega, jab tak aap dobara
              dukaan nahi kholte.
            </div>
          )}
          <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={handleShopToggle}
              disabled={shopBusy}
              className={`flex-1 min-h-[60px] rounded-2xl text-base font-black text-white flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition disabled:opacity-60 ${
                isShopClosed
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : confirmCloseShop
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-zinc-900 hover:bg-zinc-800"
              }`}
            >
              {shopBusy ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Power className="w-5 h-5" />
              )}
              {isShopClosed
                ? "Dukaan KHOL dein"
                : confirmCloseShop
                  ? "Haan, pakka BAND kar dein"
                  : "Dukaan BAND karein"}
            </button>
            {confirmCloseShop && !isShopClosed && (
              <button
                type="button"
                onClick={() => setConfirmCloseShop(false)}
                className="min-h-[60px] px-6 rounded-2xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-base font-black cursor-pointer active:scale-[0.98] transition"
              >
                Nahi, khuli rehne dein
              </button>
            )}
          </div>
        </section>

        {/* 2. Orders */}
        <section className="bg-white rounded-3xl border border-zinc-200 p-4 sm:p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-black flex items-center gap-2">
              <UtensilsCrossed className="w-5 h-5 text-[#D70F64]" />
              Mere Orders
            </h2>
            <button
              type="button"
              onClick={() => setRefreshTick((t) => t + 1)}
              className="min-h-[44px] px-3.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-sm font-black flex items-center gap-1.5 cursor-pointer active:scale-[0.97] transition"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
          </div>
          <p className="text-sm text-zinc-600 font-medium mt-1 leading-relaxed">
            Order WhatsApp par hi aata rahega — ye sirf dekhne ke liye hai ke
            kitne order aaye.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setOrderTab("today")}
              className={`min-h-[52px] rounded-2xl text-sm font-black cursor-pointer active:scale-[0.98] transition ${
                orderTab === "today"
                  ? "bg-[#D70F64] text-white"
                  : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
              }`}
            >
              Aaj ke Orders ({todayOrders.length})
            </button>
            <button
              type="button"
              onClick={() => setOrderTab("old")}
              className={`min-h-[52px] rounded-2xl text-sm font-black cursor-pointer active:scale-[0.98] transition ${
                orderTab === "old"
                  ? "bg-[#D70F64] text-white"
                  : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
              }`}
            >
              Purane Orders ({oldOrders.length})
            </button>
          </div>

          {orderTab === "today" && todayOrders.length > 0 && (
            <p className="mt-3 text-sm font-black text-zinc-800">
              Aaj ka kul: Rs. {todayTotal.toLocaleString("en-PK")}
              <span className="text-zinc-500 font-semibold">
                {" "}
                (delivery charge samait)
              </span>
            </p>
          )}

          {ordersLoading ? (
            <p className="mt-5 text-sm font-bold text-zinc-500 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Orders aa rahe hain…
            </p>
          ) : ordersError ? (
            <p className="mt-5 text-sm font-bold text-red-700 leading-relaxed">
              {ordersError}
            </p>
          ) : shownOrders.length === 0 ? (
            <p className="mt-5 text-sm font-semibold text-zinc-500 leading-relaxed">
              {orderTab === "today"
                ? "Aaj abhi tak koi order nahi aaya."
                : "Purana koi order record me nahi hai."}
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {shownOrders.map((order) => {
                const myItems = (order.items || []).filter(
                  (it: any) =>
                    (it?.restaurantName || "").trim().toLowerCase() === nameKey,
                );
                const itemsToShow = myItems.length > 0 ? myItems : order.items || [];
                const total = Number(order.grandTotal ?? order.totalPrice) || 0;
                const phone = order.userPhone || order.phone || "";
                return (
                  <li
                    key={order.id}
                    className="rounded-2xl border border-zinc-200 bg-[#fffafc] p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-black text-zinc-900 truncate">
                          {order.userName || (order as any).name || "Customer"}
                        </p>
                        {phone && (
                          <a
                            href={`tel:${phone}`}
                            className="text-sm font-bold text-[#D70F64] flex items-center gap-1 mt-0.5"
                          >
                            <Phone className="w-3.5 h-3.5" /> {phone}
                          </a>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-black text-zinc-900">
                          Rs. {total.toLocaleString("en-PK")}
                        </p>
                        <p className="text-xs font-semibold text-zinc-500 mt-0.5">
                          {formatOrderTime(orderMs(order))}
                        </p>
                      </div>
                    </div>
                    <ul className="mt-2.5 space-y-1">
                      {itemsToShow.map((it: any, i: number) => (
                        <li
                          key={i}
                          className="text-sm font-semibold text-zinc-700 leading-relaxed"
                        >
                          {it.quantity || 1} × {it.name}
                          {it.selectedSize ? ` (${it.selectedSize})` : ""}
                          {it.selectedFlavor ? ` — ${it.selectedFlavor}` : ""}
                          <span className="text-zinc-500">
                            {" "}
                            · Rs.{" "}
                            {(
                              (Number(it.price) || 0) * (Number(it.quantity) || 1)
                            ).toLocaleString("en-PK")}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {(order.userAddress || order.address) && (
                      <p className="mt-2 text-xs font-semibold text-zinc-500 leading-relaxed">
                        Pata: {order.userAddress || order.address}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* 3. Items: add, price, Chalu/Band, naam/tasveer, delete */}
        <section className="bg-white rounded-3xl border border-zinc-200 p-4 sm:p-5 shadow-sm">
          <h2 className="text-base font-black flex items-center gap-2">
            <UtensilsCrossed className="w-5 h-5 text-[#D70F64]" />
            Mere Items ({myDishes.length})
          </h2>
          <p className="text-sm text-zinc-600 font-medium mt-1 leading-relaxed">
            Price badal kar <b>Save</b> dabayein — customer ko naya rate
            dikhega. Jo cheez aaj khatam ho gayi ho usay <b>Band</b> kar
            dein, kal <b>Chalu</b> kar dein. Naya item khud add kar sakte
            hain, aur har item ka naam/tasveer bhi khud badal sakte hain.
          </p>

          {!addOpen ? (
            <button
              type="button"
              onClick={() => {
                setAddForm(emptyItemForm());
                setAddOpen(true);
              }}
              className="mt-4 w-full min-h-[60px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-black flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition"
            >
              <Plus className="w-5 h-5" />
              Naya Item Add Karein
            </button>
          ) : (
            <div className="mt-4 rounded-2xl border-2 border-emerald-200 bg-emerald-50/50 p-4 space-y-3.5">
              <h3 className="text-base font-black text-zinc-900 flex items-center gap-2">
                <Plus className="w-5 h-5 text-emerald-600" />
                Naya Item
              </h3>
              <label className="block">
                <span className="text-xs font-black text-zinc-600">
                  Item ka naam *
                </span>
                <input
                  value={addForm.name}
                  maxLength={MAX_NAME_LENGTH}
                  onChange={(e) => patchAddForm({ name: e.target.value, error: "" })}
                  placeholder="Masalan: Chicken Shawarma"
                  className="mt-1 w-full min-h-[52px] rounded-xl border border-zinc-300 bg-white px-3 text-base font-bold outline-none focus:border-emerald-600"
                />
              </label>
              <label className="block">
                <span className="text-xs font-black text-zinc-600">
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
                  className="mt-1 w-full min-h-[52px] rounded-xl border border-zinc-300 bg-white px-3 text-base font-black outline-none focus:border-emerald-600"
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
                <span className="text-xs font-black text-zinc-600">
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
                  className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-3 text-base font-semibold outline-none focus:border-emerald-600 resize-none"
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
                <p className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-bold text-red-900 leading-relaxed">
                  {addForm.error}
                </p>
              )}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={handleAddItem}
                  disabled={addForm.saving || addForm.imageBusy}
                  className="flex-1 min-h-[58px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-black flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition disabled:opacity-60"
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
                  onClick={() => setAddOpen(false)}
                  disabled={addForm.saving}
                  className="min-h-[58px] px-6 rounded-2xl bg-white border border-zinc-300 text-zinc-900 text-base font-black cursor-pointer active:scale-[0.98] transition disabled:opacity-60"
                >
                  Band karein
                </button>
              </div>
            </div>
          )}

          <label className="mt-4 flex items-center gap-2 rounded-2xl border border-zinc-300 px-3.5 min-h-[52px] bg-white focus-within:border-[#D70F64]">
            <Search className="w-5 h-5 text-zinc-400 shrink-0" />
            <input
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
              placeholder="Item ka naam likh kar dhoondein"
              className="w-full outline-none text-base font-semibold bg-transparent placeholder:text-zinc-400"
            />
          </label>

          {myDishes.length === 0 ? (
            <p className="mt-5 text-sm font-semibold text-zinc-500 leading-relaxed">
              Abhi is restaurant ka koi item nahi hai. Upar wale hare button
              se pehla item add karein. Agar items hone chahiye thay to page
              dobara kholein, ya malik ko batayein.
            </p>
          ) : shownDishes.length === 0 ? (
            <p className="mt-5 text-sm font-semibold text-zinc-500">
              Is naam ka koi item nahi mila.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {shownDishes.map((dish) => {
                const edit = editFor(dish);
                const dirty = isDirty(dish);
                const saving = savingId === dish.id;
                return (
                  <li
                    key={dish.id}
                    className={`rounded-2xl border p-4 ${
                      edit.isAvailable
                        ? "border-zinc-200 bg-white"
                        : "border-red-200 bg-red-50/60"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {dish.imageUrl && (
                        <img
                          src={dish.imageUrl}
                          alt=""
                          loading="lazy"
                          className="w-14 h-14 rounded-xl object-cover shrink-0 bg-zinc-100"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="font-black text-zinc-900 leading-snug">
                          {dish.name}
                        </p>
                        <p className="text-xs font-bold text-zinc-500 mt-0.5">
                          {dish.category}
                          {!edit.isAvailable && (
                            <span className="text-red-600"> · BAND hai</span>
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setEdit(dish, { isAvailable: !edit.isAvailable })
                        }
                        aria-pressed={edit.isAvailable}
                        className={`shrink-0 min-h-[48px] px-4 rounded-2xl text-sm font-black text-white cursor-pointer active:scale-[0.97] transition ${
                          edit.isAvailable
                            ? "bg-emerald-600 hover:bg-emerald-700"
                            : "bg-red-600 hover:bg-red-700"
                        }`}
                      >
                        {edit.isAvailable ? "Chalu" : "Band"}
                      </button>
                    </div>

                    <div className="mt-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <label className="block">
                        <span className="text-xs font-black text-zinc-600">
                          Price (Rs.)
                        </span>
                        <input
                          inputMode="numeric"
                          value={edit.price}
                          onChange={(e) =>
                            setEdit(dish, {
                              price: e.target.value.replace(/[^\d]/g, ""),
                            })
                          }
                          className="mt-1 w-full min-h-[52px] rounded-xl border border-zinc-300 px-3 text-base font-black outline-none focus:border-[#D70F64]"
                        />
                      </label>
                      {(dish.sizes || []).map((size, i) => (
                        <label key={size.name} className="block">
                          <span className="text-xs font-black text-zinc-600">
                            {size.name} (Rs.)
                          </span>
                          <input
                            inputMode="numeric"
                            value={edit.sizePrices[i] ?? ""}
                            onChange={(e) => {
                              const next = [...edit.sizePrices];
                              next[i] = e.target.value.replace(/[^\d]/g, "");
                              setEdit(dish, { sizePrices: next });
                            }}
                            className="mt-1 w-full min-h-[52px] rounded-xl border border-zinc-300 px-3 text-base font-black outline-none focus:border-[#D70F64]"
                          />
                        </label>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSaveItem(dish)}
                      disabled={!dirty || saving}
                      className={`mt-3.5 w-full min-h-[54px] rounded-2xl text-base font-black flex items-center justify-center gap-2 transition ${
                        dirty
                          ? "bg-[#D70F64] hover:bg-[#B80C54] text-white cursor-pointer active:scale-[0.98]"
                          : "bg-zinc-100 text-zinc-400 cursor-not-allowed"
                      }`}
                    >
                      {saving ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : savedId === dish.id ? (
                        <CheckCircle2 className="w-5 h-5" />
                      ) : (
                        <Save className="w-5 h-5" />
                      )}
                      {saving
                        ? "Save ho raha hai…"
                        : savedId === dish.id
                          ? "Save ho gaya"
                          : dirty
                            ? "Save karein"
                            : "Koi tabdeeli nahi"}
                    </button>
                    <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => openEditForm(dish)}
                        className={`min-h-[52px] rounded-2xl text-sm font-black flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition ${
                          editingId === dish.id
                            ? "bg-zinc-900 text-white"
                            : "bg-zinc-100 hover:bg-zinc-200 text-zinc-900"
                        }`}
                      >
                        <Pencil className="w-4 h-4" />
                        Naam / Tasveer Badlein
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setConfirmDeleteId(
                            confirmDeleteId === dish.id ? null : dish.id,
                          );
                        }}
                        className="min-h-[52px] rounded-2xl bg-white border-2 border-red-200 hover:bg-red-50 text-red-700 text-sm font-black flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition"
                      >
                        <Trash2 className="w-4 h-4" />
                        Item Delete Karein
                      </button>
                    </div>

                    {confirmDeleteId === dish.id && (
                      <div className="mt-3 rounded-2xl bg-red-50 border border-red-200 p-4">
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
                            className="flex-1 min-h-[54px] rounded-2xl bg-red-600 hover:bg-red-700 text-white text-base font-black flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition disabled:opacity-60"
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
                            className="min-h-[54px] px-6 rounded-2xl bg-white border border-zinc-300 text-zinc-900 text-base font-black cursor-pointer active:scale-[0.98] transition disabled:opacity-60"
                          >
                            Nahi, rehne dein
                          </button>
                        </div>
                      </div>
                    )}

                    {editingId === dish.id && (
                      <div className="mt-3 rounded-2xl border-2 border-zinc-200 bg-[#fffafc] p-4 space-y-3.5">
                        <h3 className="text-base font-black text-zinc-900 flex items-center gap-2">
                          <Pencil className="w-5 h-5 text-[#D70F64]" />
                          Naam / Tasveer Badlein
                        </h3>
                        <label className="block">
                          <span className="text-xs font-black text-zinc-600">
                            Item ka naam *
                          </span>
                          <input
                            value={editForm.name}
                            maxLength={MAX_NAME_LENGTH}
                            onChange={(e) =>
                              patchEditForm({ name: e.target.value, error: "" })
                            }
                            className="mt-1 w-full min-h-[52px] rounded-xl border border-zinc-300 bg-white px-3 text-base font-bold outline-none focus:border-[#D70F64]"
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
                          <span className="text-xs font-black text-zinc-600">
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
                            className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-3 text-base font-semibold outline-none focus:border-[#D70F64] resize-none"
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
                          <p className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-bold text-red-900 leading-relaxed">
                            {editForm.error}
                          </p>
                        )}
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(dish)}
                            disabled={editForm.saving || editForm.imageBusy}
                            className="flex-1 min-h-[56px] rounded-2xl bg-[#D70F64] hover:bg-[#B80C54] text-white text-base font-black flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition disabled:opacity-60"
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
                            className="min-h-[56px] px-6 rounded-2xl bg-white border border-zinc-300 text-zinc-900 text-base font-black cursor-pointer active:scale-[0.98] transition disabled:opacity-60"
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

        {/* 4. WhatsApp number */}
        <section className="bg-white rounded-3xl border border-zinc-200 p-4 sm:p-5 shadow-sm">
          <h2 className="text-base font-black flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-emerald-600" />
            Mera WhatsApp Number
          </h2>
          <p className="text-sm text-zinc-600 font-medium mt-1 leading-relaxed">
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
          <div className="mt-3 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm font-bold text-amber-900 leading-relaxed flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>
              Khabardar: ghalat number likha to order kisi aur ke paas jayega
              aur aap ko pata bhi nahi chalega. Number do dafa parh kar
              Save karein.
            </span>
          </div>
          <label className="block mt-4">
            <span className="text-xs font-black text-zinc-600">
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
              className={`mt-1 w-full min-h-[56px] rounded-2xl border px-4 text-lg font-black tracking-wide outline-none ${
                whatsappInput.length > 0 && !whatsappValid
                  ? "border-red-400 bg-red-50"
                  : "border-zinc-300 focus:border-emerald-600"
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
            <div className="mt-3 rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-bold text-red-900 leading-relaxed">
              Pakka yehi number hai: <b>{whatsappDigits}</b>? Is ke baad har
              order isi number par aayega.
            </div>
          )}
          <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={handleSaveWhatsapp}
              disabled={!whatsappValid || whatsappBusy}
              className={`flex-1 min-h-[56px] rounded-2xl text-base font-black text-white flex items-center justify-center gap-2 transition ${
                whatsappValid
                  ? confirmWhatsapp
                    ? "bg-red-600 hover:bg-red-700 cursor-pointer active:scale-[0.98]"
                    : "bg-emerald-600 hover:bg-emerald-700 cursor-pointer active:scale-[0.98]"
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
                className="min-h-[56px] px-6 rounded-2xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-base font-black cursor-pointer active:scale-[0.98] transition"
              >
                Nahi, dobara dekhta hoon
              </button>
            )}
          </div>
        </section>

        {/* 5. Password badalna */}
        <section className="bg-white rounded-3xl border border-zinc-200 p-4 sm:p-5 shadow-sm">
          <h2 className="text-base font-black flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[#D70F64]" />
            Mera Password Badlein
          </h2>
          <p className="text-sm text-zinc-600 font-medium mt-1 leading-relaxed">
            Pehle purana password likhein, phir naya password do dafa likhein
            taake ghalti na ho. Naya password kam se kam 6 harf ka ho.
          </p>

          <div className="mt-4 space-y-3.5">
            <label className="block">
              <span className="text-xs font-black text-zinc-600">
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
                className="mt-1 w-full min-h-[56px] rounded-2xl border border-zinc-300 px-4 text-base font-bold outline-none focus:border-[#D70F64]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-black text-zinc-600">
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
                className="mt-1 w-full min-h-[56px] rounded-2xl border border-zinc-300 px-4 text-base font-bold outline-none focus:border-[#D70F64]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-black text-zinc-600">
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
                className={`mt-1 w-full min-h-[56px] rounded-2xl border px-4 text-base font-bold outline-none ${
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
              className="min-h-[48px] px-4 rounded-2xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-sm font-black flex items-center gap-2 cursor-pointer active:scale-[0.97] transition"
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
            <p className="mt-3.5 rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-bold text-red-900 leading-relaxed">
              {passwordError}
            </p>
          )}
          {passwordDone && (
            <p className="mt-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-bold text-emerald-900 leading-relaxed flex items-start gap-2.5">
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
            className="mt-4 w-full min-h-[58px] rounded-2xl bg-zinc-900 hover:bg-zinc-800 text-white text-base font-black flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition disabled:opacity-60"
          >
            {passwordBusy ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <KeyRound className="w-5 h-5" />
            )}
            {passwordBusy ? "Password badal raha hai…" : "Password Badal Dein"}
          </button>
        </section>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[52px] rounded-2xl bg-white border border-zinc-300 text-zinc-800 text-sm font-black cursor-pointer active:scale-[0.98] transition"
        >
          Site dekhein (customer wali shakal)
        </button>
        <p className="text-center text-xs font-semibold text-zinc-500 leading-relaxed px-2">
          Kuch samajh na aaye ya save na ho to malik ko batayein. Dukaan ki
          timing badalna malik ke paas hai — item, tasveer, WhatsApp number
          aur password aap khud badal sakte hain.
        </p>
      </main>
    </div>
  );
}
