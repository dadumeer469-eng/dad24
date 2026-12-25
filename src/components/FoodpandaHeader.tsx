import React, { useState, useEffect, useRef } from "react";
import { motion } from "motion/react";
import { springSnappy } from "../utils/motion";
import { UserProfile, AppNotification, Order } from "../types";
import { Search, ShoppingCart, User, LogOut, Bell, ShieldAlert, BadgeCheck, History, Heart, RotateCcw, Sun, Moon, X, Settings, MapPin, ChevronDown, Mic, Lock, Coins, UtensilsCrossed, Pill } from "lucide-react";
import { formatOrderId } from "../utils/catalogNormalizer";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { useBackStackLayer } from "../hooks/useBackStack";
import { PWAInstallButton } from "./PWAInstallButton";
import { HIDE_GROCERY_FROM_USERS } from "../config/siteConfig";

interface FoodpandaHeaderProps {
  user: UserProfile | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onOpenCart: () => void;
  cartCount: number;
  cartTotal: number;
  onOpenAdmin: () => void;
  onOpenHistory?: () => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  notifications: AppNotification[];
  onClearNotifications: () => void;
  onMarkNotificationAsRead?: (id: string) => void;
  onMarkAllNotificationsAsRead?: () => void;
  activeCategory?: string;
  setActiveCategory?: (cat: string) => void;
  onToggleFavorites?: () => void;
  showFavoritesOnly?: boolean;
  orders?: Order[];
  onTrackOrder?: (order: Order) => void;
  onOpenGroceryCart?: () => void;
  groceryCartCount?: number;
  isLocked?: boolean;
  activeModule?: "food" | "grocery";
  setActiveModule?: (mode: "food" | "grocery") => void;
  onResetFoodHome?: () => void;
  onResetGroceryHome?: () => void;
  onResetPharmacyHome?: () => void;
  allOrders?: Order[];
  onReorder?: (order: Order) => void;
  theme?: "light" | "dark";
  onToggleTheme?: () => void;
  onOpenSettings?: () => void;
  onOpenLocation?: () => void;
  locationLabel?: string;
  hasLocation?: boolean;
}

export default function FoodpandaHeader({
  user,
  onOpenAuth,
  onLogout,
  onOpenCart,
  cartCount,
  cartTotal,
  onOpenAdmin,
  onOpenHistory,
  searchQuery,
  setSearchQuery,
  notifications,
  onClearNotifications,
  onMarkNotificationAsRead,
  onMarkAllNotificationsAsRead,
  onToggleFavorites,
  showFavoritesOnly,
  orders = [],
  onTrackOrder,
  onOpenGroceryCart = () => {},
  groceryCartCount = 0,
  isLocked = false,
  activeModule = "food",
  setActiveModule,
  onResetFoodHome,
  onResetGroceryHome,
  onResetPharmacyHome,
  allOrders = [],
  onReorder,
  theme = "light",
  onToggleTheme,
  onOpenSettings,
  onOpenLocation,
  locationLabel,
  hasLocation = false,
}: FoodpandaHeaderProps) {
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [selectedNotification, setSelectedNotification] = useState<AppNotification | null>(null);
  const [isListening, setIsListening] = useState(false);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  // Focus trap + ESC to close the notification detail modal (a11y fix
  // 27 Nov 2026). The modal only mounts when a notification is selected.
  const notificationDialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(notificationDialogRef, !!selectedNotification, () => setSelectedNotification(null));
  useBackStackLayer(showUserMenu, "header-user-menu", () => setShowUserMenu(false));
  useBackStackLayer(showNotifications, "header-notifications", () => setShowNotifications(false));
  useBackStackLayer(!!selectedNotification, "notification-detail", () => setSelectedNotification(null));
  // Fun: when an item lands in the cart, the badge pops and a "+1" floats up.
  const displayedCartCount = activeModule === "grocery" ? groceryCartCount : cartCount;

  // Pharmacy state (mobile-UX finding F2, fix 27 Nov 2026): App keeps
  // activeModule as "grocery" on /pharmacy (its state type is only
  // "food" | "grocery"), so the switch would wrongly show "Groceries"
  // active and the search would say "Search groceries". The route is the
  // source of truth — App sets the pathname to /pharmacy itself and
  // re-renders this header on every route change, so this stays current.
  const isPharmacy =
    typeof window !== "undefined" &&
    window.location.pathname.replace(/^\/+|\/+$/g, "") === "pharmacy";
  const [showPlusOne, setShowPlusOne] = useState(false);
  const [cartBounceTick, setCartBounceTick] = useState(0);
  const [isScrolled, setIsScrolled] = useState(false);
  const prevCartCountRef = useRef(displayedCartCount);
  useEffect(() => {
    if (displayedCartCount > prevCartCountRef.current) {
      setShowPlusOne(true);
      const t = window.setTimeout(() => setShowPlusOne(false), 850);
      prevCartCountRef.current = displayedCartCount;
      return () => window.clearTimeout(t);
    }
    prevCartCountRef.current = displayedCartCount;
  }, [displayedCartCount]);

  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 24;
      setIsScrolled((prev) => (prev === next ? prev : next));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const onCartLanded = () => setCartBounceTick((t) => t + 1);
    window.addEventListener("dadu-cart-landed", onCartLanded);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("dadu-cart-landed", onCartLanded);
    };
  }, []);

  // Close the header dropdowns on outside tap / Escape — previously they
  // stayed open until their own toggle was tapped again.
  useEffect(() => {
    if (!showNotifications && !showUserMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        showNotifications &&
        notificationsRef.current &&
        !notificationsRef.current.contains(target)
      ) {
        setShowNotifications(false);
      }
      if (
        showUserMenu &&
        userMenuRef.current &&
        !userMenuRef.current.contains(target)
      ) {
        setShowUserMenu(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowNotifications(false);
        setShowUserMenu(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [showNotifications, showUserMenu]);

  // Voice search (Web Speech API) — speaks the dish/shop name into the search box
  const voiceSupported =
    typeof window !== "undefined" &&
    !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  const startVoiceSearch = () => {
    // Guard against double-start: tapping mic while already listening used
    // to spawn a second recognition session.
    if (isListening) return;
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;
    try {
      const rec = new SR();
      rec.lang = "en-US";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setIsListening(true);
      rec.onresult = (e: any) => {
        const text = e.results?.[0]?.[0]?.transcript;
        if (text) setSearchQuery(text);
      };
      rec.onend = () => setIsListening(false);
      rec.onerror = () => setIsListening(false);
      rec.start();
    } catch {
      setIsListening(false);
    }
  };
  const switchModule = (mode: "food" | "grocery") => {
    if (setActiveModule) setActiveModule(mode);
    if (mode === "food" && onResetFoodHome) onResetFoodHome();
    if (mode === "grocery" && onResetGroceryHome) onResetGroceryHome();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Food / Groceries segmented switch (Foodpanda-style, with grocery basket badge).
  // The pink pill is a shared-layout element (layoutId) so it SLIDES between
  // Food Delivery and Groceries instead of snapping. pillId is distinct per
  // instance (mobile + desktop headers both mount it) so the two never fight.
  const renderModuleSwitch = (pillId: string) => {
    if (HIDE_GROCERY_FROM_USERS && !isPharmacy) return null;
    return (
    <div className="bg-[#FDFBF7] dark:bg-[#1D1D26] rounded-full p-1 flex shadow-[0_1px_2px_rgba(0,0,0,0.08)] border border-white/20 dark:border-[#272733]">
      <button
        type="button"
        onClick={() => switchModule("food")}
        aria-pressed={activeModule === "food"}
        className={`relative flex-1 min-h-[44px] rounded-full text-[13px] sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-[color,transform,opacity] duration-180 active:scale-[0.97] active:brightness-110 cursor-pointer ${activeModule === "food" ? "text-white" : "text-[#5E554A] dark:text-[#A1A1B2]"}`}
      >
        {activeModule === "food" && (
          <motion.span
            layoutId={pillId}
            className="absolute inset-0 rounded-full bg-[#E21B70]"
            transition={springSnappy}
          />
        )}
        <span className="relative z-10 flex items-center justify-center gap-1.5">
          <UtensilsCrossed className="w-4 h-4 shrink-0 stroke-[1.5]" /> Food Delivery
        </span>
      </button>
      <button
        type="button"
        onClick={() => {
          if (isPharmacy) {
            // Already on /pharmacy: full App-level pharmacy-home reset
            // (clears search, restores the Medicine category, scrolls to
            // top) via the callback App passes; fall back to the local
            // reset when no callback is provided.
            if (onResetPharmacyHome) {
              onResetPharmacyHome();
            } else {
              setSearchQuery("");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }
          } else {
            switchModule("grocery");
          }
        }}
        aria-pressed={activeModule === "grocery"}
        aria-label={isPharmacy ? "Pharmacy — current section" : "Groceries"}
        className={`relative flex-1 min-h-[44px] rounded-full text-[13px] sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-[color,transform,opacity] duration-180 active:scale-[0.97] active:brightness-110 cursor-pointer ${activeModule === "grocery" ? "text-white" : "text-[#5E554A] dark:text-[#A1A1B2]"}`}
      >
        {activeModule === "grocery" && (
          <motion.span
            layoutId={pillId}
            className="absolute inset-0 rounded-full bg-[#E21B70]"
            transition={springSnappy}
          />
        )}
        <span className="relative z-10 flex items-center justify-center gap-1.5">
          {isPharmacy ? (
            <>
              <Pill className="w-4 h-4 shrink-0 stroke-[1.5]" /> Pharmacy
            </>
          ) : (
            <>
              <ShoppingCart className="w-4 h-4 shrink-0 stroke-[1.5]" /> Groceries
            </>
          )}
          {groceryCartCount > 0 && (
            <span
              key={groceryCartCount}
              className={`animate-cart-pop text-[10px] font-semibold min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center tabular-nums ${activeModule === "grocery" ? "bg-white text-[#D70F64]" : "bg-[#D70F64] text-white"}`}
            >
              {groceryCartCount}
            </span>
          )}
        </span>
      </button>
    </div>
    );
  };

  const unreadNotifications = notifications.filter(n => !n.read);
  const resolvedLocationText =
    (locationLabel && locationLabel.trim()) ||
    (user?.address && user.address.trim()) ||
    "Address likhein";

  return (
    <>
      {/* Foodpanda Signature Pink Header — smooth frosted-glass compact transition on scroll */}
      <header
        className={`sm:sticky sm:top-0 relative z-40 text-white transition-[background-color,box-shadow] duration-250 ${
          isScrolled
            ? "bg-[#E21B70] shadow-[0_8px_28px_rgba(215,15,100,0.28)]"
            : "bg-[#E21B70] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
        }`}
      >
        <div
          className={`relative max-w-7xl mx-auto px-3.5 sm:px-4 flex items-center justify-between gap-2 sm:gap-3.5 transition-[height] duration-200 ${
            isScrolled ? "h-[56px]" : "h-[62px]"
          }`}
        >
          {/* Logo + Mobile Location Trigger */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 sm:flex-initial">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                if (activeModule === "grocery" && onResetGroceryHome) {
                  onResetGroceryHome();
                } else if (onResetFoodHome) {
                  onResetFoodHome();
                } else {
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }}
              className="min-h-[44px] flex items-center gap-2 shrink-0 cursor-pointer group select-none text-left"
              title="Dadu Food Home"
            >
              <span className="flex flex-col items-center leading-none shrink-0 active:scale-95 transition-transform">
                <svg
                  viewBox="0 0 24 24"
                  className="w-7 h-7 text-white"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M2.5 18h19" />
                  <path d="M4 18 Q12 5.5 20 18" />
                  <path d="M12 11.5V9.5" />
                  <circle cx="12" cy="8" r="1.3" fill="currentColor" stroke="none" />
                </svg>
                <span className="text-[19px] font-black tracking-tight text-white leading-none mt-0.5">DADU</span>
                <span className="text-[8px] font-bold text-white/90 tracking-wide leading-none mt-0.5">
                  Food &amp; Grocery
                </span>
              </span>
            </a>

            {/* Tappable Delivery Location Pill (Mobile & Desktop) */}
            <button
              type="button"
              onClick={() => onOpenLocation?.()}
              className="min-h-[44px] flex items-center gap-1 px-2 py-1.5 rounded-full bg-white/20 hover:bg-white/25 transition-[color,background-color,border-color,transform,opacity] duration-180 active:scale-[0.97] active:brightness-110 text-left min-w-0 max-w-[280px] sm:max-w-[320px] cursor-pointer"
              title="Change delivery address"
            >
              <MapPin className="w-3.5 h-3.5 text-white shrink-0" />
              <div className="min-w-0 flex-1">
                <span className="block text-[11px] font-semibold text-white/90 leading-none">
                  {hasLocation ? "Delivering to" : "Delivery address"}
                </span>
                <span className="flex items-center gap-1 text-[13px] font-semibold text-white truncate mt-0.5">
                  <span className="truncate">{resolvedLocationText}</span>
                  <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-85" />
                </span>
              </div>
            </button>
          </div>

          {/* Desktop White Pill Search Bar inside Pink Header */}
          <div className="relative flex-1 max-w-md hidden sm:block transition-[color,background-color,border-color,transform,opacity] duration-180">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#D70F64] pointer-events-none" />
            <input
              id="desktop-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label={
                isPharmacy
                  ? "Search medicines"
                  : activeModule === "grocery"
                    ? "Search groceries"
                    : "Search shops, dishes and groceries"
              }
              placeholder={
                isPharmacy
                  ? "Search medicines"
                  : activeModule === "grocery"
                    ? "Search groceries"
                    : "Search shops, dishes & groceries..."
              }
              className="w-full min-h-[42px] pl-10 pr-10 py-2 bg-white text-[#14141A] placeholder-[#6E6E80] rounded-full text-base sm:text-sm outline-none shadow-xs focus:ring-2 focus:ring-white/60 focus:shadow-[0_8px_24px_rgba(0,0,0,0.18)] transition-[color,background-color,border-color,transform,opacity] duration-180 font-medium"
            />
            {voiceSupported && (
              <button
                type="button"
                onClick={startVoiceSearch}
                aria-label={isListening ? "Listening for voice search" : "Voice search"}
                aria-pressed={isListening}
                title="Voice search"
                className={`absolute ${searchQuery ? "right-10" : "right-2"} top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center rounded-full transition-transform duration-180 active:scale-[0.97] active:brightness-110 cursor-pointer ${isListening ? "bg-[#D70F64] text-white animate-pulse" : "text-[#D70F64] hover:bg-pink-50"}`}
              >
                <Mic className="w-4 h-4" />
              </button>
            )}
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center text-[#5A5A6B] hover:text-[#14141A] rounded-full transition-transform duration-180 active:scale-[0.97] active:brightness-110 cursor-pointer"
                title="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Action Widgets */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton variant="header" />
            {/* Dark / Light Mode Toggle */}
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === "light" ? "Switch to Dark Mode" : "Switch to Light Mode"}
                title={theme === "light" ? "Switch to Dark Mode" : "Switch to Light Mode"}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center gap-1.5 px-2.5 bg-white/15 hover:bg-white/25 text-white rounded-full transition-transform duration-180 active:scale-[0.97] active:brightness-110 cursor-pointer text-xs font-bold shrink-0"
              >
                {theme === "light" ? (
                  <>
                    <Moon className="w-5 h-5 text-white shrink-0" />
                    <span className="hidden xl:inline">Dark</span>
                  </>
                ) : (
                  <>
                    <Sun className="w-4 h-4 text-amber-200 shrink-0" />
                    <span className="hidden xl:inline text-white">Light</span>
                  </>
                )}
              </button>
            )}

            {/* Notifications Dropdown */}
            <div className="relative" ref={notificationsRef}>
              <button
                type="button"
                aria-label={unreadNotifications.length > 0 ? `Notifications, ${unreadNotifications.length} unread` : "Notifications"}
                aria-expanded={showNotifications}
                aria-haspopup="true"
                onClick={() => {
                  setShowNotifications(!showNotifications);
                  setShowUserMenu(false);
                }}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-white/15 hover:bg-white/25 text-white rounded-full transition-transform duration-180 active:scale-[0.97] active:brightness-110 cursor-pointer relative"
              >
                <Bell className="w-5 h-5 text-white" />
                {unreadNotifications.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 bg-white text-[#D70F64] text-[10px] font-semibold min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center tabular-nums shadow-xs">
                    {unreadNotifications.length}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-2 bg-[#FDFBF7] dark:bg-[#14141A] border border-[#E8E2D6] dark:border-[#272733] text-[#1F1B16] dark:text-[#F5F5F8] rounded-2xl shadow-xl w-80 max-sm:fixed max-sm:top-16 max-sm:left-4 max-sm:right-4 max-sm:w-auto overflow-hidden z-50 animate-fade-in">
                  <div className="p-3.5 border-b border-[#E8E2D6] dark:border-[#272733] flex items-center justify-between bg-[#F7F4EE] dark:bg-[#0B0B0F]">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-xs text-[#5E554A] dark:text-[#A1A1B2]">Notifications</span>
                      {unreadNotifications.length > 0 && (
                        <span className="bg-[#D70F64] text-white text-[9px] font-semibold px-2 py-0.5 rounded-full">
                          {unreadNotifications.length} unread
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {unreadNotifications.length > 0 && onMarkAllNotificationsAsRead && (
                        <button
                          onClick={() => onMarkAllNotificationsAsRead()}
                          className="text-[10px] text-[#5E554A] hover:text-[#1F1B16] dark:text-[#A1A1B2] dark:hover:text-[#F5F5F8] font-semibold cursor-pointer"
                          title="Mark all as read"
                        >
                          Mark all read
                        </button>
                      )}
                      {notifications.length > 0 && (
                        <button
                          onClick={() => {
                            onClearNotifications();
                            setShowNotifications(false);
                          }}
                          className="text-[10px] text-[#D70F64] dark:text-[#FF4D94] font-bold hover:underline cursor-pointer"
                        >
                          Clear All
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-[#E8E2D6]/70 dark:divide-[#272733] bg-[#FDFBF7] dark:bg-[#14141A]">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#5E554A] dark:text-[#A1A1B2]">
                        No updates yet. Order progress notifications will appear here.
                      </div>
                    ) : (
                      notifications.map((notif) => (
                        <div
                          key={notif.id}
                          onClick={() => {
                            if (!notif.read && onMarkNotificationAsRead) {
                              onMarkNotificationAsRead(notif.id);
                            }
                            setShowNotifications(false);
                            setSelectedNotification(notif);
                          }}
                          className={`p-3.5 transition-[background-color,border-color] text-xs cursor-pointer group flex items-start gap-2.5 ${
                            !notif.read
                              ? "bg-pink-50/70 dark:bg-pink-950/20 hover:bg-pink-100/70 dark:hover:bg-pink-950/40 border-l-4 border-l-[#D70F64]"
                              : "hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                          }`}
                        >
                          <div className="mt-0.5 shrink-0">
                            {!notif.read ? (
                              <span className="w-2.5 h-2.5 rounded-full bg-[#D70F64] block animate-pulse" />
                            ) : (
                              <span className="w-2.5 h-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700 block" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <span className={`font-bold truncate ${!notif.read ? "text-zinc-900 dark:text-white" : "text-zinc-700 dark:text-zinc-300"}`}>
                                {notif.title}
                              </span>
                              {!notif.read && (
                                <span className="text-[9px] font-semibold text-[#D70F64] bg-pink-100 dark:bg-pink-900/40 px-1.5 py-0.2 rounded shrink-0">
                                  New
                                </span>
                              )}
                            </div>
                            <p className="text-zinc-500 dark:text-zinc-400 mt-1 font-medium line-clamp-2 leading-relaxed">
                              {notif.message}
                            </p>
                            <span className="text-[9.5px] text-zinc-400 dark:text-zinc-500 mt-1.5 block font-semibold group-hover:text-[#D70F64] transition-colors">
                              Click to read full message →
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Cart Button (Fly-to-Cart desktop target + spring bounce on land) */}
            <motion.button
              type="button"
              data-cart-target="desktop"
              key={`desktop-cart-btn-${cartBounceTick}`}
              initial={cartBounceTick > 0 ? { scale: 1.18 } : false}
              animate={{ scale: 1 }}
              transition={springSnappy}
              onClick={activeModule === "grocery" ? onOpenGroceryCart : onOpenCart}
              aria-label={
                (activeModule === "grocery" ? groceryCartCount : cartCount) > 0
                  ? `Open cart, ${activeModule === "grocery" ? groceryCartCount : cartCount} items`
                  : "Open cart, empty"
              }
              className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-white/15 hover:bg-white/25 text-white rounded-full transition-transform duration-180 active:scale-[0.97] active:brightness-110 cursor-pointer relative shrink-0"
            >
              {isLocked ? (
                <Lock className="w-5 h-5 text-white" aria-label="Account locked" />
              ) : (
                <ShoppingCart className="w-5 h-5 text-white" />
              )}
              {(activeModule === "grocery" ? groceryCartCount : cartCount) > 0 && (
                <span
                  key={activeModule === "grocery" ? groceryCartCount : cartCount}
                  className="absolute -top-0.5 -right-0.5 bg-white text-[#D70F64] text-[10px] font-semibold min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center tabular-nums shadow-xs animate-cart-pop"
                >
                  {activeModule === "grocery" ? groceryCartCount : cartCount}
                </span>
              )}
              {showPlusOne && (
                <span className="absolute -top-1 -right-1 bg-[#FFD23F] text-[#1f1b16] text-[10px] font-bold min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center tabular-nums shadow-xs animate-float-up pointer-events-none">
                  +1
                </span>
              )}
            </motion.button>

            {/* Desktop User Account Dropdown */}
            <div className="relative hidden lg:block" ref={userMenuRef}>
              {user ? (
                <button
                  type="button"
                  aria-label="Account menu"
                  aria-expanded={showUserMenu}
                  aria-haspopup="true"
                  onClick={() => {
                    setShowUserMenu(!showUserMenu);
                    setShowNotifications(false);
                  }}
                  className="flex items-center justify-center w-11 h-11 rounded-full bg-white text-[#D70F64] font-semibold text-sm shadow-xs hover:bg-pink-50 cursor-pointer transition-transform duration-180 active:scale-[0.97] active:brightness-110"
                >
                  {(user.name || "D").charAt(0).toUpperCase()}
                </button>
              ) : null}

              {false && !user && showUserMenu && (
                <div className="absolute right-0 mt-2 bg-white dark:bg-[#14141A] border border-[#E6E6EE] dark:border-[#272733] text-[#14141A] dark:text-[#F5F5F8] rounded-2xl shadow-xl w-56 max-sm:fixed max-sm:top-16 max-sm:left-4 max-sm:right-4 max-sm:w-auto overflow-hidden z-50 animate-fade-in">
                  <div className="p-3.5 border-b border-[#E6E6EE] dark:border-[#272733] bg-[#F9F9FB] dark:bg-[#0B0B0F] flex flex-col items-start">
                    <span className="font-medium text-[10px] text-[#14141A] dark:text-white">Guest Options</span>
                    <span className="text-[11px] text-[#5A5A6B] dark:text-[#A1A1B2] font-medium mt-1">Sign in to order fresh food &amp; groceries in Dadu</span>
                  </div>

                  <div className="p-1 bg-white dark:bg-zinc-900">
                    <button
                      onClick={() => {
                        setShowUserMenu(false);
                        onOpenAuth();
                      }}
                      className="w-full text-left font-bold text-xs text-[#D70F64] px-3.5 py-2 hover:bg-pink-50 dark:hover:bg-zinc-800/60 rounded-xl transition-[color,background-color] flex items-center gap-2 cursor-pointer"
                    >
                      <User className="w-4 h-4 shrink-0 text-[#D70F64]" />
                      Sign In / Register
                    </button>

                    <button
                      onClick={() => {
                        setShowUserMenu(false);
                        if (onToggleTheme) onToggleTheme();
                      }}
                      className="w-full text-left font-bold text-xs text-zinc-700 dark:text-zinc-300 px-3.5 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800 rounded-xl transition-[color,background-color] flex items-center justify-between cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        {theme === "light" ? (
                          <Moon className="w-4 h-4 text-zinc-700 dark:text-zinc-300 shrink-0" />
                        ) : (
                          <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                        )}
                        <span>{theme === "light" ? "Dark Mode" : "Light Mode"}</span>
                      </span>
                      <span className="text-[10px] text-zinc-400 dark:text-zinc-500 font-medium capitalize">
                        {theme}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {user && showUserMenu && (
                <div className="absolute right-0 mt-2 bg-[#FDFBF7] dark:bg-[#14141A] border border-[#E8E2D6] dark:border-[#272733] text-[#1F1B16] dark:text-[#F5F5F8] rounded-2xl shadow-xl w-72 sm:w-80 max-sm:fixed max-sm:top-16 max-sm:left-4 max-sm:right-4 max-sm:w-auto overflow-hidden z-50 animate-fade-in">
                  <div className="p-3 border-b border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#0B0B0F] flex flex-col items-start">
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-1 font-bold text-sm text-[#1F1B16] dark:text-[#F5F5F8]">
                        {user.name}
                        {user.role === "admin" && (
                          <BadgeCheck className="w-4 h-4 text-[#D70F64] shrink-0" />
                        )}
                      </div>
                      <div className="bg-[#D70F64]/10 border border-[#D70F64]/20 text-[#D70F64] px-1.5 py-0.5 text-[9px] font-medium rounded-md">
                        {user.ordersCount || 0} Orders
                      </div>
                    </div>
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium mt-0.5">
                      {user.phone ? `Phone: ${user.phone}` : user.email || "Verified Customer"}
                    </span>

                    <div className="mt-2 w-full bg-[#E21B70] rounded-xl p-2 text-white flex items-center justify-between text-[10px] font-sans">
                      <span className="font-medium flex items-center gap-1"><Coins className="w-3 h-3 shrink-0" /> Coin Benefit Wallet:</span>
                      <span className="font-semibold bg-white text-[#D70F64] px-1.5 py-0.5 rounded-md text-[9px]">
                        Rs. {user.loyaltyCoins ?? 0}
                      </span>
                    </div>
                  </div>

                  {/* Active Placed Orders */}
                  {orders && orders.length > 0 && (
                    <div className="p-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/50">
                      <span className="text-[8.5px] font-medium text-[#D70F64] px-1.5 block mb-1">
                        Live Delivery Tracker
                      </span>
                      <div className="flex overflow-x-auto gap-1.5 pb-1 scrollbar-none">
                        {orders.map((o) => (
                          <button
                            key={o.id}
                            onClick={() => {
                              setShowUserMenu(false);
                              if (onTrackOrder) onTrackOrder(o);
                            }}
                            className="shrink-0 min-w-[140px] p-1.5 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-[background-color,border-color] text-[10.5px] font-bold flex items-center justify-between gap-1.5 border border-zinc-200 dark:border-zinc-800 cursor-pointer text-zinc-700 dark:text-zinc-300"
                          >
                            <span className="truncate max-w-[85px] text-zinc-800 dark:text-zinc-200 font-mono">
                              {formatOrderId(o.id)}
                            </span>
                            <span className="text-[8px] font-semibold text-[#D70F64] bg-[#D70F64]/10 px-1.5 py-0.5 rounded leading-none shrink-0 border border-[#D70F64]/20">
                              {o.status === "payment_verification_pending"
                                ? "Verify Pay"
                                : o.status === "out_for_delivery"
                                ? "Transit"
                                : o.status === "preparing"
                                ? "Kitchen"
                                : o.status === "accepted" || o.status === "confirmed"
                                ? "Confirmed"
                                : "Placed"}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Recent Orders */}
                  {(() => {
                    const recentUserOrders = allOrders
                      .filter((o) => o.userId === user.uid)
                      .slice(0, 4);
                    if (recentUserOrders.length === 0) return null;
                    return (
                      <div className="p-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/30 dark:bg-zinc-950/30">
                        <span className="text-[8.5px] font-medium text-zinc-500 dark:text-zinc-400 px-1.5 block mb-1.5">
                          Recent Orders
                        </span>
                        <div className="flex overflow-x-auto gap-2 pb-1 scrollbar-none">
                          {recentUserOrders.map((o) => (
                            <div
                              key={o.id}
                              className="shrink-0 w-44 p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-[#D70F64]/30 transition-[color,background-color,border-color,transform,opacity] text-[10.5px] font-bold space-y-1 shadow-2xs"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-zinc-700 dark:text-zinc-300 font-semibold text-[10px]">
                                  {formatOrderId(o.id)}
                                </span>
                                <span className={`text-[8px] font-semibold px-1.5 py-0.5 rounded leading-none shrink-0 border ${
                                  o.status === "delivered" || o.status === "completed"
                                    ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                                    : o.status === "cancelled"
                                    ? "text-red-600 bg-red-50 border-red-200"
                                    : "text-amber-700 bg-amber-50 border-amber-200"
                                }`}>
                                  {o.status === "delivered" || o.status === "completed"
                                    ? "Done"
                                    : o.status === "cancelled"
                                    ? "Cancelled"
                                    : o.status === "payment_verification_pending"
                                    ? "Verify Pay"
                                    : "Active"}
                                </span>
                              </div>
                              <div className="text-[9px] text-zinc-500 dark:text-zinc-400 truncate leading-snug font-medium">
                                {o.items.map((i) => `${i.quantity}x ${i.name}`).join(", ")}
                              </div>
                              <div className="flex items-center justify-between pt-1 border-t border-zinc-100 dark:border-zinc-800">
                                <span className="text-[#D70F64] font-semibold text-[9.5px]">
                                  Rs. {o.grandTotal}
                                </span>
                                {onReorder && (
                                  <button
                                    onClick={() => {
                                      setShowUserMenu(false);
                                      onReorder(o);
                                    }}
                                    className="text-[8.5px] text-white bg-[#D70F64] hover:bg-[#B80C54] px-2 py-0.5 rounded-md flex items-center gap-0.5 font-medium cursor-pointer transition-transform duration-180 active:scale-[0.97] active:brightness-110 relative overflow-hidden after:content-[''] after:absolute after:inset-0 after:rounded-[inherit] after:bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.45)_0%,rgba(255,255,255,0)_65%)] after:opacity-0 after:scale-50 after:transition-[opacity,transform] after:duration-180 after:pointer-events-none active:after:opacity-100 active:after:scale-125 active:after:duration-100"
                                  >
                                    <RotateCcw className="w-2.5 h-2.5 stroke-[3]" />
                                    Reorder
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Quick Actions */}
                  <div className="p-2 bg-white dark:bg-zinc-900 flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() => {
                        setShowUserMenu(false);
                        if (onToggleFavorites) onToggleFavorites();
                      }}
                      className={`flex-1 min-w-[100px] font-bold text-xs px-2.5 py-2 rounded-xl transition-transform duration-180 active:scale-[0.97] active:brightness-110 flex items-center justify-center gap-1.5 cursor-pointer border ${showFavoritesOnly ? 'text-[#D70F64] bg-[#D70F64]/10 border-[#D70F64]/20' : 'text-zinc-700 dark:text-zinc-300 bg-zinc-50 dark:bg-zinc-800/80 border-zinc-100 dark:border-zinc-700 hover:bg-zinc-100'}`}
                    >
                      <Heart className={`w-3.5 h-3.5 shrink-0 ${showFavoritesOnly ? 'fill-[#D70F64] text-[#D70F64]' : 'text-[#D70F64]'}`} />
                      <span>Favorites</span>
                    </button>

                    <button
                      onClick={() => {
                        setShowUserMenu(false);
                        if (onOpenHistory) onOpenHistory();
                      }}
                      className="flex-1 min-w-[100px] font-bold text-xs text-zinc-700 dark:text-zinc-300 bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-100 dark:border-zinc-700 px-2.5 py-2 hover:bg-zinc-100 rounded-xl transition-transform duration-180 active:scale-[0.97] active:brightness-110 flex items-center justify-center gap-1.5 cursor-pointer"
                      id="history-menu-btn"
                    >
                      <History className="w-3.5 h-3.5 text-[#D70F64] shrink-0" />
                      <span>History</span>
                    </button>

                    <button
                      onClick={() => {
                        setShowUserMenu(false);
                        if (onOpenSettings) onOpenSettings();
                      }}
                      className="flex-1 min-w-[100px] font-bold text-xs text-zinc-800 dark:text-zinc-100 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 px-2.5 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-700 rounded-xl transition-transform duration-180 active:scale-[0.97] active:brightness-110 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5 text-[#D70F64] shrink-0" />
                      <span>My Settings</span>
                    </button>

                    <button
                      onClick={() => {
                        if (onToggleTheme) onToggleTheme();
                      }}
                      className="flex-1 min-w-[100px] font-bold text-xs text-zinc-800 dark:text-zinc-100 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 px-2.5 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-700 rounded-xl transition-transform duration-180 active:scale-[0.97] active:brightness-110 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {theme === "light" ? (
                        <Moon className="w-3.5 h-3.5 text-zinc-700 shrink-0" />
                      ) : (
                        <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      )}
                      <span>{theme === "light" ? "Dark" : "Light"}</span>
                    </button>

                    {(user.role === "admin" || user.role === "staff") && (
                      <button
                        onClick={() => {
                          setShowUserMenu(false);
                          onOpenAdmin();
                        }}
                        className="w-full font-bold text-xs text-[#D70F64] bg-[#D70F64]/10 border border-[#D70F64]/30 px-2.5 py-2 hover:bg-[#D70F64]/20 rounded-xl transition-transform duration-180 active:scale-[0.97] active:brightness-110 flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ShieldAlert className="w-3.5 h-3.5 text-[#D70F64] shrink-0" />
                        <span>Admin Console</span>
                      </button>
                    )}

                    <button
                      onClick={() => {
                        setShowUserMenu(false);
                        onLogout();
                      }}
                      className="w-full text-xs font-bold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 px-2.5 py-2 hover:bg-red-100 dark:hover:bg-red-950/60 rounded-xl transition-transform duration-180 active:scale-[0.97] active:brightness-110 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5 shrink-0" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Foodpanda Pink Sticky Pill Search Bar */}
      <div className="sticky top-0 z-30 bg-[#E21B70] block sm:hidden px-3.5 pb-1.5 pt-0.5 shadow-sm">
        <div className="relative flex items-center transition-[color,background-color,border-color,transform,opacity] duration-180">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#D70F64] pointer-events-none" />
          <input
            id="mobile-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label={
              isPharmacy
                ? "Search medicines"
                : activeModule === "grocery"
                  ? "Search groceries"
                  : "Search shops, dishes and groceries"
            }
            placeholder={
              isPharmacy
                ? "Search medicines"
                : activeModule === "grocery"
                  ? "Search groceries"
                  : "Search shops, dishes & groceries"
            }
            className="w-full min-h-[44px] pl-10 pr-10 py-2.5 bg-white text-[#14141A] placeholder-[#6E6E80] rounded-full text-base sm:text-sm outline-none shadow-xs focus:ring-2 focus:ring-white/60 focus:shadow-[0_8px_24px_rgba(0,0,0,0.18)] transition-[color,background-color,border-color,transform,opacity] duration-180 font-medium"
          />
          {voiceSupported && (
            <button
              type="button"
              onClick={startVoiceSearch}
              aria-label={isListening ? "Listening for voice search" : "Voice search"}
              aria-pressed={isListening}
              title="Voice search"
              className={`absolute ${searchQuery ? "right-11" : "right-1.5"} top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center rounded-full transition-transform duration-180 active:scale-[0.97] active:brightness-110 cursor-pointer ${isListening ? "bg-[#D70F64] text-white animate-pulse" : "text-[#D70F64] hover:bg-pink-50"}`}
            >
              <Mic className="w-4 h-4" />
            </button>
          )}
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center text-[#5A5A6B] hover:text-[#14141A] rounded-full transition-transform duration-180 active:scale-[0.97] active:brightness-110 cursor-pointer"
              title="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        {/* Food / Groceries segmented switch */}
        {!(HIDE_GROCERY_FROM_USERS && !isPharmacy) && (
          <div className="mt-2.5">{renderModuleSwitch("module-pill-mobile")}</div>
        )}
      </div>

      {/* Desktop Food / Groceries segmented switch */}
      {!(HIDE_GROCERY_FROM_USERS && !isPharmacy) && (
        <div className="hidden sm:block bg-[#E21B70] px-4 pb-3">
          <div className="max-w-7xl mx-auto">
            <div className="mx-auto max-w-lg">{renderModuleSwitch("module-pill-desktop")}</div>
          </div>
        </div>
      )}

      {/* Notification Detail View Modal */}
      {selectedNotification && (
        <div
          ref={notificationDialogRef}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="notification-heading"
          tabIndex={-1}
        >
          <div className="bg-[#FDFBF7] dark:bg-[#14141A] border border-[#E8E2D6] dark:border-[#272733] rounded-3xl max-w-md w-full p-6 shadow-2xl relative overflow-hidden animate-scale-up">
            <div className="flex items-center justify-between pb-4 border-b border-[#E8E2D6] dark:border-[#272733]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#FFF0F5] dark:bg-[#2A101B] flex items-center justify-center text-[#D70F64] dark:text-[#FF4D94] shrink-0">
                  <Bell className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-medium text-[#5E554A] dark:text-[#A1A1B2] block">Message Detail</span>
                  <span className="text-[11px] font-medium text-[#5E554A] dark:text-[#A1A1B2]">
                    {selectedNotification.createdAt?.seconds
                      ? new Date(selectedNotification.createdAt.seconds * 1000).toLocaleString([], {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })
                      : "Recently received"}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setSelectedNotification(null)}
                aria-label="Close message"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center p-2 text-[#5E554A] hover:text-[#1F1B16] dark:text-[#A1A1B2] dark:hover:text-[#F5F5F8] rounded-full bg-[#F7F4EE] dark:bg-[#1D1D26] transition-[color,background-color] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="py-4">
              <h3 id="notification-heading" className="text-base font-semibold text-[#1F1B16] dark:text-[#F5F5F8] leading-snug">
                {selectedNotification.title}
              </h3>
              <div className="text-xs sm:text-sm text-[#1F1B16] dark:text-[#F5F5F8] mt-3 font-normal leading-relaxed whitespace-pre-line bg-[#F7F4EE] dark:bg-[#1D1D26] p-4 rounded-2xl border border-[#E8E2D6] dark:border-[#272733] max-h-60 overflow-y-auto">
                {selectedNotification.message}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
                Marked as Read
              </span>
              <button
                onClick={() => setSelectedNotification(null)}
                className="px-5 py-2.5 bg-[#D70F64] text-white text-xs font-bold rounded-xl hover:bg-[#B80C54] transition-transform duration-180 active:scale-[0.97] active:brightness-110 cursor-pointer shadow-md relative overflow-hidden after:content-[''] after:absolute after:inset-0 after:rounded-[inherit] after:bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.45)_0%,rgba(255,255,255,0)_65%)] after:opacity-0 after:scale-50 after:transition-[opacity,transform] after:duration-180 after:pointer-events-none active:after:opacity-100 active:after:scale-125 active:after:duration-100"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
