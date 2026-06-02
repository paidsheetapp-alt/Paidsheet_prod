/* v4 - force redeploy */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createClient } from "@supabase/supabase-js";
import { createTransport } from "nodemailer";

const DTU_DOMAIN = "@dtu.ac.in";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Content-Type", "application/json");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_PORT, SMTP_FROM, JWT_SECRET } = process.env;

    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return res.status(500).json({ error: "Missing Supabase env vars", hasUrl: !!SUPABASE_URL, hasKey: !!SUPABASE_SERVICE_ROLE_KEY, keyLen: SUPABASE_SERVICE_ROLE_KEY?.length ?? 0 });
    if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return res.status(500).json({ error: "Missing SMTP env vars" });
    if (!JWT_SECRET) return res.status(500).json({ error: "Missing JWT_SECRET" });

    const bodyData = req.body ?? {};
    const email = typeof bodyData.email === "string" ? bodyData.email.trim().toLowerCase() : null;
    if (!email) return res.status(400).json({ error: "Email is required" });
    if (!email.endsWith(DTU_DOMAIN)) return res.status(400).json({ error: "Only @dtu.ac.in emails are allowed" });

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });

    // Rate limit — max 10 attempts per IP per 10 minutes (much more generous)
    const clientIp = req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? 'unknown';
    const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    
    const { count, error: countErr } = await supabase
      .from("otp_codes")
      .select("*", { count: "exact", head: true })
      .eq("ip_address", clientIp)
      .gte("created_at", tenMinAgo);

    if (countErr) return res.status(500).json({ error: `DB rate-check error`, code: countErr.code, message: countErr.message, details: countErr.details, hint: countErr.hint });
    if ((count ?? 0) >= 10) return res.status(429).json({ error: "Too many OTP attempts from your IP. Wait 10 minutes." });

    // Generate OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    const { error: insertErr } = await supabase
      .from("otp_codes")
      .insert({ email, code: otp, expires_at: expiresAt, used: false, ip_address: clientIp });

    if (insertErr) return res.status(500).json({ error: `DB insert error: ${insertErr.message}` });

    // Send via SMTP
    try {
      const transporter = createTransport({
        host: SMTP_HOST,
        port: Number(SMTP_PORT ?? 587),
        secure: false,
        auth: { user: SMTP_USER, pass: SMTP_PASS },
      });
      await transporter.sendMail({
        from: SMTP_FROM ?? `PaidSheet <${SMTP_USER}>`,
        to: email,
        subject: "Your PaidSheet verification code",
        text: `Your code: ${otp} (expires in 10 min)`,
        html: `<div style="font-family:sans-serif;padding:32px;background:#0f1117;color:#f1f1f1;border-radius:16px;max-width:480px;margin:0 auto"><h2 style="color:#c9992a">PaidSheet</h2><p>Your verification code:</p><div style="background:#1a1d2e;border-radius:12px;padding:20px;text-align:center;margin:16px 0"><span style="font-size:36px;font-weight:bold;letter-spacing:8px;color:#c9992a">${otp}</span></div><p style="color:#999;font-size:13px">Expires in 10 minutes.</p></div>`,
      });
    } catch (smtpErr: any) {
      await supabase.from("otp_codes").delete().eq("email", email).eq("code", otp);
      return res.status(500).json({ error: `SMTP error: ${smtpErr.message}` });
    }

    return res.status(200).json({ ok: true });

  } catch (err: any) {
    console.error("send-otp crash:", err);
    return res.status(500).json({ error: `Server error: ${err?.message ?? "unknown"}` });
  }
}
