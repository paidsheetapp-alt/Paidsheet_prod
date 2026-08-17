-- Fix: chat broke with "permission denied for function is_conversation_participant"
--
-- Migration 20260526105601 over-revoked EXECUTE on this helper from `authenticated`
-- (it should only be kept from anon/PUBLIC). The messages SELECT/INSERT RLS policies
-- and the chat-images storage read policy call this function as the `authenticated`
-- role, so authenticated users could no longer read or send messages.
--
-- The function is SECURITY DEFINER and only returns a boolean scoped to its args,
-- so granting EXECUTE to authenticated is safe.

REVOKE EXECUTE ON FUNCTION public.is_conversation_participant(uuid, uuid) FROM anon, PUBLIC;
GRANT  EXECUTE ON FUNCTION public.is_conversation_participant(uuid, uuid) TO authenticated;
