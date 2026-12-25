import React, { useEffect, useRef, useState } from "react";
import {
  collection,
  addDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  doc,
} from "firebase/firestore";
import { db } from "../firebase";
import { X, Send, MessageCircle } from "lucide-react";

interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: "user" | "rider" | "admin";
  text: string;
  isRead?: boolean;
  createdAt?: any;
}

interface OrderChatProps {
  orderId: string;
  currentUser: {
    uid: string;
    name: string;
    role: "user" | "rider" | "admin";
  };
  recipientName: string;
  recipientRole: "user" | "rider";
  onClose: () => void;
  isOpen: boolean;
}

const QUICK_REPLIES_USER = [
  "Kahan pahunche bhai?",
  "Gate ke bahar call kar dein",
  "Location bilkul theek hai",
];

const QUICK_REPLIES_RIDER = [
  "Order pick kar liya hai, aa raha hoon",
  "5 minute mein pahunch raha hoon",
  "Main gate par pahunch gaya hoon",
];

const OrderChat: React.FC<OrderChatProps> = ({
  orderId,
  currentUser,
  recipientName,
  recipientRole,
  onClose,
  isOpen,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen || !orderId) return;
    const msgsRef = collection(db, "orders", orderId, "messages");
    const q = query(msgsRef, orderBy("createdAt", "asc"));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: ChatMessage[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessage, "id">),
        }));
        setMessages(list);

        // Mark incoming unread messages as read
        list.forEach((m) => {
          if (m.senderId !== currentUser.uid && !m.isRead) {
            updateDoc(doc(db, "orders", orderId, "messages", m.id), {
              isRead: true,
            }).catch(() => {});
          }
        });
      },
      () => {}
    );
    return () => unsub();
  }, [isOpen, orderId, currentUser.uid]);

  useEffect(() => {
    if (isOpen) {
      scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen]);

  if (!isOpen) return null;

  const sendMessage = async (body: string) => {
    const trimmed = body.trim();
    if (!trimmed || !orderId || sending) return;
    setSending(true);
    try {
      await addDoc(collection(db, "orders", orderId, "messages"), {
        senderId: currentUser.uid,
        senderName: currentUser.name || "User",
        senderRole: currentUser.role,
        text: trimmed,
        isRead: false,
        createdAt: serverTimestamp(),
      });
      setText("");
    } catch (err) {
      console.error("Failed to send chat message:", err);
    } finally {
      setSending(false);
    }
  };

  const quickReplies =
    currentUser.role === "rider" ? QUICK_REPLIES_RIDER : QUICK_REPLIES_USER;

  return (
    <div className="fixed inset-0 z-[10150] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-[#FDFBF7] dark:bg-[#14141A] border border-[#E8E2D6] dark:border-[#272733] w-full sm:max-w-md h-[82vh] sm:h-[560px] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-4 py-3.5 bg-gradient-to-r from-[#D70F64] to-[#E21B70] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black truncate">{recipientName}</h3>
              <p className="text-[11px] font-medium text-pink-100 capitalize">
                {recipientRole} • Order #{orderId.slice(-6).toUpperCase()}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat"
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-[#F7F4EE] dark:bg-[#0B0B0F]">
          {messages.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#5E554A] dark:text-[#A1A1B2] font-semibold">
              Start chatting with {recipientName} about your delivery.
            </div>
          ) : (
            messages.map((msg) => {
              const isMe = msg.senderId === currentUser.uid;
              return (
                <div
                  key={msg.id}
                  className={`flex ${isMe ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-xs font-semibold shadow-sm ${
                      isMe
                        ? "bg-[#D70F64] text-white rounded-br-sm"
                        : "bg-white dark:bg-[#1D1D26] text-[#1F1B16] dark:text-[#F5F5F8] border border-[#E8E2D6] dark:border-[#272733] rounded-bl-sm"
                    }`}
                  >
                    {!isMe && (
                      <p className="text-[10px] font-black text-[#D70F64] dark:text-[#FF4D94] mb-0.5">
                        {msg.senderName}
                      </p>
                    )}
                    <p className="whitespace-pre-wrap break-words leading-relaxed">
                      {msg.text}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={scrollEndRef} />
        </div>

        <div className="px-3 py-2 bg-[#FDFBF7] dark:bg-[#14141A] border-t border-[#E8E2D6] dark:border-[#272733] flex gap-1.5 overflow-x-auto no-scrollbar">
          {quickReplies.map((qr) => (
            <button
              key={qr}
              type="button"
              onClick={() => sendMessage(qr)}
              className="shrink-0 px-2.5 py-1 rounded-lg bg-pink-50 hover:bg-pink-100 dark:bg-[#D70F64]/15 dark:hover:bg-[#D70F64]/25 text-[#D70F64] dark:text-[#FF4D94] text-[11px] font-bold border border-pink-100 dark:border-[#D70F64]/35 transition-colors"
            >
              {qr}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(text);
          }}
          className="p-3 bg-[#FDFBF7] dark:bg-[#14141A] border-t border-[#E8E2D6] dark:border-[#272733] flex items-center gap-2"
        >
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type a message..."
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#1D1D26] text-sm font-medium text-[#1F1B16] dark:text-[#F5F5F8] placeholder:text-[#5E554A]/60 dark:placeholder:text-[#A1A1B2]/60 focus:outline-none focus:border-[#D70F64] focus:bg-white dark:focus:bg-[#1D1D26]"
          />
          <button
            type="submit"
            disabled={!text.trim() || sending}
            aria-label="Send message"
            className="w-10 h-10 rounded-xl bg-[#D70F64] hover:bg-[#B80C54] disabled:opacity-50 text-white flex items-center justify-center shrink-0 active:scale-95 transition-all"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};

export default OrderChat;
