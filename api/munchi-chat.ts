import { handleMunchiChat } from "../server/munchiChat.js";

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const result = await handleMunchiChat(req.body || {});
    return res.status(result.status).json(result.body);
  } catch (error) {
    console.error("Munchi complaint API route failed:", error);
    return res.status(500).json({ error: "complaint_service_failed" });
  }
}
