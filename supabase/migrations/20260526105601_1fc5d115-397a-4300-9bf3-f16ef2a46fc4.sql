
-- 1) Profiles: restrict SELECT
DROP POLICY IF EXISTS "Profiles are viewable by authenticated users" ON public.profiles;

CREATE POLICY "Profiles viewable to self and related users"
ON public.profiles
FOR SELECT
TO authenticated
USING (
  auth.uid() = id
  OR EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE (c.asker_id = auth.uid() AND c.doer_id = profiles.id)
       OR (c.doer_id = auth.uid() AND c.asker_id = profiles.id)
  )
  OR EXISTS (
    SELECT 1 FROM public.bids b
    JOIN public.tasks t ON t.id = b.task_id
    WHERE (b.doer_id = profiles.id AND t.asker_id = auth.uid())
       OR (t.asker_id = profiles.id AND b.doer_id = auth.uid())
  )
);

-- 2) Lock down SECURITY DEFINER email helpers + set search_path
ALTER FUNCTION public.delete_email(text, bigint) SET search_path = public, pgmq;
ALTER FUNCTION public.enqueue_email(text, jsonb) SET search_path = public, pgmq;
ALTER FUNCTION public.move_to_dlq(text, text, bigint, jsonb) SET search_path = public, pgmq;
ALTER FUNCTION public.read_email_batch(text, integer, integer) SET search_path = public, pgmq;

REVOKE EXECUTE ON FUNCTION public.delete_email(text, bigint) FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.enqueue_email(text, jsonb) FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb) FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.read_email_batch(text, integer, integer) FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.accept_bid(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_conversation_participant(uuid, uuid) FROM anon, authenticated, PUBLIC;

GRANT EXECUTE ON FUNCTION public.delete_email(text, bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.enqueue_email(text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.read_email_batch(text, integer, integer) TO service_role;

-- 3) chat-images: make private, scope reads to conversation participants, owner-only delete/update
UPDATE storage.buckets SET public = false WHERE id = 'chat-images';

DROP POLICY IF EXISTS "Chat images readable by authenticated" ON storage.objects;

CREATE POLICY "Chat images readable by conversation participants"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'chat-images'
  AND public.is_conversation_participant(
    ((storage.foldername(name))[2])::uuid,
    auth.uid()
  )
);

CREATE POLICY "Users can delete their own chat images"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'chat-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "Users can update their own chat images"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'chat-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
  bucket_id = 'chat-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- 4) Realtime: require authentication to subscribe to channels.
-- realtime.messages is Supabase-managed. On hosted projects RLS is already
-- enabled there and the migration role can't run ALTER TABLE on it (ownership),
-- so attempt-and-skip that one statement; policy creation below is supported.
DO $$
BEGIN
  ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'realtime.messages RLS already managed by platform — skipping ENABLE';
END $$;

DROP POLICY IF EXISTS "Authenticated can subscribe to realtime" ON realtime.messages;
CREATE POLICY "Authenticated can subscribe to realtime"
ON realtime.messages
FOR SELECT
TO authenticated
USING (true);
