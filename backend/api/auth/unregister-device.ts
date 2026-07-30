import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createClient } from "@supabase/supabase-js";
import { applyCors, fail, validate, requireBody, requireAuth, str } from "../_lib/http";

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (applyCors(req, res)) return;
  if (req.method !== "POST") return fail(res, 405, "Method not allowed");

  const auth = requireAuth(req);
  if (!auth.ok) return fail(res, 401, "Not authenticated");

  const body = requireBody(req);
  const input = validate(res, () => ({
    fcm_token: str(body.fcm_token, "fcm_token", { max: 4096 }),
  }));
  if (!input) return;

  // Delete only this user's copy of the token.
  const { error } = await supabase
    .from("user_devices")
    .delete()
    .eq("user_id", auth.userId)
    .eq("fcm_token", input.fcm_token);

  if (error) return fail(res, 500, "Failed to unregister device", error);
  return res.status(200).json({ success: true });
}
