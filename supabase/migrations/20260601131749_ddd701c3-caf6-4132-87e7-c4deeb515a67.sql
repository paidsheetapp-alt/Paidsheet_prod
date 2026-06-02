-- Remove permissive realtime SELECT policy on messages; participant-scoped policy is sufficient
DROP POLICY IF EXISTS "Authenticated can subscribe to realtime" ON public.messages;

-- Restrict realtime channel topic subscriptions
DROP POLICY IF EXISTS "Authenticated users can receive broadcasts" ON realtime.messages;
DROP POLICY IF EXISTS "Authenticated users can subscribe" ON realtime.messages;
DROP POLICY IF EXISTS "Allow authenticated realtime" ON realtime.messages;
DROP POLICY IF EXISTS "Authenticated can use realtime" ON realtime.messages;

CREATE POLICY "Scoped realtime topic access"
ON realtime.messages
FOR SELECT
TO authenticated
USING (
  CASE
    WHEN realtime.topic() LIKE 'chat-room-%' THEN
      public.is_conversation_participant(
        NULLIF(substring(realtime.topic() from 11), '')::uuid,
        (SELECT auth.uid())
      )
    ELSE true
  END
);