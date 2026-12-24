// Chat agent — Munchi as TEXT chat instead of a voice call (user 28 Nov
// 13:39: "call agent ke badle chat agent dalo wo best rahega").
//
// Same brain as the voice agent: POST /api/voice-chat with the same body
// (messages, menuText, ordersText, language, userName, userPhone,
// userProfileText, activeOrderText, locationText) and the same order path
// (onOrderReady). No new server code, no new dependencies. The voice
// modal (VoiceOrderModal.tsx) stays in the repo — the floating phone
// button still opens it; only the home Munchi card opens this chat.
//
// Rules carried over from voice:
// - Reply language follows the call-screen choice (Roman Urdu / Roman
//   Sindhi), saved in localStorage `dadu_munchi_lang`, default "ur".
// - Never invent items/prices — the API + menuText handle that; the client
//   only displays what the API returns.
// - An order is placed only when location + phone are known; if the phone
//   is missing, an inline 11-digit input appears (never ask for PIN/OTP).
// - No AI/Sparkles icon anywhere.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCheck, MapPin, Mic, Pause, Play, Send, Trash2, X } from "lucide-react";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { useBackStackLayer } from "../hooks/useBackStack";
import type { LocalMenuItem, LocalOrder } from "../utils/voiceAgentLocal";
import {
  buildActiveOrderText,
  buildLocalOrdersText,
  buildLocalProfileText,
  getUserOrders,
  saveUserLocation,
  saveUserOrders,
  saveUserProfile,
} from "../utils/localUserData";
import { findProductInText, type ProductFrame } from "../utils/munchiProductFrames";
import { apiUrl } from "../utils/apiBase"; import { playVoice } from "../utils/voiceGuide";
import type { VoiceOrder, VoiceOrderResult } from "./VoiceOrderModal";

export interface ChatAgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  menuItems: LocalMenuItem[];
  recentOrders: LocalOrder[];
  isSignedIn: boolean;
  onOpenAuth: () => void;
  onOrderReady: (order: VoiceOrder) => Promise<VoiceOrderResult>;
  onRequestLocation: () => void;
  userName?: string;
  userPhone?: string;
  userProfileText?: string;
  deliveryLocation?: { area: string; street: string };
}


interface BrowserSpeechResult {
  isFinal: boolean;
  0: { transcript: string };
}

interface BrowserSpeechEvent {
  resultIndex: number;
  results: ArrayLike<BrowserSpeechResult>;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: BrowserSpeechEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  start: () => void;
  stop: () => void;
}

interface ChatAgentMsg {
  id: number;
  role: "user" | "assistant";
  text: string;
  sentAt?: number;
  frame?: ProductFrame | null;
  audioUrl?: string;
  durationSeconds?: number;  autoPlay?: boolean;
  // Inline action shown under this agent message.
  action?: "location" | "phone" | "signin" | null;
}

type RecordedAudio = { blob: Blob; durationSeconds: number };

function formatTime(seconds: number) {
  const mins = Math.floor(seconds / 60).toString().padStart(2, "0");
  const secs = (seconds % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

function messageTime(timestamp: number) {
  const date = new Date(timestamp);
  return `${date.getHours().toString().padStart(2, "0")}:${date.getMinutes().toString().padStart(2, "0")}`;
}

const GREETING_UR =
  "Assalam-o-Alaikum! Kya haal hain? Main Munchi hoon — aaj kya khilaya jaye aap ko?";
// Roman Sindhi greeting (same as the voice agent — Gemini TTS cannot speak
// Sindhi Arabic script; chat stays in Roman letters too).
const GREETING_SD =
  "Assalam-o-Alaikum! Kiyan haal aahin? Main Munchi aahiyan — aaj tawhan khe cha khaarayo?";
const MUNCHI_LANG_KEY = "dadu_munchi_lang";
type ChatLanguage = "ur" | "sd";
function readSavedLanguage(): ChatLanguage {
  try {
    return localStorage.getItem(MUNCHI_LANG_KEY) === "sd" ? "sd" : "ur";
  } catch {
    return "ur";
  }
}

const NETWORK_PROBLEM =
  "Internet ka masla lag raha hai, dobara try karein.";
const LINE_BUSY =
  "Maaf kijiye, line abhi masroof hai — thodi der baad dobara koshish karein.";
const ORDER_CLARIFY =
  "Maaf kijiye, order ki tafseel poori nahi hui — dobara batayein, main note kar loon ga.";
const ORDER_PLACED =
  "Order place ho gaya! Shukriya — aapka khana 25-35 minute mein pahunchega.";
const ORDER_FAILED =
  "Maaf kijiye, order place nahi hua. Dobara koshish karein.";

const VOICE_BARS = [9, 15, 11, 20, 13, 23, 16, 10, 19, 13, 22, 12, 17, 9, 15, 11, 18, 12, 21, 14];  function VoiceNotePlayer({ src, durationSeconds, autoPlay }: { src: string; durationSeconds?: number; autoPlay?: boolean }) {   const audioRef = useRef<HTMLAudioElement>(null);   const [playing, setPlaying] = useState(false);   const [progress, setProgress] = useState(0);   const [duration, setDuration] = useState(durationSeconds ?? 0);   useEffect(() => {     if (!autoPlay) return;     const audio = audioRef.current;     if (audio) void audio.play().catch(() => undefined);   }, [autoPlay, src]);   const toggle = () => {     const audio = audioRef.current;     if (!audio) return;     if (audio.paused) void audio.play().catch(() => undefined);     else audio.pause();   };   return (     <div className="flex min-w-[210px] items-center gap-2">       <button type="button" onClick={toggle} aria-label={playing ? "Pause voice note" : "Play voice note"} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#008069] text-white active:scale-95">         {playing ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}       </button>       <div className="min-w-0 flex-1">         <div className="flex h-7 items-center gap-[2px]" aria-hidden="true">           {VOICE_BARS.map((height, index) => (             <span key={index} className={"w-[3px] rounded-full " + (index / VOICE_BARS.length <= progress ? "bg-[#008069]" : "bg-zinc-400/60")} style={{ height: height + "px" }} />           ))}         </div>         <span className="text-[11px] tabular-nums text-zinc-500">{formatTime(Math.round(duration))}</span>       </div>       <audio ref={audioRef} preload="metadata" src={src} className="hidden"         onPlay={() => setPlaying(true)}         onPause={() => setPlaying(false)}         onEnded={() => { setPlaying(false); setProgress(0); }}         onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (isFinite(d) && d > 0) setDuration(d); }}         onTimeUpdate={(e) => { const a = e.currentTarget; if (a.duration > 0) setProgress(a.currentTime / a.duration); }} />     </div>   ); }  let nextMsgId = 1;

export default function ChatAgentModal(props: ChatAgentModalProps) {
  const {
    isOpen,
    onClose,
    menuItems,
    recentOrders,
    isSignedIn,
    onOpenAuth,
    onOrderReady,
    onRequestLocation,
    userName,
    userPhone,
    userProfileText,
    deliveryLocation,
  } = props;
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, isOpen, onClose); const [vvBox, setVvBox] = useState<{ height: number; top: number } | null>(null); useEffect(() => { if (!isOpen || typeof window === "undefined" || !window.visualViewport) return; const vv = window.visualViewport; const sync = () => setVvBox({ height: vv.height, top: vv.offsetTop }); sync(); vv.addEventListener("resize", sync); vv.addEventListener("scroll", sync); return () => { vv.removeEventListener("resize", sync); vv.removeEventListener("scroll", sync); }; }, [isOpen]); // WhatsApp jaisa: header upar fix, chat patti keyboard ke upar

  const [language, setLanguageState] = useState<ChatLanguage>(() => readSavedLanguage());
  const languageRef = useRef(language);
  const [messages, setMessages] = useState<ChatAgentMsg[]>([]);
  const messagesRef = useRef<ChatAgentMsg[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [enteredPhone, setEnteredPhone] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [placedOrder, setPlacedOrder] = useState<VoiceOrder | null>(null);
  useBackStackLayer(!!placedOrder, "munchi-order-confirmation", () => setPlacedOrder(null));
  const [isRecording, setIsRecording] = useState(false);
  const [processingRecording, setProcessingRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const pendingOrderRef = useRef<VoiceOrder | null>(null);
  const locationPromptFiredRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const speechFinalRef = useRef("");
  const speechInterimRef = useRef("");
  const recordingStartedAtRef = useRef(0);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingBusyRef = useRef(false);
  const recordingRequestRef = useRef(0);
  const objectUrlsRef = useRef(new Set<string>());

  const revokeAudioUrls = useCallback(() => {
    objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    objectUrlsRef.current.clear();
  }, []);

  const setLanguage = useCallback((lang: ChatLanguage) => {
    languageRef.current = lang;
    setLanguageState(lang);
    try {
      localStorage.setItem(MUNCHI_LANG_KEY, lang);
    } catch {
      /* ignore */
    }
  }, []);

  const pushMessages = useCallback((next: ChatAgentMsg[]) => {
    const trimmed = next.slice(-12);
    const retainedAudioUrls = new Set(trimmed.map((message) => message.audioUrl).filter((url): url is string => Boolean(url)));
    messagesRef.current.forEach((message) => {
      if (message.audioUrl && !retainedAudioUrls.has(message.audioUrl)) {
        URL.revokeObjectURL(message.audioUrl);
        objectUrlsRef.current.delete(message.audioUrl);
      }
    });
    messagesRef.current = trimmed.map((message) => ({
      ...message,
      sentAt: message.sentAt ?? Date.now(),
    }));
    setMessages(messagesRef.current);
  }, []);

  const stopRecording = useCallback(async (discard = false): Promise<RecordedAudio | null> => {
    if (recordingBusyRef.current) return null;
    const recorder = recorderRef.current;
    if (!recorder) {
      setIsRecording(false);
      return null;
    }
    recordingBusyRef.current = true;
    const durationSeconds = Math.min(120, Math.floor((Date.now() - recordingStartedAtRef.current) / 1000));
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      try {
        recognition.stop();
      } catch {
        // Recognition may already have stopped after a browser-level error.
      }
    }
    try {
      if (recorder.state !== "inactive") {
        await new Promise<void>((resolve) => {
          recorder.addEventListener("stop", () => resolve(), { once: true });
          recorder.stop();
        });
      }
      await new Promise((resolve) => window.setTimeout(resolve, 80));
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      recorderRef.current = null;
      chunksRef.current = [];
      setIsRecording(false);
      setRecordingSeconds(0);
      return discard || blob.size === 0 ? null : { blob, durationSeconds };
    } finally {
      recordingBusyRef.current = false;
    }
  }, []);

  const transcribeAudio = useCallback(async (blob: Blob) => {
    const filename = blob.type.includes("mp4") ? "voice.mp4" : "voice.webm";
    const formData = new FormData();
    formData.append("audio", blob, filename);
    const response = await fetch(apiUrl("/api/voice-transcribe"), {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error(`voice-transcribe failed: ${response.status}`);
    const data = await response.json();
    return typeof data?.text === "string" ? data.text.trim() : "";
  }, []);

  const keepRecordingAsText = useCallback(async (recording: RecordedAudio | null) => {
    let transcript = `${speechFinalRef.current} ${speechInterimRef.current}`.trim();
    if (!transcript && recording) {
      setProcessingRecording(true);
      try {
        transcript = await transcribeAudio(recording.blob);
      } catch {
        // The text remains editable and the chat will explain the transcription failure.
      } finally {
        setProcessingRecording(false);
      }
    }
    speechFinalRef.current = "";
    speechInterimRef.current = "";
    setInput(transcript);
    if (!transcript && recording) {
      pushMessages([
        ...messagesRef.current,
        {
          id: nextMsgId++,
          role: "assistant",
          text: languageRef.current === "sd"
            ? "Awaz samajh mein na aayi. Meharbani kare dobara record karein ya text likhein."
            : "Awaz samajh nahi aayi. Dobara record karein ya text likh dein.",
          frame: null,
          action: null,
        },
      ]);
    }
    window.setTimeout(() => inputRef.current?.focus(), 50);
  }, [pushMessages, transcribeAudio]);

  const startRecording = useCallback(async () => {
    if (recordingBusyRef.current || isRecording) return;
    const speechWindow = window as Window & {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      pushMessages([
        ...messagesRef.current,
        {
          id: nextMsgId++,
          role: "assistant",
          text: languageRef.current === "sd"
            ? "Maik record na tho thi saghe. Mehrbani kare text likho."
            : "Aapke browser mein mic recording support nahi hai. Meharbani karke text likhein.",
          frame: null,
          action: null,
        },
      ]);
      return;
    }
    recordingBusyRef.current = true;
    const requestId = ++recordingRequestRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!isOpen || requestId !== recordingRequestRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const recorder = new MediaRecorder(stream);
      streamRef.current = stream;
      recorderRef.current = recorder;
      chunksRef.current = [];
      speechFinalRef.current = "";
      speechInterimRef.current = "";
      recordingStartedAtRef.current = Date.now();
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.start(250);

      const SpeechRecognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
      if (SpeechRecognition) {
        const configureRecognition = (
          recognition: BrowserSpeechRecognition,
          recognitionLanguage: string,
          allowUrduFallback: boolean,
        ) => {
          recognition.lang = recognitionLanguage;
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.onresult = (event) => {
            let interim = "";
            for (let index = event.resultIndex; index < event.results.length; index += 1) {
              const result = event.results[index];
              if (result.isFinal) speechFinalRef.current += `${result[0].transcript} `;
              else interim += result[0].transcript;
            }
            speechInterimRef.current = interim;
          };
          recognition.onerror = (event) => {
            if (allowUrduFallback && event.error === "language-not-supported") {
              const fallback = new SpeechRecognition();
              configureRecognition(fallback, "ur-PK", false);
              try {
                fallback.start();
              } catch {
                recognitionRef.current = null;
              }
            } else if (recognitionRef.current === recognition) {
              recognitionRef.current = null;
            }
          };
          recognitionRef.current = recognition;
        };
        const recognition = new SpeechRecognition();
        const recognitionLanguage = languageRef.current === "sd" ? "sd-PK" : "ur-PK";
        configureRecognition(recognition, recognitionLanguage, languageRef.current === "sd");
        try {
          recognition.start();
        } catch {
          if (languageRef.current === "sd") {
            const fallback = new SpeechRecognition();
            configureRecognition(fallback, "ur-PK", false);
            try {
              fallback.start();
            } catch {
              recognitionRef.current = null;
            }
          } else {
            recognitionRef.current = null;
          }
        }
      }

      setIsRecording(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordingStartedAtRef.current) / 1000);
        setRecordingSeconds(Math.min(120, elapsed));
        if (elapsed >= 120) {
          void stopRecording(false).then(keepRecordingAsText);
        }
      }, 250);
    } catch (error) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      recorderRef.current = null;
      const denied = error instanceof DOMException && error.name === "NotAllowedError";
      pushMessages([
        ...messagesRef.current,
        {
          id: nextMsgId++,
          role: "assistant",
          text: denied
            ? languageRef.current === "sd"
              ? "Mic jo ijazat dyo ta awaz record thie. Browser setting mein microphone allow kayo."
              : "Mic ki ijazat dein taake awaaz record ho sake. Browser settings mein microphone allow karein."
            : languageRef.current === "sd"
              ? "Mic shuru na thiyo. Mehrbani kare microphone permission check kayo."
              : "Mic shuru nahi ho saka. Meharbani karke microphone permission check karein.",
          frame: null,
          action: null,
        },
      ]);
    } finally {
      recordingBusyRef.current = false;
    }
  }, [isOpen, isRecording, keepRecordingAsText, pushMessages, stopRecording]);

  // Same menu/orders/profile text as the voice agent (local-first data).
  const menuText = useMemo(
    () => {
      const restaurants = [...new Set(menuItems.map((i:any) => i.restaurant).filter(Boolean))];
      const header = `LIVE RESTAURANTS (auto, A-Z): ${restaurants.join(", ")}\nHar item ke options hon to pehle option bol kar poochho, jawab sun kar aage barho.\n`;
      return header + menuItems.map((i:any) => `${i.name} — Rs ${i.price} — ${i.type}${i.restaurant ? ` — ${i.restaurant}` : ""}${i.category ? ` — ${i.category}` : ""}${i.options ? ` — options: ${i.options}` : ""}`).join("\n");
    },
    [menuItems],
  );
  const ordersText = useMemo(() => {
    const local = buildLocalOrdersText();
    if (local) return local;
    if (recentOrders.length === 0) return "";
    return recentOrders
      .map((o) => {
        const items = o.items.map((i) => `${i.qty} ${i.name}`).join(", ");
        const mins = Math.max(0, Math.floor((Date.now() - o.placedAtMs) / 60000));
        return `Order ${o.id}: ${items} — Rs ${o.total} — status ${o.status} — placed ${mins} min ago — payment ${o.payment} — ${o.speed}`;
      })
      .join("\n");
  }, [recentOrders, isOpen]);
  const activeOrderText = useMemo(
    () => buildActiveOrderText(),
    [isOpen, recentOrders],
  );
  const profileText = useMemo(() => {
    const local = buildLocalProfileText();
    return local || userProfileText || undefined;
  }, [userProfileText, isOpen]);

  // Fresh chat on open: the per-language greeting as the first agent
  // message (same words as the voice agent). The greeting is NOT sent to
  // the API — it seeds the history, like the voice call's greeting.
  useEffect(() => {
    if (!isOpen) {
      recordingRequestRef.current += 1;
      void stopRecording(true);
      revokeAudioUrls();
      return;
    }
    const greeting = languageRef.current === "sd" ? GREETING_SD : GREETING_UR;
    const seed: ChatAgentMsg[] = [
      { id: nextMsgId++, role: "assistant", text: greeting, sentAt: Date.now(), frame: null, action: null },
    ];
    messagesRef.current = seed;
    setMessages(seed);
    setInput("");
    setSending(false);
    setPlacedOrder(null);
    pendingOrderRef.current = null;
    locationPromptFiredRef.current = false;
    setPhoneError("");
    // Save the latest user data on the same as the voice modal.
    if (recentOrders.length > 0) saveUserOrders(recentOrders);
    if (deliveryLocation?.area) {
      saveUserLocation({ area: deliveryLocation.area, street: deliveryLocation.street || "" });
    }
    if (userProfileText) {
      const isNew = /NEW CUSTOMER/i.test(userProfileText);
      const m = userProfileText.match(/(\d+) previous orders, total spent Rs ([\d,]+)/);
      const favM = userProfileText.match(/Favourite items: ([^.]*)/);
      saveUserProfile({
        name: userName,
        phone: userPhone || enteredPhone || undefined,
        totalOrders: m ? parseInt(m[1], 10) : isNew ? 0 : getUserOrders().length,
        totalSpent: m ? parseInt(m[2].replace(/,/g, ""), 10) : 0,
        favourites: favM
          ? favM[1].split(",").map((s) => s.replace(/\s*\(\d+x\)\s*/, "").trim()).filter(Boolean)
          : [],
        isNew,
      });
    }
    // Focus the input so the keyboard is one tap away.
    window.setTimeout(() => inputRef.current?.focus(), 100);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, revokeAudioUrls, stopRecording]);

  useEffect(() => () => {
    recordingRequestRef.current += 1;
    if (recordingTimerRef.current !== null) window.clearInterval(recordingTimerRef.current);
    recognitionRef.current?.stop();
    if (recorderRef.current?.state !== "inactive") recorderRef.current?.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    revokeAudioUrls();
  }, [revokeAudioUrls]);

  // Auto-scroll to the latest message.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, sending]);

  const finishOrder = useCallback(
    async (order: VoiceOrder) => {
      const phone = order.phone || userPhone || enteredPhone || "";
      // No phone on file yet — show the inline number input and hold the
      // order until the 11-digit number is entered (submitPhone).
      if (!phone) {
        pendingOrderRef.current = order;
        const ask: ChatAgentMsg = {
          id: nextMsgId++,
          role: "assistant",
          text: "Order confirm karne ke liye apna 11-digit mobile number likhein.",
          frame: null,
          action: "phone",
        };
        pushMessages([...messagesRef.current, ask]);
        return;
      }
      let result: VoiceOrderResult;
      try {
        result = await onOrderReady({ ...order, phone });
      } catch {
        const fail: ChatAgentMsg = {
          id: nextMsgId++,
          role: "assistant",
          text: ORDER_FAILED,
          frame: null,
          action: null,
        };
        pushMessages([...messagesRef.current, fail]);
        return;
      }
      if (result.ok) {
        setPlacedOrder(order);
        const done: ChatAgentMsg = {
          id: nextMsgId++,
          role: "assistant",
          text: result.note ? `${ORDER_PLACED} ${result.note}` : ORDER_PLACED,
          frame: null,
          action: null,
        };
        pushMessages([...messagesRef.current, done]);
      } else if (result.needsSignIn) {
        const signin: ChatAgentMsg = {
          id: nextMsgId++,
          role: "assistant",
          text: "Order place karne ke liye pehle sign in karein.",
          frame: null,
          action: "signin",
        };
        pushMessages([...messagesRef.current, signin]);
      } else {
        const fail: ChatAgentMsg = {
          id: nextMsgId++,
          role: "assistant",
          text: result.message || ORDER_FAILED,
          frame: null,
          action: null,
        };
        pushMessages([...messagesRef.current, fail]);
      }
    },
    [onOrderReady, userPhone, enteredPhone, pushMessages],
  );

  const fetchVoiceReply = useCallback(async (text: string): Promise<string | null> => {     try {       const response = await fetch(apiUrl("/api/voice-speak"), {         method: "POST",         headers: { "Content-Type": "application/json" },         body: JSON.stringify({ text }),         signal: AbortSignal.timeout(15000),       });       if (!response.ok) return null;       const blob = await response.blob();       if (!blob || blob.size < 100) return null;       const url = URL.createObjectURL(blob);       objectUrlsRef.current.add(url);       return url;     } catch {       return null;     }   }, []);    const sendChat = useCallback(
    async (text: string, options?: { audioUrl?: string; durationSeconds?: number }) => {
      const trimmed = text.trim();
      if (!trimmed || sending) return;
      const userMsg: ChatAgentMsg = {
        id: nextMsgId++,
        role: "user",
        text: trimmed,
        frame: null,
        action: null,
        audioUrl: options?.audioUrl,
        durationSeconds: options?.durationSeconds,
      };
      const history = [...messagesRef.current, userMsg].slice(-12);
      pushMessages(history);
      setInput("");
      setSending(true);
      try {
        // Retry once on a transient network blip (slow/flaky mobile data).
        let res: Response | null = null;
        let lastErr: unknown = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          if (attempt > 0) await new Promise((r) => setTimeout(r, 1500));
          try {
            res = await fetch(apiUrl("/api/voice-chat"), {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                messages: history.map((m) => ({ role: m.role, content: m.text })),
                menuText,
                ordersText,
                language: languageRef.current,
                userName: userName || undefined,
                userPhone: userPhone || enteredPhone || undefined,
                userProfileText: profileText,
                activeOrderText: activeOrderText || undefined,
                locationText: deliveryLocation
                  ? deliveryLocation.street
                    ? `${deliveryLocation.area}, ${deliveryLocation.street}`
                    : deliveryLocation.area
                  : undefined,
              }),
              signal: AbortSignal.timeout(45000),
            });
            break;
          } catch (e) {
            lastErr = e;
            res = null;
          }
        }
        if (!res) throw lastErr ?? new Error("voice-chat failed");
        if (res.status === 503) {
          const busy: ChatAgentMsg = {
            id: nextMsgId++,
            role: "assistant",
            text: LINE_BUSY,
            frame: null,
            action: null,
          };
          pushMessages([...messagesRef.current, busy]);
          return;
        }
        if (!res.ok) throw new Error(`voice-chat failed: ${res.status}`);
        const data = await res.json();
        // The model returned an order that failed validation — never place
        // it. Show the agent's clarification reply and keep chatting.
        const say =
          typeof data?.reply === "string" && data.reply.trim()
            ? data.reply.trim()
            : data?.orderInvalid
              ? ORDER_CLARIFY
              : "";
        if (!say) {
          const unclear: ChatAgentMsg = {
            id: nextMsgId++,
            role: "assistant",
            text: "Maaf kijiye, samajh nahi aaya — phir se batayein.",
            frame: null,
            action: null,
          };
          pushMessages([...messagesRef.current, unclear]);
          return;
        }
        // The agent's reply named a dish — show that dish's frame card.
        const frame = findProductInText(say, menuItems);
        // Location missing and the agent just asked for it — show the
        // "Apni Location On Karein" button (fires the native popup once).
        let action: ChatAgentMsg["action"] = null;
        if (
          !deliveryLocation &&
          !locationPromptFiredRef.current &&
          (/location\s+on\s+(kar|kayo|karein|kare|karo|karain)/i.test(say) ||
            say.includes("لوکیشن آن"))
        ) {
          locationPromptFiredRef.current = true;
          action = "location";
          /* location mangna band hai */
        } else if (!userPhone && !enteredPhone && /نمبر|number/i.test(say)) {
          // Phone missing and the agent asked for the number — inline input.
          action = "phone";
        }
        const voiceReplyUrl = options?.audioUrl ? await fetchVoiceReply(say) : null; const agentMsg: ChatAgentMsg = { id: nextMsgId++, role: "assistant", text: say, frame, action, audioUrl: voiceReplyUrl ?? undefined, autoPlay: Boolean(voiceReplyUrl) };
        const next = [...messagesRef.current, agentMsg].slice(-12);
        pushMessages(next);
        // A real order came back — hand it to the same order flow as voice.
        if (data?.order && !data?.orderInvalid) {
          await finishOrder(data.order as VoiceOrder);
        }
      } catch {
        const err: ChatAgentMsg = {
          id: nextMsgId++,
          role: "assistant",
          text: NETWORK_PROBLEM,
          frame: null,
          action: null,
        };
        pushMessages([...messagesRef.current, err]);
      } finally {
        setSending(false);
        window.setTimeout(() => inputRef.current?.focus(), 50);
      }
    },
    [
      sending,
      menuText,
      ordersText,
      userName,
      userPhone,
      enteredPhone,
      profileText,
      activeOrderText,
      deliveryLocation,
      menuItems,
      onRequestLocation,
      finishOrder,
      pushMessages,
    ],
  );

  const sendVoiceNote = useCallback(async () => {
    if (sending || recordingBusyRef.current) return;
    const recording = await stopRecording(false);
    if (!recording) return;
    setProcessingRecording(true);
    try {
      let transcript = `${speechFinalRef.current} ${speechInterimRef.current}`.trim();
      speechFinalRef.current = "";
      speechInterimRef.current = "";
      if (!transcript) {
        try {
          transcript = await transcribeAudio(recording.blob);
        } catch {
          transcript = "";
        }
      }
      if (!transcript) {
        pushMessages([
          ...messagesRef.current,
          {
            id: nextMsgId++,
            role: "assistant",
            text: languageRef.current === "sd"
              ? "Voice note ji transcript na mili. Dobara koshish kayo ya text likho."
              : "Voice note ka text nahi mil saka. Dobara koshish karein ya text likh dein.",
            frame: null,
            action: null,
          },
        ]);
        return;
      }
      const audioUrl = URL.createObjectURL(recording.blob);
      objectUrlsRef.current.add(audioUrl);
      await sendChat(transcript, { audioUrl, durationSeconds: recording.durationSeconds });
    } finally {
      setProcessingRecording(false);
    }
  }, [pushMessages, sendChat, sending, stopRecording, transcribeAudio]);


  const cancelRecording = useCallback(async () => {
    speechFinalRef.current = "";
    speechInterimRef.current = "";
    setInput("");
    await stopRecording(true);
  }, [stopRecording]);


  const closeChat = useCallback(async () => {
    recordingRequestRef.current += 1;
    await stopRecording(true);
    revokeAudioUrls();
    onClose();
  }, [onClose, revokeAudioUrls, stopRecording]);

  // Inline 11-digit phone input (03xxxxxxxxx). Never ask for PIN/OTP.
  const submitPhone = useCallback(() => {
    const digits = phoneInput.replace(/\D/g, "").slice(0, 11);
    if (digits.length !== 11 || !digits.startsWith("03")) {
      playVoice("/dadu-voice-galat-number-sahi-dalo.mp3"); setPhoneError("Poora 11-digit number likhein (03 se shuru).");
      return;
    }
    setEnteredPhone(digits);
    setPhoneError("");
    const confirm: ChatAgentMsg = {
      id: nextMsgId++,
      role: "assistant",
      text: "Shukriya! Number save ho gaya.",
      frame: null,
      action: null,
    };
    pushMessages([...messagesRef.current, confirm]);
    const pending = pendingOrderRef.current;
    pendingOrderRef.current = null;
    if (pending) {
      void finishOrder({ ...pending, phone: digits });
    }
  }, [phoneInput, finishOrder, pushMessages]);

  if (!isOpen) return null;

  const showPhoneInline = !userPhone && !enteredPhone;

  return (
    <>
    {isOpen && <div
      className="fixed left-0 right-0 top-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" style={vvBox ? { height: vvBox.height, transform: `translateY(${vvBox.top}px)` } : { height: "100dvh" }}
      role="dialog"
      aria-modal="true"
      aria-label="Munchi se chat karein"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="flex h-full max-h-full w-full flex-col overflow-hidden bg-white shadow-2xl sm:h-[85vh] sm:max-w-[480px] sm:rounded-3xl"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex shrink-0 items-center gap-2 bg-[#075E54] px-3 py-2.5 text-white shadow">
          <span className="relative shrink-0">
            <img
              src="/images/munchi.jpg"
              alt="Munchi"
              className="h-11 w-11 rounded-full border-2 border-white object-cover shadow"
            />
            <span
              className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-[#075E54] bg-green-400"
              aria-label="Online"
            />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-black leading-tight">Munchi</span>
            <span className="block text-[11px] font-medium text-white/90 leading-tight">
              {isRecording
                ? (language === "sd" ? "Recording…" : "Recording…")
                : processingRecording
                  ? "Voice note…"
                  : sending
                  ? (language === "sd" ? "Typing…" : "Typing…")
                  : "Online"}
            </span>
          </span>
          <span className="flex shrink-0 gap-1" role="group" aria-label="Choose language">
            <button
              type="button"
              onClick={() => setLanguage("ur")}
              aria-pressed={language === "ur"}
              className={`rounded-full px-3 py-1.5 text-[12px] font-bold transition active:scale-95 ${
                language === "ur" ? "bg-white text-[#075E54]" : "bg-white/20 text-white/90"
              }`}
            >
              اردو
            </button>
            <button
              type="button"
              onClick={() => setLanguage("sd")}
              aria-pressed={language === "sd"}
              className={`rounded-full px-3 py-1.5 text-[12px] font-bold transition active:scale-95 ${
                language === "sd" ? "bg-white text-[#075E54]" : "bg-white/20 text-white/90"
              }`}
            >
              سنڌي
            </button>
          </span>
          <button
            type="button"
            onClick={() => void closeChat()}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20 text-white active:scale-95"
            aria-label="Close chat"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Messages */}
        <div
          ref={scrollRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3"
          style={{
            backgroundColor: "#ECE5DD",
            backgroundImage: "radial-gradient(rgba(7, 94, 84, 0.045) 1px, transparent 1px)",
            backgroundSize: "16px 16px",
          }}
        >
          <div className="flex flex-col gap-2.5">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
              >
                {/* Dish frame card attached to the agent message */}
                {m.role === "assistant" && m.frame && (
                  <div className="mb-1.5 w-[220px] overflow-hidden rounded-2xl border border-emerald-100 bg-white shadow-sm">
                    <img
                      src={m.frame.image}
                      alt={m.frame.name}
                      className="h-32 w-full object-cover"
                    />
                    <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                      <span className="min-w-0 truncate text-[13px] font-bold text-zinc-800">
                        {m.frame.name}
                      </span>
                      <span className="shrink-0 rounded-full bg-[#008069] px-2 py-0.5 text-[12px] font-black text-white">
                        Rs {m.frame.price}
                      </span>
                    </div>
                  </div>
                )}
                <div
                  className={`max-w-[88%] rounded-2xl px-3 py-2 text-[15px] leading-snug shadow-sm ${
                    m.role === "user"
                      ? "rounded-br-md bg-[#D9FDD3] text-zinc-800"
                      : "rounded-bl-md bg-white text-zinc-800"
                  }`}
                >
                  {m.audioUrl ? (                     <VoiceNotePlayer src={m.audioUrl} durationSeconds={m.durationSeconds} autoPlay={m.autoPlay} />                   ) : (                     <p className="whitespace-pre-wrap">{m.text}</p>                   )}                  <div className="mt-1 flex items-center justify-end gap-1 text-[10px] leading-none text-zinc-500">
                    <span>{messageTime(m.sentAt ?? Date.now())}</span>
                    {m.role === "user" && <CheckCheck className="h-4 w-4 text-[#53BDEB]" aria-label="Sent" />}
                  </div>
                </div>
                {/* Inline actions under an agent message */}
                {m.role === "assistant" && m.action === "signin" && (
                  <button
                    type="button"
                    onClick={() => {
                      void closeChat();
                      onOpenAuth();
                    }}
                    className="mt-1.5 rounded-full bg-[#008069] px-3.5 py-2 text-[13px] font-bold text-white shadow active:scale-95"
                  >
                    Sign in karein
                  </button>
                )}
                {m.role === "assistant" && m.action === "phone" && showPhoneInline && (
                  <div className="mt-1.5 w-full max-w-[320px] rounded-2xl bg-white p-2.5 shadow-sm ring-1 ring-zinc-100">
                    <label className="block text-[12px] font-bold text-zinc-600">
                      Apna 11-digit mobile number likhein
                    </label>
                    <div className="mt-1.5 flex gap-2">
                      <input
                        type="tel"
                        inputMode="numeric"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value.replace(/\D/g, "").slice(0, 11))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") submitPhone();
                        }}
                        placeholder="03XXXXXXXXX"
                        className="min-w-0 flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-[15px] text-zinc-800 outline-none focus:border-[#008069]"
                        aria-label="Mobile number, 11 digits"
                      />
                      <button
                        type="button"
                        onClick={submitPhone}
                        className="shrink-0 rounded-xl bg-[#008069] px-3.5 py-2 text-[13px] font-bold text-white active:scale-95"
                      >
                        Save
                      </button>
                    </div>
                    {phoneError && (
                      <p className="mt-1 text-[12px] font-medium text-red-600">{phoneError}</p>
                    )}
                  </div>
                )}
              </div>
            ))}
            {sending && (
              <div className="flex items-start">
                <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md bg-white px-3.5 py-3 shadow-sm ring-1 ring-zinc-100">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-[#008069]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-[#008069] [animation-delay:120ms]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-[#008069] [animation-delay:240ms]" />
                </div>
              </div>
            )}
            {placedOrder && (
              <div className="mt-1 rounded-2xl bg-green-50 px-3.5 py-2.5 text-[13px] font-medium text-green-800 ring-1 ring-green-100">
                Order confirm ho gaya — {placedOrder.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}.
                Aap order status app mein dekh sakte hain.
              </div>
            )}
          </div>
        </div>

        {/* Recording controls and composer */}
        <div className="sticky bottom-0 z-10 shrink-0 border-t border-zinc-200 bg-[#F0F2F5] px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {isRecording && (
            <div className="mb-2 flex items-center gap-2 rounded-2xl bg-white px-3 py-2 shadow-sm">
              <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-red-500" aria-label="Recording" />
              <span className="flex-1 text-[14px] font-bold tabular-nums text-zinc-800">{formatTime(recordingSeconds)}</span>
              <button
                type="button"
                onClick={() => void cancelRecording()}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-500 active:bg-zinc-100"
                aria-label="Cancel and discard recording"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (isRecording) void sendVoiceNote();
              else void sendChat(input);
            }}
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                language === "sd"
                  ? "Munchi khe likho…"
                  : "Munchi ko likhein…"
              }
              className="min-w-0 flex-1 rounded-full border border-zinc-200 bg-white px-4 py-2.5 text-[15px] text-zinc-800 outline-none focus:border-[#008069]"
              aria-label="Message Munchi"
              autoComplete="off"
            />
            {isRecording || input.trim() ? (
              <button
                type="submit"
                disabled={sending || processingRecording}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#008069] text-white shadow disabled:opacity-50 active:scale-95"
                aria-label={isRecording ? "Send voice note to Munchi" : "Send message"}
              >
                <Send className="h-5 w-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startRecording()}
                disabled={sending || processingRecording}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#008069] text-white shadow disabled:opacity-50 active:scale-95"
                aria-label="Record voice note"
              >
                <Mic className="h-5 w-5" />
              </button>
            )}
          </form>
        </div>
      </div>
    </div>}
    </>
  );
}
