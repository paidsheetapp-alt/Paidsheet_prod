-- Remove the permissive "true" SELECT policy on messages (participant policy stays)
DROP POLICY IF EXISTS "Authenticated can subscribe to realtime" ON public.messages;

-- Add a strict INSERT policy on conversations so direct client inserts are tightly scoped.
-- (accept_bid runs as SECURITY DEFINER and bypasses this; this guards any client-side path.)
CREATE POLICY "Asker can create conversation for own accepted bid"
ON public.conversations
FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = asker_id
  AND EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = conversations.task_id AND t.asker_id = auth.uid()
  )
  AND EXISTS (
    SELECT 1 FROM public.bids b
    WHERE b.id = conversations.bid_id
      AND b.task_id = conversations.task_id
      AND b.doer_id = conversations.doer_id
      AND b.status = 'accepted'
  )
);