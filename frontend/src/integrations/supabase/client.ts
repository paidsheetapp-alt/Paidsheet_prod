import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { getToken } from '@/lib/authClient';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";
//
// Our custom auth issues a Supabase-compatible JWT (see backend/api/auth/verify-otp.ts).
// The `accessToken` hook makes every REST + Realtime request carry that JWT, so
// Row-Level Security authorizes the real user (auth.uid() = the user's id).
// When logged out it returns null and the client uses the anon key.
export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  accessToken: async () => getToken(),
});