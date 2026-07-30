-- ==========================================
-- NOTIFICATION WEBHOOKS SETUP INSTRUCTIONS
-- ==========================================
--
-- PaidSheet push notifications are fanned out by FOUR Supabase Edge Functions,
-- each triggered by a Database Webhook. Set these up via the Supabase Dashboard
-- (Database > Webhooks) — or the CLI — after deploying the functions.
--
-- All four functions share supabase/functions/_shared/fcm.ts, which signs a
-- Google service-account JWT from the FCM_SERVICE_ACCOUNT secret and calls the
-- FCM HTTP v1 API. (The legacy FCM_SERVER_KEY is NOT used anymore.)

-- ------------------------------------------------------------------
-- 1. Deploy the edge functions (Supabase CLI):
--
--    supabase functions deploy notify-new-task
--    supabase functions deploy notify-bid-placed
--    supabase functions deploy notify-bid-accepted
--    supabase functions deploy notify-chat
--
-- 2. Set the FCM service-account secret (paste the full service-account JSON):
--
--    supabase secrets set FCM_SERVICE_ACCOUNT="$(cat service-account.json)"
--
--    (The functions also rely on the auto-provided SUPABASE_URL and
--     SUPABASE_SERVICE_ROLE_KEY secrets.)
-- ------------------------------------------------------------------

-- Create the following FOUR webhooks (Database > Webhooks). For each:
--   Type: Supabase Edge Function, Method: POST.

-- Webhook 1: Notify Task Posted
--   Table: tasks   Events: Insert
--   Edge Function: notify-new-task

-- Webhook 2: Notify Bid Placed
--   Table: bids    Events: Insert
--   Edge Function: notify-bid-placed

-- Webhook 3: Notify Bid Accepted
--   Table: bids    Events: Update
--   Edge Function: notify-bid-accepted
--   (Recommended condition: only fire when status changes to 'accepted'.)

-- Webhook 4: Notify Chat Message
--   Table: messages   Events: Insert
--   Edge Function: notify-chat
--   (Delivers to the OTHER conversation participant. Push-only by design —
--    per-message emails would be too noisy.)
