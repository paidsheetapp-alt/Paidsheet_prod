-- FCM push webhooks.
--
-- These fire the notify-* Edge Functions (which send FCM push) on the same DB
-- events the in-app `notifications` triggers use. We implement them with pg_net
-- rather than the dashboard "Database Webhooks" feature so they live in version
-- control and apply via `supabase db push` on any environment.
--
-- The payload mirrors Supabase's native webhook shape
-- ({type, table, schema, record, old_record}) so the functions read it unchanged.
--
-- The Authorization bearer is the project ANON key. That key is public (it ships
-- inside the mobile app), and the notify-* functions run with verify_jwt=true —
-- a valid anon JWT satisfies that check. net.http_post is async (fire-and-forget
-- via the pg_net background worker) so it never blocks the writing transaction.

CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE OR REPLACE FUNCTION public.fcm_notify()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  fn   text := TG_ARGV[0];
  url  text := 'https://rlmkekeoxqdnulkqdaza.supabase.co/functions/v1/' || fn;
  anon text := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJsbWtla2VveHFkbnVsa3FkYXphIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY0MzMzMjEsImV4cCI6MjEwMjAwOTMyMX0.QHAtm8eOPYYNwsJXIvylG3I6AXFnB9DvWeJrqmfsNtY';
BEGIN
  PERFORM net.http_post(
    url     := url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || anon
    ),
    body    := jsonb_build_object(
      'type',       TG_OP,
      'table',      TG_TABLE_NAME,
      'schema',     TG_TABLE_SCHEMA,
      'record',     to_jsonb(NEW),
      'old_record', CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE NULL END
    )
  );
  RETURN NEW;
END;
$$;

-- New task posted → notify eligible doers
DROP TRIGGER IF EXISTS fcm_new_task ON public.tasks;
CREATE TRIGGER fcm_new_task AFTER INSERT ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.fcm_notify('notify-new-task');

-- New bid placed → notify the task's asker
DROP TRIGGER IF EXISTS fcm_new_bid ON public.bids;
CREATE TRIGGER fcm_new_bid AFTER INSERT ON public.bids
FOR EACH ROW EXECUTE FUNCTION public.fcm_notify('notify-bid-placed');

-- Bid accepted (status → 'accepted') → notify the winning doer
DROP TRIGGER IF EXISTS fcm_bid_accepted ON public.bids;
CREATE TRIGGER fcm_bid_accepted AFTER UPDATE ON public.bids
FOR EACH ROW EXECUTE FUNCTION public.fcm_notify('notify-bid-accepted');

-- New chat message → notify the other participant
DROP TRIGGER IF EXISTS fcm_new_message ON public.messages;
CREATE TRIGGER fcm_new_message AFTER INSERT ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.fcm_notify('notify-chat');
