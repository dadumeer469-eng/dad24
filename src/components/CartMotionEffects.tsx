import React, { useEffect, useRef, useState } from "react";
import { animate, AnimatePresence, motion, useScroll, useTransform } from "motion/react";
import { usePrefersReducedMotion } from "../utils/motion";

/* ============================================================================
   1. ROLLING PRICE COUNTER (Smooth spring odometer for Rs. totals)
   ============================================================================ */
export function RollingPrice({
  value,
  prefix = "Rs. ",
  className = "",
}: {
  value: number;
  prefix?: string;
  className?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const safeTarget = Number.isFinite(value) ? Math.round(value) : 0;
  const [display, setDisplay] = useState(safeTarget);
  const currentRef = useRef(safeTarget);

  useEffect(() => {
    if (reduced || currentRef.current === safeTarget) {
      currentRef.current = safeTarget;
      setDisplay(safeTarget);
      return;
    }
    const from = currentRef.current;
    const controls = animate(from, safeTarget, {
      duration: 0.38,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        const rounded = Math.round(latest);
        currentRef.current = rounded;
        setDisplay(rounded);
      },
      onComplete: () => {
        currentRef.current = safeTarget;
        setDisplay(safeTarget);
      },
    });
    return () => controls.stop();
  }, [safeTarget, reduced]);

  return (
    <span className={`tabular-nums inline-block ${className}`}>
      {prefix}
      {display.toLocaleString("en-PK")}
    </span>
  );
}

/* ============================================================================
   2. FLY-TO-CART EVENT BUS & OVERLAY LAYER (60fps GPU-only arc flight)
   ============================================================================ */
export interface FlyToCartPayload {
  imageUrl?: string;
  x?: number;
  y?: number;
}

type FlyListener = (payload: FlyToCartPayload) => void;
const flyListeners = new Set<FlyListener>();

// Passively tracks the most recent tap/click so ANY Add button in the entire
// app triggers Fly-to-Cart. Tap ke saath us card ki sab se bari tasveer ka
// centre bhi note kar lete hain — urti hui gol tasveer button se nahi, item
// ki asal tasveer se uthti hai, is liye aankh ko saaf pata chalta hai ke
// konsa item cart me gaya (home feed, deals rail, restaurant page, detail
// sheet — sab jagah bina har card ko chhede).
interface PointerSnapshot {
  x: number;
  y: number;
  ts: number;
  imgX?: number;
  imgY?: number;
}
let lastPointerPos: PointerSnapshot | null = null;
let pointerTrackerAttached = false;

function findCardImageCenter(target: EventTarget | null): { x: number; y: number } | null {
  if (!(target instanceof Element)) return null;
  let node: Element | null = target;
  // Button se upar card tak chadho; pehli satah jahan koi bari tasveer mile
  // wahi item ki tasveer hai (vendor logo jaisi chhoti tasveer chhod do).
  for (let depth = 0; node && depth < 7; depth++) {
    const imgs = node.querySelectorAll?.("img");
    if (imgs && imgs.length > 0) {
      let best: { x: number; y: number; area: number } | null = null;
      imgs.forEach((img) => {
        const rect = img.getBoundingClientRect();
        const area = rect.width * rect.height;
        if (rect.width >= 56 && rect.height >= 56 && (!best || area > best.area)) {
          best = {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
            area,
          };
        }
      });
      if (best) return best;
    }
    node = node.parentElement;
  }
  return null;
}

function ensurePointerTracker() {
  if (pointerTrackerAttached || typeof window === "undefined") return;
  pointerTrackerAttached = true;
  window.addEventListener(
    "pointerdown",
    (e: PointerEvent) => {
      const imgCenter = findCardImageCenter(e.target);
      lastPointerPos = {
        x: e.clientX,
        y: e.clientY,
        ts: Date.now(),
        imgX: imgCenter?.x,
        imgY: imgCenter?.y,
      };
    },
    { passive: true, capture: true },
  );
}

export function triggerFlyToCart(payload: FlyToCartPayload = {}) {
  if (typeof window === "undefined") return;
  ensurePointerTracker();
  const recentPointer =
    lastPointerPos && Date.now() - lastPointerPos.ts < 1800 ? lastPointerPos : null;
  const resolved: FlyToCartPayload = {
    imageUrl: payload.imageUrl,
    // Tasveer ka centre pehle, warna tap ki jagah.
    x: payload.x ?? recentPointer?.imgX ?? recentPointer?.x ?? window.innerWidth * 0.5,
    y: payload.y ?? recentPointer?.imgY ?? recentPointer?.y ?? window.innerHeight * 0.45,
  };
  flyListeners.forEach((fn) => fn(resolved));
}

interface ActiveFlight {
  id: number;
  startX: number;
  startY: number;
  midX: number;
  midY: number;
  endX: number;
  endY: number;
  imageUrl?: string;
}

function findVisibleCartTarget(): DOMRect | null {
  if (typeof document === "undefined") return null;
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>("[data-cart-target]"),
  );
  // Prefer mobile bottom cart pill when visible on small screens, otherwise desktop header cart
  const isSmallScreen = window.innerWidth < 1024;
  const ordered = candidates.sort((a, b) => {
    const aMob = a.dataset.cartTarget === "mobile" ? 0 : 1;
    const bMob = b.dataset.cartTarget === "mobile" ? 0 : 1;
    return isSmallScreen ? aMob - bMob : bMob - aMob;
  });
  for (const el of ordered) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return rect;
    }
  }
  return null;
}

export function FlyToCartLayer() {
  const reduced = usePrefersReducedMotion();
  const [flights, setFlights] = useState<ActiveFlight[]>([]);
  const nextIdRef = useRef(1);

  useEffect(() => {
    ensurePointerTracker();
    const handler: FlyListener = (payload) => {
      if (reduced) {
        window.dispatchEvent(new CustomEvent("dadu-cart-landed"));
        return;
      }
      // Wait 1 frame so if the mobile bottom cart bar just mounted on first add, it is measured accurately
      requestAnimationFrame(() => {
        const targetRect = findVisibleCartTarget();
        const startX = payload.x ?? window.innerWidth * 0.5;
        const startY = payload.y ?? window.innerHeight * 0.45;
        const endX = targetRect
          ? targetRect.left + targetRect.width * 0.5
          : window.innerWidth < 1024
            ? window.innerWidth * 0.5
            : window.innerWidth - 68;
        const endY = targetRect
          ? targetRect.top + targetRect.height * 0.5
          : window.innerWidth < 1024
            ? window.innerHeight - 105
            : 32;

        // Smooth arc control point lifted above the straight line
        const midX = (startX + endX) * 0.5;
        const midY = Math.min(startY, endY) - Math.min(110, Math.max(48, Math.abs(endX - startX) * 0.25));

        const id = nextIdRef.current++;
        setFlights((prev) => [
          ...prev.slice(-4),
          { id, startX, startY, midX, midY, endX, endY, imageUrl: payload.imageUrl },
        ]);

        window.setTimeout(() => {
          window.dispatchEvent(new CustomEvent("dadu-cart-landed"));
        }, 360);
        window.setTimeout(() => {
          setFlights((prev) => prev.filter((f) => f.id !== id));
        }, 560);
      });
    };

    flyListeners.add(handler);
    return () => {
      flyListeners.delete(handler);
    };
  }, [reduced]);

  if (flights.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[9998] pointer-events-none overflow-hidden"
    >
      <AnimatePresence>
        {flights.map((f) => (
          <motion.div
            key={f.id}
            initial={{
              x: f.startX - 20,
              y: f.startY - 20,
              scale: 0.95,
              opacity: 1,
              rotate: 0,
            }}
            animate={{
              x: [f.startX - 20, f.midX - 20, f.endX - 16],
              y: [f.startY - 20, f.midY - 20, f.endY - 16],
              scale: [0.95, 1.12, 0.36],
              opacity: [1, 1, 0.2],
              rotate: [0, -10, 14],
            }}
            exit={{ opacity: 0 }}
            transition={{
              duration: 0.46,
              times: [0, 0.42, 1],
              ease: [0.22, 1, 0.36, 1],
            }}
            className="fixed top-0 left-0 w-10 h-10 rounded-full overflow-hidden border-2 border-white bg-[#E21B70] shadow-[0_8px_22px_rgba(226,27,112,0.5)] flex items-center justify-center will-change-transform"
          >
            {f.imageUrl ? (
              <img
                src={f.imageUrl}
                alt=""
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="text-white text-xs font-black">+1</span>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/* ============================================================================
   3. HERO BANNER — Ken Burns dheemi zoom + scroll parallax.
   Wahi halki WebP (hero-banner.webp, ~75KB), koi nayi bhari tasveer nahi.
   Zoom CSS transform animation hai (GPU); screen se bahir jate hi ruk jati
   hai. Jagah aspect-ratio se pehle reserve hai, is liye load par layout
   nahi hilta aur peeche garam pink rang dikhta hai, khali safed nahi.
   ============================================================================ */
export function HeroParallaxBanner({
  src,
  alt,
  className = "",
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"],
  });

  // Scroll par halki gehrai: tasveer content se dheere sarakti hai.
  const imageY = useTransform(scrollYProgress, [0, 1], [0, 24]);

  // Ken Burns sirf tab chale jab hero screen par ho.
  useEffect(() => {
    const container = containerRef.current;
    const img = imgRef.current;
    if (!container || !img || reduced) return;
    const observer = new IntersectionObserver(
      (entries) => {
        img.style.animationPlayState = entries[0]?.isIntersecting
          ? "running"
          : "paused";
      },
      { threshold: 0.05 },
    );
    observer.observe(container);
    return () => observer.disconnect();
  }, [reduced]);

  return (
    <motion.div
      ref={containerRef}
      className={`rounded-[28px] overflow-hidden shadow-[0_10px_28px_rgba(31,27,22,0.09)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.42)] relative aspect-[1154/721] bg-[#E21B70] ${className}`}
      initial={reduced ? false : { opacity: 0, y: 14, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      <motion.div
        style={reduced ? undefined : { y: imageY }}
        className="absolute inset-0 will-change-transform"
      >
        <img
          ref={imgRef}
          src={src}
          alt={alt}
          className={`absolute inset-0 w-full h-full object-cover ${
            reduced ? "" : "hero-kenburns"
          }`}
          loading="eager"
          fetchPriority="high"
          decoding="async"
        />
      </motion.div>
    </motion.div>
  );
}
