import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createClient } from "@supabase/supabase-js";
import { applyCors, fail, requireAuth } from "../_lib/http";

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (applyCors(req, res, "GET, OPTIONS")) return;
  if (req.method !== "GET") return fail(res, 405, "Method not allowed");

  const auth = requireAuth(req);
  if (!auth.ok) return fail(res, 401, "Not authenticated");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, year, branch, bio, role, avatar_url, payment_qr_url")
    .eq("id", auth.userId)
    .maybeSingle();

  if (error) return fail(res, 500, "Something went wrong. Please try again.", error);
  if (!profile) return fail(res, 404, "User not found");

  return res.status(200).json({ ok: true, user: profile });
}
