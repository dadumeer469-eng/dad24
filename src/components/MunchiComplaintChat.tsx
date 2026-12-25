import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CheckCheck, LoaderCircle, Send, X } from "lucide-react";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { useBackStackLayer } from "../hooks/useBackStack";
import { compressImageFile } from "../utils/imageCompressor";
import { saveComplaint, type ComplaintInput } from "../utils/complaints";
import { apiUrl } from "../utils/apiBase";

interface MunchiComplaintChatProps {
  isOpen: boolean;
  onClose: () => void;
  userName?: string;
  userPhone?: string;
  adminWhatsAppNumber?: string;
}

interface ComplaintDraft {
  customerName: string;
  customerPhone: string;
  orderId: string;
  orderDetails: string;
  restaurantName: string;
  description: string;
}

interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
  sentAt: number;
  photoDataUrl?: string;
  showAdminWhatsApp?: boolean;
}

type ChatLanguage = "ur" | "sd";

let nextMessageId = 1;

const GREETING: Record<ChatLanguage, string> = {
  ur: "Assalam-o-Alaikum! Main Munchi hoon. Order ya restaurant ki shikayat ho to main use Admin Panel mein darj karwa sakta hoon.",
  sd: "Assalam-o-Alaikum! Main Munchi aahiyan. Order ya restaurant ji shikayat huje ta maan Admin Panel mein darj karai saghan tho.",
};

const QUICK_COMPLAINT: Record<ChatLanguage, string> = {
  ur: "Mujhe apne order ke bare mein shikayat darj karwani hai.",
  sd: "Mun khe panhinji order babat shikayat darj karaini aahe.",
};

function readLanguage(): ChatLanguage {
  try {
    return localStorage.getItem("dadu_munchi_lang") === "sd" ? "sd" : "ur";
  } catch {
    return "ur";
  }
}

function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getHours().toString().padStart(2, "0")}:${date.getMinutes().toString().padStart(2, "0")}`;
}

function getWhatsAppDigits(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.startsWith("0")) return `92${digits.slice(1)}`;
  return digits;
}

function newComplaintId(): string {
  const suffix =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2)}`;
  return `munchi_${suffix}`;
}

function isCompleteComplaint(value: unknown): value is ComplaintDraft {
  if (!value || typeof value !== "object") return false;
  const draft = value as Record<string, unknown>;
  return (
    typeof draft.customerName === "string" &&
    !!draft.customerName.trim() &&
    typeof draft.customerPhone === "string" &&
    !!draft.customerPhone.trim() &&
    typeof draft.orderId === "string" &&
    typeof draft.orderDetails === "string" &&
    !!(draft.orderId.trim() || draft.orderDetails.trim()) &&
    typeof draft.restaurantName === "string" &&
    !!draft.restaurantName.trim() &&
    typeof draft.description === "string" &&
    !!draft.description.trim()
  );
}

export default function MunchiComplaintChat({
  isOpen,
  onClose,
  userName,
  userPhone,
  adminWhatsAppNumber = "",
}: MunchiComplaintChatProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const languageRef = useRef<ChatLanguage>(readLanguage());
  const complaintIdRef = useRef(newComplaintId());
  const [language, setLanguage] = useState<ChatLanguage>(() => readLanguage());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [sending, setSending] = useState(false);
  const [recorded, setRecorded] = useState(false);

  useFocusTrap(dialogRef, isOpen, onClose);
  useBackStackLayer(isOpen, "munchi-complaint-chat", onClose);

  useEffect(() => {
    if (!isOpen) return;
    setMessages([
      {
        id: nextMessageId++,
        role: "assistant",
        text: GREETING[languageRef.current],
        sentAt: Date.now(),
      },
    ]);
    setInput("");
    setPhotoDataUrl("");
    setPhotoError("");
    setRecorded(false);
    complaintIdRef.current = newComplaintId();
    window.setTimeout(() => inputRef.current?.focus(), 100);
  }, [isOpen]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, sending]);

  const chooseLanguage = useCallback((next: ChatLanguage) => {
    languageRef.current = next;
    setLanguage(next);
    try {
      localStorage.setItem("dadu_munchi_lang", next);
    } catch {
      // Language preference is optional when storage is unavailable.
    }
  }, []);

  const addMessage = useCallback((message: Omit<ChatMessage, "id" | "sentAt">) => {
    setMessages((current) => [
      ...current.slice(-15),
      { ...message, id: nextMessageId++, sentAt: Date.now() },
    ]);
  }, []);

  const choosePhoto = useCallback(async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setPhotoError("Tasveer wali file chunein.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setPhotoError("Tasveer 10 MB se chhoti honi chahiye.");
      return;
    }
    setPhotoError("");
    try {
      const compressed = await compressImageFile(file, 380, 380, 0.62);
      if (compressed.length > 100 * 1024) {
        throw new Error("Tasveer chhoti nahi ho saki. Koi chhoti tasveer chunein.");
      }
      setPhotoDataUrl(compressed);
    } catch (error) {
      setPhotoError(
        error instanceof Error ? error.message : "Tasveer load nahi ho saki. Dobara koshish karein.",
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }, []);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if ((!text && !photoDataUrl) || sending || recorded) return;
      const userText = text || "Maine shikayat ke saboot ke liye ek tasveer lagayi hai.";
      const userMessage: ChatMessage = {
        id: nextMessageId++,
        role: "user",
        text: userText,
        sentAt: Date.now(),
        photoDataUrl: photoDataUrl || undefined,
      };
      const history = [...messages, userMessage].slice(-12);
      setMessages((current) => [...current.slice(-11), userMessage]);
      setInput("");
      setSending(true);

      try {
        const response = await fetch(apiUrl("/api/munchi-chat"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: history.map((message) => ({
              role: message.role,
              content: `${message.text}${message.photoDataUrl ? "\n[Photo evidence attached]" : ""}`,
            })),
            language: languageRef.current,
            customerName: userName || "",
            customerPhone: userPhone || "",
            photoAttached: Boolean(photoDataUrl),
            adminSupportAvailable: Boolean(getWhatsAppDigits(adminWhatsAppNumber)),
          }),
          signal: AbortSignal.timeout(45000),
        });
        if (!response.ok) {
          throw new Error(
            response.status === 503
              ? "Shikayat service filhal masroof hai. Thodi der baad dobara koshish karein."
              : "Munchi se rabta nahi ho saka. Dobara koshish karein.",
          );
        }

        const result = (await response.json()) as {
          reply?: unknown;
          complaint?: unknown;
          showAdminWhatsApp?: unknown;
        };
        if (isCompleteComplaint(result.complaint)) {
          const draft = result.complaint;
          const complaint: ComplaintInput = {
            source: "munchi",
            customerName: draft.customerName.trim(),
            customerPhone: draft.customerPhone.trim(),
            orderId: draft.orderId.trim(),
            orderDetails: draft.orderDetails.trim(),
            restaurantName: draft.restaurantName.trim(),
            description: draft.description.trim(),
            ...(photoDataUrl ? { photoDataUrl } : {}),
          };
          try {
            const reference = await saveComplaint(complaint, complaintIdRef.current);
            setRecorded(true);
            setPhotoDataUrl("");
            addMessage({
              role: "assistant",
              text: `Shukriya, aapki shikayat Admin Panel mein darj ho gayi hai. Reference: ${reference}`,
            });
          } catch (error) {
            console.error("Could not save Munchi complaint:", error);
            addMessage({
              role: "assistant",
              text: "Maaf kijiye, database mein shikayat darj nahi ho saki. Aapki maloomat yahin hain; dobara bhej kar koshish karein.",
            });
          }
          return;
        }
        addMessage({
          role: "assistant",
          text:
            typeof result.reply === "string" && result.reply.trim()
              ? result.reply.trim()
              : "Maaf kijiye, samajh nahi aaya. Dobara batayein.",
          showAdminWhatsApp: result.showAdminWhatsApp === true,
        });
      } catch (error) {
        addMessage({
          role: "assistant",
          text:
            error instanceof Error
              ? error.message
              : "Internet ka masla lag raha hai. Dobara koshish karein.",
        });
      } finally {
        setSending(false);
        window.setTimeout(() => inputRef.current?.focus(), 50);
      }
    },
    [addMessage, adminWhatsAppNumber, messages, photoDataUrl, recorded, sending, userName, userPhone],
  );

  const startNewComplaint = useCallback(() => {
    complaintIdRef.current = newComplaintId();
    setRecorded(false);
    setPhotoDataUrl("");
    setMessages([
      {
        id: nextMessageId++,
        role: "assistant",
        text: GREETING[languageRef.current],
        sentAt: Date.now(),
      },
    ]);
  }, []);

  if (!isOpen) return null;

  const adminDigits = getWhatsAppDigits(adminWhatsAppNumber);
  const quickPromptVisible = messages.length <= 1 && !sending && !recorded;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 sm:items-center sm:p-4">
      <section
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="munchi-complaint-title"
        className="flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden bg-white dark:bg-[#111B21] shadow-2xl outline-none sm:h-[85vh] sm:max-h-[760px] sm:max-w-[480px] sm:rounded-3xl"
      >
        <header className="flex shrink-0 items-center gap-2 bg-[#075E54] px-3 py-2.5 text-white shadow">
          <img
            src="/images/munchi.jpg"
            alt=""
            className="h-11 w-11 rounded-full border-2 border-white object-cover"
          />
          <div className="min-w-0 flex-1">
            <h2 id="munchi-complaint-title" className="text-[16px] font-black leading-tight">
              Munchi — Shikayat
            </h2>
            <p className="text-[11px] font-medium text-white/90">
              {sending ? "Jawab tayyar ho raha hai…" : "Sirf order aur restaurant ki shikayat"}
            </p>
          </div>
          <div className="flex gap-1" role="group" aria-label="Chat language">
            <button
              type="button"
              onClick={() => chooseLanguage("ur")}
              aria-pressed={language === "ur"}
              className={`rounded-full px-3 py-1.5 text-xs font-bold ${language === "ur" ? "bg-white text-[#075E54]" : "bg-white/20"}`}
            >
              اردو
            </button>
            <button
              type="button"
              onClick={() => chooseLanguage("sd")}
              aria-pressed={language === "sd"}
              className={`rounded-full px-3 py-1.5 text-xs font-bold ${language === "sd" ? "bg-white text-[#075E54]" : "bg-white/20"}`}
            >
              سنڌي
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20"
            aria-label="Close Munchi complaint chat"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div
          ref={scrollRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#ECE5DD] dark:bg-[#0B141A] px-3 py-3"
          style={{
            backgroundImage: "radial-gradient(rgba(7, 94, 84, 0.045) 1px, transparent 1px)",
            backgroundSize: "16px 16px",
          }}
        >
          <div className="flex flex-col gap-2.5">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex flex-col ${message.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3 py-2 text-sm leading-snug shadow-sm ${
                    message.role === "user"
                      ? "rounded-br-md bg-[#D9FDD3] text-zinc-800 dark:bg-[#005C4B] dark:text-[#E9EDEF]"
                      : "rounded-bl-md bg-white text-zinc-800 dark:bg-[#202C33] dark:text-[#E9EDEF]"
                  }`}
                >
                  {message.photoDataUrl && (
                    <img
                      src={message.photoDataUrl}
                      alt="Attached complaint evidence"
                      className="mb-2 max-h-48 rounded-xl object-contain"
                    />
                  )}
                  <p className="whitespace-pre-wrap">{message.text}</p>
                  <div className="mt-1 flex items-center justify-end gap-1 text-[10px] leading-none text-zinc-500 dark:text-[#8696A0]">
                    <span>{formatTime(message.sentAt)}</span>
                    {message.role === "user" && <CheckCheck className="h-4 w-4 text-[#53BDEB]" aria-label="Sent" />}
                  </div>
                </div>
                {message.role === "assistant" && message.showAdminWhatsApp && adminDigits && (
                  <a
                    href={`https://wa.me/${adminDigits}?text=${encodeURIComponent("Assalam-o-Alaikum, mujhe apne masle ke liye foran madad chahiye.")}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1.5 rounded-full bg-[#008069] px-3.5 py-2 text-xs font-bold text-white shadow"
                  >
                    Admin WhatsApp par rabta karein
                  </a>
                )}
              </div>
            ))}
            {quickPromptVisible && (
              <button
                type="button"
                onClick={() => void sendMessage(QUICK_COMPLAINT[language])}
                className="self-start rounded-full border border-emerald-200 dark:border-emerald-800/60 bg-white dark:bg-[#202C33] px-3.5 py-2 text-left text-xs font-bold text-emerald-900 dark:text-emerald-300 shadow-sm"
              >
                {QUICK_COMPLAINT[language]}
              </button>
            )}
            {sending && (
              <div className="flex items-center gap-2 self-start rounded-2xl bg-white dark:bg-[#202C33] px-3.5 py-3 text-xs font-semibold text-zinc-600 dark:text-[#E9EDEF] shadow-sm">
                <LoaderCircle className="h-4 w-4 animate-spin text-[#008069]" />
                Jawab tayyar ho raha hai…
              </div>
            )}
          </div>
        </div>

        <div className="shrink-0 border-t border-zinc-200 dark:border-[#2A3942] bg-[#F0F2F5] dark:bg-[#1F2C34] px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {recorded ? (
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">Shikayat darj ho chuki hai.</p>
              <button
                type="button"
                onClick={startNewComplaint}
                className="rounded-full bg-[#008069] px-3.5 py-2 text-xs font-bold text-white"
              >
                Nayi shikayat
              </button>
            </div>
          ) : (
            <>
              {photoDataUrl && (
                <div className="mb-2 flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-[#2A3942] bg-white dark:bg-[#2A3942] p-2">
                  <img src={photoDataUrl} alt="Complaint evidence preview" className="h-12 w-12 rounded-lg object-cover" />
                  <span className="min-w-0 flex-1 text-xs font-semibold text-zinc-600 dark:text-[#E9EDEF]">Shikayat ka photo saboot</span>
                  <button
                    type="button"
                    onClick={() => setPhotoDataUrl("")}
                    className="rounded-full p-1.5 text-zinc-500 dark:text-[#8696A0] hover:bg-zinc-100 dark:hover:bg-[#1F2C34]"
                    aria-label="Remove attached photo"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
              {photoError && <p role="alert" className="mb-2 text-xs font-semibold text-red-700 dark:text-red-300">{photoError}</p>}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                aria-label="Choose complaint photo evidence"
                onChange={(event) => void choosePhoto(event.target.files?.[0])}
              />
              <form
                className="flex items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void sendMessage(input);
                }}
              >
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={sending}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-zinc-300 dark:border-[#374248] bg-white dark:bg-[#2A3942] text-zinc-700 dark:text-[#E9EDEF] disabled:opacity-50"
                  aria-label="Attach complaint photo"
                >
                  <Camera className="h-5 w-5" />
                </button>
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder={language === "sd" ? "Shikayat likho…" : "Apni shikayat likhein…"}
                  className="min-w-0 flex-1 rounded-full border border-zinc-200 dark:border-[#374248] bg-white dark:bg-[#2A3942] px-4 py-2.5 text-sm text-zinc-800 dark:text-[#E9EDEF] placeholder:text-zinc-400 dark:placeholder:text-[#8696A0] outline-none focus:border-[#008069]"
                  aria-label="Write your complaint"
                  autoComplete="off"
                />
                <button
                  type="submit"
                  disabled={sending || (!input.trim() && !photoDataUrl)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#008069] text-white shadow disabled:opacity-50"
                  aria-label="Send complaint message"
                >
                  <Send className="h-5 w-5" />
                </button>
              </form>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
