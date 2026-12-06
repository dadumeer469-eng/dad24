import express from "express";
import { createServer as createHttpServer } from "http";
import path from "path";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import { handleVoiceChat as handleVoiceChatGemini, handleVoiceTranscribe as handleVoiceTranscribeGemini, getGeminiKeys, readRawBody } from "./server/geminiVoice";
import { handleVoiceChat as handleVoiceChatGroq, handleVoiceTranscribe as handleVoiceTranscribeGroq } from "./server/groqVoice";
import { handleVoiceSpeakGemini } from "./server/geminiTts";

dotenv.config();

async function startServer() {
  const app = express();
  const httpServer = createHttpServer(app);
  const PORT = 3000;

  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));

  // Allow Firebase Auth / Google OAuth popups to communicate back cleanly
  app.use((_req, res, next) => {
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    next();
  });

  // Gemini voice agent — chat + transcription (local dev mirror of
  // api/voice-chat.ts and api/voice-transcribe.ts). Same shared logic.
  // (Switched from Groq 28 Nov 2026 on the user's word.)
  // Fallback: while no Gemini key is configured, Groq answers.
  app.post("/api/voice-chat", async (req, res) => {
    try {
      const ip = req.ip || req.socket?.remoteAddress || "unknown";
      const result =
        getGeminiKeys().length > 0
          ? await handleVoiceChatGemini(req.body || {}, ip)
          : await handleVoiceChatGroq(req.body || {}, ip);
      res.status(result.status).json(result.body);
    } catch (err) {
      console.error("Voice chat route error:", err);
      res.status(500).json({ error: "server_error", message: "Maaf kijiye, thodi der baad dobara koshish karein." });
    }
  });

  app.post("/api/voice-transcribe", async (req, res) => {
    try {
      const ip = req.ip || req.socket?.remoteAddress || "unknown";
      const raw = await readRawBody(req as unknown as AsyncIterable<Buffer>);
      const result =
        getGeminiKeys().length > 0
          ? await handleVoiceTranscribeGemini(req.headers["content-type"], raw, ip)
          : await handleVoiceTranscribeGroq(req.headers["content-type"], raw, ip);
      res.status(result.status).json(result.body);
    } catch (err) {
      console.error("Voice transcribe route error:", err);
      res.status(500).json({ error: "server_error", message: "Audio process nahi ho saka — dobara koshish karein." });
    }
  });

  app.post("/api/voice-speak", async (req, res) => {
    try {
      const ip = req.ip || req.socket?.remoteAddress || "unknown";
      const result = await handleVoiceSpeakGemini(req.body || {}, ip);
      if (result.status === 200 && Buffer.isBuffer(result.body)) {
        res.setHeader("Content-Type", "audio/wav");
        res.setHeader("Cache-Control", "no-store");
        return res.status(200).send(result.body);
      }
      res.status(result.status).json(result.body);
    } catch (err) {
      console.error("Voice speak route error:", err);
      res.status(500).json({ error: "Speech service unavailable" });
    }
  });

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  // Expose public browser Google Maps API key from runtime environment
  app.get("/api/maps-config", (_req, res) => {
    const apiKey =
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      "";
    res.json({ apiKey });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
        allowedHosts: true,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
