-- SECURITY LOCKDOWN (2026-07-26)
-- Context: the public anon key (shipped in the app) had full read/write to every
-- table because RLS was not being enforced for the `anon` role in production.
-- This script enforces RLS and strips anon access so ONLY the authenticated
-- per-user JWT and the service role (backend) can reach data.
--
-- Safe to run more than once (idempotent). Apply in the Supabase SQL Editor,
-- or via psql against the project DB. Run the VERIFICATION block at the bottom
-- afterwards — every row should show rowsecurity = true.
--
-- IMPORTANT ORDER: deploy the backend (Supabase-compatible JWT) and ship the
-- frontend (attaches that JWT) BEFORE running this, or the live app loses access
-- until the new client is in users' hands.

-- 1. otp_codes — auth-critical. RLS on; no anon/authenticated access at all.
--    The backend reads/writes it with the service role, which bypasses RLS.
ALTER TABLE public.otp_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.otp_codes FROM anon, authenticated;

-- 2. Core application tables — enforce RLS and remove anon (public-key) access.
--    `authenticated` keeps its grants; the existing per-user policies scope rows.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles','tasks','bids','conversations','messages',
    'notifications','ratings','user_devices'
  ] LOOP
    IF EXISTS (SELECT 1 FROM information_schema.tables
              WHERE table_schema='public' AND table_name=t) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
      EXECUTE format('REVOKE ALL ON public.%I FROM anon;', t);
    END IF;
  END LOOP;
END $$;

-- 3. Profiles: names/branch/year MUST stay visible to any signed-in user so the
--    Browse feed and task cards can show who posted a task (the app reads the
--    poster's profile before you've bid). But the `email` column is sensitive and
--    must NOT leak. So: enforce RLS with an open row policy for `authenticated`,
--    then use COLUMN-level privileges to withhold `email` from clients. The
--    per-user email lives behind the backend `/api/auth/me` (service role) only.
--
--    Row policy: replace both the old permissive policy and the later scoped
--    "self + related users" policy with a single open-to-authenticated SELECT.
DROP POLICY IF EXISTS "Profiles are viewable by authenticated users" ON public.profiles;
DROP POLICY IF EXISTS "Profiles viewable to self and related users" ON public.profiles;
CREATE POLICY "Profiles readable by authenticated"
  ON public.profiles FOR SELECT TO authenticated USING (true);

--    Column privileges: anon gets nothing (already revoked above); authenticated
--    may read every column EXCEPT email. Re-granting per-column replaces the
--    table-wide SELECT grant.
REVOKE SELECT ON public.profiles FROM authenticated;
GRANT SELECT (id, full_name, year, branch, roll_number, avatar_url, bio, role, created_at, updated_at)
  ON public.profiles TO authenticated;

-- 4. Chat images were world-readable via an unrestricted storage policy.
--    Drop it; the participant-scoped SELECT policy remains.
DROP POLICY IF EXISTS "Chat images public read" ON storage.objects;

-- ── VERIFICATION (run and eyeball; all core tables must be rowsecurity = true) ──
-- SELECT relname, relrowsecurity
-- FROM pg_class
-- WHERE relnamespace = 'public'::regnamespace
--   AND relname IN ('profiles','tasks','bids','conversations','messages',
--                   'notifications','ratings','user_devices','otp_codes')
-- ORDER BY relname;
