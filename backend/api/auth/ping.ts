import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createClient } from "@supabase/supabase-js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Force redeploy v2
  res.setHeader("Content-Type", "application/json");

  const url = process.env.SUPABASE_URL ?? "MISSING";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "MISSING";
  const jwt = process.env.JWT_SECRET ?? "MISSING";

  // Don't expose actual values, just confirm they exist and their length
  const envCheck = {
    SUPABASE_URL: url === "MISSING" ? "MISSING" : `${url.slice(0, 30)}... (len=${url.length})`,
    SUPABASE_SERVICE_ROLE_KEY: key === "MISSING" ? "MISSING" : `len=${key.length}`,
    JWT_SECRET: jwt === "MISSING" ? "MISSING" : `len=${jwt.length}`,
  };

  if (url === "MISSING" || key === "MISSING") {
    return res.status(500).json({ ok: false, env: envCheck });
  }

  // Try a real DB query
  try {
    const supabase = createClient(url, key, { auth: { persistSession: false } });

    // Test 1: simple select
    const { count, error } = await supabase
      .from("otp_codes")
      .select("*", { count: "exact", head: true });

    // Test 2: raw fetch to check if the table is reachable at all
    const rawRes = await fetch(`${url}/rest/v1/otp_codes?select=count`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Prefer: "count=exact",
      },
    });
    const rawBody = await rawRes.text();

    return res.status(200).json({
      ok: !error,
      env: envCheck,
      db: error
        ? { ok: false, code: error.code, message: error.message, details: error.details, hint: error.hint }
        : { ok: true, count },
      raw: { status: rawRes.status, body: rawBody.slice(0, 300) },
    });
  } catch (e: any) {
    return res.status(500).json({ ok: false, env: envCheck, crash: e.message });
  }
}
