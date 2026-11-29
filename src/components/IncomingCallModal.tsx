// Incoming in-app call screen (for customer & rider).
// Plays an audible synthesized phone ringtone + vibration while ringing,
// fires a browser/PWA notification if permitted, and handles WebRTC audio.
import { useEffect, useRef, useState } from "react";
import { Phone, PhoneOff, Mic, MicOff, Volume2, VolumeX } from "lucide-react";
import type { CallDoc } from "../utils/webrtcCall";
import {
  answerCall,
  createPeerConnection,
  declineCall,
  endCall,
  getMicStream,
  listenCallDoc,
  listenIceCandidates,
  sendIceCandidate,
} from "../utils/webrtcCall";
import { startIncomingRingtone } from "../utils/callRingtone";

export default function IncomingCallModal({
  call,
  myId,
  onClose,
}: {
  call: CallDoc;
  myId: string;
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<"ringing" | "connected" | "ended">("ringing");
  const [muted, setMuted] = useState(false);
  const [ringMuted, setRingMuted] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const [callSeconds, setCallSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const stopRingRef = useRef<(() => void) | null>(null);
  const callId = call.id || "";
  const remoteCandidatesRef = useRef<Set<string>>(new Set());

  // Audible ringtone + vibration loop while incoming call is ringing
  useEffect(() => {
    if (phase !== "ringing" || ringMuted) {
      stopRingRef.current?.();
      stopRingRef.current = null;
      return;
    }
    const stop = startIncomingRingtone();
    stopRingRef.current = stop;
    return () => {
      stop();
      stopRingRef.current = null;
    };
  }, [phase, ringMuted]);

  // Live call duration counter once connected
  useEffect(() => {
    if (phase !== "connected") return;
    setCallSeconds(0);
    const id = window.setInterval(() => {
      setCallSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  // If the caller ends / the call is gone, stop ringing & close.
  useEffect(() => {
    if (!callId) return;
    const unsub = listenCallDoc(callId, (updated) => {
      if (!updated || updated.status === "ended" || updated.status === "declined") {
        stopRingRef.current?.();
        stopRingRef.current = null;
        cleanup();
        setPhase("ended");
        window.setTimeout(onClose, 1100);
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId]);

  useEffect(() => {
    return () => {
      stopRingRef.current?.();
      stopRingRef.current = null;
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function cleanup() {
    try {
      pcRef.current?.close();
    } catch {
      // Ignore.
    }
    pcRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
  }

  async function handleAnswer() {
    if (!call.offer || !callId) return;
    stopRingRef.current?.();
    stopRingRef.current = null;
    setMicError(null);
    try {
      const stream = await getMicStream();
      streamRef.current = stream;
      const pc = createPeerConnection(
        (remoteStream) => {
          if (remoteAudioRef.current) {
            remoteAudioRef.current.srcObject = remoteStream;
            remoteAudioRef.current.volume = speaker ? 1 : 0.45;
            remoteAudioRef.current.play().catch(() => {});
          }
        },
        (candidate) => {
          sendIceCandidate(callId, candidate, "callee").catch(() => {});
        },
      );
      pcRef.current = pc;
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      await pc.setRemoteDescription(new RTCSessionDescription(call.offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await answerCall(callId, answer);
      setPhase("connected");
      listenIceCandidates(callId, (candidate) => {
        const key = JSON.stringify(candidate);
        if (remoteCandidatesRef.current.has(key)) return;
        remoteCandidatesRef.current.add(key);
        pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
      });
    } catch (e) {
      console.error("Failed to answer in-app call", e);
      setMicError("Microphone permission allow karein call pick karne ke liye.");
    }
  }

  function handleDecline() {
    stopRingRef.current?.();
    stopRingRef.current = null;
    if (callId) declineCall(callId).catch(() => {});
    cleanup();
    setPhase("ended");
    onClose();
  }

  function handleEnd() {
    stopRingRef.current?.();
    stopRingRef.current = null;
    if (callId) endCall(callId).catch(() => {});
    cleanup();
    setPhase("ended");
    onClose();
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    streamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
  }

  function toggleSpeaker() {
    const next = !speaker;
    setSpeaker(next);
    if (remoteAudioRef.current) {
      remoteAudioRef.current.volume = next ? 1 : 0.45;
    }
  }

  const formattedTimer = `${String(Math.floor(callSeconds / 60)).padStart(2, "0")}:${String(
    callSeconds % 60
  ).padStart(2, "0")}`;

  if (phase === "ended") {
    return (
      <div className="fixed inset-0 z-[100000] bg-black/90 flex items-center justify-center text-white">
        <p className="font-black text-base">Call ended</p>
      </div>
    );
  }

  return (
    <div
      data-callee-id={myId}
      className="fixed inset-0 z-[100000] bg-gradient-to-b from-[#1a0a12] via-[#2a0e1c] to-black text-white flex flex-col items-center justify-between py-14 px-6 select-none"
    >
      <audio ref={remoteAudioRef} autoPlay playsInline />

      <div className="flex flex-col items-center gap-3 mt-6 text-center">
        <div className="relative">
          {phase === "ringing" && (
            <span className="absolute -inset-3 rounded-full bg-[#E21B70]/35 animate-ping" />
          )}
          <div className="relative w-24 h-24 rounded-full bg-[#E21B70] flex items-center justify-center text-4xl font-black shadow-2xl ring-4 ring-white/20">
            {(call.callerName || "R").charAt(0).toUpperCase()}
          </div>
        </div>

        <h2 className="text-2xl font-black mt-2">{call.callerName || "Dadu Food Rider"}</h2>
        <p className="text-white/75 text-sm font-bold">
          {phase === "ringing"
            ? call.orderId
              ? `Incoming In-App Call · Order #${call.orderId.slice(0, 6)}`
              : "Incoming In-App Call · Dadu Food"
            : `Connected · ${formattedTimer}`}
        </p>

        {phase === "ringing" && (
          <div className="mt-2 flex items-center gap-3">
            <span className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-widest text-emerald-300">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
              </span>
              Ringing…
            </span>

            <button
              type="button"
              onClick={() => setRingMuted((prev) => !prev)}
              className="px-3 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white/90 inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              {ringMuted ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              {ringMuted ? "Unmute Ring" : "Silence Ring"}
            </button>
          </div>
        )}

        {micError && (
          <p className="mt-2 px-4 py-2 rounded-xl bg-red-500/20 border border-red-400/40 text-xs font-bold text-red-200 max-w-xs">
            {micError}
          </p>
        )}
      </div>

      {phase === "ringing" ? (
        <div className="flex items-center gap-12 mb-4">
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={handleDecline}
              aria-label="Decline call"
              className="w-16 h-16 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center shadow-2xl active:scale-95 transition cursor-pointer"
            >
              <PhoneOff className="w-7 h-7" />
            </button>
            <span className="text-xs font-bold text-white/75">Decline</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={handleAnswer}
              aria-label="Answer call"
              className="w-20 h-20 rounded-full bg-emerald-500 hover:bg-emerald-400 flex items-center justify-center shadow-2xl active:scale-95 transition animate-pulse cursor-pointer"
            >
              <Phone className="w-9 h-9" />
            </button>
            <span className="text-xs font-extrabold text-emerald-300">Answer</span>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-6 mb-4">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? "Unmute" : "Mute"}
            className={`w-14 h-14 rounded-full flex items-center justify-center shadow-xl active:scale-95 transition cursor-pointer ${
              muted ? "bg-white text-black" : "bg-white/15"
            }`}
          >
            {muted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
          </button>
          <button
            type="button"
            onClick={toggleSpeaker}
            aria-label="Speaker"
            className={`w-14 h-14 rounded-full flex items-center justify-center shadow-xl active:scale-95 transition cursor-pointer ${
              speaker ? "bg-white text-black" : "bg-white/15"
            }`}
          >
            <Volume2 className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={handleEnd}
            aria-label="End call"
            className="w-16 h-16 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center shadow-2xl active:scale-95 transition cursor-pointer"
          >
            <PhoneOff className="w-7 h-7" />
          </button>
        </div>
      )}
    </div>
  );
}
