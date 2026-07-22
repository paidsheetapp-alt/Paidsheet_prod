import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import jwt from 'jsonwebtoken';

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(200).end();

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Verify JWT
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing auth token' });
  }

  let userId: string;
  try {
    const decoded = jwt.verify(
      authHeader.slice(7),
      process.env.JWT_SECRET!
    ) as { userId: string };
    userId = decoded.userId;
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }

  const { fcm_token } = req.body as { fcm_token?: string };
  if (!fcm_token) {
    return res.status(400).json({ error: 'fcm_token is required' });
  }

  // Delete only this user's copy of the token.
  const { error } = await supabase
    .from('user_devices')
    .delete()
    .eq('user_id', userId)
    .eq('fcm_token', fcm_token);

  if (error) {
    console.error('unregister-device error:', error);
    return res.status(500).json({ error: 'Failed to unregister device' });
  }

  return res.status(200).json({ success: true });
}
