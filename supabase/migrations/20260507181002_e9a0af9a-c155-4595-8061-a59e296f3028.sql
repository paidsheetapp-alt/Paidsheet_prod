REVOKE EXECUTE ON FUNCTION public.is_conversation_participant(UUID, UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.accept_bid(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_bid(UUID) TO authenticated;

DROP POLICY IF EXISTS "Chat images public read" ON storage.objects;
CREATE POLICY "Chat images readable by authenticated" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'chat-images');