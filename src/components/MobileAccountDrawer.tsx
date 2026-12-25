import React, { useRef } from "react";
import { motion, AnimatePresence, useDragControls } from "motion/react";
import { useFocusTrap } from "../hooks/useFocusTrap";
import {
  X,
  History,
  Heart,
  Sun,
  Moon,
  ShieldAlert,
  LogOut,
  BadgeCheck,
  RotateCcw,
  Settings,
  Coins,
  Navigation,
  ChevronRight,
  Award,
  ShoppingBag,
} from "lucide-react";
import { UserProfile, Order } from "../types";
import { ORDER_TRACKING_ENABLED } from "../config/siteConfig";
import { formatOrderId } from "../utils/catalogNormalizer";
import { RollingPrice } from "./CartMotionEffects";
import { springSmooth, springSnappy, usePrefersReducedMotion } from "../utils/motion";

interface MobileAccountDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserProfile | null;
  orders: Order[];
  allOrders: Order[];
  onTrackOrder: (order: Order) => void;
  onReorder?: (order: Order) => void;
  showFavoritesOnly?: boolean;
  onToggleFavorites?: () => void;
  onOpenHistory?: () => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
  theme: "light" | "dark";
  onToggleTheme?: () => void;
  onOpenSettings?: () => void;
}

export default function MobileAccountDrawer({
  isOpen,
  onClose,
  user,
  orders,
  allOrders,
  onTrackOrder,
  onReorder,
  showFavoritesOnly,
  onToggleFavorites,
  onOpenHistory,
  onOpenAdmin,
  onLogout,
  theme,
  onToggleTheme,
  onOpenSettings,
}: MobileAccountDrawerProps) {
  // Keep all hooks above early return so hook order never changes.
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const dragControls = useDragControls();
  const prefersReduced = usePrefersReducedMotion();
  useFocusTrap(dialogRef, isOpen, onClose);

  if (!user) return null;

  const activeOrders = orders.filter(
    (o) =>
      o.status !== "delivered" &&
      o.status !== "completed" &&
      o.status !== "cancelled"
  );

  const userOrdersAll = allOrders.filter((o) => o.userId === user.uid);
  const recentUserOrders = userOrdersAll.slice(0, 4);
  const totalOrdersCount = Math.max(user.ordersCount || 0, userOrdersAll.length);
  const isGold = totalOrdersCount >= 10;
  const tierProgress = Math.min(100, Math.round((totalOrdersCount / 10) * 100));
  const ordersToGold = Math.max(0, 10 - totalOrdersCount);
  const coinsBalance = Number(user.loyaltyCoins ?? 0);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Frosted Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm lg:hidden"
          />

          {/* Swipeable Bottom Drawer */}
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Account menu"
            tabIndex={-1}
            drag={prefersReduced ? false : "y"}
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.45 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 500) {
                onClose();
              }
            }}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={prefersReduced ? { duration: 0.15 } : springSmooth}
            className="fixed bottom-0 left-0 right-0 z-50 max-h-[88vh] bg-[#FDFBF7] dark:bg-[#14141A] rounded-t-3xl shadow-[0_-16px_48px_rgba(0,0,0,0.22)] flex flex-col overflow-hidden pb-safe border-t border-[#E8E2D6] dark:border-[#272733] lg:hidden"
          >
            {/* Swipe Handle Zone */}
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="flex justify-center pt-3 pb-2 shrink-0 cursor-grab active:cursor-grabbing touch-none"
            >
              <div className="w-11 h-1.5 rounded-full bg-[#D8D0C2] dark:bg-[#272733]" />
            </div>

            {/* Profile Header */}
            <div className="px-5 pb-4 border-b border-[#E8E2D6] dark:border-[#272733] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#D70F64] to-[#B80C54] text-white flex items-center justify-center text-lg font-black shadow-sm shrink-0">
                  {(user.name || "U").charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-black text-base text-[#1F1B16] dark:text-[#F5F5F8] truncate">
                      {user.name}
                    </span>
                    {user.role === "admin" && (
                      <BadgeCheck className="w-4 h-4 text-[#D70F64] dark:text-[#FF4D94] shrink-0" />
                    )}
                  </div>
                  <span className="text-xs text-[#5E554A] dark:text-[#A1A1B2] font-medium font-mono tabular-nums block">
                    {user.phone}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#F7F4EE] hover:bg-[#EFE9DF] dark:bg-[#1D1D26] dark:hover:bg-[#272733] border border-[#E8E2D6] dark:border-[#272733] text-[#5E554A] dark:text-[#A1A1B2] transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 scrollbar-none">
              {/* Quick 3-Stat Overview Strip */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl border border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26] px-3 py-2.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#5E554A] dark:text-[#A1A1B2] block">
                    Orders
                  </span>
                  <span className="text-lg font-black text-[#1F1B16] dark:text-[#F5F5F8] tabular-nums mt-0.5 block">
                    {totalOrdersCount}
                  </span>
                </div>
                <div className="rounded-2xl border border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26] px-3 py-2.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#5E554A] dark:text-[#A1A1B2] block">
                    Active
                  </span>
                  <span className="text-lg font-black text-[#D70F64] dark:text-[#FF4D94] tabular-nums mt-0.5 block">
                    {activeOrders.length}
                  </span>
                </div>
                <div className="rounded-2xl border border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26] px-3 py-2.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#5E554A] dark:text-[#A1A1B2] block">
                    Tier
                  </span>
                  <span className="text-sm font-black text-[#1F1B16] dark:text-[#F5F5F8] mt-1 block">
                    {isGold ? "Gold" : "Silver"}
                  </span>
                </div>
              </div>

              {/* Dadu Loyalty Wallet Card */}
              <div className="relative overflow-hidden rounded-2xl bg-zinc-950 dark:bg-zinc-900 border border-zinc-800 p-4 text-white">
                <div
                  className="pointer-events-none absolute -top-12 -right-12 w-36 h-36 rounded-full opacity-25 blur-2xl"
                  style={{ background: "#E21B70" }}
                />
                <div className="relative flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-zinc-400">
                      <Coins className="w-3.5 h-3.5 text-[#E21B70]" />
                      <span>Dadu Coin Wallet</span>
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-1.5">
                      <span className="text-2xl sm:text-3xl font-black tracking-tight tabular-nums text-white">
                        <RollingPrice value={coinsBalance} prefix="Rs. " />
                      </span>
                      <span className="text-[11px] font-semibold text-zinc-400">
                        redeemable
                      </span>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E21B70]/15 border border-[#E21B70]/35 text-pink-300 text-[10px] font-black uppercase tracking-wider shrink-0">
                    <Award className="w-3 h-3" />
                    <span>{isGold ? "Gold" : "Silver"}</span>
                  </div>
                </div>

                {/* Tier Progress Bar */}
                <div className="relative mt-3.5 pt-3 border-t border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between text-[10.5px] font-semibold">
                    <span className="text-zinc-300">
                      Earn Rs. 15 per delivered order
                    </span>
                    <span className="text-zinc-400 tabular-nums">
                      {isGold
                        ? "Max tier unlocked"
                        : `${ordersToGold} more to Gold`}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${tierProgress}%` }}
                      transition={prefersReduced ? { duration: 0.1 } : { duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                      className="h-full rounded-full bg-gradient-to-r from-[#E21B70] to-pink-400"
                    />
                  </div>
                </div>
              </div>

              {/* Active Placed Orders Tracker */}
              {ORDER_TRACKING_ENABLED && activeOrders.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] uppercase font-black tracking-widest text-zinc-500 dark:text-zinc-400">
                      Live Deliveries
                    </span>
                    <span className="text-[11px] font-bold text-[#E21B70] tabular-nums">
                      {activeOrders.length} active
                    </span>
                  </div>
                  <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-none">
                    {activeOrders.map((o) => (
                      <motion.button
                        key={o.id}
                        type="button"
                        whileTap={prefersReduced ? undefined : { scale: 0.97 }}
                        transition={springSnappy}
                        onClick={() => {
                          onClose();
                          onTrackOrder(o);
                        }}
                        className="shrink-0 w-52 p-3.5 rounded-2xl bg-[#E21B70]/[0.05] dark:bg-[#E21B70]/10 border border-[#E21B70]/25 text-left cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="font-mono text-xs font-black text-zinc-900 dark:text-white tabular-nums">
                            {formatOrderId(o.id)}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-black text-[#E21B70] uppercase">
                            Track <Navigation className="w-3 h-3" />
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-700 dark:text-zinc-300 capitalize">
                          <span className="w-2 h-2 rounded-full bg-[#E21B70] animate-pulse shrink-0" />
                          <span className="truncate">
                            {o.status.replace(/_/g, " ")}
                          </span>
                        </div>
                        <div className="mt-2 pt-2 border-t border-[#E21B70]/15 flex items-center justify-between text-[11px]">
                          <span className="text-zinc-500 dark:text-zinc-400">Total</span>
                          <span className="font-black text-zinc-900 dark:text-white tabular-nums">
                            Rs. {o.grandTotal}
                          </span>
                        </div>
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}

              {/* Recent Orders for Quick Reorder */}
              {recentUserOrders.length > 0 && (
                <div className="space-y-2.5">
                  <span className="text-[10.5px] uppercase font-black tracking-widest text-zinc-500 dark:text-zinc-400 block">
                    Recent Orders
                  </span>
                  <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-none">
                    {recentUserOrders.map((o) => {
                      const isDone = o.status === "delivered" || o.status === "completed";
                      const isCancelled = o.status === "cancelled";
                      return (
                        <div
                          key={o.id}
                          className="shrink-0 w-52 p-3.5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 flex flex-col justify-between gap-2.5"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="font-mono text-zinc-900 dark:text-zinc-100 font-extrabold text-[11px] tabular-nums">
                                {formatOrderId(o.id)}
                              </span>
                              <span
                                className={`text-[10px] font-extrabold uppercase ${
                                  isDone
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : isCancelled
                                    ? "text-red-600 dark:text-red-400"
                                    : "text-amber-600 dark:text-amber-400"
                                }`}
                              >
                                {ORDER_TRACKING_ENABLED ? (isDone ? "Delivered" : isCancelled ? "Cancelled" : "Active") : ""}
                              </span>
                            </div>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate font-medium">
                              {o.items.map((i) => `${i.quantity}x ${i.name}`).join(", ")}
                            </p>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-zinc-800">
                            <span className="text-zinc-900 dark:text-white font-black text-xs tabular-nums">
                              Rs. {o.grandTotal}
                            </span>
                            {onReorder && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onReorder(o);
                                }}
                                className="text-[10px] text-white bg-[#E21B70] hover:bg-[#C2145E] px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 font-extrabold cursor-pointer transition active:scale-95"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Reorder
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Grouped Action List */}
              <div className="space-y-2">
                <span className="text-[10.5px] uppercase font-black tracking-widest text-zinc-500 dark:text-zinc-400 block">
                  Quick Actions
                </span>

                <div className="rounded-2xl border border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26] divide-y divide-[#E8E2D6] dark:divide-[#272733] overflow-hidden">
                  {/* Favorites */}
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      if (onToggleFavorites) onToggleFavorites();
                    }}
                    className="w-full min-h-[50px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70 transition cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                          showFavoritesOnly
                            ? "bg-[#E21B70] text-white"
                            : "bg-pink-50 dark:bg-[#E21B70]/15 text-[#E21B70]"
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${showFavoritesOnly ? "fill-white" : ""}`} />
                      </div>
                      <div>
                        <span className="text-xs font-extrabold text-zinc-900 dark:text-white block">
                          Favorites Only
                        </span>
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {showFavoritesOnly ? "Showing saved dishes" : "Filter your loved items"}
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                  </button>

                  {/* Order History */}
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      if (onOpenHistory) onOpenHistory();
                    }}
                    className="w-full min-h-[50px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70 transition cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center">
                        <History className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-extrabold text-zinc-900 dark:text-white block">
                          Order History
                        </span>
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Receipts &amp; past deliveries
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                  </button>

                  {/* Profile & Settings */}
                  {onOpenSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSettings();
                      }}
                      className="w-full min-h-[50px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70 transition cursor-pointer text-left"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-pink-50 dark:bg-[#E21B70]/15 text-[#E21B70] flex items-center justify-center">
                          <Settings className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-xs font-extrabold text-zinc-900 dark:text-white block">
                            Profile, Addresses &amp; Settings
                          </span>
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            Payments, alerts &amp; language
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                    </button>
                  )}

                  {/* Theme Toggle */}
                  <button
                    type="button"
                    onClick={() => {
                      if (onToggleTheme) onToggleTheme();
                    }}
                    className="w-full min-h-[50px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70 transition cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-amber-400 flex items-center justify-center">
                        {theme === "light" ? (
                          <Moon className="w-4 h-4" />
                        ) : (
                          <Sun className="w-4 h-4" />
                        )}
                      </div>
                      <div>
                        <span className="text-xs font-extrabold text-zinc-900 dark:text-white block">
                          Appearance
                        </span>
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {theme === "light" ? "Light mode active" : "Dark mode active"}
                        </span>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-[#E21B70]">
                      Switch
                    </span>
                  </button>
                </div>

                {/* Admin Login / Console Button — sab ko dikhta hai.
                    Admin/staff login ho to seedha Admin Console khulta hai,
                    warna staff/admin login khulta hai (App onOpenAdmin). */}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAdmin();
                  }}
                  aria-label={
                    user.role === "admin" || user.role === "staff"
                      ? "Open Admin Console"
                      : "Admin Login"
                  }
                  className="w-full min-h-[56px] text-white bg-gradient-to-r from-[#E21B70] to-[#C40E5C] hover:from-[#C2145E] hover:to-[#A80B4F] px-4 py-3 rounded-2xl shadow-[0_8px_20px_rgba(215,15,100,0.35)] transition flex items-center justify-between gap-3 cursor-pointer active:scale-[0.98]"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 shrink-0 rounded-xl bg-white/20 flex items-center justify-center">
                      <ShieldAlert className="w-5 h-5" />
                    </span>
                    <span className="text-left min-w-0">
                      <span className="block text-sm font-black leading-tight">
                        {user.role === "admin" || user.role === "staff"
                          ? "Open Admin Console"
                          : "Admin Login"}
                      </span>
                      <span className="block text-[11px] font-semibold text-white/85 leading-tight mt-0.5">
                        {user.role === "admin" || user.role === "staff"
                          ? "Admin panel kholein"
                          : "Staff email / password se login karein"}
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="w-5 h-5 shrink-0" />
                </button>

                {/* Sign Out */}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLogout();
                  }}
                  className="w-full min-h-[46px] text-xs font-extrabold text-red-600 dark:text-red-400 bg-red-50/80 hover:bg-red-100 dark:bg-red-950/25 dark:hover:bg-red-950/45 border border-red-200/70 dark:border-red-900/40 px-4 py-3 rounded-2xl transition flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
