import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createClient } from "@supabase/supabase-js";
import { applyCors, fail, validate, requireBody, requireAuth, str, optionalStr, oneOf } from "../_lib/http";

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const ROLES = ["asker", "doer", "both"] as const;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (applyCors(req, res)) return;
  if (req.method !== "POST") return fail(res, 405, "Method not allowed");

  const auth = requireAuth(req);
  if (!auth.ok) return fail(res, 401, "Not authenticated");

  const body = requireBody(req);
  const input = validate(res, () => ({
    full_name: str(body.full_name, "Name", { max: 100 }),
    year: str(body.year, "Year", { max: 20 }),
    branch: str(body.branch, "Branch", { max: 60 }),
    role: oneOf(body.role, "Role", ROLES),
    bio: optionalStr(body.bio, "Bio", { max: 500 }),
  }));
  if (!input) return;

  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: input.full_name,
      year: input.year,
      branch: input.branch,
      bio: input.bio,
      role: input.role,
    })
    .eq("id", auth.userId);

  if (error) return fail(res, 500, "Failed to update profile", error);
  return res.status(200).json({ ok: true });
}
