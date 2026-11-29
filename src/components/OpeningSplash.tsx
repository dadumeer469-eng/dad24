import React from "react";
import { AnimatePresence, motion } from "motion/react";
import { usePrefersReducedMotion } from "../utils/motion";

interface OpeningSplashProps {
  visible: boolean;
  progress: number;
  logoSrc: string;
  onSkip: () => void;
}

const BRAND_LETTERS = "DADU FOOD".split("");

export default function OpeningSplash({
  visible,
  progress,
  logoSrc,
  onSkip,
}: OpeningSplashProps) {
  const reduced = usePrefersReducedMotion();
  const clampedProgress = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="dadu-opening-curtain"
          initial={{ y: 0, opacity: 1, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }}
          animate={{ y: 0, opacity: 1, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }}
          exit={
            reduced
              ? { opacity: 0, transition: { duration: 0.16 } }
              : {
                  y: "-104%",
                  borderBottomLeftRadius: 44,
                  borderBottomRightRadius: 44,
                  transition: {
                    duration: 0.56,
                    ease: [0.76, 0, 0.24, 1],
                  },
                }
          }
          onClick={() => {
            if (clampedProgress >= 20) onSkip();
          }}
          className="fixed inset-0 z-[99999] flex flex-col items-center justify-center overflow-hidden select-none shadow-[0_24px_60px_rgba(168,11,78,0.45)] cursor-pointer"
          style={{
            background:
              "linear-gradient(155deg, #FF2B85 0%, #E21B70 46%, #B80C54 82%, #8F0841 100%)",
          }}
          role="presentation"
          aria-label="Dadu Food welcome animation"
        >
          {/* Ambient warm glow blobs */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            <div className="absolute -top-28 -left-24 w-96 h-96 rounded-full bg-white/18 blur-3xl" />
            <div className="absolute -bottom-32 -right-24 w-[28rem] h-[28rem] rounded-full bg-[#FF7AB8]/25 blur-3xl" />
            <div className="absolute top-1/3 right-1/5 w-56 h-56 rounded-full bg-[#FFD166]/18 blur-3xl" />
          </div>

          {/* Subtle tap-to-skip button */}
          <motion.button
            type="button"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.25, duration: 0.25 }}
            onClick={(e) => {
              e.stopPropagation();
              onSkip();
            }}
            aria-label="Skip intro"
            className="absolute top-5 right-5 z-20 min-h-[40px] px-4 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-white text-xs font-bold tracking-wide transition-[background-color,transform] duration-150 active:scale-95 cursor-pointer"
          >
            Skip →
          </motion.button>

          {/* Expanding pulse rings behind emblem */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            {[0, 1, 2].map((i) => (
              <motion.div
                key={i}
                initial={{ scale: 0.52, opacity: 0.55 }}
                animate={
                  reduced
                    ? { scale: 0.52, opacity: 0 }
                    : { scale: 2.05, opacity: 0 }
                }
                transition={
                  reduced
                    ? { duration: 0 }
                    : {
                        duration: 1.55,
                        repeat: Infinity,
                        delay: i * 0.48,
                        ease: "easeOut",
                      }
                }
                className="absolute w-[260px] h-[260px] sm:w-[340px] sm:h-[340px] rounded-full border border-white/60"
              />
            ))}
            <div className="absolute w-[200px] h-[200px] sm:w-[250px] sm:h-[250px] rounded-full border border-white/22" />
            <div className="absolute w-[148px] h-[148px] sm:w-[180px] sm:h-[180px] rounded-full border border-white/28" />
          </div>

          {/* Center brand lockup */}
          <motion.div
            initial={reduced ? { opacity: 1 } : { opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -28, scale: 0.96, transition: { duration: 0.28 } }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex flex-col items-center justify-center text-white w-full px-6 text-center"
          >
            {/* Glossy spring-pop circular logo with sheen sweep */}
            <motion.div
              initial={reduced ? false : { scale: 0.45, rotate: -10, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              transition={{ type: "spring", stiffness: 280, damping: 18, delay: 0.04 }}
              className="relative mb-6"
            >
              <div className="absolute -inset-3 bg-white/35 blur-2xl rounded-full pointer-events-none" />
              <div className="relative w-32 h-32 sm:w-40 sm:h-40 rounded-full overflow-hidden bg-white shadow-[0_22px_54px_rgba(0,0,0,0.34),inset_0_2px_0_rgba(255,255,255,0.95)] border-4 border-white/95 p-1.5">
                <img
                  src={logoSrc}
                  alt="Dadu Food"
                  className="w-full h-full object-cover rounded-full"
                />
                {!reduced && (
                  <motion.div
                    initial={{ x: "-140%" }}
                    animate={{ x: "180%" }}
                    transition={{ duration: 1.15, delay: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/65 to-transparent pointer-events-none"
                  />
                )}
              </div>
            </motion.div>

            {/* Staggered DADU FOOD wordmark */}
            <h1
              className="text-3xl sm:text-5xl font-black tracking-[0.18em] text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.28)] uppercase"
              aria-label="Dadu Food"
            >
              {BRAND_LETTERS.map((ch, i) => (
                <motion.span
                  key={i}
                  initial={reduced ? false : { opacity: 0, y: 18, scale: 0.72 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    type: "spring",
                    stiffness: 360,
                    damping: 18,
                    delay: 0.1 + i * 0.036,
                  }}
                  className="inline-block"
                >
                  {ch === " " ? "\u00A0" : ch}
                </motion.span>
              ))}
            </h1>

            <motion.p
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, delay: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="text-[11px] sm:text-xs text-white/90 font-bold tracking-[0.26em] uppercase mt-2.5"
            >
              Fresh Food &amp; Groceries · Dadu City
            </motion.p>

            {/* Sleek progress track with gliding custom SVG scooter */}
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.32 }}
              className="w-full max-w-[248px] mt-8"
            >
              <div className="relative h-6 mb-1.5">
                <div
                  className="absolute bottom-0 -translate-x-1/2 transition-transform duration-75 will-change-transform"
                  style={{ left: `${Math.max(8, Math.min(94, clampedProgress))}%` }}
                  aria-hidden="true"
                >
                  {/* Crisp vector delivery scooter icon */}
                  <svg
                    width="26"
                    height="20"
                    viewBox="0 0 28 22"
                    fill="none"
                    className="text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.25)]"
                  >
                    <rect x="2" y="4" width="9" height="7" rx="2" fill="currentColor" fillOpacity="0.95" />
                    <path d="M11 11h7.5l2.5-5h2.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M5 14h15.5a3 3 0 0 0 2.8-2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                    <circle cx="7" cy="17" r="3" stroke="currentColor" strokeWidth="2.2" />
                    <circle cx="21" cy="17" r="3" stroke="currentColor" strokeWidth="2.2" />
                  </svg>
                </div>
              </div>
              <div className="h-1.5 w-full bg-white/25 rounded-full overflow-hidden">
                <div
                  className="h-full bg-white rounded-full shadow-[0_0_14px_rgba(255,255,255,0.95)] will-change-transform origin-left"
                  style={{
                    transform: `scaleX(${clampedProgress / 100})`,
                    transition: "transform 60ms linear",
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[10.5px] font-bold text-white/80 tracking-[0.2em] mt-2.5 tabular-nums">
                <span>LOADING MENU</span>
                <span>{String(clampedProgress).padStart(2, "0")}%</span>
              </div>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
