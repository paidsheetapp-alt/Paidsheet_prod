import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createClient } from "@supabase/supabase-js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Content-Type", "application/json");

  const supabase = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const testId = crypto.randomUUID();
  const testEmail = `test-${Date.now()}@dtu.ac.in`;

  // Try to insert directly
  const { data, error } = await supabase
    .from("profiles")
    .insert({ 
      id: testId, 
      email: testEmail,
    });

  if (error) {
    return res.status(500).json({
      ok: false,
      error: error.message,
      code: error.code,
      details: error.details,
      hint: error.hint,
      fullError: JSON.stringify(error),
    });
  }

  return res.status(200).json({
    ok: true,
    inserted: { id: testId, email: testEmail },
    data,
  });
}
