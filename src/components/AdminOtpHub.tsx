// AdminOtpHub.tsx — Dadu Food custom phone-OTP: the ADMIN PANEL hub.
//
// This is the hub of the OTP flow (redesigned 29 Nov 2026 at the owner's
// word). It lives at the top of the Admin Panel's Users tab and does three
// things, all in real time:
//
//   1. SHOWS every new user the instant they enter their number (+ name)
//      on the site — a live onSnapshot listener on the queue doc
//      users/03000000000 (field `pendingRequests`, a map keyed "p"+phone).
//      No user doc exists in Firebase yet at this point.
//   2. GENERATES a unique 6-digit code for every pending request, every
//      time one arrives — automatically, the moment it appears, from the
//      live codes already in the map (so no two active codes collide).
//      The code is written into the request entry (status "code_ready").
//   3. DISPLAYS the code (the agent reads it from here and sends it by
//      SMS from the owner's phone). The admin does nothing — just watches.
//      The cron sends the SMS and marks the entry "sent"; the site verifies
//      the typed code and, on a match, auto-approves + saves the user to
//      Firebase (users/{phone}, status "verified"). If the admin panel is
//      closed, the cron generates the code itself after 2 minutes
//      (documented fallback — the panel is the primary generator).
//
// The code IS shown here on purpose: this panel is admin-only, and the
// agent's job is literally "look at the code in the admin panel and send
// it to that number". Never show these codes anywhere user-facing.
//
// Style matches the Admin Panel's dark glass cards (glass-dark,
// rounded-3xl, emerald accents). Roman Urdu subtitle, as elsewhere.

import React, { useEffect, useMemo, useRef, useState } from "react";
import { doc, onSnapshot, updateDoc, deleteField } from "firebase/firestore";
import { db } from "../firebase";
import { generateUniqueCode } from "../utils/customOtp";
import { Smartphone, RefreshCw, Trash2, Clock, ShieldCheck } from "lucide-react";

export const OTP_QUEUE_DOC_ID = "03000000000";
export const OTP_CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const OTP_MAX_ATTEMPTS = 5;

export type OtpRequestStatus =
  | "pending"
  | "code_ready"
  | "sent"
  | "verified"
  | "locked"
  | "expired";

export interface OtpPendingRequest {
  phone: string;
  name: string;
  status: OtpRequestStatus;
  code: string;
  codeIssuedAt: number;
  expiresAt: number;
  attempts: number;
  resendCount: number;
  lastSentAt: number;
  requestedAt: number;
}

type RequestsMap = Record<string, OtpPendingRequest>;

const queueRef = () => doc(db, "users", OTP_QUEUE_DOC_ID);
const mapKey = (phone: string) => `p${phone}`;

function isLiveCode(entry: OtpPendingRequest, now: number): boolean {
  return (
    typeof entry.code === "string" &&
    /^\d{6}$/.test(entry.code) &&
    typeof entry.expiresAt === "number" &&
    entry.expiresAt > now
  );
}

function formatCountdown(msLeft: number): string {
  const totalSec = Math.max(0, Math.ceil(msLeft / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * Typed list of the map's entries. (Object.values() on a useState-held
 * Record infers unknown[] under this repo's tsconfig, so index the map
 * directly instead — same result, fully typed, no cast.)
 */
function requestList(map: RequestsMap): OtpPendingRequest[] {
  return Object.keys(map).map((k) => map[k]);
}

function statusLabel(status: OtpRequestStatus): string {
  switch (status) {
    case "pending":
      return "Code ban raha hai…";
    case "code_ready":
      return "Code tayyar — SMS bhej raha hai";
    case "sent":
      return "SMS bhej diya gaya";
    case "verified":
      return "Verify ho gaya ✓";
    case "locked":
      return "Lock (5 ghalat)";
    case "expired":
      return "Muddat khatam";
    default:
      return status;
  }
}

function statusBadgeClass(status: OtpRequestStatus): string {
  switch (status) {
    case "pending":
      return "bg-amber-500/20 text-amber-300 border-amber-500/30";
    case "code_ready":
      return "bg-sky-500/20 text-sky-300 border-sky-500/30";
    case "sent":
      return "bg-emerald-500/20 text-emerald-300 border-emerald-500/30";
    case "verified":
      return "bg-emerald-500/20 text-emerald-300 border-emerald-500/30";
    case "locked":
      return "bg-red-500/20 text-red-300 border-red-500/30";
    case "expired":
      return "bg-white/10 text-white/60 border-white/10";
    default:
      return "bg-white/10 text-white/60 border-white/10";
  }
}

export default function AdminOtpHub() {
  const [requests, setRequests] = useState<RequestsMap>({});
  const [queueReady, setQueueReady] = useState(false);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [busyPhone, setBusyPhone] = useState<string | null>(null);
  // Phones with a code-generation write already in flight — prevents the
  // onSnapshot echo of our own write from triggering a second generation.
  const generatingRef = useRef<Set<string>>(new Set());

  // 1. Live listener on the queue doc — new numbers appear instantly.
  useEffect(() => {
    const unsub = onSnapshot(
      queueRef(),
      (snap) => {
        setQueueReady(true);
        setQueueError(null);
        if (!snap.exists()) {
          setRequests({});
          return;
        }
        const data = snap.data() as { pendingRequests?: RequestsMap };
        setRequests(data.pendingRequests || {});
      },
      (err) => {
        setQueueError(
          "Queue nahi khul rahi: " + (err?.message || "permission / network")
        );
      }
    );
    return () => unsub();
  }, []);

  // 1-second ticker so the expiry countdowns stay live.
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  // 2. Auto-generate a unique code for every "pending" entry with no live
  // code. The status flip to "code_ready" is the guard: our own write
  // triggers onSnapshot again, but the entry is no longer "pending", so
  // it is never generated twice.
  useEffect(() => {
    const entries = requestList(requests);
    const needingCode = entries.filter(
      (e) => e.status === "pending" && !isLiveCode(e, now) && e.phone
    );
    if (needingCode.length === 0) return;
    const activeCodes = new Set<string>();
    for (const e of entries) {
      if (isLiveCode(e, now)) activeCodes.add(e.code);
    }
    for (const entry of needingCode) {
      if (generatingRef.current.has(entry.phone)) continue;
      generatingRef.current.add(entry.phone);
      const code = generateUniqueCode(activeCodes);
      activeCodes.add(code);
      const issuedAt = Date.now();
      const key = mapKey(entry.phone);
      updateDoc(queueRef(), {
        [`pendingRequests.${key}.code`]: code,
        [`pendingRequests.${key}.codeIssuedAt`]: issuedAt,
        [`pendingRequests.${key}.expiresAt`]: issuedAt + OTP_CODE_TTL_MS,
        [`pendingRequests.${key}.status`]: "code_ready",
      })
        .catch((err) => {
          console.warn("AdminOtpHub: code generate failed", entry.phone, err);
        })
        .finally(() => {
          generatingRef.current.delete(entry.phone);
        });
    }
    // Intentionally only depends on `requests`: generating a code must not
    // re-run every second when `now` ticks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requests]);

  const sorted = useMemo(() => {
    return requestList(requests).sort(
      (a, b) => (b.requestedAt || 0) - (a.requestedAt || 0)
    );
  }, [requests]);

  const counts = useMemo(() => {
    let pending = 0;
    let codeReady = 0;
    let sent = 0;
    for (const e of requestList(requests)) {
      if (e.status === "pending") pending++;
      else if (e.status === "code_ready") codeReady++;
      else if (e.status === "sent") sent++;
    }
    return { pending, codeReady, sent, total: requestList(requests).length };
  }, [requests]);

  async function handleRegenerate(entry: OtpPendingRequest) {
    if (busyPhone) return;
    if (entry.status === "verified" || entry.status === "locked") {
      alert(entry.status === "verified" ? "Ye user verify ho chuka hai — naya code nahi banega." : "Ye user lock hai (5 ghalat koshish) — naya code nahi banega.");
      return;
    }
    if (!window.confirm(`${entry.name || entry.phone} ke liye naya code banayen? Purana code kaam nahi karega.`)) return;
    setBusyPhone(entry.phone);
    try {
      const activeCodes = new Set<string>();
      for (const e of requestList(requests)) {
        if (e.phone !== entry.phone && isLiveCode(e, now)) {
          activeCodes.add(e.code);
        }
      }
      const code = generateUniqueCode(activeCodes);
      const issuedAt = Date.now();
      const key = mapKey(entry.phone);
      await updateDoc(queueRef(), {
        [`pendingRequests.${key}.code`]: code,
        [`pendingRequests.${key}.codeIssuedAt`]: issuedAt,
        [`pendingRequests.${key}.expiresAt`]: issuedAt + OTP_CODE_TTL_MS,
        [`pendingRequests.${key}.attempts`]: 0,
        [`pendingRequests.${key}.status`]: "code_ready",
      });
    } catch (err) {
      console.warn("AdminOtpHub: regenerate failed", entry.phone, err); alert("Naya code nahi ban saka — internet check karke dobara koshish karein.");
    } finally {
      setBusyPhone(null);
    }
  }

  async function handleRemove(entry: OtpPendingRequest) {
    if (busyPhone) return;
    if (!window.confirm(`${entry.name || entry.phone} ki OTP request hatayen?`)) {
      return;
    }
    setBusyPhone(entry.phone);
    try {
      await updateDoc(queueRef(), {
        [`pendingRequests.${mapKey(entry.phone)}`]: deleteField(),
      });
    } catch (err) {
      console.warn("AdminOtpHub: remove failed", entry.phone, err); alert("Request nahi hati — internet check karke dobara koshish karein.");
    } finally {
      setBusyPhone(null);
    }
  }

  return (
    <div className="glass-dark border border-white/10 rounded-3xl p-6 relative overflow-hidden">
      <div className="absolute right-0 top-0 w-80 h-80 bg-emerald-500/5 rounded-full blur-[100px] pointer-events-none" />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative">
        <div>
          <div className="flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-emerald-500 animate-pulse" />
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-500">
              Live Phone Verification
            </span>
          </div>
          <h2 className="text-xl font-black text-white mt-1">
            OTP Requests — Admin Panel Hub
          </h2>
          <p className="text-[11px] text-white/70 font-semibold mt-0.5">
            Naya user number dalte hi yahan dikhta hai — code khud ban jata
            hai, Muse SMS bhejta hai, sahi code pe user khud approve ho kar
            Firebase mein save ho jata hai. Admin ko kuch nahi karna.
          </p>
        </div>
        <div className="flex gap-2">
          <div className="bg-white/15 border border-white/10 rounded-2xl px-4 py-2 text-center">
            <span className="text-[9.5px] font-black text-white/60 uppercase tracking-wider block">
              Code ka intezar
            </span>
            <span className="text-xl font-black text-amber-300">
              {counts.pending}
            </span>
          </div>
          <div className="bg-white/15 border border-white/10 rounded-2xl px-4 py-2 text-center">
            <span className="text-[9.5px] font-black text-white/60 uppercase tracking-wider block">
              SMS bhej diya
            </span>
            <span className="text-xl font-black text-emerald-400">
              {counts.sent}
            </span>
          </div>
        </div>
      </div>

      {!queueReady && !queueError && (
        <p className="text-xs text-white/60 font-semibold mt-4">
          Queue load ho rahi hai…
        </p>
      )}
      {queueError && (
        <p className="text-xs text-red-300 font-semibold mt-4">{queueError}</p>
      )}
      {queueReady && sorted.length === 0 && (
        <p className="text-xs text-white/60 font-semibold mt-4">
          Abhi koi OTP request nahi hai — naya user number dalte hi yahan
          foran dikhega.
        </p>
      )}

      {sorted.length > 0 && (
        <div className="mt-5 space-y-3">
          {sorted.map((entry) => {
            const live = isLiveCode(entry, now);
            const msLeft = (entry.expiresAt || 0) - now;
            return (
              <div
                key={entry.phone}
                className="bg-white/5 border border-white/10 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-3"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-black text-white truncate">
                      {entry.name || "Dadu Customer"}
                    </span>
                    <span className="text-xs font-bold text-white/70">
                      {entry.phone}
                    </span>
                    <span
                      className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${statusBadgeClass(
                        entry.status
                      )}`}
                    >
                      {statusLabel(entry.status)}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 mt-1 text-[11px] text-white/60 font-semibold flex-wrap">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {entry.requestedAt
                        ? new Date(entry.requestedAt).toLocaleTimeString()
                        : "—"}
                    </span>
                    <span>
                      Koshishain: {entry.attempts || 0}/{OTP_MAX_ATTEMPTS}
                    </span>
                    {entry.resendCount > 0 && (
                      <span>Dobara: {entry.resendCount}x</span>
                    )}
                    {entry.status === "verified" && (
                      <span className="flex items-center gap-1 text-emerald-300">
                        <ShieldCheck className="w-3 h-3" />
                        Firebase mein save ho gaya
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {live ? (
                    <div className="text-center bg-black/30 border border-white/10 rounded-xl px-3 py-1.5">
                      <div className="text-lg font-black tracking-[0.3em] text-white">
                        {entry.code}
                      </div>
                      <div className="text-[10px] font-bold text-white/60">
                        {formatCountdown(msLeft)} mein khatam
                      </div>
                    </div>
                  ) : (
                    <div className="text-center bg-black/30 border border-white/10 rounded-xl px-3 py-1.5">
                      <div className="text-lg font-black tracking-[0.3em] text-white/40">
                        ••••••
                      </div>
                      <div className="text-[10px] font-bold text-white/60">
                        {entry.status === "pending"
                          ? "Code ban raha hai…"
                          : "Koi live code nahi"}
                      </div>
                    </div>
                  )}
                  <button
                    onClick={() => handleRegenerate(entry)}
                    disabled={busyPhone === entry.phone}
                    title="Naya code banayen"
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-white/70 hover:text-white hover:bg-white/10 border border-white/10 disabled:opacity-50"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleRemove(entry)}
                    disabled={busyPhone === entry.phone}
                    title="Request hatayen"
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-red-300/80 hover:text-red-300 hover:bg-red-500/10 border border-white/10 disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="text-[10px] text-white/40 font-semibold mt-4">
        Note: code sirf admin ko dikhta hai — user ko sirf SMS se milta hai.
        Sahi code pe user khud-ba-khud approve ho kar Firebase mein save ho
        jata hai (status “verified”). Koi admin role nahi milta.
      </p>
    </div>
  );
}
