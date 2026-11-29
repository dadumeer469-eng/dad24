// Web Audio synthesized phone ringtone (incoming) & ringback tone (outgoing),
// plus mobile vibration and browser/PWA notification trigger for in-app calls.

let sharedAudioCtx: AudioContext | null = null;
let unlockBound = false;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!sharedAudioCtx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return null;
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === "suspended") {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/**
 * Call once at app startup so mobile browsers (iOS Safari / Android Chrome)
 * unlock Web Audio on the user's first tap, allowing incoming call ringtones
 * to play automatically when a rider calls later.
 */
export function bindCallAudioUnlock(): () => void {
  if (typeof window === "undefined" || unlockBound) return () => {};
  unlockBound = true;
  const unlock = () => {
    getOrCreateAudioContext();
  };
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("touchstart", unlock, { passive: true });
  window.addEventListener("keydown", unlock, { passive: true });
  return () => {
    unlockBound = false;
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("touchstart", unlock);
    window.removeEventListener("keydown", unlock);
  };
}

/**
 * Plays a single crisp 2-burst smartphone ringtone chime (like WhatsApp/Android).
 */
function playIncomingRingBurst() {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    // Play two pleasant melodic double-rings (0.0s..0.42s and 0.55s..0.97s)
    const bursts = [
      { start: 0.0, notes: [659.25, 783.99, 1046.5] }, // E5 - G5 - C6
      { start: 0.52, notes: [659.25, 783.99, 1046.5] },
    ];

    for (const burst of bursts) {
      burst.notes.forEach((freq, i) => {
        const t0 = now + burst.start + i * 0.11;
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "triangle";
        overtone.type = "sine";
        osc.frequency.setValueAtTime(freq, t0);
        overtone.frequency.setValueAtTime(freq * 2, t0);

        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);

        osc.connect(gain);
        overtone.connect(gain);
        gain.connect(ctx.destination);

        osc.start(t0);
        overtone.start(t0);
        osc.stop(t0 + 0.15);
        overtone.stop(t0 + 0.15);
      });
    }
  } catch {
    // Ignore audio context errors on restricted devices
  }
}

/**
 * Starts a looping incoming-call ringtone + phone vibration.
 * Returns a stop() cleanup function.
 */
export function startIncomingRingtone(): () => void {
  let stopped = false;

  const tick = () => {
    if (stopped) return;
    playIncomingRingBurst();
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate([450, 200, 450, 900]);
      } catch {
        // Ignore
      }
    }
  };

  tick();
  const intervalId = window.setInterval(tick, 2200);

  return () => {
    stopped = true;
    window.clearInterval(intervalId);
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore
      }
    }
  };
}

/**
 * Plays a gentle standard telephone ringback tone ("tuuuut...") for the caller
 * while waiting for the customer to pick up. Returns a stop() cleanup function.
 */
export function startOutgoingRingback(): () => void {
  let stopped = false;

  const beep = () => {
    if (stopped) return;
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      // Standard dual-tone ringback (440Hz + 480Hz)
      osc1.type = "sine";
      osc2.type = "sine";
      osc1.frequency.setValueAtTime(440, now);
      osc2.frequency.setValueAtTime(480, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.08, now + 0.05);
      gain.gain.setValueAtTime(0.08, now + 1.0);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 1.2);
      osc2.stop(now + 1.2);
    } catch {
      // Ignore
    }
  };

  beep();
  const intervalId = window.setInterval(beep, 3000);

  return () => {
    stopped = true;
    window.clearInterval(intervalId);
  };
}

/**
 * Politely requests Browser Notification permission if supported and not yet asked.
 */
export function requestCallNotificationPermission() {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission === "default") {
    Notification.requestPermission().catch(() => {});
  }
}

/**
 * Fires an OS / Browser notification (supports Service Worker showNotification
 * for mobile Android/PWA tabs + desktop Notification API fallback).
 */
export async function showIncomingCallNotification(callerName: string, orderId?: string) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  const title = `Incoming Call · ${callerName || "Dadu Food Rider"}`;
  const body = orderId
    ? `Order #${orderId.slice(0, 6)} — Rider aapko in-app call kar raha hai. Tap karein pick karne ke liye!`
    : "Dadu Food Rider aapko in-app call kar raha hai. Tap karein pick karne ke liye!";

  const options: NotificationOptions = {
    body,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: "dadu-incoming-call",
    requireInteraction: true,
    silent: false,
  };

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && "showNotification" in reg) {
        await reg.showNotification(title, options);
        return;
      }
    }
  } catch {
    // Fall through to standard Notification
  }

  try {
    const n = new Notification(title, options);
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    // Ignored on browsers that disallow direct Notification constructor
  }
}
