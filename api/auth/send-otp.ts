import type { VercelRequest, VercelResponse } from "@vercel/node";
import nodemailer from "nodemailer";
import { createClient } from "@supabase/supabase-js";

const DTU_DOMAIN = "@dtu.ac.in";

// In-memory OTP store — on Vercel serverless each cold start is fresh,
// so we use the DB as the persistent store.
const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT ?? 587),
  secure: false, // STARTTLS on port 587
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

function generateOtp(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // CORS
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { email } = req.body ?? {};

  if (!email || typeof email !== "string") {
    return res.status(400).json({ error: "Email is required" });
  }

  const normalised = email.trim().toLowerCase();

  if (!normalised.endsWith(DTU_DOMAIN)) {
    return res.status(400).json({ error: "Only @dtu.ac.in emails are allowed" });
  }

  // Rate limit — max 3 OTPs per email per 10 minutes
  const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { count } = await supabase
    .from("otp_codes")
    .select("*", { count: "exact", head: true })
    .eq("email", normalised)
    .gte("created_at", tenMinAgo);

  if ((count ?? 0) >= 3) {
    return res.status(429).json({ error: "Too many attempts. Wait 10 minutes and try again." });
  }

  const otp = generateOtp();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 min expiry

  // Store OTP in DB
  const { error: insertError } = await supabase.from("otp_codes").insert({
    email: normalised,
    code: otp,
    expires_at: expiresAt,
    used: false,
  });

  if (insertError) {
    console.error("OTP insert error:", insertError);
    return res.status(500).json({ error: "Failed to generate OTP" });
  }

  // Send email
  try {
    await transporter.sendMail({
      from: process.env.SMTP_FROM ?? `PaidSheet <${process.env.SMTP_USER}>`,
      to: normalised,
      subject: "Your PaidSheet verification code",
      text: `Your PaidSheet verification code is: ${otp}\n\nThis code expires in 10 minutes.\n\nIf you didn't request this, ignore this email.`,
      html: `
        <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;background:#0f1117;color:#f1f1f1;border-radius:16px">
          <h2 style="color:#c9992a;margin:0 0 8px">PaidSheet</h2>
          <p style="color:#999;margin:0 0 24px;font-size:14px">DTU's peer task marketplace</p>
          <p style="margin:0 0 16px">Your verification code is:</p>
          <div style="background:#1a1d2e;border:1px solid #c9992a33;border-radius:12px;padding:20px;text-align:center;margin-bottom:24px">
            <span style="font-size:36px;font-weight:bold;letter-spacing:8px;color:#c9992a">${otp}</span>
          </div>
          <p style="color:#999;font-size:13px;margin:0">This code expires in <strong style="color:#f1f1f1">10 minutes</strong>. If you didn't request this, ignore this email.</p>
        </div>
      `,
    });
  } catch (smtpError: any) {
    console.error("SMTP error:", smtpError);
    // Clean up the OTP we stored since we couldn't send it
    await supabase
      .from("otp_codes")
      .delete()
      .eq("email", normalised)
      .eq("code", otp);
    return res.status(500).json({ error: "Failed to send email. Please try again." });
  }

  return res.status(200).json({ ok: true, message: "Verification code sent" });
}
