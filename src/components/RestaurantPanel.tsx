import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  where,
} from "firebase/firestore";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  LogOut,
  MessageCircle,
  Phone,
  Power,
  RefreshCw,
  Save,
  Search,
  Store,
  UtensilsCrossed,
} from "lucide-react";
import { cleanObject, db } from "../firebase";
import type { Dish, Order, SystemSettings, UserProfile } from "../types";
import { restaurantHoursText } from "../config/siteConfig";
import { recordCatalogChange } from "../utils/catalogDelta";
import { resolveRestaurantWhatsAppNumber } from "../utils/whatsappOrder";

/**
 * Restaurant Panel — restaurant ki apni ID se khulta hai (role "restaurant").
 *
 * Sirf chaar kaam, is se zyada kuch nahi:
 *  1. Dukaan Khuli/Band (settings/delivery_config ke restaurantStatuses
 *     me apne naam ka isTemporarilyUnavailable).
 *  2. Apne orders dekhna (order WhatsApp par hi jata hai, ye sirf record hai).
 *  3. Apne items ki price (size wale ki size price bhi) aur Chalu/Band.
 *     Save admin wale tareeke se hota hai: menu/{id} doc + catalog delta,
 *     taake customer ko naya rate jald dikhe. Bundled item ka menu doc
 *     pehle se na ho to poora item likh kar doc ban jata hai.
 *  4. Apna WhatsApp number dekhna/badlana.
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
  const myDishes = useMemo(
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
    const sizes = (dish.sizes || []).map((s, i) => ({
      ...s,
      price: Math.round(Number(edit.sizePrices[i])),
    }));
    if (sizes.some((s) => !Number.isFinite(s.price) || s.price <= 0)) {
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
            cleanObject({
              ...dish,
              price,
              ...(sizes.length > 0 ? { sizes } : {}),
              isAvailable: edit.isAvailable,
              restaurantName,
            }),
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

        {/* 3. Items: price + Chalu/Band */}
        <section className="bg-white rounded-3xl border border-zinc-200 p-4 sm:p-5 shadow-sm">
          <h2 className="text-base font-black flex items-center gap-2">
            <UtensilsCrossed className="w-5 h-5 text-[#D70F64]" />
            Mere Items ({myDishes.length})
          </h2>
          <p className="text-sm text-zinc-600 font-medium mt-1 leading-relaxed">
            Price badal kar <b>Save</b> dabayein — customer ko naya rate
            dikhega. Jo cheez aaj khatam ho gayi ho usay <b>Band</b> kar
            dein, kal <b>Chalu</b> kar dein.
          </p>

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
              Is restaurant ke items abhi load nahi hue. Thodi der ruk kar
              page dobara kholein, ya malik ko batayein.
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

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[52px] rounded-2xl bg-white border border-zinc-300 text-zinc-800 text-sm font-black cursor-pointer active:scale-[0.98] transition"
        >
          Site dekhein (customer wali shakal)
        </button>
        <p className="text-center text-xs font-semibold text-zinc-500 leading-relaxed px-2">
          Kuch samajh na aaye ya save na ho to malik ko batayein. Timing,
          naye items aur tasveerein malik ke paas hain.
        </p>
      </main>
    </div>
  );
}
