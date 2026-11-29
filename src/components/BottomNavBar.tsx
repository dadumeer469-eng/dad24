import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import { springBouncy, springSnappy } from "../utils/motion";
import { Home, Store, ShoppingBag, Package, User, ChevronRight } from "lucide-react";
import { RollingPrice } from "./CartMotionEffects";

/**
 * BottomNavBar — Carroto floating-pill restyle (screenshots 1 + 2).
 *
 * LOOK (changed): clean white rounded-full pill bar floating above the
 * bottom edge, soft neutral shadow, no pink splash marks, no raised
 * centre circle. Five items:
 *   1. Home    — active = pink pill containing house icon + "Home" label
 *   2. Shop     — grocery module (storefront icon)
 *   3. Cart     — opens the current module's cart, red count badge
 *   4. Orders   — box icon, opens the account drawer (order history
 *                 lives there — see note on handleTabClick("orders"))
 *   5. Profile  — account / sign-in
 * Inactive items are grey icons only (like Carroto); the active pill
 * slides between Home and Shop with the shared `nav-active-pill`
 * layoutId. Every tab is a 44px+ touch target; 390px responsive.
 *
 * INTERFACE (unchanged — every prop and callback is preserved exactly
 * as the original, so App.tsx needs NO edit for this file):
 *   activeModule, setActiveModule, cartCount, groceryCartCount,
 *   cartTotal, groceryCartTotal, hideFloatingCart, onOpenCart,
 *   onOpenGroceryCart, user, onOpenAuth, onOpenAccount,
 *   onResetFoodHome, onResetGroceryHome.
 *
 * BEHAVIOUR (unchanged):
 * - The floating "View Your Cart" bar above the nav is kept exactly as
 *   it was (same markup, same `dadu-cart-landed` pulse).
 * - Home / Shop switch modules and scroll to top, via onResetFoodHome /
 *   onResetGroceryHome when provided, else setActiveModule.
 * - Cart opens onOpenCart / onOpenGroceryCart for the active module.
 * - Profile opens onOpenAccount when signed in, else onOpenAuth.
 *
 * REMOVED vs the previous mockup dock: the raised pink Search circle in
 * the centre. The Carroto spec has 5 flat items and no search tab;
 * search still exists in the home header search box (and the restaurant
 * page search box) — only the nav shortcut is gone.
 */

interface BottomNavBarProps {
  activeModule: "food" | "grocery";
  setActiveModule: (mode: "food" | "grocery") => void;
  cartCount: number;
  groceryCartCount: number;
  cartTotal?: number;
  groceryCartTotal?: number;
  hideFloatingCart?: boolean;
  onOpenCart: () => void;
  onOpenGroceryCart: () => void;
  user: any;
  onOpenAuth: () => void;
  onOpenAccount: () => void;
  onResetFoodHome?: () => void;
  onResetGroceryHome?: () => void;
}

export default function BottomNavBar({
  activeModule,
  setActiveModule,
  cartCount,
  groceryCartCount,
  cartTotal = 0,
  groceryCartTotal = 0,
  hideFloatingCart = false,
  onOpenCart,
  onOpenGroceryCart,
  user,
  onOpenAuth,
  onOpenAccount,
  onResetFoodHome,
  onResetGroceryHome,
}: BottomNavBarProps) {
  const currentCartCount = activeModule === "grocery" ? groceryCartCount : cartCount;
  const currentCartTotal = activeModule === "grocery" ? groceryCartTotal : cartTotal;
  const [cartPulse, setCartPulse] = useState(0);

  useEffect(() => {
    const onLanded = () => setCartPulse((p) => p + 1);
    window.addEventListener("dadu-cart-landed", onLanded);
    return () => window.removeEventListener("dadu-cart-landed", onLanded);
  }, []);

  const handleTabClick = (tab: "food" | "grocery" | "cart" | "orders" | "account") => {
    if (tab === "food") {
      if (onResetFoodHome) {
        onResetFoodHome();
      } else {
        setActiveModule("food");
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (tab === "grocery") {
      if (onResetGroceryHome) {
        onResetGroceryHome();
      } else {
        setActiveModule("grocery");
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (tab === "cart") {
      // Opens the cart drawer for the active module — also reachable when
      // the cart is empty (the floating bar only appears when count > 0).
      if (activeModule === "grocery") {
        onOpenGroceryCart();
      } else {
        onOpenCart();
      }
    } else if (tab === "orders") {
      // No dedicated onOpenOrders prop exists (interface preserved
      // exactly), so Orders opens the account drawer — its "Order
      // History" entry opens OrderHistoryDrawer (App.tsx passes
      // onOpenHistory={() => setIsHistoryDrawerOpen(true)} to
      // MobileAccountDrawer). Signed-out users go to sign-in first.
      // Future option: add optional onOpenOrders?: () => void and wire it
      // to setIsHistoryDrawerOpen(true) in App.tsx.
      if (user) {
        onOpenAccount();
      } else {
        onOpenAuth();
      }
    } else if (tab === "account") {
      if (user) {
        onOpenAccount();
      } else {
        onOpenAuth();
      }
    }
  };

  // Shared pink gradient for the sliding active pill (Dadu pink —
  // Carroto's red is close enough that the brand pink is used instead).
  const activePillClass =
    "bg-gradient-to-b from-[#F01E6E] via-[#E21B70] to-[#C40E5C] shadow-[0_6px_16px_rgba(215,15,100,0.45)]";
  const inactiveIconClass = "text-[#3A3A48] dark:text-[#C9C9D6]";

  return (
    <>
      {/* Foodpanda Sticky Floating View-Cart Bar above Mobile Bottom Nav
          — kept EXACTLY as before (markup + behaviour unchanged). */}
      {!hideFloatingCart && currentCartCount > 0 && (
        <motion.div
          data-cart-target="mobile"
          key={`floating-cart-wrap-${cartPulse}`}
          initial={cartPulse > 0 ? { scale: 1.045, y: -2 } : { opacity: 0, y: 18 }}
          animate={{ scale: 1, y: 0, opacity: 1 }}
          transition={cartPulse > 0 ? springBouncy : springSnappy}
          className="fixed bottom-[84px] left-3 right-3 z-40 lg:hidden will-change-transform"
        >
          {activeModule === "grocery" ? (
            <div className="w-full min-h-[48px] btn-pink text-white px-3 py-2 rounded-2xl shadow-lg flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onOpenGroceryCart}
                className="flex items-center gap-2 min-w-0 cursor-pointer transition-[color,background-color,border-color,transform,opacity] duration-180 active:scale-[0.97] active:brightness-110"
              >
                <span
                  key={currentCartCount}
                  className="animate-cart-pop bg-white/20 px-2 py-0.5 rounded-lg text-xs font-black tabular-nums flex items-center gap-1 shrink-0"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  {currentCartCount}
                </span>
                <span className="text-xs font-medium tracking-tight whitespace-nowrap">View Cart</span>
                {currentCartTotal > 0 && (
                  <span className="font-mono text-xs font-black tabular-nums whitespace-nowrap">
                    • <RollingPrice value={currentCartTotal} prefix="Rs. " />
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={onOpenGroceryCart}
                className="bg-white text-[#D70F64] text-xs font-extrabold px-3.5 py-2 rounded-full shadow-sm flex items-center gap-1 shrink-0 cursor-pointer transition-[color,background-color,border-color,transform,opacity] duration-180 active:scale-[0.97] active:brightness-110"
              >
                Checkout <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenCart}
              className="w-full min-h-[48px] btn-pink text-white px-4 py-2.5 rounded-2xl shadow-lg flex items-center justify-between gap-2 cursor-pointer transition-[color,background-color,border-color,transform,opacity] duration-180 active:scale-[0.97] active:brightness-110 relative overflow-hidden after:content-[''] after:absolute after:inset-0 after:rounded-[inherit] after:bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.45)_0%,rgba(255,255,255,0)_65%)] after:opacity-0 after:scale-50 after:transition-[opacity,transform] after:duration-300 after:pointer-events-none active:after:opacity-100 active:after:scale-125 active:after:duration-100"
            >
              <div className="flex items-center gap-2.5">
                <span
                  key={currentCartCount}
                  className="animate-cart-pop bg-white/20 px-2 py-0.5 rounded-lg text-xs font-black tabular-nums flex items-center gap-1"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  {currentCartCount}
                </span>
                <span className="text-xs font-medium tracking-tight">View Your Cart</span>
              </div>
              <div className="flex items-center gap-1 font-mono text-xs font-black tabular-nums">
                {currentCartTotal > 0 && <RollingPrice value={currentCartTotal} prefix="Rs. " />}
                <ChevronRight className="w-4 h-4" />
              </div>
            </button>
          )}
        </motion.div>
      )}

      {/* Carroto floating-pill Bottom Navigation: white rounded-full dock,
          soft neutral shadow, 5 flat items. Active module (Home / Shop)
          gets the sliding pink pill with icon + label; the rest are grey
          icons, Cart carrying the red count badge. */}
      <motion.nav
        aria-label="Mobile Primary Navigation"
        initial={{ y: 80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 24 }}
        className="fixed bottom-3 left-3 right-3 z-40 lg:hidden pb-safe"
      >
        <div className="relative mx-auto max-w-2xl">
          <div className="relative flex items-center justify-between rounded-full bg-white px-2 py-2 shadow-[0_10px_30px_rgba(0,0,0,0.14),0_4px_14px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.06] dark:bg-[#1B1B23] dark:ring-[#2A1A22]">
            {/* Home Tab (food module) — active = pink pill, icon + label */}
            <motion.button
              type="button"
              onClick={() => handleTabClick("food")}
              aria-label="Food delivery home"
              aria-current={activeModule === "food" ? "page" : undefined}
              whileTap={{ scale: 0.9 }}
              transition={springSnappy}
              className="relative flex min-h-[48px] flex-1 cursor-pointer select-none items-center justify-center"
            >
              {activeModule === "food" && (
                <motion.span
                  layoutId="nav-active-pill"
                  aria-hidden="true"
                  transition={springSnappy}
                  className={`absolute inset-x-1 inset-y-0 rounded-full ${activePillClass}`}
                />
              )}
              <span className="relative z-10 flex items-center gap-1.5">
                <Home
                  fill={activeModule === "food" ? "currentColor" : "none"}
                  className={`h-6 w-6 stroke-2 ${
                    activeModule === "food" ? "text-white" : inactiveIconClass
                  }`}
                />
                {activeModule === "food" && (
                  <span className="text-sm font-extrabold leading-none text-white">Home</span>
                )}
              </span>
            </motion.button>

            {/* Shop Tab (grocery module) — active = pink pill, icon + label */}
            <motion.button
              type="button"
              onClick={() => handleTabClick("grocery")}
              aria-label="Grocery home"
              aria-current={activeModule === "grocery" ? "page" : undefined}
              whileTap={{ scale: 0.9 }}
              transition={springSnappy}
              className="relative flex min-h-[48px] flex-1 cursor-pointer select-none items-center justify-center"
            >
              {activeModule === "grocery" && (
                <motion.span
                  layoutId="nav-active-pill"
                  aria-hidden="true"
                  transition={springSnappy}
                  className={`absolute inset-x-1 inset-y-0 rounded-full ${activePillClass}`}
                />
              )}
              <span className="relative z-10 flex items-center gap-1.5">
                <Store
                  fill={activeModule === "grocery" ? "currentColor" : "none"}
                  className={`h-6 w-6 stroke-2 ${
                    activeModule === "grocery" ? "text-white" : inactiveIconClass
                  }`}
                />
                {activeModule === "grocery" && (
                  <span className="text-sm font-extrabold leading-none text-white">Shop</span>
                )}
              </span>
            </motion.button>

            {/* Cart Tab — opens the active module's cart; red count badge */}
            <motion.button
              type="button"
              onClick={() => handleTabClick("cart")}
              aria-label={
                currentCartCount > 0
                  ? `Open cart, ${currentCartCount} items`
                  : "Open cart"
              }
              whileTap={{ scale: 0.9 }}
              transition={springSnappy}
              className="relative flex min-h-[48px] flex-1 cursor-pointer select-none items-center justify-center"
            >
              <span className="relative">
                <ShoppingBag className={`h-6 w-6 stroke-2 ${inactiveIconClass}`} />
                {currentCartCount > 0 && (
                  <span className="absolute -right-2.5 -top-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#E21B70] px-1 text-[10px] font-black leading-none text-white ring-2 ring-white dark:ring-[#1B1B23]">
                    {currentCartCount > 99 ? "99+" : currentCartCount}
                  </span>
                )}
              </span>
            </motion.button>

            {/* Orders Tab — box icon; opens the account drawer (order
                history lives there), or sign-in when signed out */}
            <motion.button
              type="button"
              onClick={() => handleTabClick("orders")}
              aria-label="My orders"
              whileTap={{ scale: 0.9 }}
              transition={springSnappy}
              className="relative flex min-h-[48px] flex-1 cursor-pointer select-none items-center justify-center"
            >
              <Package className={`h-6 w-6 stroke-2 ${inactiveIconClass}`} />
            </motion.button>

            {/* Profile Tab */}
            <motion.button
              type="button"
              onClick={() => handleTabClick("account")}
              aria-label={user ? "Open my account" : "Sign in"}
              whileTap={{ scale: 0.9 }}
              transition={springSnappy}
              className="relative flex min-h-[48px] flex-1 cursor-pointer select-none items-center justify-center"
            >
              <User className={`h-6 w-6 stroke-2 ${inactiveIconClass}`} />
            </motion.button>
          </div>
        </div>
      </motion.nav>
    </>
  );
}
