import type { VercelRequest, VercelResponse } from "@vercel/node";
import jwt from "jsonwebtoken";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing token" });
  }

  let payload: any;
  try {
    payload = jwt.verify(authHeader.slice(7), process.env.JWT_SECRET!);
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }

  const { full_name, year, branch, bio, role } = req.body ?? {};

  if (!full_name || !year || !branch || !role) {
    return res.status(400).json({ error: "full_name, year, branch and role are required" });
  }

  const { error } = await supabase
    .from("profiles")
    .update({ full_name, year, branch, bio: bio ?? null, role })
    .eq("id", payload.userId);

  if (error) {
    console.error("Profile update error:", error);
    return res.status(500).json({ error: "Failed to update profile" });
  }

  return res.status(200).json({ ok: true });
}
