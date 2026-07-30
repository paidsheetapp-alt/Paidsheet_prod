-- Moderation & account deletion (2026-07-26)
-- Adds user blocking, content reporting, and a self-service account-deletion
-- function. Required for App Store / Play UGC policies. Idempotent.

-- ── Blocked users ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.blocked_users (
  blocker_id uuid NOT NULL,
  blocked_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id)
);
CREATE INDEX IF NOT EXISTS blocked_users_blocker_idx ON public.blocked_users (blocker_id);

ALTER TABLE public.blocked_users ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.blocked_users FROM anon;
GRANT SELECT, INSERT, DELETE ON public.blocked_users TO authenticated;
GRANT ALL ON public.blocked_users TO service_role;

DROP POLICY IF EXISTS "select own blocks" ON public.blocked_users;
CREATE POLICY "select own blocks" ON public.blocked_users FOR SELECT TO authenticated
  USING (blocker_id = auth.uid());
DROP POLICY IF EXISTS "insert own blocks" ON public.blocked_users;
CREATE POLICY "insert own blocks" ON public.blocked_users FOR INSERT TO authenticated
  WITH CHECK (blocker_id = auth.uid() AND blocked_id <> auth.uid());
DROP POLICY IF EXISTS "delete own blocks" ON public.blocked_users;
CREATE POLICY "delete own blocks" ON public.blocked_users FOR DELETE TO authenticated
  USING (blocker_id = auth.uid());

-- ── Reports ──────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL,
  target_type text NOT NULL CHECK (target_type IN ('task','message','user')),
  target_id uuid NOT NULL,
  reason text NOT NULL,
  details text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewed','actioned','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reports_status_idx ON public.reports (status, created_at);

ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reports FROM anon, authenticated;
GRANT INSERT ON public.reports TO authenticated; -- insert-only; reads are service-role (moderation)
GRANT ALL ON public.reports TO service_role;

DROP POLICY IF EXISTS "insert own reports" ON public.reports;
CREATE POLICY "insert own reports" ON public.reports FOR INSERT TO authenticated
  WITH CHECK (reporter_id = auth.uid());

-- ── Self-service account deletion ────────────────────────────────────────────
-- SECURITY DEFINER so it can remove the caller's rows across every table despite
-- RLS. FKs were dropped for the custom-auth model, so we delete explicitly and
-- in dependency order; the whole function runs in one transaction (atomic).
CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me uuid := auth.uid();
  my_email text;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT email INTO my_email FROM public.profiles WHERE id = me;

  -- Messages: mine, plus any in conversations I'm part of or that hang off my tasks.
  DELETE FROM public.messages
   WHERE sender_id = me
      OR conversation_id IN (
        SELECT c.id FROM public.conversations c
        WHERE c.asker_id = me OR c.doer_id = me
           OR c.task_id IN (SELECT id FROM public.tasks WHERE asker_id = me)
      );

  -- Conversations I'm part of or on my tasks.
  DELETE FROM public.conversations
   WHERE asker_id = me OR doer_id = me
      OR task_id IN (SELECT id FROM public.tasks WHERE asker_id = me);

  -- Ratings, bids (mine + on my tasks), then my tasks.
  DELETE FROM public.ratings WHERE rater_id = me OR ratee_id = me;
  DELETE FROM public.bids WHERE doer_id = me
      OR task_id IN (SELECT id FROM public.tasks WHERE asker_id = me);
  DELETE FROM public.tasks WHERE asker_id = me;

  -- Personal + moderation rows.
  DELETE FROM public.notifications WHERE user_id = me;
  DELETE FROM public.user_devices WHERE user_id = me;
  DELETE FROM public.blocked_users WHERE blocker_id = me OR blocked_id = me;
  DELETE FROM public.reports WHERE reporter_id = me;
  IF my_email IS NOT NULL THEN
    DELETE FROM public.otp_codes WHERE email = my_email;
  END IF;

  -- Finally the profile itself.
  DELETE FROM public.profiles WHERE id = me;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;
