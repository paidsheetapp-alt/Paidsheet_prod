-- ============================================================================
-- PaidSheet — FULL DATA RESET for Play Store launch
-- Target project: rlmkekeoxqdnulkqdaza  (VERIFY this is the project before running!)
--
-- WHAT THIS DOES (IRREVERSIBLE):
--   * Deletes every row of app data (tasks, bids, chats, profiles, ratings, etc.)
--   * Deletes every login/email account (auth.users) so no signups remain
--   * Deletes uploaded avatars and chat images from storage
--
-- WHAT IT KEEPS:
--   * Your schema/tables, RLS policies, functions, triggers, buckets — structure
--     is untouched. Only the DATA is cleared. The app keeps working; it's just empty.
--
-- HOW TO RUN: Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
-- ============================================================================

BEGIN;

-- 1) Wipe all application data. CASCADE handles FK order automatically.
TRUNCATE TABLE
  public.bids,
  public.blocked_users,
  public.conversations,
  public.email_send_log,
  public.email_send_state,
  public.email_unsubscribe_tokens,
  public.messages,
  public.notifications,
  public.otp_codes,
  public.profiles,
  public.ratings,
  public.reports,
  public.suppressed_emails,
  public.tasks,
  public.user_devices
RESTART IDENTITY CASCADE;

-- 2) Delete every login/email account. This is what removes "accounts already made".
--    (Cascades into any auth-owned rows: identities, sessions, refresh tokens, etc.)
DELETE FROM auth.users;

-- NOTE: Storage files (avatars, chat-images) CANNOT be deleted from SQL — Supabase
-- blocks direct deletes on storage.objects (storage.protect_delete trigger). They
-- are cleared separately via the Storage API. See scripts/reset-storage.mjs.

COMMIT;

-- 4) Sanity check — every count below should be 0.
SELECT 'auth.users'   AS table, count(*) FROM auth.users
UNION ALL SELECT 'profiles',      count(*) FROM public.profiles
UNION ALL SELECT 'tasks',         count(*) FROM public.tasks
UNION ALL SELECT 'bids',          count(*) FROM public.bids
UNION ALL SELECT 'conversations', count(*) FROM public.conversations
UNION ALL SELECT 'messages',      count(*) FROM public.messages
UNION ALL SELECT 'storage files', count(*) FROM storage.objects
         WHERE bucket_id IN ('avatars','chat-images');
