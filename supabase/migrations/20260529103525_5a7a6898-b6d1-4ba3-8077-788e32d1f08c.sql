
-- 1. Add completed_at to tasks
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

-- 2. Ratings table
CREATE TABLE public.ratings (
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

-- Ratings are public-readable to authenticated users (trust signals on profiles)
CREATE POLICY "Ratings viewable by authenticated"
ON public.ratings FOR SELECT
TO authenticated
USING (true);

-- No direct INSERT policy — inserts only via submit_rating() SECURITY DEFINER.
-- (Authenticated has no INSERT policy => denied by default.)

CREATE INDEX idx_ratings_ratee ON public.ratings(ratee_id);
CREATE INDEX idx_ratings_task ON public.ratings(task_id);

-- 3. mark_task_complete: only the asker, only on assigned tasks
CREATE OR REPLACE FUNCTION public.mark_task_complete(_task_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_asker UUID; v_doer UUID; v_status TEXT; v_title TEXT;
BEGIN
  SELECT t.asker_id, t.status, t.title, c.doer_id
    INTO v_asker, v_status, v_title, v_doer
  FROM public.tasks t
  LEFT JOIN public.conversations c ON c.task_id = t.id
  WHERE t.id = _task_id;

  IF v_asker IS NULL THEN RAISE EXCEPTION 'Task not found'; END IF;
  IF v_asker <> auth.uid() THEN RAISE EXCEPTION 'Only the asker can mark complete'; END IF;
  IF v_status <> 'assigned' THEN RAISE EXCEPTION 'Task is not in assigned state'; END IF;

  UPDATE public.tasks
  SET status = 'completed', completed_at = now()
  WHERE id = _task_id;

  IF v_doer IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (v_doer, 'task_completed',
      '✅ Task marked complete',
      '"' || COALESCE(v_title, 'A task') || '" — leave a rating now',
      '/task/' || _task_id::text);
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.mark_task_complete(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_task_complete(UUID) TO authenticated;

-- 4. submit_rating: must be participant of completed task, ratee must be the other party
CREATE OR REPLACE FUNCTION public.submit_rating(_task_id UUID, _stars SMALLINT, _comment TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_asker UUID; v_doer UUID; v_status TEXT; v_title TEXT;
  v_me UUID := auth.uid();
  v_ratee UUID;
  v_id UUID;
BEGIN
  IF _stars < 1 OR _stars > 5 THEN RAISE EXCEPTION 'Stars must be 1-5'; END IF;
  IF v_me IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT t.asker_id, t.status, t.title, c.doer_id
    INTO v_asker, v_status, v_title, v_doer
  FROM public.tasks t
  LEFT JOIN public.conversations c ON c.task_id = t.id
  WHERE t.id = _task_id;

  IF v_asker IS NULL THEN RAISE EXCEPTION 'Task not found'; END IF;
  IF v_status <> 'completed' THEN RAISE EXCEPTION 'Task is not completed yet'; END IF;

  IF v_me = v_asker THEN v_ratee := v_doer;
  ELSIF v_me = v_doer THEN v_ratee := v_asker;
  ELSE RAISE EXCEPTION 'You are not a participant of this task';
  END IF;

  IF v_ratee IS NULL THEN RAISE EXCEPTION 'No counterparty to rate'; END IF;

  INSERT INTO public.ratings (task_id, rater_id, ratee_id, stars, comment)
  VALUES (_task_id, v_me, v_ratee, _stars, NULLIF(trim(_comment), ''))
  RETURNING id INTO v_id;

  INSERT INTO public.notifications (user_id, type, title, body, link)
  VALUES (v_ratee, 'new_rating',
    '⭐ You got a ' || _stars::text || '-star rating',
    'On "' || COALESCE(v_title, 'a task') || '"',
    '/task/' || _task_id::text);

  RETURN v_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.submit_rating(UUID, SMALLINT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_rating(UUID, SMALLINT, TEXT) TO authenticated;
