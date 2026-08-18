import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createClient } from "@supabase/supabase-js";
import { createTransport } from "nodemailer";
import { applyCors, fail, validate, requireBody, email, clientIp } from "../_lib/http";

const DTU_DOMAIN = "@dtu.ac.in";
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_IP = 10; // sends per IP per window
const MAX_PER_EMAIL = 5; // sends per email address per window

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (applyCors(req, res)) return;
  if (req.method !== "POST") return fail(res, 405, "Method not allowed");

  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_PORT, SMTP_FROM, JWT_SECRET } = process.env;
  // Misconfiguration is a server fault — log the specifics, tell the client nothing.
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !SMTP_HOST || !SMTP_USER || !SMTP_PASS || !JWT_SECRET) {
    return fail(res, 500, "Service temporarily unavailable. Please try again later.", {
      hasUrl: !!SUPABASE_URL, hasKey: !!SUPABASE_SERVICE_ROLE_KEY,
      hasSmtp: !!(SMTP_HOST && SMTP_USER && SMTP_PASS), hasJwt: !!JWT_SECRET,
    });
  }

  const body = requireBody(req);
  const input = validate(res, () => ({ email: email(body.email, DTU_DOMAIN) }));
  if (!input) return;
  const { email: normalisedEmail } = input;

  // Play Store reviewer account has no real inbox, so never send an email for it
  // and never touch the rate-limit table. The fixed code is accepted in
  // verify-otp. Returning ok lets the app advance to the code-entry screen.
  const REVIEWER_EMAIL = (process.env.REVIEWER_EMAIL ?? "playstore.review@dtu.ac.in").toLowerCase();
  if (normalisedEmail === REVIEWER_EMAIL) {
    return res.status(200).json({ ok: true });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  const ip = clientIp(req);
  const windowStart = new Date(Date.now() - WINDOW_MS).toISOString();

  // Rate limit by IP AND by email so neither a single network nor a single
  // targeted address can be flooded.
  const [{ count: ipCount, error: ipErr }, { count: emailCount, error: emailErr }] = await Promise.all([
    supabase.from("otp_codes").select("*", { count: "exact", head: true })
      .eq("ip_address", ip).gte("created_at", windowStart),
    supabase.from("otp_codes").select("*", { count: "exact", head: true })
      .eq("email", normalisedEmail).gte("created_at", windowStart),
  ]);

  if (ipErr || emailErr) {
    return fail(res, 500, "Something went wrong. Please try again.", ipErr ?? emailErr);
  }
  if ((ipCount ?? 0) >= MAX_PER_IP || (emailCount ?? 0) >= MAX_PER_EMAIL) {
    return fail(res, 429, "Too many code requests. Please wait 10 minutes and try again.");
  }

  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = new Date(Date.now() + WINDOW_MS).toISOString();

  const { error: insertErr } = await supabase
    .from("otp_codes")
    .insert({ email: normalisedEmail, code: otp, expires_at: expiresAt, used: false, ip_address: ip });
  if (insertErr) return fail(res, 500, "Something went wrong. Please try again.", insertErr);

  try {
    const transporter = createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT ?? 587),
      secure: false,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
    await transporter.sendMail({
      from: SMTP_FROM ?? `PaidSheet <${SMTP_USER}>`,
      to: normalisedEmail,
      subject: "Your PaidSheet verification code",
      text: `Your code: ${otp} (expires in 10 min)`,
      html: `<div style="font-family:sans-serif;padding:32px;background:#0f1117;color:#f1f1f1;border-radius:16px;max-width:480px;margin:0 auto"><h2 style="color:#c9992a">PaidSheet</h2><p>Your verification code:</p><div style="background:#1a1d2e;border-radius:12px;padding:20px;text-align:center;margin:16px 0"><span style="font-size:36px;font-weight:bold;letter-spacing:8px;color:#c9992a">${otp}</span></div><p style="color:#999;font-size:13px">Expires in 10 minutes.</p></div>`,
    });
  } catch (smtpErr) {
    // Roll back the unsent code so it can't be used and doesn't count against limits oddly.
    await supabase.from("otp_codes").delete().eq("email", normalisedEmail).eq("code", otp);
    return fail(res, 500, "Couldn't send the email right now. Please try again.", smtpErr);
  }

  return res.status(200).json({ ok: true });
}
