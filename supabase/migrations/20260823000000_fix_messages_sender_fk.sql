-- Fix messages.sender_id FK for custom auth (2026-08-23)
--
-- The custom-auth migration (20260605_fix_fk_constraints.sql) dropped every
-- auth.users FK from profiles/tasks/bids/conversations, but MISSED messages.
-- Since we no longer populate auth.users, messages.sender_id -> auth.users(id)
-- rejects every insert with a foreign-key violation ("insert or update on table
-- messages violates foreign key constraint messages_sender_id_fkey").
--
-- Drop the stale auth.users FK and re-point sender_id at profiles(id), which is
-- where our custom-auth user rows actually live. Every sender has a profile, so
-- this keeps real referential integrity instead of just removing the check.

ALTER TABLE public.messages
  DROP CONSTRAINT IF EXISTS messages_sender_id_fkey;

ALTER TABLE public.messages
  ADD CONSTRAINT messages_sender_id_fkey
  FOREIGN KEY (sender_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
