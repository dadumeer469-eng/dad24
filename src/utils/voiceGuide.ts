// Voice preload/cache (user 24 Dec: voice der se aati thi).
// Wajah: har trigger par naya Audio() banta tha, file usi waqt net se
// aati thi, upar se 700ms timer tha. Ab saari voice files site khulte
// hi background me preload ho jati hain, ek hi Audio object reuse hota
// hai, aur play foran hota hai. Files chhoti hain (kul ~300KB).
const VOICE_FILES = [
  '/dadu-voice-01-welcome.mp3',
  '/dadu-voice-02-band-restaurant.mp3',
  '/dadu-voice-03-naam.mp3',
  '/dadu-voice-04-address.mp3',
  '/dadu-voice-05-number.mp3',
  '/dadu-voice-06-galat-number.mp3',
  '/dadu-voice-07-order-whatsapp.mp3',
  '/dadu-voice-08-munshi.mp3',
  '/dadu-voice-09-order-baad.mp3',
  '/dadu-voice-dusra-restaurant.mp3',
  '/dadu-voice-item-add.mp3',
  '/dadu-voice-minimum-order.mp3',
  '/voice-naam.mp3',
  '/voice-address.mp3',
  '/voice-number.mp3',
  '/voice-ready.mp3',
];

const cache = new Map<string, HTMLAudioElement>();
let current: HTMLAudioElement | null = null;
let started = false;

function getAudio(src: string): HTMLAudioElement {
  let a = cache.get(src);
  if (!a) {
    a = new Audio(src);
    a.preload = 'auto';
    cache.set(src, a);
  }
  return a;
}

export function preloadVoices() {
  if (started || typeof window === 'undefined') return;
  started = true;
  const load = () => VOICE_FILES.forEach((src) => { try { getAudio(src).load(); } catch {} });
  // Pehli screen ke baad, khali waqt me — menu/images se muqabla nahi.
  const ric = (window as any).requestIdleCallback as undefined | ((cb: () => void, o?: object) => void);
  if (ric) ric(load, { timeout: 1500 });
  else window.setTimeout(load, 600);
  // Pehla tap: browser audio unlock + jo reh gaya woh bhi load.
  window.addEventListener('pointerdown', load, { once: true, capture: true, passive: true });
}

export function playVoice(src: string) {
  try {
    if (current && current !== cache.get(src)) current.pause();
    const a = getAudio(src);
    a.currentTime = 0;
    current = a;
    void a.play().catch(() => {});
  } catch {}
}

export function playVoiceOnce(src: string) { if (current && !current.paused && !current.ended) return; playVoice(src); } export function stopVoice() {
  try { current?.pause(); } catch {}
}
