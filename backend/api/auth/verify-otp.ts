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
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { email, code } = req.body ?? {};

  if (!email || !code) {
    return res.status(400).json({ error: "Email and code are required" });
  }

  const normalised = email.trim().toLowerCase();

  // Find the latest unused, non-expired OTP for this email
  const { data: otpRow, error: fetchError } = await supabase
    .from("otp_codes")
    .select("*")
    .eq("email", normalised)
    .eq("code", code.trim())
    .eq("used", false)
    .gte("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (fetchError || !otpRow) {
    return res.status(401).json({ error: "Invalid or expired code. Please request a new one." });
  }

  // Mark OTP as used
  await supabase
    .from("otp_codes")
    .update({ used: true })
    .eq("id", otpRow.id);

  // Clean up old OTPs for this email
  await supabase
    .from("otp_codes")
    .delete()
    .eq("email", normalised)
    .lt("expires_at", new Date().toISOString());

  // Check if user profile exists in our profiles table
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, year, branch, role")
    .eq("email", normalised)
    .maybeSingle();

  const isNewUser = !profile?.full_name || !profile?.year || !profile?.branch || !profile?.role;

  // If new user and no profile row exists yet, create a placeholder
  let userId = profile?.id;
  if (!profile) {
    // Generate UUID explicitly and provide it
    const newId = crypto.randomUUID();
    const { error: insertErr } = await supabase
      .from("profiles")
      .insert({ id: newId, email: normalised });
    
    if (insertErr) {
      console.error("Profile insert error:", insertErr);
      return res.status(500).json({ error: "Failed to create user account", details: insertErr?.message, code: insertErr?.code, hint: insertErr?.hint });
    }
    
    userId = newId;
  }

  // Issue JWT
  const token = jwt.sign(
    { userId, email: normalised },
    process.env.JWT_SECRET!,
    { expiresIn: "30d" }
  );

  return res.status(200).json({
    ok: true,
    token,
    isNewUser,
    user: { id: userId, email: normalised },
  });
}
