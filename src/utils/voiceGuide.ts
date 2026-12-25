// Voices: site khulte hi background me chup-chaap browser cache me save.
// Sirf EK dafa download hoti hain: pehle Cache Storage check hota hai,
// jo file pehle se save hai woh dobara download NAHI hoti, play bhi
// cached blob se hota hai. Site/restaurants normal foran show hote hain,
// user ko kuch pata nahi chalta (koi loading screen nahi).
const VOICE_CACHE = 'dadu-voices-v1';
const WELCOME_VOICE = '/dadu-voice-01-welcome.mp3'; // Sindhi welcome
const VOICE_FILES = [
  WELCOME_VOICE,
  '/dadu-voice-02-band-restaurant.mp3',
  '/dadu-voice-03-naam.mp3',
  '/dadu-voice-04-address.mp3',
  '/dadu-voice-05-number.mp3',
  '/dadu-voice-galat-number-sahi-dalo.mp3',
  '/dadu-voice-07-order-whatsapp.mp3',
  '/dadu-voice-08-munshi.mp3',
  '/dadu-voice-09-order-baad.mp3',
  '/dadu-voice-dusra-restaurant.mp3',
  '/dadu-voice-item-add.mp3',
  '/dadu-voice-minimum-order.mp3',
  '/dadu-voice-sample-sindhi.mp3',
  '/voice-naam.mp3',
  '/voice-address.mp3',
  '/voice-number.mp3',
  '/voice-ready.mp3',
];

const objectUrls = new Map<string, string>();
const inFlight = new Map<string, Promise<string | null>>();
let current: HTMLAudioElement | null = null;
let started = false;
let playToken = 0;
let welcomeQueued = false; const voiceQueue: string[] = []; let voicePlaying = false; let itemAddVoiceArmed = false; export function resetItemAddVoice() { itemAddVoiceArmed = true; for (let i = voiceQueue.length - 1; i >= 0; i--) { if (voiceQueue[i].includes('item-add')) voiceQueue.splice(i, 1); } }

// File cache me hai to wahi se, warna ek dafa download karke save.
// Return: blob URL (play ke liye) ya null (fail, direct src fallback).
function cacheVoice(src: string): Promise<string | null> {
  const ready = objectUrls.get(src);
  if (ready) return Promise.resolve(ready);
  const pending = inFlight.get(src);
  if (pending) return pending;
  const job = (async (): Promise<string | null> => {
    try {
      if (typeof window !== 'undefined' && 'caches' in window) {
        const cache = await caches.open(VOICE_CACHE);
        const hit = await cache.match(src);
        if (hit) {
          const url = URL.createObjectURL(await hit.blob());
          objectUrls.set(src, url);
          return url;
        }
        const res = await fetch(src, { priority: 'low' } as RequestInit);
        if (!res.ok) return null;
        await cache.put(src, res.clone());
        const url = URL.createObjectURL(await res.blob());
        objectUrls.set(src, url);
        return url;
      }
      return null;
    } catch {
      return null;
    } finally {
      inFlight.delete(src);
    }
  })();
  inFlight.set(src, job);
  return job;
}

export function preloadVoices() {
  if (started || typeof window === 'undefined') return;
  started = true;
  const run = async () => {
    // Ek-ek karke background me, taake site ki speed par asar na pare.
    for (const src of VOICE_FILES) {
      await cacheVoice(src);
      // Welcome (Sindhi) save hote hi home par sunao; baaki background me.
      if (src === WELCOME_VOICE && window.location.pathname === '/') {
        playVoiceOnce(WELCOME_VOICE);
      }
    }
  };
  // Pehli screen ke baad khali waqt me shuru karo.
  const ric = (window as any).requestIdleCallback as
    | undefined
    | ((cb: () => void, o?: object) => void);
  if (ric) ric(() => void run(), { timeout: 2000 });
  else window.setTimeout(() => void run(), 800);
}

function queueWelcomeOnFirstTap() {
  if (welcomeQueued || typeof window === 'undefined') return;
  welcomeQueued = true;
  const go = () => {
    window.removeEventListener('pointerdown', go, true);
    window.removeEventListener('keydown', go, true);
    playVoice(WELCOME_VOICE);
  };
  window.addEventListener('pointerdown', go, { capture: true, passive: true });
  window.addEventListener('keydown', go, { capture: true });
}

export function playItemAddVoice() { playVoice('/dadu-voice-item-add.mp3'); }
export function playVoice(src: string, fromQueue = false) { if (typeof window === 'undefined') return; if (src.includes('item-add') && !fromQueue) { if (!itemAddVoiceArmed) return; itemAddVoiceArmed = false; } if (voicePlaying || (current && !current.paused && !current.ended)) { if (!voiceQueue.includes(src)) voiceQueue.push(src); return; } voicePlaying = true; playVoiceNow(src); } function playVoiceNow(src: string) {
  if (typeof window === 'undefined') return;
  if (current && !current.paused && !current.ended) { try { current.pause(); } catch { /* ignore */ } } // direction voice har dafa aaye
  const token = ++playToken;
  void (async () => {
    const url = await cacheVoice(src);
    if (token !== playToken) return;
    if (current && !current.paused && !current.ended) { try { current.pause(); } catch { /* ignore */ } } // direction voice har dafa aaye
    try {
      const a = new Audio(url || src);
      a.preload = 'auto';
      current = a;
      a.addEventListener('ended', () => { voicePlaying = false; const next = voiceQueue.shift(); if (next) playVoice(next, true); }, { once: true }); await a.play();
    } catch {
      voicePlaying = false; const queuedNext = voiceQueue.shift(); if (queuedNext) playVoice(queuedNext, true); // Browser autoplay rok de to welcome pehle tap par chalegi.
      if (src === WELCOME_VOICE) {
        try { sessionStorage.removeItem('voice:' + src); } catch {}
        queueWelcomeOnFirstTap();
      }
    }
  })();
}

export function playVoiceOnce(src: string) {
  try {
    const key = 'voice:' + src;
    void key; // direction voice har dafa aaye, once guard nahi
    sessionStorage.setItem(key, '1');
  } catch {}
  playVoice(src);
}

export function stopVoice() {
  playToken++; voiceQueue.length = 0; voicePlaying = false;
  try { current?.pause(); } catch {}
  current = null;
}
