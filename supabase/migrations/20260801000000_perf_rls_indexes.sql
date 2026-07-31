-- Database performance pass (2026-08-01). Idempotent. Two levers:
--
-- 1) INDEXES for filters the app runs that were doing sequential scans:
--    - tasks.asker_id     (MyTasks: "my posted tasks")
--    - conversations.bid_id (opening a chat from a bid)
--
-- 2) RLS auth.uid() -> (SELECT auth.uid()). Postgres evaluates a bare auth.uid()
--    ONCE PER ROW; wrapping it in a scalar sub-select makes the planner evaluate
--    it ONCE PER QUERY (an initplan). This is the single biggest RLS speedup on
--    Supabase and grows more important as tables get large. Logic is identical.

-- ── Indexes ──────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_tasks_asker ON public.tasks (asker_id);
CREATE INDEX IF NOT EXISTS idx_conversations_bid ON public.conversations (bid_id);

-- ── tasks ────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Asker can insert own tasks" ON public.tasks;
CREATE POLICY "Asker can insert own tasks" ON public.tasks FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = asker_id);
DROP POLICY IF EXISTS "Asker can update own tasks" ON public.tasks;
CREATE POLICY "Asker can update own tasks" ON public.tasks FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = asker_id);

-- ── bids ─────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Bids visible to doer or task asker" ON public.bids;
CREATE POLICY "Bids visible to doer or task asker" ON public.bids FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = doer_id
      OR (SELECT auth.uid()) IN (SELECT asker_id FROM public.tasks WHERE id = task_id));
DROP POLICY IF EXISTS "Doer can insert own bid" ON public.bids;
CREATE POLICY "Doer can insert own bid" ON public.bids FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = doer_id
    AND amount >= (SELECT base_amount FROM public.tasks WHERE id = task_id)
    AND (SELECT status FROM public.tasks WHERE id = task_id) = 'open'
    AND (SELECT asker_id FROM public.tasks WHERE id = task_id) <> (SELECT auth.uid()));

-- ── conversations ────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Conversation visible to participants" ON public.conversations;
CREATE POLICY "Conversation visible to participants" ON public.conversations FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = asker_id OR (SELECT auth.uid()) = doer_id);

-- ── messages ─────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Messages visible to conversation participants" ON public.messages;
CREATE POLICY "Messages visible to conversation participants" ON public.messages FOR SELECT TO authenticated
  USING (public.is_conversation_participant(conversation_id, (SELECT auth.uid())));
DROP POLICY IF EXISTS "Participants can send messages" ON public.messages;
CREATE POLICY "Participants can send messages" ON public.messages FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = sender_id
    AND public.is_conversation_participant(conversation_id, (SELECT auth.uid())));

-- ── notifications ────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Users view their notifications" ON public.notifications;
CREATE POLICY "Users view their notifications" ON public.notifications FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "Users update their notifications" ON public.notifications;
CREATE POLICY "Users update their notifications" ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "Users delete their notifications" ON public.notifications;
CREATE POLICY "Users delete their notifications" ON public.notifications FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- ── profiles (own insert/update; open SELECT stays as-is) ────────────────────
DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
CREATE POLICY "Users can insert their own profile" ON public.profiles FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = id);
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile" ON public.profiles FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = id);

-- ── blocked_users ────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "select own blocks" ON public.blocked_users;
CREATE POLICY "select own blocks" ON public.blocked_users FOR SELECT TO authenticated
  USING (blocker_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "insert own blocks" ON public.blocked_users;
CREATE POLICY "insert own blocks" ON public.blocked_users FOR INSERT TO authenticated
  WITH CHECK (blocker_id = (SELECT auth.uid()) AND blocked_id <> (SELECT auth.uid()));
DROP POLICY IF EXISTS "delete own blocks" ON public.blocked_users;
CREATE POLICY "delete own blocks" ON public.blocked_users FOR DELETE TO authenticated
  USING (blocker_id = (SELECT auth.uid()));

-- ── reports ──────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "insert own reports" ON public.reports;
CREATE POLICY "insert own reports" ON public.reports FOR INSERT TO authenticated
  WITH CHECK (reporter_id = (SELECT auth.uid()));

-- Refresh planner statistics so the new indexes get used immediately.
ANALYZE public.tasks, public.bids, public.conversations, public.messages,
        public.notifications, public.profiles, public.blocked_users, public.reports;
