-- RECONCILE PROD SCHEMA (2026-07-31)
-- The production DB (PaidSheet_prod) was set up by hand and is missing objects
-- from the 2026-05-29/30 migrations: the `notifications` and `ratings` tables,
-- the `tasks.category`/`tasks.completed_at` and `conversations.*_last_read_at`
-- columns, and the mark_conversation_read / mark_task_complete / submit_rating
-- functions (plus the in-app notification triggers). That silently broke
-- ratings, the notification bell, task completion, chat read-receipts, and
-- categories. This recreates them exactly, idempotently, with RLS policies
-- already using (SELECT auth.uid()) for performance.

-- ── tasks: category + completed_at ───────────────────────────────────────────
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'other';
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_tasks_category_status ON public.tasks (category, status, created_at DESC);

-- ── notifications table ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON public.notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id) WHERE read = false;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users view their notifications" ON public.notifications;
CREATE POLICY "Users view their notifications" ON public.notifications FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "Users update their notifications" ON public.notifications;
CREATE POLICY "Users update their notifications" ON public.notifications FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "Users delete their notifications" ON public.notifications;
CREATE POLICY "Users delete their notifications" ON public.notifications FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

ALTER TABLE public.notifications REPLICA IDENTITY FULL;
DO $$ BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;

-- In-app notification triggers.
CREATE OR REPLACE FUNCTION public.notify_new_bid()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_asker UUID; v_title TEXT; v_doer_name TEXT;
BEGIN
  SELECT asker_id, title INTO v_asker, v_title FROM public.tasks WHERE id = NEW.task_id;
  SELECT full_name INTO v_doer_name FROM public.profiles WHERE id = NEW.doer_id;
  IF v_asker IS NOT NULL AND v_asker <> NEW.doer_id THEN
    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (v_asker, 'new_bid', 'New bid on "' || v_title || '"',
      COALESCE(v_doer_name, 'A hustler') || ' bid ₹' || NEW.amount::text,
      '/task/' || NEW.task_id::text);
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_notify_new_bid ON public.bids;
CREATE TRIGGER trg_notify_new_bid AFTER INSERT ON public.bids
  FOR EACH ROW EXECUTE FUNCTION public.notify_new_bid();

CREATE OR REPLACE FUNCTION public.notify_bid_accepted()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_title TEXT;
BEGIN
  IF NEW.status = 'accepted' AND OLD.status <> 'accepted' THEN
    SELECT title INTO v_title FROM public.tasks WHERE id = NEW.task_id;
    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (NEW.doer_id, 'bid_accepted', '🎉 Your bid was accepted!',
      'For "' || COALESCE(v_title, 'a task') || '" — start chatting now',
      '/task/' || NEW.task_id::text);
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_notify_bid_accepted ON public.bids;
CREATE TRIGGER trg_notify_bid_accepted AFTER UPDATE ON public.bids
  FOR EACH ROW EXECUTE FUNCTION public.notify_bid_accepted();

CREATE OR REPLACE FUNCTION public.notify_new_message()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_asker UUID; v_doer UUID; v_recipient UUID; v_sender_name TEXT; v_preview TEXT;
BEGIN
  SELECT asker_id, doer_id INTO v_asker, v_doer FROM public.conversations WHERE id = NEW.conversation_id;
  v_recipient := CASE WHEN NEW.sender_id = v_asker THEN v_doer ELSE v_asker END;
  IF v_recipient IS NULL THEN RETURN NEW; END IF;
  SELECT full_name INTO v_sender_name FROM public.profiles WHERE id = NEW.sender_id;
  v_preview := CASE WHEN NEW.image_url IS NOT NULL THEN '📷 Photo' ELSE LEFT(COALESCE(NEW.content, ''), 80) END;
  INSERT INTO public.notifications (user_id, type, title, body, link)
  VALUES (v_recipient, 'new_message', COALESCE(v_sender_name, 'Someone') || ' sent a message',
    v_preview, '/chat/' || NEW.conversation_id::text);
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_notify_new_message ON public.messages;
CREATE TRIGGER trg_notify_new_message AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.notify_new_message();

-- ── ratings table + functions ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL,
  rater_id UUID NOT NULL,
  ratee_id UUID NOT NULL,
  stars SMALLINT NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (task_id, rater_id)
);
GRANT SELECT, INSERT ON public.ratings TO authenticated;
GRANT ALL ON public.ratings TO service_role;
ALTER TABLE public.ratings ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_ratings_ratee ON public.ratings(ratee_id);
CREATE INDEX IF NOT EXISTS idx_ratings_task ON public.ratings(task_id);
DROP POLICY IF EXISTS "Ratings viewable by authenticated" ON public.ratings;
CREATE POLICY "Ratings viewable by authenticated" ON public.ratings FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.mark_task_complete(_task_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_asker UUID; v_doer UUID; v_status TEXT; v_title TEXT;
BEGIN
  SELECT t.asker_id, t.status, t.title, c.doer_id INTO v_asker, v_status, v_title, v_doer
  FROM public.tasks t LEFT JOIN public.conversations c ON c.task_id = t.id WHERE t.id = _task_id;
  IF v_asker IS NULL THEN RAISE EXCEPTION 'Task not found'; END IF;
  IF v_asker <> (SELECT auth.uid()) THEN RAISE EXCEPTION 'Only the asker can mark complete'; END IF;
  IF v_status <> 'assigned' THEN RAISE EXCEPTION 'Task is not in assigned state'; END IF;
  UPDATE public.tasks SET status = 'completed', completed_at = now() WHERE id = _task_id;
  IF v_doer IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (v_doer, 'task_completed', '✅ Task marked complete',
      '"' || COALESCE(v_title, 'A task') || '" — leave a rating now', '/task/' || _task_id::text);
  END IF;
END; $$;
REVOKE EXECUTE ON FUNCTION public.mark_task_complete(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_task_complete(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_rating(_task_id UUID, _stars SMALLINT, _comment TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_asker UUID; v_doer UUID; v_status TEXT; v_title TEXT; v_me UUID := (SELECT auth.uid()); v_ratee UUID; v_id UUID;
BEGIN
  IF _stars < 1 OR _stars > 5 THEN RAISE EXCEPTION 'Stars must be 1-5'; END IF;
  IF v_me IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT t.asker_id, t.status, t.title, c.doer_id INTO v_asker, v_status, v_title, v_doer
  FROM public.tasks t LEFT JOIN public.conversations c ON c.task_id = t.id WHERE t.id = _task_id;
  IF v_asker IS NULL THEN RAISE EXCEPTION 'Task not found'; END IF;
  IF v_status <> 'completed' THEN RAISE EXCEPTION 'Task is not completed yet'; END IF;
  IF v_me = v_asker THEN v_ratee := v_doer;
  ELSIF v_me = v_doer THEN v_ratee := v_asker;
  ELSE RAISE EXCEPTION 'You are not a participant of this task'; END IF;
  IF v_ratee IS NULL THEN RAISE EXCEPTION 'No counterparty to rate'; END IF;
  INSERT INTO public.ratings (task_id, rater_id, ratee_id, stars, comment)
  VALUES (_task_id, v_me, v_ratee, _stars, NULLIF(trim(_comment), '')) RETURNING id INTO v_id;
  INSERT INTO public.notifications (user_id, type, title, body, link)
  VALUES (v_ratee, 'new_rating', '⭐ You got a ' || _stars::text || '-star rating',
    'On "' || COALESCE(v_title, 'a task') || '"', '/task/' || _task_id::text);
  RETURN v_id;
END; $$;
REVOKE EXECUTE ON FUNCTION public.submit_rating(UUID, SMALLINT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_rating(UUID, SMALLINT, TEXT) TO authenticated;

-- ── conversations: read-receipts ─────────────────────────────────────────────
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS asker_last_read_at TIMESTAMPTZ;
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS doer_last_read_at  TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.mark_conversation_read(_conv_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_asker UUID; v_doer UUID; v_me UUID := (SELECT auth.uid());
BEGIN
  IF v_me IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT asker_id, doer_id INTO v_asker, v_doer FROM public.conversations WHERE id = _conv_id;
  IF v_asker IS NULL THEN RAISE EXCEPTION 'Conversation not found'; END IF;
  IF v_me = v_asker THEN UPDATE public.conversations SET asker_last_read_at = now() WHERE id = _conv_id;
  ELSIF v_me = v_doer THEN UPDATE public.conversations SET doer_last_read_at = now() WHERE id = _conv_id;
  ELSE RAISE EXCEPTION 'Not a participant'; END IF;
END; $$;
REVOKE EXECUTE ON FUNCTION public.mark_conversation_read(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_conversation_read(UUID) TO authenticated;

DROP POLICY IF EXISTS "Participants can update last_read" ON public.conversations;
CREATE POLICY "Participants can update last_read" ON public.conversations FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = asker_id OR (SELECT auth.uid()) = doer_id)
  WITH CHECK ((SELECT auth.uid()) = asker_id OR (SELECT auth.uid()) = doer_id);

ALTER TABLE public.conversations REPLICA IDENTITY FULL;
DO $$ BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;

-- Make sure messages/tasks/bids are in the realtime publication (chat + feed).
DO $$ BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.tasks;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.bids;
  EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;
