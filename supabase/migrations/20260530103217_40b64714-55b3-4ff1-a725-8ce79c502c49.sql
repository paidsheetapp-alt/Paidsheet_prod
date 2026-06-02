
ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS asker_last_read_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS doer_last_read_at  TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.mark_conversation_read(_conv_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_asker UUID; v_doer UUID; v_me UUID := auth.uid();
BEGIN
  IF v_me IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT asker_id, doer_id INTO v_asker, v_doer FROM public.conversations WHERE id = _conv_id;
  IF v_asker IS NULL THEN RAISE EXCEPTION 'Conversation not found'; END IF;
  IF v_me = v_asker THEN
    UPDATE public.conversations SET asker_last_read_at = now() WHERE id = _conv_id;
  ELSIF v_me = v_doer THEN
    UPDATE public.conversations SET doer_last_read_at = now() WHERE id = _conv_id;
  ELSE
    RAISE EXCEPTION 'Not a participant';
  END IF;
END; $$;

REVOKE EXECUTE ON FUNCTION public.mark_conversation_read(UUID) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.mark_conversation_read(UUID) TO authenticated;

-- Allow participants to see updates to last_read_at via realtime/select (already allowed by participant SELECT policy).
-- Add UPDATE policy so RLS allows the function-internal update path via session (defensive; SECURITY DEFINER bypasses RLS, but keep tight policy elsewhere).
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='conversations' AND policyname='Participants can update last_read'
  ) THEN
    CREATE POLICY "Participants can update last_read"
    ON public.conversations
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = asker_id OR auth.uid() = doer_id)
    WITH CHECK (auth.uid() = asker_id OR auth.uid() = doer_id);
  END IF;
END $$;

-- Enable realtime for conversations (for read receipt updates)
ALTER TABLE public.conversations REPLICA IDENTITY FULL;
DO $$ BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;
