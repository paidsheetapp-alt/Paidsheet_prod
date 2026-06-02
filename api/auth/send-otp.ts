import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createClient } from "@supabase/supabase-js";
import { createTransport } from "nodemailer";

const DTU_DOMAIN = "@dtu.ac.in";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Always set CORS and content-type first so errors are readable
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Content-Type", "application/json");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const {
      SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY,
      SMTP_HOST,
      SMTP_USER,
      SMTP_PASS,
      SMTP_PORT,
      SMTP_FROM,
      JWT_SECRET,
    } = process.env;

    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      return res.status(500).json({ error: "Missing Supabase env vars" });
    }
    if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
      return res.status(500).json({ error: "Missing SMTP env vars" });
    }
    if (!JWT_SECRET) {
      return res.status(500).json({ error: "Missing JWT_SECRET" });
    }

    const body = req.body ?? {};
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : null;

    if (!email) return res.status(400).json({ error: "Email is required" });
    if (!email.endsWith(DTU_DOMAIN)) {
      return res.status(400).json({ error: "Only @dtu.ac.in emails are allowed" });
    }

    // Init Supabase inside try block so crash is caught
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });

    // Rate limit check
    const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { count, error: countErr } = await supabase
      .from("otp_codes")
      .select("*", { count: "exact", head: true })
      .eq("email", email)
      .gte("created_at", tenMinAgo);

    if (countErr) {
      return res.status(500).json({ error: `DB error: ${countErr.message}` });
    }
    if ((count ?? 0) >= 3) {
      return res.status(429).json({ error: "Too many attempts. Wait 10 minutes." });
    }

    // Generate and store OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    const { error: insertErr } = await supabase
      .from("otp_codes")
      .insert({ email, code: otp, expires_at: expiresAt, used: false });

    if (insertErr) {
      return res.status(500).json({ error: `DB insert error: ${insertErr.message}` });
    }

    // Send email
    const transporter = createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT ?? 587),
      secure: false,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });

    try {
      await transporter.sendMail({
        from: SMTP_FROM ?? `PaidSheet <${SMTP_USER}>`,
        to: email,
        subject: "Your PaidSheet verification code",
        text: `Your PaidSheet verification code is: ${otp}\n\nExpires in 10 minutes.`,
        html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;background:#0f1117;color:#f1f1f1;border-radius:16px"><h2 style="color:#c9992a;margin:0 0 8px">PaidSheet</h2><p style="color:#999;margin:0 0 24px;font-size:14px">DTU's peer task marketplace</p><p style="margin:0 0 16px">Your verification code is:</p><div style="background:#1a1d2e;border:1px solid rgba(201,153,42,0.2);border-radius:12px;padding:20px;text-align:center;margin-bottom:24px"><span style="font-size:36px;font-weight:bold;letter-spacing:8px;color:#c9992a">${otp}</span></div><p style="color:#999;font-size:13px;margin:0">Expires in <strong style="color:#f1f1f1">10 minutes</strong>.</p></div>`,
      });
    } catch (smtpErr: any) {
      await supabase.from("otp_codes").delete().eq("email", email).eq("code", otp);
      return res.status(500).json({ error: `SMTP error: ${smtpErr.message}` });
    }

    return res.status(200).json({ ok: true });

  } catch (err: any) {
    // Catch-all so we always return JSON not an empty 500
    console.error("send-otp unhandled error:", err);
    return res.status(500).json({ error: `Unhandled error: ${err?.message ?? String(err)}` });
  }
}
