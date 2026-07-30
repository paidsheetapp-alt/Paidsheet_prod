import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createClient } from "@supabase/supabase-js";
import { applyCors, fail, validate, requireBody, requireAuth, str, optionalStr } from "../_lib/http";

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
    platform: optionalStr(body.platform, "platform", { max: 32 }),
  }));
  if (!input) return;

  // Upsert on fcm_token: a physical device belongs to exactly one user, so if
  // this token was previously registered to someone else (e.g. a shared/handed-
  // down phone), reassign it to the current user instead of duplicating it.
  const { error } = await supabase
    .from("user_devices")
    .upsert(
      {
        user_id: auth.userId,
        fcm_token: input.fcm_token,
        platform: input.platform,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "fcm_token" }
    );

  if (error) return fail(res, 500, "Failed to register device", error);
  return res.status(200).json({ success: true });
}
