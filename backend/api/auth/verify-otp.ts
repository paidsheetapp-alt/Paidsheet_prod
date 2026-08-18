import type { VercelRequest, VercelResponse } from "@vercel/node";
import jwt from "jsonwebtoken";
import { createClient } from "@supabase/supabase-js";
import { applyCors, fail, validate, requireBody, email, str } from "../_lib/http";

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// Max wrong guesses allowed against a single issued OTP before it is burned.
const MAX_ATTEMPTS = 5;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (applyCors(req, res)) return;
  if (req.method !== "POST") return fail(res, 405, "Method not allowed");

  const body = requireBody(req);
  const input = validate(res, () => ({
    email: email(body.email),
    code: str(body.code, "Code", { min: 4, max: 12 }),
  }));
  if (!input) return;
  const { email: normalised, code } = input;

  // ── Play Store reviewer bypass ───────────────────────────────────────────
  // Google's reviewers can't receive an emailed OTP, so a single fixed test
  // account is accepted with a static code. Scoped strictly to REVIEWER_EMAIL;
  // every other address falls through to the normal emailed-OTP path below.
  // Defaults are safe to ship, but both can be overridden via env if needed.
  const REVIEWER_EMAIL = (process.env.REVIEWER_EMAIL ?? "playstore.review@dtu.ac.in").toLowerCase();
  const REVIEWER_CODE = process.env.REVIEWER_CODE ?? "000000";
  if (normalised === REVIEWER_EMAIL && code === REVIEWER_CODE) {
    // Ensure a fully-populated profile so the reviewer skips onboarding and
    // lands straight in the app with full access.
    const { data: existing } = await supabase
      .from("profiles").select("id").eq("email", normalised).maybeSingle();
    let reviewerId = existing?.id;
    if (!reviewerId) {
      reviewerId = crypto.randomUUID();
      const { error: revErr } = await supabase.from("profiles").insert({
        id: reviewerId,
        email: normalised,
        full_name: "Play Reviewer",
        year: "1st Year",
        branch: "Computer Science (COE)",
        role: "both",
      });
      if (revErr) return fail(res, 500, "Failed to prepare reviewer account.", revErr);
    }
    const reviewerToken = jwt.sign(
      { sub: reviewerId, role: "authenticated", aud: "authenticated", email: normalised, userId: reviewerId },
      process.env.JWT_SECRET!,
      { expiresIn: "3650d" }
    );
    return res.status(200).json({
      ok: true,
      token: reviewerToken,
      isNewUser: false,
      user: { id: reviewerId, email: normalised },
    });
  }

  // Fetch the latest unused, non-expired OTP for this email — WITHOUT filtering
  // by code, so a wrong guess still lands on a row we can penalise.
  const { data: otpRow, error: fetchError } = await supabase
    .from("otp_codes")
    .select("id, code, attempts")
    .eq("email", normalised)
    .eq("used", false)
    .gte("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (fetchError) return fail(res, 500, "Something went wrong. Please try again.", fetchError);
  if (!otpRow) {
    return fail(res, 401, "Invalid or expired code. Please request a new one.");
  }

  // Too many prior wrong guesses on this code — burn it and force a resend.
  if ((otpRow.attempts ?? 0) >= MAX_ATTEMPTS) {
    await supabase.from("otp_codes").update({ used: true }).eq("id", otpRow.id);
    return fail(res, 429, "Too many attempts. Please request a new code.");
  }

  // Constant-ish comparison (codes are short; timing is not a meaningful vector).
  if (otpRow.code !== code) {
    const nextAttempts = (otpRow.attempts ?? 0) + 1;
    await supabase
      .from("otp_codes")
      .update({ attempts: nextAttempts, used: nextAttempts >= MAX_ATTEMPTS })
      .eq("id", otpRow.id);
    const remaining = Math.max(0, MAX_ATTEMPTS - nextAttempts);
    return fail(
      res,
      401,
      remaining > 0
        ? "Invalid code. Please try again."
        : "Too many attempts. Please request a new code."
    );
  }

  // Correct — mark used and clean up expired codes for this email.
  await supabase.from("otp_codes").update({ used: true }).eq("id", otpRow.id);
  await supabase
    .from("otp_codes")
    .delete()
    .eq("email", normalised)
    .lt("expires_at", new Date().toISOString());

  // Look up (or create) the user's profile row.
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, year, branch, role")
    .eq("email", normalised)
    .maybeSingle();

  const isNewUser =
    !profile?.full_name || !profile?.year || !profile?.branch || !profile?.role;

  let userId = profile?.id;
  if (!profile) {
    const newId = crypto.randomUUID();
    const { error: insertErr } = await supabase
      .from("profiles")
      .insert({ id: newId, email: normalised });
    if (insertErr) return fail(res, 500, "Failed to create your account. Please try again.", insertErr);
    userId = newId;
  }

  // Issue a Supabase-COMPATIBLE JWT so the client can talk to Supabase directly
  // under Row-Level Security as this user. Requires JWT_SECRET === the project's
  // Supabase JWT secret. Claims: sub -> auth.uid(); role -> `authenticated`
  // Postgres role; aud -> Supabase audience; userId -> our own /api/auth/* auth.
  // Long-lived session: the app should stay signed in until the user explicitly
  // signs out (no silent 30-day expiry that also cut off Supabase RLS access).
  // 10 years is effectively "never" while still bounding the token. Note this
  // same JWT authorizes Supabase under RLS, so its lifetime governs DB/realtime
  // access too. There is no refresh-token flow; sign-out is the revocation path.
  const token = jwt.sign(
    { sub: userId, role: "authenticated", aud: "authenticated", email: normalised, userId },
    process.env.JWT_SECRET!,
    { expiresIn: "3650d" }
  );

  return res.status(200).json({
    ok: true,
    token,
    isNewUser,
    user: { id: userId, email: normalised },
  });
}
