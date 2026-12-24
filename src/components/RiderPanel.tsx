import React, { useState, useEffect, useMemo } from "react";
import { useBackStackLayer } from "../hooks/useBackStack";
import { motion, AnimatePresence } from "motion/react";
import OrderReceiptModal from "./OrderReceiptModal";
import {
  collection,
  query,
  where,
  limit,
  onSnapshot,
  doc,
  updateDoc,
  Timestamp,
  addDoc,
  serverTimestamp,
  runTransaction,
} from "firebase/firestore";
import { db, handleFirestoreError } from "../firebase";
import { Order, UserProfile } from "../types";
import { awardLoyaltyCoinsForOrder, creditRiderCoinsForOrder } from "../lib/loyalty";
import {
  CheckCircle2,
  Compass,
  Coins,
  History,
  MapPin,
  PhoneCall,
  LogOut,
  ArrowRight,
  ClipboardList,
  Clock,
  Loader2,
  Check,
  Store,
  XCircle,
  Star,
  Ticket,
  Wallet,
  BellRing,
  Volume2,
  VolumeX,
  MessageSquare,
  Receipt,
  Navigation,
  Package,
  ChefHat,
  Bike,
  Power,
  X,
  AlertCircle,
  Sun,
  Moon,
  ChevronDown,
  ChevronUp,
  Send,
  ShieldCheck,
} from "lucide-react";
import OrderChat from "./OrderChat";
import InAppCallButton from "./InAppCallButton";
import { listenIncomingCalls, type CallDoc } from "../utils/webrtcCall";
import { bindCallAudioUnlock, showIncomingCallNotification } from "../utils/callRingtone";
import IncomingCallModal from "./IncomingCallModal";
import { useRiderLocationTracker } from "../lib/riderLocationTracker";
import { formatOrderId } from "../utils/catalogNormalizer";
import { RollingPrice } from "./CartMotionEffects";
import { springSnappy, springSmooth, usePrefersReducedMotion } from "../utils/motion";
import L from "leaflet";
import { MapContainer, TileLayer, Marker, useMap } from "react-leaflet";
import GoogleMapsProvider from "./GoogleMapsProvider";

// Re-measure the map after mount so Leaflet never locks at 0px height inside toggles.
function RiderMapInvalidate() {
  const map = useMap();
  useEffect(() => {
    const t = window.setTimeout(() => map.invalidateSize(), 300);
    return () => window.clearTimeout(t);
  }, [map]);
  return null;
}

const RIDER_DEST_ICON = L.divIcon({
  html: `<div style="width:32px;height:32px;background:#E21B70;border:2px solid #fff;border-radius:9999px;display:flex;align-items:center;justify-content:center;box-shadow:0 10px 15px -3px rgba(0,0,0,.18);color:#fff"><svg style="width:16px;height:16px" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></svg></div>`,
  className: "",
  iconSize: [32, 32],
  iconAnchor: [16, 16],
});

interface RiderPanelProps {
  currentUser: UserProfile;
  onLogout: () => void;
  deliverySettings?: any;
}

export default function RiderPanel({ currentUser, onLogout, deliverySettings }: RiderPanelProps) {
  const [activeTab, setActiveTab] = useState<"dashboard" | "history" | "performance">("dashboard");
  const [mobileQueueView, setMobileQueueView] = useState<"active" | "incoming">("incoming");
  const [timeframe, setTimeframe] = useState<"1day" | "7days" | "30days" | "60days" | "all">("all");
  const [riderReceiptOrder, setRiderReceiptOrder] = useState<any | null>(null);
  const [isRiderReceiptModalOpen, setIsRiderReceiptModalOpen] = useState(false);

  // Daylight-first theme for outdoor motorbike legibility, with 1-tap Night mode toggle
  const [isNight, setIsNight] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("dadu_rider_night_mode") === "true";
  });

  const toggleNightMode = () => {
    const next = !isNight;
    setIsNight(next);
    localStorage.setItem("dadu_rider_night_mode", String(next));
  };

  const [isOnline, setIsOnline] = useState<boolean>(() => {
    const saved = localStorage.getItem(`rider_online_${currentUser.uid}`);
    return saved !== "false";
  });

  const handleToggleOnline = () => {
    const next = !isOnline;
    setIsOnline(next);
    localStorage.setItem(`rider_online_${currentUser.uid}`, String(next));
    updateDoc(doc(db, "users", currentUser.uid), {
      isOnline: next,
      lastSeenAt: serverTimestamp(),
    }).catch((e) => console.error("Failed to sync rider online status", e));
  };

  const [availableOrders, setAvailableOrders] = useState<Order[]>([]);
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [selectedHistoryDate, setSelectedHistoryDate] = useState<string | null>(null);
  const [loadingActionId, setLoadingActionId] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [etaInputs, setEtaInputs] = useState<{ [orderId: string]: string }>({});
  const [riderToast, setRiderToast] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);
  const [cancelModalOrderId, setCancelModalOrderId] = useState<string | null>(null);
  const [cancelReasonInput, setCancelReasonInput] = useState("");
  const [confirmDeliverOrder, setConfirmDeliverOrder] = useState<Order | null>(null);

  // Clean collapsible sections inside Active Delivery so riders never scroll through walls of boxes
  const [showAllItems, setShowAllItems] = useState(false);
  const [showMapPreview, setShowMapPreview] = useState(false);
  const [showQuickTools, setShowQuickTools] = useState(false);

  const prefersReduced = usePrefersReducedMotion();

  const showRiderToast = (text: string, type: "success" | "error" | "info" = "info") => {
    setRiderToast({ text, type });
    window.setTimeout(() => {
      setRiderToast((curr) => (curr?.text === text ? null : curr));
    }, 3200);
  };

  // Persistent AudioContext ref for mobile browsers
  const audioCtxRef = React.useRef<AudioContext | null>(null);

  const getAudioContext = () => {
    try {
      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          audioCtxRef.current = new AudioCtx();
        }
      }
      if (audioCtxRef.current && audioCtxRef.current.state === "suspended") {
        audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    const unlockAudio = () => {
      getAudioContext();
    };
    window.addEventListener("click", unlockAudio);
    window.addEventListener("touchstart", unlockAudio);
    return () => {
      window.removeEventListener("click", unlockAudio);
      window.removeEventListener("touchstart", unlockAudio);
    };
  }, []);

  const triggerVibration = () => {
    if (typeof window !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate([400, 150, 400, 150, 400]);
      } catch {
        // Ignored
      }
    }
  };

  const playContinuousAlarm = () => {
    if (isMuted) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = "sawtooth";
      osc2.type = "square";

      osc1.frequency.setValueAtTime(950, now);
      osc1.frequency.setValueAtTime(1350, now + 0.12);
      osc1.frequency.setValueAtTime(950, now + 0.25);
      osc1.frequency.setValueAtTime(1350, now + 0.38);

      osc2.frequency.setValueAtTime(475, now);
      osc2.frequency.setValueAtTime(675, now + 0.12);
      osc2.frequency.setValueAtTime(475, now + 0.25);
      osc2.frequency.setValueAtTime(675, now + 0.38);

      gain.gain.setValueAtTime(0.95, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.65);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.65);
      osc2.stop(now + 0.65);
    } catch (e) {
      console.error("Audio ringtone error:", e);
    }
  };

  useEffect(() => {
    if (availableOrders.length === 0 || !isOnline || isMuted) return;

    playContinuousAlarm();
    triggerVibration();

    const interval = setInterval(() => {
      playContinuousAlarm();
      triggerVibration();
    }, 1400);

    return () => clearInterval(interval);
  }, [availableOrders.length, isMuted, isOnline]);

  const riderActiveOrders = useMemo(
    () =>
      myOrders.filter(
        (o) => o.status === "accepted" || o.status === "preparing" || o.status === "out_for_delivery"
      ),
    [myOrders]
  );

  // Auto-select the most useful mobile tab when active order count changes
  const prevActiveCountRef = React.useRef<number>(0);
  useEffect(() => {
    if (riderActiveOrders.length > 0 && prevActiveCountRef.current === 0) {
      setMobileQueueView("active");
    } else if (riderActiveOrders.length === 0 && prevActiveCountRef.current > 0) {
      setMobileQueueView("incoming");
    }
    prevActiveCountRef.current = riderActiveOrders.length;
  }, [riderActiveOrders.length]);

  const [focusedActiveOrderId, setFocusedActiveOrderId] = useState<string | null>(null);
  const [showLiveChat, setShowLiveChat] = useState(false);
  useBackStackLayer(activeTab !== "dashboard", "rider-panel-tab", () => setActiveTab("dashboard"));
  useBackStackLayer(mobileQueueView !== "incoming", "rider-queue-view", () => setMobileQueueView("incoming"));
  useBackStackLayer(!!selectedHistoryDate, "rider-history-date", () => setSelectedHistoryDate(null));
  useBackStackLayer(isRiderReceiptModalOpen, "rider-receipt", () => setIsRiderReceiptModalOpen(false));
  useBackStackLayer(!!cancelModalOrderId, "rider-cancel-order", () => setCancelModalOrderId(null));
  useBackStackLayer(!!confirmDeliverOrder, "rider-deliver-confirm", () => setConfirmDeliverOrder(null));
  useBackStackLayer(showAllItems, "rider-order-items", () => setShowAllItems(false));
  useBackStackLayer(showMapPreview, "rider-map-preview", () => setShowMapPreview(false));
  useBackStackLayer(showQuickTools, "rider-quick-tools", () => setShowQuickTools(false));
  useBackStackLayer(showLiveChat, "rider-live-chat", () => setShowLiveChat(false));
  const [riderUnreadCount, setRiderUnreadCount] = useState(0);
  const [incomingCall, setIncomingCall] = useState<CallDoc | null>(null);

  useEffect(() => {
    const activeOrderForUnread =
      riderActiveOrders.find((o) => o.id === focusedActiveOrderId) || riderActiveOrders[0];
    if (!activeOrderForUnread?.id || !currentUser?.uid) {
      setRiderUnreadCount(0);
      return;
    }
    const messagesRef = collection(db, "orders", activeOrderForUnread.id, "messages");
    const unsubscribe = onSnapshot(
      messagesRef,
      (snapshot) => {
        let unread = 0;
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (data.senderId !== currentUser.uid && !data.isRead) {
            unread++;
          }
        });
        setRiderUnreadCount(unread);
      },
      (err) => console.error("Rider unread listener error:", err)
    );

    return () => unsubscribe();
  }, [riderActiveOrders, focusedActiveOrderId, currentUser?.uid]);

  useEffect(() => {
    return bindCallAudioUnlock();
  }, []);

  useEffect(() => {
    if (!currentUser?.uid) return;
    const unsub = listenIncomingCalls(currentUser.uid, (call) => {
      setIncomingCall(call);
      showIncomingCallNotification(call.callerName || "Customer", call.orderId);
    });
    return () => unsub();
  }, [currentUser?.uid]);

  const focusedActiveOrder =
    riderActiveOrders.find((o) => o.id === focusedActiveOrderId) || riderActiveOrders[0];

  const trackedRiderCoords = useRiderLocationTracker(
    focusedActiveOrder?.id,
    focusedActiveOrder?.status
  );

  const [liveRiderCoords, setLiveRiderCoords] = useState<{ latitude: number; longitude: number } | null>(
    null
  );

  useEffect(() => {
    if (trackedRiderCoords) {
      setLiveRiderCoords(trackedRiderCoords);
    }
  }, [trackedRiderCoords]);

  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLiveRiderCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      },
      () => {},
      { enableHighAccuracy: true }
    );
  }, [myOrders.length]);

  useEffect(() => {
    if (riderActiveOrders.length > 0) {
      if (!focusedActiveOrderId || !riderActiveOrders.some((o) => o.id === focusedActiveOrderId)) {
        setFocusedActiveOrderId(riderActiveOrders[0].id);
      }
    } else {
      setFocusedActiveOrderId(null);
    }
  }, [riderActiveOrders.length, focusedActiveOrderId]);

  // Reset collapsible sections when switching focused order
  useEffect(() => {
    setShowAllItems(false);
    setShowMapPreview(false);
    setShowQuickTools(false);
  }, [focusedActiveOrderId]);

  const getDistanceKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const getOrderRestaurants = (order: Order) => {
    if (!order.items || order.items.length === 0) {
      return ["Dadu Fast Food & Kitchen"];
    }
    const names = order.items
      .map((item) => item.restaurantName)
      .filter((name): name is string => !!name && name.trim() !== "");
    if (names.length === 0) {
      return ["Dadu Fast Food & Kitchen"];
    }
    return Array.from(new Set(names));
  };

  // 1. Subscribe to Available Orders (only admin-approved "confirmed" orders, bounded)
  useEffect(() => {
    const q = query(collection(db, "orders"), where("status", "==", "confirmed"), limit(40));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: Order[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Order;
          if (data.orderType !== "service" && !data.riderId) {
            list.push({ ...data, id: docSnap.id });
          }
        });
        list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        setAvailableOrders(list);
      },
      (err) => {
        console.error("Firestore listening available orders error:", handleFirestoreError(err));
      }
    );

    return () => unsubscribe();
  }, []);

  // 2. Subscribe to Rider's Orders (bounded)
  useEffect(() => {
    const q = query(collection(db, "orders"), where("riderId", "==", currentUser.uid), limit(60));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: Order[] = [];
        snapshot.forEach((docSnap) => {
          list.push({ ...(docSnap.data() as Order), id: docSnap.id });
        });
        list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        setMyOrders(list);
      },
      (err) => {
        console.error("Firestore listening rider orders error:", handleFirestoreError(err));
      }
    );

    return () => unsubscribe();
  }, [currentUser.uid]);

  const parseCompletedDate = (order: Order): Date | null => {
    if (!order.deliveryCompletedAt) return null;
    if (order.deliveryCompletedAt.seconds) {
      return new Date(order.deliveryCompletedAt.seconds * 1000);
    }
    if (order.deliveryCompletedAt.toDate) {
      return order.deliveryCompletedAt.toDate();
    }
    return new Date(order.deliveryCompletedAt);
  };

  const deliveredOrders = myOrders.filter((o) => {
    if (o.status !== "delivered") return false;
    if (o.riderSettled) return false;

    if (currentUser?.lastSettledAt) {
      let orderTime = 0;
      if (o.deliveryCompletedAt?.seconds) {
        orderTime = o.deliveryCompletedAt.seconds * 1000;
      } else if (o.deliveryCompletedAt instanceof Date) {
        orderTime = o.deliveryCompletedAt.getTime();
      } else if (typeof o.deliveryCompletedAt === "number") {
        orderTime = o.deliveryCompletedAt;
      } else if (o.createdAt?.seconds) {
        orderTime = o.createdAt.seconds * 1000;
      } else if (o.createdAt instanceof Date) {
        orderTime = o.createdAt.getTime();
      } else if (typeof o.createdAt === "number") {
        orderTime = o.createdAt;
      } else if (typeof o.createdAt === "string") {
        orderTime = Date.parse(o.createdAt);
      }

      let settledTime = 0;
      if (currentUser.lastSettledAt.seconds) {
        settledTime = currentUser.lastSettledAt.seconds * 1000;
      } else if (currentUser.lastSettledAt instanceof Date) {
        settledTime = currentUser.lastSettledAt.getTime();
      } else if (typeof currentUser.lastSettledAt === "number") {
        settledTime = currentUser.lastSettledAt;
      } else if (typeof currentUser.lastSettledAt === "string") {
        settledTime = Date.parse(currentUser.lastSettledAt);
      }

      if (orderTime <= settledTime) {
        return false;
      }
    }
    return true;
  });

  const todayStr = new Date().toDateString();
  const currentMonth = new Date().getMonth();
  const currentYear = new Date().getFullYear();

  const stats = deliveredOrders.reduce(
    (acc, order) => {
      const compDate = parseCompletedDate(order);
      if (!compDate) return acc;

      const charge = order.deliveryFee || 0;
      const voucherSubsidy = order.voucher?.discountAmount || 0;
      const coinSubsidy = order.coinsUsed || 0;
      const totalOrderSubsidy = voucherSubsidy + coinSubsidy;
      const totalOrderEarning = charge + totalOrderSubsidy;

      const isToday = compDate.toDateString() === todayStr;
      const isThisMonth =
        compDate.getMonth() === currentMonth && compDate.getFullYear() === currentYear;

      if (isToday) {
        acc.todayCount += 1;
        acc.todayDeliveryFees += charge;
        acc.todayDiscountSubsidies += totalOrderSubsidy;
        acc.todayEarnings += totalOrderEarning;
      }
      if (isThisMonth) {
        acc.thisMonthCount += 1;
        acc.thisMonthDeliveryFees += charge;
        acc.thisMonthDiscountSubsidies += totalOrderSubsidy;
        acc.thisMonthEarnings += totalOrderEarning;
      }
      return acc;
    },
    {
      todayCount: 0,
      todayDeliveryFees: 0,
      todayDiscountSubsidies: 0,
      todayEarnings: 0,
      thisMonthCount: 0,
      thisMonthDeliveryFees: 0,
      thisMonthDiscountSubsidies: 0,
      thisMonthEarnings: 0,
    }
  );

  const filteredRiderOrders = deliveredOrders.filter((o) => {
    const compDate = parseCompletedDate(o);
    if (!compDate) return false;
    const orderTime = compDate.getTime();

    if (timeframe === "1day") {
      const todayStart = new Date().setHours(0, 0, 0, 0);
      return orderTime >= todayStart;
    } else if (timeframe === "7days") {
      return orderTime >= Date.now() - 7 * 24 * 60 * 60 * 1000;
    } else if (timeframe === "30days") {
      return orderTime >= Date.now() - 30 * 24 * 60 * 60 * 1000;
    } else if (timeframe === "60days") {
      return orderTime >= Date.now() - 60 * 24 * 60 * 60 * 1000;
    }
    return true;
  });

  const filteredDeliveryFees = filteredRiderOrders.reduce((sum, o) => sum + (o.deliveryFee || 0), 0);
  const filteredVoucherSubsidies = filteredRiderOrders.reduce(
    (sum, o) => sum + (o.voucher?.discountAmount || 0),
    0
  );
  const filteredCoinsSubsidies = filteredRiderOrders.reduce((sum, o) => sum + (o.coinsUsed || 0), 0);
  const filteredTotalSubsidies = filteredVoucherSubsidies + filteredCoinsSubsidies;
  const filteredRiderEarnings = filteredDeliveryFees + filteredTotalSubsidies;

  const unsettledDeliveryFees = deliveredOrders.reduce((sum, o) => sum + (o.deliveryFee || 0), 0);
  const unsettledVoucherSubsidies = deliveredOrders.reduce(
    (sum, o) => sum + (o.voucher?.discountAmount || 0),
    0
  );
  const unsettledCoinsSubsidies = deliveredOrders.reduce((sum, o) => sum + (o.coinsUsed || 0), 0);
  const unsettledTotalSubsidies = unsettledVoucherSubsidies + unsettledCoinsSubsidies;
  const unsettledTotalPayoutDue = unsettledDeliveryFees + unsettledTotalSubsidies;

  const historyGroupedByDate = deliveredOrders.reduce((groups: Record<string, Order[]>, order) => {
    const compDate = parseCompletedDate(order);
    if (!compDate) return groups;

    const yyyy = compDate.getFullYear();
    const mm = String(compDate.getMonth() + 1).padStart(2, "0");
    const dd = String(compDate.getDate()).padStart(2, "0");
    const dateKey = `${yyyy}-${mm}-${dd}`;

    if (!groups[dateKey]) {
      groups[dateKey] = [];
    }
    groups[dateKey].push(order);
    return groups;
  }, {});

  const sortedDates = Object.keys(historyGroupedByDate).sort((a, b) => b.localeCompare(a));

  useEffect(() => {
    if (
      sortedDates.length > 0 &&
      (!selectedHistoryDate || !historyGroupedByDate[selectedHistoryDate])
    ) {
      setSelectedHistoryDate(sortedDates[0]);
    }
  }, [sortedDates, selectedHistoryDate, historyGroupedByDate]);

  // Rider Action: Accept Order (Atomic Transaction)
  const handleAcceptOrder = async (orderId: string) => {
    if (riderActiveOrders.length >= 3) {
      showRiderToast("Limit reached: max 3 active orders at once.", "error");
      return;
    }
    setLoadingActionId(orderId);
    try {
      const orderRef = doc(db, "orders", orderId);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(orderRef);
        if (!snap.exists()) {
          throw new Error("Order not found — it may have been cancelled.");
        }
        if (snap.data().status !== "confirmed") {
          throw new Error("Another rider already accepted this order.");
        }
        tx.update(orderRef, {
          status: "accepted",
          riderId: currentUser.uid,
          riderName: currentUser.name,
          riderPhone: currentUser.phone,
          acceptedAt: Timestamp.now(),
        });
      });
      setFocusedActiveOrderId(orderId);
      setMobileQueueView("active");
      showRiderToast("Order accepted! Route is ready.", "success");
    } catch (err) {
      showRiderToast(handleFirestoreError(err), "error");
    } finally {
      setLoadingActionId(null);
    }
  };

  const handleCancelOrder = (orderId: string) => {
    setCancelReasonInput("");
    setCancelModalOrderId(orderId);
  };

  const submitCancelOrder = async () => {
    if (!cancelModalOrderId) return;
    const reason = cancelReasonInput.trim();
    if (!reason) {
      showRiderToast("Please select or write a short reason.", "error");
      return;
    }

    const orderId = cancelModalOrderId;
    setCancelModalOrderId(null);
    setLoadingActionId(orderId);
    try {
      const orderRef = doc(db, "orders", orderId);
      await updateDoc(orderRef, {
        status: "cancelled",
        cancelReason: `Rider Cancelled: ${reason}`,
        cancelledBy: "rider",
        cancelledAt: Timestamp.now(),
      });
      const targetOrder = myOrders.find((o) => o.id === orderId);
      if (targetOrder) {
        await addDoc(collection(db, "notifications"), {
          userId: targetOrder.userId,
          title: "Order Cancelled",
          body: `Your order was cancelled by the rider. Reason: ${reason}`,
          createdAt: { seconds: Date.now() / 1000 },
          read: false,
        }).catch(() => {});
      }
      showRiderToast("Order cancelled and customer notified.", "info");
    } catch (err) {
      showRiderToast("Cancel failed: " + handleFirestoreError(err), "error");
    } finally {
      setLoadingActionId(null);
    }
  };

  const handleMarkAsDelivered = async (orderId: string) => {
    setConfirmDeliverOrder(null);
    setLoadingActionId(orderId);
    try {
      const orderRef = doc(db, "orders", orderId);
      await updateDoc(orderRef, {
        status: "delivered",
        deliveryCompletedAt: Timestamp.now(),
      });
      await awardLoyaltyCoinsForOrder(db, orderId);
      await creditRiderCoinsForOrder(db, orderId);
      showRiderToast("Delivery complete! Earnings added to your balance.", "success");
    } catch (err) {
      showRiderToast("Deliver failed: " + handleFirestoreError(err), "error");
    } finally {
      setLoadingActionId(null);
    }
  };

  const handleMarkAsPreparing = async (orderId: string) => {
    setLoadingActionId(orderId);
    try {
      await updateDoc(doc(db, "orders", orderId), { status: "preparing" });
      const targetOrder = myOrders.find((o) => o.id === orderId);
      if (targetOrder) {
        await addDoc(collection(db, "notifications"), {
          userId: targetOrder.userId,
          title: "Order is being Prepared!",
          message: `Your dadufood order is currently being prepared at the kitchen!`,
          createdAt: { seconds: Date.now() / 1000 },
          read: false,
        }).catch(() => {});
      }
      showRiderToast("Status updated: Preparing at store.", "success");
    } catch (err) {
      showRiderToast("Update failed: " + handleFirestoreError(err), "error");
    } finally {
      setLoadingActionId(null);
    }
  };

  const handleMarkAsOutForDelivery = async (orderId: string) => {
    setLoadingActionId(orderId);
    try {
      await updateDoc(doc(db, "orders", orderId), { status: "out_for_delivery" });
      const targetOrder = myOrders.find((o) => o.id === orderId);
      if (targetOrder) {
        await addDoc(collection(db, "notifications"), {
          userId: targetOrder.userId,
          title: "Order Out for Delivery!",
          message: `Your rider ${currentUser.name} has picked up your food and is on the way!`,
          createdAt: { seconds: Date.now() / 1000 },
          read: false,
        }).catch(() => {});
      }
      showRiderToast("Picked up! On the way to customer.", "success");
    } catch (err) {
      showRiderToast("Update failed: " + handleFirestoreError(err), "error");
    } finally {
      setLoadingActionId(null);
    }
  };

  const handleQuickUpdateEta = async (order: Order, etaValue: string) => {
    const cleanVal = etaValue.trim();
    if (!cleanVal) return;
    setEtaInputs((prev) => ({ ...prev, [order.id]: cleanVal }));
    try {
      await updateDoc(doc(db, "orders", order.id), { eta: cleanVal });
      await addDoc(collection(db, "notifications"), {
        userId: order.userId,
        title: "Delivery ETA Updated",
        message: `Your rider ${currentUser.name} updated arrival ETA: ${cleanVal}`,
        createdAt: { seconds: Date.now() / 1000 },
        read: false,
      }).catch(() => {});
      showRiderToast(`ETA set to ${cleanVal}`, "success");
    } catch (err: any) {
      showRiderToast("ETA update failed: " + err.message, "error");
    }
  };

  const handleSendQuickMessage = async (order: Order, text: string, label: string) => {
    try {
      await addDoc(collection(db, "orders", order.id, "messages"), {
        senderId: currentUser.uid,
        senderName: currentUser.name || "Rider",
        senderRole: "rider",
        text,
        createdAt: Timestamp.now(),
        isRead: false,
      });
      showRiderToast(`Sent: "${label}"`, "success");
    } catch (err: any) {
      showRiderToast("Message failed: " + err.message, "error");
    }
  };

  const riderActiveOrder =
    riderActiveOrders.find((o) => o.id === focusedActiveOrderId) || riderActiveOrders[0] || null;

  const formatNiceDate = (dateStr: string) => {
    const [year, month, day] = dateStr.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    return date.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  };

  const formatLongDate = (dateStr: string) => {
    const [year, month, day] = dateStr.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    return date.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  const activeCodTotal = riderActiveOrders.reduce(
    (sum, o) =>
      o.paymentMethod === "cod" || o.paymentMethod === "COD" ? sum + (o.grandTotal || 0) : sum,
    0
  );

  const navItems: Array<{
    id: "dashboard" | "performance" | "history";
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: "dashboard", label: "Orders", icon: <Compass className="w-[18px] h-[18px]" /> },
    { id: "performance", label: "Earnings", icon: <Wallet className="w-[18px] h-[18px]" /> },
    { id: "history", label: "History", icon: <History className="w-[18px] h-[18px]" /> },
  ];

  // Clean theme token helper (Daylight-first with crisp Night mode pair)
  const t = isNight
    ? {
        canvas: "bg-[#0B0D12] text-zinc-100",
        header: "bg-[#0E1118]/92 border-white/[0.08]",
        card: "bg-[#13161F] border-white/[0.08]",
        subSurface: "bg-[#0B0D12] border-white/[0.07]",
        subtleBtn: "bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.09] text-zinc-200",
        divider: "border-white/[0.08]",
        title: "text-white",
        body: "text-zinc-300",
        muted: "text-zinc-400",
        faint: "text-zinc-500",
        input: "bg-[#0B0D12] border-white/[0.1] text-white placeholder:text-zinc-500",
        segTrack: "bg-[#161A25] border-white/[0.08]",
        segIdle: "text-zinc-400 hover:text-white",
        bottomNav: "bg-[#0E1118]/95 border-white/[0.09]",
      }
    : {
        canvas: "bg-[#F4F6F9] text-slate-900",
        header: "bg-white/95 border-slate-200/90",
        card: "bg-white border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)]",
        subSurface: "bg-slate-50 border-slate-200/80",
        subtleBtn: "bg-slate-100 hover:bg-slate-200/80 border-slate-200 text-slate-800",
        divider: "border-slate-200/80",
        title: "text-slate-900",
        body: "text-slate-700",
        muted: "text-slate-500",
        faint: "text-slate-400",
        input: "bg-white border-slate-300 text-slate-900 placeholder:text-slate-400",
        segTrack: "bg-slate-100 border-slate-200/80",
        segIdle: "text-slate-600 hover:text-slate-900",
        bottomNav: "bg-white/95 border-slate-200/90",
      };

  const getGoogleMapsUrl = (order: Order) => {
    if (order.userCoords?.latitude && order.userCoords?.longitude) {
      return `https://www.google.com/maps/dir/?api=1&destination=${order.userCoords.latitude},${order.userCoords.longitude}`;
    }
    const q = encodeURIComponent(`${order.userAddress || ""}, Dadu, Sindh, Pakistan`);
    return `https://www.google.com/maps/search/?api=1&query=${q}`;
  };

  const isCodOrder = (order: Order) =>
    order.paymentMethod === "cod" || order.paymentMethod === "COD" || !order.paymentMethod;

  const riderFirstName = (currentUser.name || "Rider").split(" ")[0];

  return (
    <div className={`min-h-screen flex flex-col font-sans antialiased transition-colors duration-200 ${t.canvas}`}>
      {incomingCall && (
        <IncomingCallModal
          call={incomingCall}
          myId={currentUser.uid}
          onClose={() => setIncomingCall(null)}
        />
      )}

      {/* Floating In-App Toast */}
      <AnimatePresence>
        {riderToast && (
          <motion.div
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            transition={springSnappy}
            className={`fixed top-16 left-1/2 -translate-x-1/2 z-[110] px-4 py-2.5 rounded-2xl border text-xs font-bold shadow-xl flex items-center gap-2 max-w-[92vw] ${
              riderToast.type === "success"
                ? "bg-emerald-600 border-emerald-500 text-white"
                : riderToast.type === "error"
                ? "bg-red-600 border-red-500 text-white"
                : isNight
                ? "bg-[#191E2B] border-white/15 text-white"
                : "bg-slate-900 border-slate-800 text-white"
            }`}
          >
            {riderToast.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : riderToast.type === "error" ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <BellRing className="w-4 h-4 shrink-0" />
            )}
            <span>{riderToast.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirm Delivery Modal (Prevents accidental completion taps) */}
      <AnimatePresence>
        {confirmDeliverOrder && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setConfirmDeliverOrder(null);
            }}
            className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
              transition={springSmooth}
              className={`w-full sm:max-w-md border rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xl ${t.card}`}
            >
              <div className={`w-10 h-1 rounded-full mx-auto sm:hidden ${isNight ? "bg-zinc-700" : "bg-slate-300"}`} />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className={`text-lg font-extrabold tracking-tight ${t.title}`}>
                    Confirm Delivery
                  </h3>
                  <p className={`text-xs mt-0.5 ${t.muted}`}>
                    Order {formatOrderId(confirmDeliverOrder.id)} · {confirmDeliverOrder.userName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmDeliverOrder(null)}
                  className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center border cursor-pointer ${t.subtleBtn}`}
                  aria-label="Close confirmation"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className={`rounded-2xl border p-4 space-y-2 ${t.subSurface}`}>
                <div className="flex items-center justify-between text-sm">
                  <span className={t.muted}>
                    {isCodOrder(confirmDeliverOrder) ? "Cash to Collect" : "Payment Status"}
                  </span>
                  <span
                    className={`font-extrabold tabular-nums text-base ${
                      isCodOrder(confirmDeliverOrder) ? "text-emerald-600" : "text-sky-600"
                    }`}
                  >
                    {isCodOrder(confirmDeliverOrder)
                      ? `Rs. ${confirmDeliverOrder.grandTotal}`
                      : "Already Paid Online"}
                  </span>
                </div>
                <div className={`flex items-center justify-between text-sm pt-2 border-t ${t.divider}`}>
                  <span className={t.muted}>Your Earning</span>
                  <span className={`font-extrabold tabular-nums ${t.title}`}>
                    +Rs.{" "}
                    {(confirmDeliverOrder.deliveryFee || 0) +
                      (confirmDeliverOrder.voucher?.discountAmount || 0) +
                      (confirmDeliverOrder.coinsUsed || 0)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmDeliverOrder(null)}
                  className={`min-h-[48px] rounded-xl border text-sm font-bold cursor-pointer transition ${t.subtleBtn}`}
                >
                  Not Yet
                </button>
                <button
                  type="button"
                  onClick={() => handleMarkAsDelivered(confirmDeliverOrder.id)}
                  disabled={loadingActionId === confirmDeliverOrder.id}
                  className="min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition active:scale-[0.98]"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Yes, Delivered
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* In-App Cancel Order Modal */}
      <AnimatePresence>
        {cancelModalOrderId && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setCancelModalOrderId(null);
            }}
            className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
              transition={springSmooth}
              className={`w-full sm:max-w-md border rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xl ${t.card}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className={`text-base font-extrabold ${t.title}`}>Cancel Order</h3>
                  <p className={`text-xs mt-0.5 ${t.muted}`}>
                    Pick a reason so the customer and admin team are informed.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCancelModalOrderId(null)}
                  className={`min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center cursor-pointer ${t.subtleBtn}`}
                  aria-label="Close cancel dialog"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {[
                  "Customer not answering phone",
                  "Address not found / unreachable",
                  "Restaurant closed or item unavailable",
                  "Customer asked to cancel",
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCancelReasonInput(preset)}
                    className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold text-left border transition cursor-pointer ${
                      cancelReasonInput === preset
                        ? "bg-[#E21B70]/12 border-[#E21B70] text-[#E21B70]"
                        : `${t.subSurface} ${t.body}`
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <textarea
                rows={2}
                value={cancelReasonInput}
                onChange={(e) => setCancelReasonInput(e.target.value)}
                placeholder="Or write a short reason..."
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:border-[#E21B70] ${t.input}`}
              />

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setCancelModalOrderId(null)}
                  className={`min-h-[46px] rounded-xl border text-xs font-bold cursor-pointer ${t.subtleBtn}`}
                >
                  Keep Order
                </button>
                <button
                  type="button"
                  onClick={submitCancelOrder}
                  className="min-h-[46px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer transition"
                >
                  Confirm Cancel
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Clean Single-Row Top Bar (56px height) */}
      <header className={`sticky top-0 z-40 border-b backdrop-blur-md ${t.header}`}>
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 h-14 flex items-center justify-between gap-4">
          {/* Zone 1: Brand / Rider Wordmark */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#E21B70] text-white flex items-center justify-center shrink-0">
              <Bike className="w-4 h-4" />
            </div>
            <span className={`text-sm sm:text-base font-extrabold tracking-tight truncate whitespace-nowrap ${t.title}`}>
              Dadu Rider
            </span>
            <span className={`hidden sm:inline text-xs font-medium truncate ${t.muted}`}>
              · {riderFirstName}
            </span>
          </div>

          {/* Zone 2: Desktop Gliding Navigation */}
          <nav className={`hidden sm:flex items-center p-1 rounded-xl border ${t.segTrack}`}>
            {navItems.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative px-4 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    isActive ? "text-white" : t.segIdle
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="rider-desktop-tab"
                      transition={prefersReduced ? { duration: 0.1 } : springSnappy}
                      className="absolute inset-0 rounded-lg bg-[#E21B70]"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-1.5">
                    {tab.icon}
                    <span>{tab.label}</span>
                    {tab.id === "dashboard" && riderActiveOrders.length + availableOrders.length > 0 && (
                      <span
                        className={`text-[11px] font-extrabold tabular-nums ${
                          isActive ? "text-pink-100" : "text-[#E21B70]"
                        }`}
                      >
                        ({riderActiveOrders.length + availableOrders.length})
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Duty Switch + Theme + Logout */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleOnline}
              aria-label="Toggle online duty status"
              aria-pressed={isOnline}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-extrabold transition flex items-center gap-2 cursor-pointer border active:scale-95 whitespace-nowrap shrink-0 ${
                isOnline
                  ? isNight
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : isNight
                  ? "bg-white/[0.05] text-zinc-400 border-white/10"
                  : "bg-slate-100 text-slate-600 border-slate-200"
              }`}
            >
              <span
                className={`w-7 h-4 rounded-full p-0.5 flex items-center transition-colors ${
                  isOnline ? "bg-emerald-500 justify-end" : isNight ? "bg-zinc-600 justify-start" : "bg-slate-400 justify-start"
                }`}
              >
                <motion.span
                  layout
                  transition={prefersReduced ? { duration: 0.1 } : springSnappy}
                  className="w-3 h-3 rounded-full bg-white shadow-sm"
                />
              </span>
              <span>{isOnline ? "Online" : "Offline"}</span>
            </button>

            <button
              type="button"
              onClick={toggleNightMode}
              aria-label={isNight ? "Switch to daylight theme" : "Switch to night theme"}
              title={isNight ? "Daylight Mode" : "Night Mode"}
              className={`min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center cursor-pointer transition active:scale-95 ${t.subtleBtn}`}
            >
              {isNight ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>

            <button
              type="button"
              onClick={onLogout}
              aria-label="Sign out"
              title="Sign Out"
              className={`min-w-[40px] min-h-[40px] sm:px-3 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer transition active:scale-95 ${t.subtleBtn}`}
            >
              <LogOut className="w-4 h-4 text-[#E21B70] shrink-0" />
              <span className="hidden md:inline whitespace-nowrap">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 pb-24 sm:pb-10 flex-grow w-full">
        <AnimatePresence mode="wait">
          {/* TAB 1: ORDERS (ACTIVE + INCOMING) */}
          {activeTab === "dashboard" && (
            <motion.div
              key="rider-tab-dashboard"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-4 sm:space-y-5"
            >
              {/* Compact 3-Metric Shift Summary Strip (Single Elevation, Zero Clutter) */}
              <div className={`rounded-2xl border grid grid-cols-3 divide-x ${t.card} ${isNight ? "divide-white/[0.08]" : "divide-slate-200/80"}`}>
                <button
                  type="button"
                  onClick={() => setActiveTab("performance")}
                  className="p-3 sm:p-4 text-left cursor-pointer hover:opacity-85 transition"
                >
                  <span className={`text-[11px] font-semibold block ${t.muted}`}>Today Earned</span>
                  <span className={`text-lg sm:text-2xl font-extrabold tabular-nums mt-0.5 block ${isNight ? "text-emerald-400" : "text-emerald-600"}`}>
                    <RollingPrice value={stats.todayEarnings} prefix="Rs. " />
                  </span>
                </button>

                <div className="p-3 sm:p-4">
                  <span className={`text-[11px] font-semibold block ${t.muted}`}>Completed</span>
                  <div className="mt-0.5 flex items-baseline gap-1.5">
                    <span className={`text-lg sm:text-2xl font-extrabold tabular-nums ${t.title}`}>
                      {stats.todayCount}
                    </span>
                    <span className={`text-[11px] font-medium hidden sm:inline ${t.muted}`}>
                      today
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab("performance")}
                  className="p-3 sm:p-4 text-left cursor-pointer hover:opacity-85 transition"
                >
                  <span className={`text-[11px] font-semibold block ${t.muted}`}>
                    {activeCodTotal > 0 ? "Cash to Collect" : "Unsettled Pay"}
                  </span>
                  <span className={`text-lg sm:text-2xl font-extrabold tabular-nums mt-0.5 block ${t.title}`}>
                    Rs. {activeCodTotal > 0 ? activeCodTotal : unsettledTotalPayoutDue}
                  </span>
                </button>
              </div>

              {/* Incoming Order Siren Alert Strip */}
              <AnimatePresence>
                {isOnline && availableOrders.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="bg-[#E21B70] text-white rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                        <BellRing className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-sm font-extrabold">
                          {availableOrders.length} New{" "}
                          {availableOrders.length === 1 ? "Order" : "Orders"} Waiting
                        </p>
                        <p className="text-xs text-pink-100">
                          Tap Accept quickly to claim the delivery.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 justify-end shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          playContinuousAlarm();
                          triggerVibration();
                        }}
                        className="min-h-[40px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        Test Ring
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsMuted((prev) => !prev)}
                        className="min-h-[40px] px-3.5 rounded-xl bg-white text-[#E21B70] hover:bg-pink-50 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition active:scale-95 whitespace-nowrap"
                      >
                        {isMuted ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                        {isMuted ? "Unmute" : "Mute"}
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Offline Rest View */}
              {!isOnline ? (
                <div className={`rounded-3xl border p-8 sm:p-12 text-center max-w-lg mx-auto space-y-5 ${t.card}`}>
                  <div
                    className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center ${
                      isNight ? "bg-amber-500/15 text-amber-400" : "bg-amber-50 text-amber-600"
                    }`}
                  >
                    <Power className="w-8 h-8" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className={`text-xl font-extrabold tracking-tight ${t.title}`}>
                      You are Offline
                    </h2>
                    <p className={`text-sm max-w-sm mx-auto leading-relaxed ${t.muted}`}>
                      New delivery alerts are paused. Go online when you are ready to accept orders in Dadu.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleOnline}
                    className="w-full sm:w-auto min-h-[50px] px-8 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm transition cursor-pointer inline-flex items-center justify-center gap-2 active:scale-[0.98]"
                  >
                    <Power className="w-4 h-4" />
                    Go Online Now
                  </button>
                </div>
              ) : (
                <>
                  {/* Mobile Quick Switcher: Active vs New Orders (Zero Scrolling Friction!) */}
                  <div className={`lg:hidden grid grid-cols-2 p-1 rounded-2xl border ${t.segTrack}`}>
                    <button
                      type="button"
                      onClick={() => setMobileQueueView("active")}
                      className={`relative min-h-[44px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        mobileQueueView === "active" ? "text-white" : t.segIdle
                      }`}
                    >
                      {mobileQueueView === "active" && (
                        <motion.span
                          layoutId="rider-mobile-queue-pill"
                          transition={prefersReduced ? { duration: 0.1 } : springSnappy}
                          className="absolute inset-0 rounded-xl bg-[#E21B70]"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-1.5">
                        <Bike className="w-4 h-4" />
                        <span>Active Order</span>
                        <span className="tabular-nums opacity-90">({riderActiveOrders.length})</span>
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setMobileQueueView("incoming")}
                      className={`relative min-h-[44px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        mobileQueueView === "incoming" ? "text-white" : t.segIdle
                      }`}
                    >
                      {mobileQueueView === "incoming" && (
                        <motion.span
                          layoutId="rider-mobile-queue-pill"
                          transition={prefersReduced ? { duration: 0.1 } : springSnappy}
                          className="absolute inset-0 rounded-xl bg-[#E21B70]"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-1.5">
                        <Package className="w-4 h-4" />
                        <span>New Orders</span>
                        <span className="tabular-nums opacity-90">({availableOrders.length})</span>
                      </span>
                    </button>
                  </div>

                  {/* Desktop 2-Column Workspace / Mobile Focused View */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    {/* LEFT 7 COLS: ACTIVE DELIVERY */}
                    <section
                      className={`lg:col-span-7 space-y-4 ${
                        mobileQueueView === "active" ? "block" : "hidden lg:block"
                      }`}
                    >
                      <div className="flex items-center justify-between px-0.5">
                        <h2 className={`text-sm font-extrabold tracking-tight ${t.title}`}>
                          Active Delivery{" "}
                          {riderActiveOrders.length > 0 && (
                            <span className={`font-semibold tabular-nums ${t.muted}`}>
                              · {riderActiveOrders.length} of 3
                            </span>
                          )}
                        </h2>
                        {riderActiveOrder && (
                          <span className={`text-xs font-semibold ${t.muted}`}>
                            {riderActiveOrder.status === "out_for_delivery"
                              ? "On the Way"
                              : riderActiveOrder.status === "preparing"
                              ? "Preparing at Store"
                              : "Accepted"}
                          </span>
                        )}
                      </div>

                      {/* Multi-Order Switcher (only shown if carrying 2-3 orders) */}
                      {riderActiveOrders.length > 1 && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {riderActiveOrders.map((order, idx) => {
                            const isSelected = order.id === riderActiveOrder?.id;
                            return (
                              <button
                                key={order.id}
                                type="button"
                                onClick={() => setFocusedActiveOrderId(order.id)}
                                className={`p-3 rounded-2xl text-left border transition cursor-pointer active:scale-[0.98] ${
                                  isSelected
                                    ? "bg-[#E21B70] border-[#E21B70] text-white"
                                    : `${t.card} ${t.body}`
                                }`}
                              >
                                <div className="flex items-center justify-between text-[11px] font-bold">
                                  <span>Order #{idx + 1}</span>
                                  <span className="tabular-nums">Rs. {order.grandTotal}</span>
                                </div>
                                <p className="text-xs font-extrabold truncate mt-1">
                                  {order.userName}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {riderActiveOrder ? (
                        <div className={`rounded-3xl border p-4 sm:p-6 space-y-5 ${t.card}`}>
                          {/* 1. Customer & Money Header */}
                          <div className={`flex items-start justify-between gap-3 pb-4 border-b ${t.divider}`}>
                            <div className="min-w-0">
                              <div className={`text-xs font-medium flex items-center gap-1.5 flex-wrap ${t.muted}`}>
                                <span className={`font-mono font-bold tabular-nums ${t.title}`}>
                                  {formatOrderId(riderActiveOrder.id)}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {(() => {
                                    const ts =
                                      (riderActiveOrder as any).acceptedAt?.seconds ||
                                      riderActiveOrder.createdAt?.seconds;
                                    return ts
                                      ? new Date(ts * 1000).toLocaleTimeString([], {
                                          hour: "2-digit",
                                          minute: "2-digit",
                                        })
                                      : "Just now";
                                  })()}
                                </span>
                                {riderActiveOrder.eta && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-[#E21B70] font-bold">
                                      ETA {riderActiveOrder.eta}
                                    </span>
                                  </>
                                )}
                              </div>
                              <h3 className={`text-lg font-extrabold tracking-tight mt-1 truncate ${t.title}`}>
                                {riderActiveOrder.userName}
                              </h3>
                            </div>

                            {/* Cash / Paid Callout */}
                            <div className="text-right shrink-0">
                              <span
                                className={`text-[11px] font-bold block ${
                                  isCodOrder(riderActiveOrder)
                                    ? isNight
                                      ? "text-emerald-400"
                                      : "text-emerald-700"
                                    : isNight
                                    ? "text-sky-400"
                                    : "text-sky-700"
                                }`}
                              >
                                {isCodOrder(riderActiveOrder) ? "Collect Cash" : "Paid Online"}
                              </span>
                              <span
                                className={`text-2xl font-extrabold tabular-nums block leading-tight ${
                                  isCodOrder(riderActiveOrder)
                                    ? isNight
                                      ? "text-emerald-300"
                                      : "text-emerald-600"
                                    : isNight
                                    ? "text-sky-300"
                                    : "text-sky-600"
                                }`}
                              >
                                Rs. {riderActiveOrder.grandTotal}
                              </span>
                              <span className={`text-[11px] font-semibold tabular-nums block ${t.muted}`}>
                                Your Fee +Rs. {riderActiveOrder.deliveryFee}
                              </span>
                            </div>
                          </div>

                          {/* Subsidy Notice (only if discount used) */}
                          {(() => {
                            const vDisc = riderActiveOrder.voucher?.discountAmount || 0;
                            const cDisc = riderActiveOrder.coinsUsed || 0;
                            const totalSubsidy = vDisc + cDisc;
                            if (totalSubsidy <= 0) return null;
                            return (
                              <div
                                className={`rounded-2xl border p-3.5 flex items-center gap-3 ${
                                  isNight
                                    ? "bg-amber-500/10 border-amber-500/25 text-amber-200"
                                    : "bg-amber-50 border-amber-200 text-amber-900"
                                }`}
                              >
                                {vDisc > 0 ? (
                                  <Ticket className="w-5 h-5 text-amber-500 shrink-0" />
                                ) : (
                                  <Coins className="w-5 h-5 text-amber-500 shrink-0" />
                                )}
                                <div className="text-xs">
                                  <span className="font-extrabold block">
                                    Admin Subsidy +Rs. {totalSubsidy}
                                  </span>
                                  <span className="opacity-85">
                                    Customer used a discount — Admin will reimburse you Rs. {totalSubsidy} on settlement.
                                  </span>
                                </div>
                              </div>
                            );
                          })()}

                          {/* 2. Clean 3-Step Visual Progress Bar */}
                          <div className="space-y-2">
                            <div className="relative flex items-center justify-between px-2">
                              <div
                                className={`absolute left-7 right-7 top-4 h-0.5 ${
                                  isNight ? "bg-white/10" : "bg-slate-200"
                                }`}
                              />
                              <div
                                className="absolute left-7 top-4 h-0.5 bg-[#E21B70] transition-[width] duration-300"
                                style={{
                                  width:
                                    riderActiveOrder.status === "accepted"
                                      ? "0%"
                                      : riderActiveOrder.status === "preparing"
                                      ? "44%"
                                      : "84%",
                                }}
                              />

                              {[
                                {
                                  key: "accepted",
                                  label: "Accepted",
                                  icon: <Package className="w-3.5 h-3.5" />,
                                  done: true,
                                  clickable: false,
                                  onClick: undefined,
                                },
                                {
                                  key: "preparing",
                                  label: "At Store",
                                  icon: <ChefHat className="w-3.5 h-3.5" />,
                                  done: ["preparing", "out_for_delivery", "delivered"].includes(
                                    riderActiveOrder.status
                                  ),
                                  clickable:
                                    riderActiveOrder.status === "accepted" && loadingActionId === null,
                                  onClick: () => handleMarkAsPreparing(riderActiveOrder.id),
                                },
                                {
                                  key: "out_for_delivery",
                                  label: "On Way",
                                  icon: <Bike className="w-3.5 h-3.5" />,
                                  done: ["out_for_delivery", "delivered"].includes(
                                    riderActiveOrder.status
                                  ),
                                  clickable:
                                    ["accepted", "preparing"].includes(riderActiveOrder.status) &&
                                    loadingActionId === null,
                                  onClick: () => handleMarkAsOutForDelivery(riderActiveOrder.id),
                                },
                                {
                                  key: "delivered",
                                  label: "Done",
                                  icon: <Check className="w-3.5 h-3.5" />,
                                  done: riderActiveOrder.status === "delivered",
                                  clickable: false,
                                  onClick: undefined,
                                },
                              ].map((step) => (
                                <div
                                  key={step.key}
                                  className="relative z-10 flex flex-col items-center gap-1"
                                >
                                  <button
                                    type="button"
                                    disabled={!step.clickable}
                                    onClick={step.onClick}
                                    className={`w-8 h-8 rounded-full flex items-center justify-center border transition ${
                                      step.done
                                        ? "bg-[#E21B70] border-[#E21B70] text-white"
                                        : isNight
                                        ? "bg-[#0B0D12] border-white/15 text-zinc-500"
                                        : "bg-white border-slate-300 text-slate-400"
                                    } ${step.clickable ? "cursor-pointer hover:border-[#E21B70]" : ""}`}
                                  >
                                    {step.icon}
                                  </button>
                                  <span
                                    className={`text-[11px] font-bold ${
                                      step.done ? t.title : t.faint
                                    }`}
                                  >
                                    {step.label}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* 3. Clear Pickup -> Dropoff Route */}
                          <div className={`rounded-2xl border p-4 space-y-4 ${t.subSurface}`}>
                            {/* Pickup */}
                            <div className="flex items-start gap-3">
                              <div className="w-8 h-8 rounded-xl bg-[#E21B70]/12 text-[#E21B70] flex items-center justify-center shrink-0 mt-0.5">
                                <Store className="w-4 h-4" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <span className={`text-[11px] font-semibold block ${t.muted}`}>
                                  Pickup Restaurant
                                </span>
                                <div className="space-y-1 mt-0.5">
                                  {getOrderRestaurants(riderActiveOrder).map((restName) => {
                                    const restPhone =
                                      deliverySettings?.restaurantStatuses?.[restName]?.phone;
                                    return (
                                      <div
                                        key={restName}
                                        className="flex items-center justify-between gap-2 flex-wrap"
                                      >
                                        <span className={`text-sm font-extrabold ${t.title}`}>
                                          {restName}
                                        </span>
                                        {restPhone && (
                                          <a
                                            href={`tel:${restPhone}`}
                                            className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 hover:underline"
                                          >
                                            <PhoneCall className="w-3.5 h-3.5" />
                                            Call Store
                                          </a>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>

                            <div className={`border-t ${t.divider}`} />

                            {/* Dropoff + Direct Google Maps Button */}
                            <div className="flex items-start gap-3">
                              <div
                                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                                  isNight
                                    ? "bg-emerald-500/15 text-emerald-400"
                                    : "bg-emerald-100 text-emerald-700"
                                }`}
                              >
                                <MapPin className="w-4 h-4" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <span className={`text-[11px] font-semibold block ${t.muted}`}>
                                  Dropoff Address
                                </span>
                                <p className={`text-sm font-bold leading-snug mt-0.5 ${t.title}`}>
                                  {riderActiveOrder.userAddress}
                                </p>
                                <div className="flex flex-wrap items-center gap-2 mt-2.5">
                                  <a
                                    href={getGoogleMapsUrl(riderActiveOrder)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    id="google-maps-dir-button"
                                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition active:scale-[0.98] ${
                                      isNight
                                        ? "bg-white hover:bg-zinc-200 text-slate-900"
                                        : "bg-slate-900 hover:bg-slate-800 text-white"
                                    }`}
                                  >
                                    <Navigation className="w-3.5 h-3.5 text-[#E21B70]" />
                                    Open Google Maps
                                  </a>

                                  {riderActiveOrder.userCoords && (
                                    <button
                                      type="button"
                                      onClick={() => setShowMapPreview((v) => !v)}
                                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${t.subtleBtn}`}
                                    >
                                      <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                                      {showMapPreview ? "Hide Map" : "View Pin"}
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Collapsible Pin Map */}
                            <AnimatePresence>
                              {showMapPreview && riderActiveOrder.userCoords && (
                                <motion.div
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: "auto" }}
                                  exit={{ opacity: 0, height: 0 }}
                                  className="overflow-hidden pt-1"
                                >
                                  <div className="relative w-full h-44 rounded-xl overflow-hidden border border-slate-300/60 bg-slate-200">
                                    <GoogleMapsProvider>
                                      <MapContainer
                                        key={`rider-dest-map-${riderActiveOrder.id}`}
                                        center={[
                                          riderActiveOrder.userCoords.latitude,
                                          riderActiveOrder.userCoords.longitude,
                                        ]}
                                        zoom={16}
                                        zoomControl={false}
                                        style={{ position: "absolute", inset: 0 }}
                                      >
                                        <TileLayer
                                          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                                          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                                        />
                                        <Marker
                                          position={[
                                            riderActiveOrder.userCoords.latitude,
                                            riderActiveOrder.userCoords.longitude,
                                          ]}
                                          icon={RIDER_DEST_ICON}
                                        />
                                        <RiderMapInvalidate />
                                      </MapContainer>
                                    </GoogleMapsProvider>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>

                          {/* 4. One-Tap Customer Contact & Bill Row */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {(riderActiveOrder.userPhone || riderActiveOrder.phone) && (
                              <a
                                href={`tel:${riderActiveOrder.userPhone || riderActiveOrder.phone}`}
                                className="min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition active:scale-[0.98]"
                              >
                                <PhoneCall className="w-4 h-4 shrink-0" />
                                <span>Call Phone</span>
                              </a>
                            )}

                            <InAppCallButton
                              myId={currentUser.uid}
                              myName={currentUser.name || "Rider"}
                              peerId={riderActiveOrder.userId || ""}
                              peerName={riderActiveOrder.userName || "Customer"}
                              orderId={riderActiveOrder.id}
                            />

                            <button
                              type="button"
                              onClick={() => setShowLiveChat(!showLiveChat)}
                              className={`min-h-[44px] px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-[0.98] relative ${
                                showLiveChat
                                  ? "bg-[#E21B70] border-[#E21B70] text-white"
                                  : t.subtleBtn
                              }`}
                            >
                              <MessageSquare className="w-4 h-4 shrink-0" />
                              <span>Chat</span>
                              {riderUnreadCount > 0 && !showLiveChat && (
                                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#E21B70] text-white text-[10px] font-black flex items-center justify-center">
                                  {riderUnreadCount}
                                </span>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setRiderReceiptOrder(riderActiveOrder);
                                setIsRiderReceiptModalOpen(true);
                              }}
                              className={`min-h-[44px] px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-[0.98] ${t.subtleBtn}`}
                            >
                              <Receipt className="w-4 h-4 text-emerald-600 shrink-0" />
                              <span>Bill</span>
                            </button>
                          </div>

                          {/* 5. Compact Order Items List */}
                          <div className={`rounded-2xl border p-3.5 space-y-2 ${t.subSurface}`}>
                            <button
                              type="button"
                              onClick={() => setShowAllItems((v) => !v)}
                              className="w-full flex items-center justify-between text-xs font-bold cursor-pointer"
                            >
                              <span className={t.title}>
                                Order Items ({riderActiveOrder.items.length})
                              </span>
                              <span className={`inline-flex items-center gap-1 ${t.muted}`}>
                                {showAllItems ? "Less" : "Details"}
                                {showAllItems ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </span>
                            </button>

                            <div className="space-y-1.5 pt-1">
                              {(showAllItems
                                ? riderActiveOrder.items
                                : riderActiveOrder.items.slice(0, 3)
                              ).map((item, idx) => (
                                <div
                                  key={idx}
                                  className={`flex items-start justify-between gap-2 text-xs pb-1.5 border-b last:border-0 last:pb-0 ${t.divider}`}
                                >
                                  <div className="min-w-0">
                                    <span className={`font-bold ${t.title}`}>
                                      <span className="text-[#E21B70] font-extrabold mr-1.5">
                                        {item.quantity}x
                                      </span>
                                      {item.name}
                                    </span>
                                    {showAllItems &&
                                      (item.selectedSize ||
                                        item.selectedFlavor ||
                                        (item.selectedAddOns && item.selectedAddOns.length > 0) ||
                                        item.specialInstructions) && (
                                        <div className={`text-[11px] mt-0.5 space-y-0.5 ${t.muted}`}>
                                          {item.selectedSize && <div>Size: {item.selectedSize}</div>}
                                          {item.selectedFlavor && <div>Flavor: {item.selectedFlavor}</div>}
                                          {item.selectedAddOns && item.selectedAddOns.length > 0 && (
                                            <div>
                                              Add-ons:{" "}
                                              {Object.entries(
                                                item.selectedAddOns.reduce((acc, curr) => {
                                                  acc[curr.name] = (acc[curr.name] || 0) + 1;
                                                  return acc;
                                                }, {} as Record<string, number>)
                                              )
                                                .map(
                                                  ([name, count]) =>
                                                    `${Number(count) * (item.quantity || 1)}x ${name}`
                                                )
                                                .join(", ")}
                                            </div>
                                          )}
                                          {item.specialInstructions && (
                                            <div className="italic">Note: {item.specialInstructions}</div>
                                          )}
                                        </div>
                                      )}
                                  </div>
                                  <span className={`font-mono font-semibold tabular-nums shrink-0 ${t.muted}`}>
                                    Rs. {item.price * item.quantity}
                                  </span>
                                </div>
                              ))}
                              {!showAllItems && riderActiveOrder.items.length > 3 && (
                                <button
                                  type="button"
                                  onClick={() => setShowAllItems(true)}
                                  className="text-xs font-bold text-[#E21B70] cursor-pointer"
                                >
                                  +{riderActiveOrder.items.length - 3} more items
                                </button>
                              )}
                            </div>
                          </div>

                          {/* 6. Collapsible Quick Messages & 1-Tap ETA */}
                          <div className={`rounded-2xl border p-3.5 ${t.subSurface}`}>
                            <button
                              type="button"
                              onClick={() => setShowQuickTools((v) => !v)}
                              className="w-full flex items-center justify-between text-xs font-bold cursor-pointer"
                            >
                              <span className={`inline-flex items-center gap-1.5 ${t.title}`}>
                                <Send className="w-3.5 h-3.5 text-[#E21B70]" />
                                Quick Message &amp; ETA
                              </span>
                              <span className={`inline-flex items-center gap-1 ${t.muted}`}>
                                {showQuickTools ? "Hide" : "1-Tap Send"}
                                {showQuickTools ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </span>
                            </button>

                            <AnimatePresence>
                              {showQuickTools && (
                                <motion.div
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: "auto" }}
                                  exit={{ opacity: 0, height: 0 }}
                                  className="overflow-hidden"
                                >
                                  <div className="space-y-3 pt-3">
                                    {/* 1-Tap Quick Messages */}
                                    <div className="grid grid-cols-2 gap-2">
                                      {[
                                        {
                                          label: "On the way",
                                          text: "Assalam-o-Alaikum, order pick karliya hai, raste me hoon!",
                                        },
                                        {
                                          label: "At restaurant",
                                          text: "Order restaurant par tayyar ho raha hai, main wait kar raha hoon.",
                                        },
                                        {
                                          label: "At your door",
                                          text: "Main aapke doorstep par pohanch gaya hoon, please receive karlein!",
                                        },
                                        {
                                          label: "5-10 min delay",
                                          text: "Thora traffic hai raste me, 5-10 min wait kijiyega. Shukriya!",
                                        },
                                      ].map((tpl) => (
                                        <button
                                          key={tpl.label}
                                          type="button"
                                          onClick={() =>
                                            handleSendQuickMessage(
                                              riderActiveOrder,
                                              tpl.text,
                                              tpl.label
                                            )
                                          }
                                          className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-bold text-left transition cursor-pointer active:scale-[0.98] ${t.card} ${t.title}`}
                                        >
                                          {tpl.label}
                                        </button>
                                      ))}
                                    </div>

                                    {/* 1-Tap ETA Chips */}
                                    <div className={`pt-2.5 border-t space-y-2 ${t.divider}`}>
                                      <span className={`text-[11px] font-semibold block ${t.muted}`}>
                                        Tap ETA to notify customer immediately:
                                      </span>
                                      <div className="flex flex-wrap gap-1.5">
                                        {["10 min", "15 min", "20 min", "30 min", "45 min"].map(
                                          (preset) => (
                                            <button
                                              key={preset}
                                              type="button"
                                              onClick={() =>
                                                handleQuickUpdateEta(riderActiveOrder, preset)
                                              }
                                              className={`min-h-[36px] px-3 rounded-lg border text-xs font-bold cursor-pointer transition active:scale-95 ${
                                                riderActiveOrder.eta === preset
                                                  ? "bg-[#E21B70] border-[#E21B70] text-white"
                                                  : `${t.card} ${t.body}`
                                              }`}
                                            >
                                              {preset}
                                            </button>
                                          )
                                        )}
                                      </div>
                                      <div className="flex gap-2">
                                        <input
                                          type="text"
                                          placeholder="Custom ETA (e.g. 12 min)"
                                          value={
                                            etaInputs[riderActiveOrder.id] !== undefined
                                              ? etaInputs[riderActiveOrder.id]
                                              : riderActiveOrder.eta || ""
                                          }
                                          onChange={(e) =>
                                            setEtaInputs({
                                              ...etaInputs,
                                              [riderActiveOrder.id]: e.target.value,
                                            })
                                          }
                                          className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold focus:outline-none focus:border-[#E21B70] ${t.input}`}
                                        />
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleQuickUpdateEta(
                                              riderActiveOrder,
                                              etaInputs[riderActiveOrder.id] ??
                                                riderActiveOrder.eta ??
                                                ""
                                            )
                                          }
                                          className={`px-3.5 py-2 rounded-xl border text-xs font-extrabold cursor-pointer ${t.subtleBtn}`}
                                        >
                                          Send
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>

                          {/* 7. Giant Primary 56px Thumb-Zone Action CTA */}
                          <div className="space-y-2 pt-1">
                            {riderActiveOrder.status === "accepted" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleMarkAsPreparing(riderActiveOrder.id)}
                                  disabled={loadingActionId === riderActiveOrder.id}
                                  className="w-full min-h-[54px] bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold rounded-2xl text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition active:scale-[0.98]"
                                >
                                  {loadingActionId === riderActiveOrder.id ? (
                                    <>
                                      <Loader2 className="w-5 h-5 animate-spin" />
                                      Updating...
                                    </>
                                  ) : (
                                    <>
                                      <ChefHat className="w-5 h-5" />
                                      At Store — Mark Preparing
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleMarkAsOutForDelivery(riderActiveOrder.id)}
                                  disabled={loadingActionId === riderActiveOrder.id}
                                  className={`w-full min-h-[44px] rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${t.subtleBtn}`}
                                >
                                  <Bike className="w-4 h-4 text-[#E21B70]" />
                                  Already Picked Up — Start Delivery
                                </button>
                              </>
                            )}

                            {riderActiveOrder.status === "preparing" && (
                              <button
                                type="button"
                                onClick={() => handleMarkAsOutForDelivery(riderActiveOrder.id)}
                                disabled={loadingActionId === riderActiveOrder.id}
                                className="w-full min-h-[54px] bg-[#E21B70] hover:bg-[#C2145E] text-white font-extrabold rounded-2xl text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition active:scale-[0.98] shadow-md shadow-[#E21B70]/20"
                              >
                                {loadingActionId === riderActiveOrder.id ? (
                                  <>
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                    Updating...
                                  </>
                                ) : (
                                  <>
                                    <Bike className="w-5 h-5" />
                                    Picked Up — Start Delivery
                                  </>
                                )}
                              </button>
                            )}

                            {riderActiveOrder.status === "out_for_delivery" && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeliverOrder(riderActiveOrder)}
                                disabled={loadingActionId === riderActiveOrder.id}
                                className="w-full min-h-[54px] bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold rounded-2xl text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition active:scale-[0.98] shadow-md shadow-emerald-600/20"
                              >
                                {loadingActionId === riderActiveOrder.id ? (
                                  <>
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                    Completing...
                                  </>
                                ) : (
                                  <>
                                    <CheckCircle2 className="w-5 h-5" />
                                    Complete Delivery · Rs. {riderActiveOrder.grandTotal}
                                  </>
                                )}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleCancelOrder(riderActiveOrder.id)}
                              disabled={loadingActionId === riderActiveOrder.id}
                              className={`w-full min-h-[42px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                                isNight
                                  ? "text-zinc-400 hover:text-red-400 hover:bg-red-500/10"
                                  : "text-slate-500 hover:text-red-600 hover:bg-red-50"
                              }`}
                            >
                              <XCircle className="w-4 h-4" />
                              Cancel Order
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className={`rounded-3xl border p-8 sm:p-10 text-center space-y-3 ${t.card}`}>
                          <div
                            className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center ${
                              isNight ? "bg-white/[0.05] text-zinc-400" : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            <Bike className="w-6 h-6" />
                          </div>
                          <h3 className={`text-base font-extrabold ${t.title}`}>No Active Order</h3>
                          <p className={`text-xs max-w-xs mx-auto leading-relaxed ${t.muted}`}>
                            Accept an order from New Orders to start delivering.
                          </p>
                          {availableOrders.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setMobileQueueView("incoming")}
                              className="lg:hidden min-h-[44px] px-5 rounded-xl bg-[#E21B70] text-white text-xs font-extrabold cursor-pointer"
                            >
                              View {availableOrders.length} New Orders
                            </button>
                          )}
                        </div>
                      )}
                    </section>

                    {/* RIGHT 5 COLS: AVAILABLE NEW ORDERS */}
                    <section
                      className={`lg:col-span-5 space-y-4 ${
                        mobileQueueView === "incoming" ? "block" : "hidden lg:block"
                      }`}
                    >
                      <div className="flex items-center justify-between px-0.5">
                        <h2 className={`text-sm font-extrabold tracking-tight ${t.title}`}>
                          New Orders{" "}
                          <span className={`font-semibold tabular-nums ${t.muted}`}>
                            · {availableOrders.length}
                          </span>
                        </h2>
                        <span className={`text-xs font-semibold ${t.muted}`}>
                          Auto-updating
                        </span>
                      </div>

                      <div className="space-y-3">
                        {availableOrders.length === 0 ? (
                          <div className={`rounded-3xl border p-8 sm:p-10 text-center space-y-3 ${t.card}`}>
                            <div
                              className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center ${
                                isNight ? "bg-white/[0.05] text-zinc-400" : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              <Clock className="w-5 h-5" />
                            </div>
                            <p className={`text-sm font-extrabold ${t.title}`}>
                              Waiting for new orders
                            </p>
                            <p className={`text-xs max-w-xs mx-auto leading-relaxed ${t.muted}`}>
                              Stay online — your phone will ring as soon as a new order is approved.
                            </p>
                          </div>
                        ) : (
                          availableOrders.map((order) => {
                            const isDisabled =
                              riderActiveOrders.length >= 3 || loadingActionId !== null;
                            const orderCoords = order.userCoords;
                            let distanceToRider: number | null = null;
                            if (orderCoords && liveRiderCoords) {
                              distanceToRider = getDistanceKm(
                                liveRiderCoords.latitude,
                                liveRiderCoords.longitude,
                                orderCoords.latitude,
                                orderCoords.longitude
                              );
                            }

                            const nearbyActiveMatch = riderActiveOrders.some((active) => {
                              if (!orderCoords || !active.userCoords) return false;
                              return (
                                getDistanceKm(
                                  active.userCoords.latitude,
                                  active.userCoords.longitude,
                                  orderCoords.latitude,
                                  orderCoords.longitude
                                ) <= 3.0
                              );
                            });

                            const restaurants = getOrderRestaurants(order);

                            return (
                              <motion.div
                                key={order.id}
                                layout
                                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                className={`rounded-2xl border p-4 space-y-3.5 transition ${t.card}`}
                              >
                                {/* Top Row: Restaurant & Rider Fee */}
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0">
                                    <h3 className={`text-base font-extrabold truncate ${t.title}`}>
                                      {restaurants.join(" + ")}
                                    </h3>
                                    <div className={`text-xs mt-0.5 flex items-center gap-1.5 flex-wrap ${t.muted}`}>
                                      <span className="font-mono font-bold tabular-nums">
                                        {formatOrderId(order.id)}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span>
                                        {order.createdAt?.seconds
                                          ? new Date(order.createdAt.seconds * 1000).toLocaleTimeString(
                                              [],
                                              { hour: "2-digit", minute: "2-digit" }
                                            )
                                          : "Just now"}
                                      </span>
                                      {distanceToRider !== null && distanceToRider <= 6 && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="font-bold text-emerald-600">
                                            {distanceToRider.toFixed(1)} km
                                          </span>
                                        </>
                                      )}
                                      {nearbyActiveMatch && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="font-bold text-sky-600">On your route</span>
                                        </>
                                      )}
                                    </div>
                                  </div>

                                  <div className="text-right shrink-0">
                                    <span className={`text-base font-extrabold tabular-nums block ${isNight ? "text-emerald-400" : "text-emerald-600"}`}>
                                      +Rs. {order.deliveryFee}
                                    </span>
                                    <span className={`text-[11px] font-semibold ${t.muted}`}>
                                      Delivery Fee
                                    </span>
                                  </div>
                                </div>

                                {/* Dropoff & Items Summary */}
                                <div className={`rounded-xl border p-3 space-y-2 text-xs ${t.subSurface}`}>
                                  <div className="flex items-start gap-2">
                                    <MapPin className="w-4 h-4 text-[#E21B70] shrink-0 mt-0.5" />
                                    <div className="min-w-0">
                                      <span className={`font-bold block ${t.title}`}>
                                        {order.userName || "Customer"}
                                      </span>
                                      <span className={`leading-snug block ${t.muted}`}>
                                        {order.userAddress}
                                      </span>
                                    </div>
                                  </div>

                                  <div className={`pt-2 border-t flex items-center justify-between gap-2 ${t.divider}`}>
                                    <span className={`truncate ${t.body}`}>
                                      {order.items?.length || 0}{" "}
                                      {(order.items?.length || 0) === 1 ? "item" : "items"} ·{" "}
                                      {order.items
                                        ?.slice(0, 2)
                                        .map((i: any) => `${i.quantity}x ${i.name}`)
                                        .join(", ")}
                                    </span>
                                    <span className={`font-extrabold tabular-nums shrink-0 ${t.title}`}>
                                      {isCodOrder(order) ? "COD" : "Paid"} · Rs. {order.grandTotal}
                                    </span>
                                  </div>
                                </div>

                                {/* Action Buttons */}
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRiderReceiptOrder(order);
                                      setIsRiderReceiptModalOpen(true);
                                    }}
                                    className={`min-h-[48px] px-3.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0 ${t.subtleBtn}`}
                                  >
                                    <Receipt className="w-4 h-4 text-emerald-600" />
                                    Bill
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleAcceptOrder(order.id)}
                                    disabled={isDisabled}
                                    className={`flex-1 min-h-[48px] rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer active:scale-[0.98] ${
                                      isDisabled && riderActiveOrders.length >= 3
                                        ? `${t.subtleBtn} opacity-60 cursor-not-allowed`
                                        : "bg-[#E21B70] hover:bg-[#C2145E] text-white shadow-sm"
                                    }`}
                                  >
                                    {loadingActionId === order.id ? (
                                      <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        Accepting...
                                      </>
                                    ) : riderActiveOrders.length >= 3 ? (
                                      "Max 3 Active"
                                    ) : (
                                      <>
                                        <span>Accept Order</span>
                                        <ArrowRight className="w-4 h-4" />
                                      </>
                                    )}
                                  </button>
                                </div>
                              </motion.div>
                            );
                          })
                        )}
                      </div>
                    </section>
                  </div>
                </>
              )}
            </motion.div>
          )}

          {/* TAB 2: DELIVERY HISTORY */}
          {activeTab === "history" && (
            <motion.div
              key="rider-tab-history"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-4"
            >
              <div className={`rounded-3xl border p-4 sm:p-6 space-y-5 ${t.card}`}>
                <div className={`pb-4 border-b ${t.divider}`}>
                  <h2 className={`text-lg font-extrabold tracking-tight ${t.title}`}>
                    Delivery History
                  </h2>
                  <p className={`text-xs mt-0.5 ${t.muted}`}>
                    Tap any date to see completed deliveries and receipts.
                  </p>
                </div>

                {sortedDates.length === 0 ? (
                  <div className="text-center py-12 space-y-2">
                    <ClipboardList className={`w-8 h-8 mx-auto ${t.faint}`} />
                    <p className={`text-sm font-bold ${t.title}`}>No completed deliveries yet</p>
                    <p className={`text-xs ${t.muted}`}>
                      Your finished deliveries will appear here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Easy Horizontal Date Scroller */}
                    <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                      {sortedDates.map((dateKey) => {
                        const dayOrders = historyGroupedByDate[dateKey] || [];
                        const dayEarnings = dayOrders.reduce(
                          (sum, o) =>
                            sum +
                            (o.deliveryFee || 0) +
                            (o.voucher?.discountAmount || 0) +
                            (o.coinsUsed || 0),
                          0
                        );
                        const isSelected = selectedHistoryDate === dateKey;
                        return (
                          <button
                            key={dateKey}
                            type="button"
                            onClick={() => setSelectedHistoryDate(dateKey)}
                            className={`shrink-0 px-4 py-2.5 rounded-2xl border text-left transition cursor-pointer ${
                              isSelected
                                ? "bg-[#E21B70] border-[#E21B70] text-white"
                                : `${t.subSurface} ${t.body}`
                            }`}
                          >
                            <span className="text-xs font-extrabold block whitespace-nowrap">
                              {formatNiceDate(dateKey)}
                            </span>
                            <span
                              className={`text-[11px] font-bold tabular-nums block mt-0.5 ${
                                isSelected ? "text-pink-100" : "text-emerald-600"
                              }`}
                            >
                              {dayOrders.length} runs · Rs. {dayEarnings}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Selected Day Summary + Orders */}
                    {selectedHistoryDate && (
                      <div className="space-y-3">
                        {(() => {
                          const selectedDayOrders = historyGroupedByDate[selectedHistoryDate] || [];
                          const dayFees = selectedDayOrders.reduce(
                            (sum, o) => sum + (o.deliveryFee || 0),
                            0
                          );
                          const daySubsidies = selectedDayOrders.reduce(
                            (sum, o) =>
                              sum + ((o.voucher?.discountAmount || 0) + (o.coinsUsed || 0)),
                            0
                          );
                          return (
                            <div
                              className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${t.subSurface}`}
                            >
                              <div>
                                <span className={`text-xs font-extrabold block ${t.title}`}>
                                  {formatLongDate(selectedHistoryDate)}
                                </span>
                                <span className={`text-xs ${t.muted}`}>
                                  {selectedDayOrders.length} deliveries completed
                                </span>
                              </div>
                              <div className="flex items-center gap-4 tabular-nums">
                                {daySubsidies > 0 && (
                                  <div className="text-right">
                                    <span className={`text-[11px] block ${t.muted}`}>Subsidies</span>
                                    <span className="text-sm font-extrabold text-amber-600">
                                      +Rs. {daySubsidies}
                                    </span>
                                  </div>
                                )}
                                <div className="text-right">
                                  <span className={`text-[11px] block ${t.muted}`}>Day Total</span>
                                  <span className="text-base font-extrabold text-emerald-600">
                                    Rs. {dayFees + daySubsidies}
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })()}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {(historyGroupedByDate[selectedHistoryDate] || []).map((order) => {
                            const completedTimeStr = order.deliveryCompletedAt?.seconds
                              ? new Date(order.deliveryCompletedAt.seconds * 1000).toLocaleTimeString(
                                  [],
                                  { hour: "2-digit", minute: "2-digit" }
                                )
                              : "";
                            const fee = order.deliveryFee || 0;
                            const subsidy =
                              (order.voucher?.discountAmount || 0) + (order.coinsUsed || 0);

                            return (
                              <div
                                key={order.id}
                                className={`rounded-2xl border p-4 space-y-2.5 ${t.subSurface}`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <span className={`text-sm font-extrabold block truncate ${t.title}`}>
                                      {order.userName}
                                    </span>
                                    <span className={`text-xs font-mono ${t.muted}`}>
                                      {formatOrderId(order.id)}
                                      {completedTimeStr ? ` · ${completedTimeStr}` : ""}
                                    </span>
                                  </div>
                                  <span className="text-sm font-extrabold text-emerald-600 tabular-nums shrink-0">
                                    +Rs. {fee + subsidy}
                                  </span>
                                </div>

                                <p className={`text-xs truncate ${t.muted}`}>{order.userAddress}</p>

                                <div
                                  className={`pt-2.5 border-t flex items-center justify-between gap-2 text-xs ${t.divider}`}
                                >
                                  <span className={`tabular-nums ${t.muted}`}>
                                    Bill Rs. {order.grandTotal} · Fee Rs. {fee}
                                    {subsidy > 0 ? ` · Sub +${subsidy}` : ""}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRiderReceiptOrder(order);
                                      setIsRiderReceiptModalOpen(true);
                                    }}
                                    className={`min-h-[34px] px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${t.card} ${t.title}`}
                                  >
                                    <Receipt className="w-3.5 h-3.5 text-emerald-600" />
                                    Bill
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* TAB 3: EARNINGS & RATINGS */}
          {activeTab === "performance" &&
            (() => {
              const ratedOrders = myOrders.filter((o) => o.rating !== undefined);
              const totalRated = ratedOrders.length;
              const avgRating =
                totalRated > 0
                  ? (
                      ratedOrders.reduce((sum, o) => sum + (o.rating || 0), 0) / totalRated
                    ).toFixed(1)
                  : "—";
              const starCounts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
              ratedOrders.forEach((o) => {
                const r = Math.round(o.rating || 0);
                if (r >= 1 && r <= 5) {
                  starCounts[r as 1 | 2 | 3 | 4 | 5] += 1;
                }
              });

              return (
                <motion.div
                  key="rider-tab-performance"
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-5"
                >
                  {/* Hero Payable Summary Card */}
                  <div className={`rounded-3xl border p-5 sm:p-6 space-y-4 ${t.card}`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <span className={`text-xs font-semibold block ${t.muted}`}>
                          Total Unsettled Balance Payable to You
                        </span>
                        <div className={`text-3xl sm:text-4xl font-extrabold tabular-nums mt-1 ${isNight ? "text-emerald-400" : "text-emerald-600"}`}>
                          Rs. {unsettledTotalPayoutDue}
                        </div>
                        <p className={`text-xs mt-1 ${t.muted}`}>
                          Includes delivery fees + full reimbursement for customer vouchers &amp; coins.
                        </p>
                      </div>

                      <div className={`rounded-2xl border p-3.5 flex items-center gap-3 shrink-0 ${t.subSurface}`}>
                        <ShieldCheck className="w-6 h-6 text-[#E21B70] shrink-0" />
                        <div className="text-xs">
                          <span className={`font-extrabold block ${t.title}`}>
                            This Month: {stats.thisMonthCount} runs
                          </span>
                          <span className={`tabular-nums ${t.muted}`}>
                            Earned Rs. {stats.thisMonthEarnings}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className={`grid grid-cols-3 gap-3 pt-4 border-t ${t.divider}`}>
                      <div>
                        <span className={`text-[11px] font-semibold block ${t.muted}`}>
                          Delivery Fees
                        </span>
                        <span className={`text-base sm:text-lg font-extrabold tabular-nums ${t.title}`}>
                          Rs. {unsettledDeliveryFees}
                        </span>
                      </div>
                      <div>
                        <span className={`text-[11px] font-semibold block ${t.muted}`}>
                          Voucher Subsidy
                        </span>
                        <span className="text-base sm:text-lg font-extrabold tabular-nums text-amber-600">
                          Rs. {unsettledVoucherSubsidies}
                        </span>
                      </div>
                      <div>
                        <span className={`text-[11px] font-semibold block ${t.muted}`}>
                          Coin Subsidy
                        </span>
                        <span className="text-base sm:text-lg font-extrabold tabular-nums text-amber-600">
                          Rs. {unsettledCoinsSubsidies}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Period Breakdown */}
                  <div className={`rounded-3xl border p-5 space-y-4 ${t.card}`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <h3 className={`text-base font-extrabold ${t.title}`}>Earnings by Period</h3>
                      <div className={`flex flex-wrap gap-1 p-1 rounded-xl border ${t.segTrack}`}>
                        {[
                          { id: "1day", label: "Today" },
                          { id: "7days", label: "7 Days" },
                          { id: "30days", label: "30 Days" },
                          { id: "60days", label: "60 Days" },
                          { id: "all", label: "All" },
                        ].map((item) => {
                          const isActive = timeframe === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setTimeframe(item.id as any)}
                              className={`relative px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                                isActive ? "text-white" : t.segIdle
                              }`}
                            >
                              {isActive && (
                                <motion.span
                                  layoutId="rider-timeframe-pill"
                                  transition={prefersReduced ? { duration: 0.1 } : springSnappy}
                                  className="absolute inset-0 rounded-lg bg-[#E21B70]"
                                />
                              )}
                              <span className="relative z-10">{item.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className={`rounded-2xl border p-4 ${t.subSurface}`}>
                        <span className={`text-xs font-semibold block ${t.muted}`}>Deliveries</span>
                        <span className={`text-2xl font-extrabold tabular-nums mt-1 block ${t.title}`}>
                          {filteredRiderOrders.length}
                        </span>
                      </div>
                      <div className={`rounded-2xl border p-4 ${t.subSurface}`}>
                        <span className={`text-xs font-semibold block ${t.muted}`}>Fees</span>
                        <span className="text-2xl font-extrabold tabular-nums text-emerald-600 mt-1 block">
                          Rs. {filteredDeliveryFees}
                        </span>
                      </div>
                      <div className={`rounded-2xl border p-4 ${t.subSurface}`}>
                        <span className={`text-xs font-semibold block ${t.muted}`}>Subsidies</span>
                        <span className="text-2xl font-extrabold tabular-nums text-amber-600 mt-1 block">
                          Rs. {filteredTotalSubsidies}
                        </span>
                      </div>
                      <div className={`rounded-2xl border p-4 ${t.subSurface}`}>
                        <span className={`text-xs font-semibold block ${t.muted}`}>Total Earned</span>
                        <span className={`text-2xl font-extrabold tabular-nums mt-1 block ${t.title}`}>
                          Rs. {filteredRiderEarnings}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Ratings & Reviews */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className={`rounded-3xl border p-5 flex flex-col justify-between ${t.card}`}>
                      <div>
                        <span className={`text-xs font-semibold block ${t.muted}`}>Your Rating</span>
                        <div className="flex items-baseline gap-2 mt-2">
                          <span className={`text-4xl font-extrabold tabular-nums ${t.title}`}>
                            {avgRating}
                          </span>
                          <span className={`text-sm font-semibold ${t.muted}`}>/ 5.0</span>
                        </div>
                        <div className="flex items-center gap-1 mt-2">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className={`w-4 h-4 ${
                                i < Math.floor(Number(avgRating) || 0)
                                  ? "text-amber-400 fill-amber-400"
                                  : isNight
                                  ? "text-zinc-700"
                                  : "text-slate-200"
                              }`}
                            />
                          ))}
                          <span className={`text-xs ml-1 ${t.muted}`}>({totalRated})</span>
                        </div>
                      </div>
                    </div>

                    <div className={`rounded-3xl border p-5 md:col-span-2 space-y-2.5 ${t.card}`}>
                      <span className={`text-xs font-semibold block ${t.muted}`}>
                        Rating Breakdown
                      </span>
                      {([5, 4, 3, 2, 1] as const).map((stars) => {
                        const count = starCounts[stars] || 0;
                        const pct = totalRated > 0 ? (count / totalRated) * 100 : 0;
                        return (
                          <div key={stars} className="flex items-center gap-3 text-xs font-bold">
                            <span className={`w-3 text-right tabular-nums ${t.body}`}>{stars}</span>
                            <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />
                            <div
                              className={`flex-1 h-2 rounded-full overflow-hidden ${
                                isNight ? "bg-[#0B0D12]" : "bg-slate-100"
                              }`}
                            >
                              <div
                                className="h-full bg-amber-400 rounded-full transition-[width] duration-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className={`w-7 text-right tabular-nums ${t.muted}`}>{count}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {ratedOrders.length > 0 && (
                    <div className={`rounded-3xl border p-5 space-y-3 ${t.card}`}>
                      <h3 className={`text-sm font-extrabold ${t.title}`}>Customer Feedback</h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {ratedOrders.map((order) => (
                          <div
                            key={order.id}
                            className={`rounded-2xl border p-3.5 space-y-1.5 ${t.subSurface}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className={`text-xs font-extrabold ${t.title}`}>
                                {order.userName || "Customer"}
                              </span>
                              <span className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-500 tabular-nums">
                                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                                {order.rating}
                              </span>
                            </div>
                            <p className={`text-xs ${t.muted}`}>
                              {order.ratingComment ? `"${order.ratingComment}"` : "No comment."}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </motion.div>
              );
            })()}
        </AnimatePresence>
      </main>

      {/* Quiet Footer */}
      <footer className={`border-t py-4 text-xs mt-auto hidden sm:block ${t.header} ${t.muted}`}>
        <div className="max-w-6xl mx-auto px-6 flex items-center justify-between">
          <span>© 2026 Dadu Food Rider Portal</span>
          <span>Dadu Food Rider Portal</span>
        </div>
      </footer>

      {/* Mobile Gliding Bottom Tab Bar (56px height) */}
      <nav
        className={`sm:hidden fixed bottom-0 left-0 right-0 border-t backdrop-blur-lg z-50 px-3 h-14 grid grid-cols-3 items-center ${t.bottomNav}`}
      >
        {navItems.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative h-11 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                isActive ? "text-[#E21B70] font-extrabold" : `${t.muted} font-semibold`
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="rider-mobile-tab"
                  transition={prefersReduced ? { duration: 0.1 } : springSnappy}
                  className="absolute inset-x-3 inset-y-0.5 rounded-xl bg-[#E21B70]/10"
                />
              )}
              <div className="relative z-10 flex items-center justify-center">
                {tab.icon}
                {tab.id === "dashboard" && riderActiveOrders.length + availableOrders.length > 0 && (
                  <span className="absolute -top-1.5 -right-3 bg-[#E21B70] text-white text-[9px] font-black min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center tabular-nums">
                    {riderActiveOrders.length + availableOrders.length}
                  </span>
                )}
              </div>
              <span className="relative z-10 text-[10px] leading-none">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Order Receipt Modal */}
      <OrderReceiptModal
        order={riderReceiptOrder}
        isOpen={isRiderReceiptModalOpen}
        onClose={() => setIsRiderReceiptModalOpen(false)}
        senderRole="rider"
      />

      {/* Live Chat Modal */}
      {showLiveChat && riderActiveOrder && (
        <OrderChat
          orderId={riderActiveOrder.id}
          currentUser={{
            uid: currentUser.uid,
            name: currentUser.name || "Rider",
            role: "rider",
          }}
          recipientName={riderActiveOrder.userName || "Customer"}
          recipientRole="user"
          onClose={() => setShowLiveChat(false)}
          isOpen={showLiveChat}
        />
      )}
    </div>
  );
}
