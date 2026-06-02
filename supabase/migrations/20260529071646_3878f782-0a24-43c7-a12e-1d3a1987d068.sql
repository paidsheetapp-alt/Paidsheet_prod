-- Notifications table
CREATE TABLE public.notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user_created ON public.notifications(user_id, created_at DESC);
CREATE INDEX idx_notifications_user_unread ON public.notifications(user_id) WHERE read = false;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view their notifications"
ON public.notifications FOR SELECT TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users update their notifications"
ON public.notifications FOR UPDATE TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users delete their notifications"
ON public.notifications FOR DELETE TO authenticated
USING (auth.uid() = user_id);

-- (No INSERT policy — only triggers/service_role insert)

ALTER TABLE public.notifications REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

-- Trigger: new bid → notify asker
CREATE OR REPLACE FUNCTION public.notify_new_bid()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_asker UUID; v_title TEXT; v_doer_name TEXT;
BEGIN
  SELECT asker_id, title INTO v_asker, v_title FROM public.tasks WHERE id = NEW.task_id;
  SELECT full_name INTO v_doer_name FROM public.profiles WHERE id = NEW.doer_id;
  IF v_asker IS NOT NULL AND v_asker <> NEW.doer_id THEN
    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (v_asker, 'new_bid',
      'New bid on "' || v_title || '"',
      COALESCE(v_doer_name, 'A doer') || ' bid ₹' || NEW.amount::text,
      '/task/' || NEW.task_id::text);
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_notify_new_bid
AFTER INSERT ON public.bids
FOR EACH ROW EXECUTE FUNCTION public.notify_new_bid();

-- Trigger: bid accepted → notify doer
CREATE OR REPLACE FUNCTION public.notify_bid_accepted()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_title TEXT;
BEGIN
  IF NEW.status = 'accepted' AND OLD.status <> 'accepted' THEN
    SELECT title INTO v_title FROM public.tasks WHERE id = NEW.task_id;
    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (NEW.doer_id, 'bid_accepted',
      '🎉 Your bid was accepted!',
      'For "' || COALESCE(v_title, 'a task') || '" — start chatting now',
      '/task/' || NEW.task_id::text);
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_notify_bid_accepted
AFTER UPDATE ON public.bids
FOR EACH ROW EXECUTE FUNCTION public.notify_bid_accepted();

-- Trigger: new message → notify the other participant
CREATE OR REPLACE FUNCTION public.notify_new_message()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_asker UUID; v_doer UUID; v_recipient UUID; v_sender_name TEXT; v_preview TEXT;
BEGIN
  SELECT asker_id, doer_id INTO v_asker, v_doer FROM public.conversations WHERE id = NEW.conversation_id;
  v_recipient := CASE WHEN NEW.sender_id = v_asker THEN v_doer ELSE v_asker END;
  IF v_recipient IS NULL THEN RETURN NEW; END IF;
  SELECT full_name INTO v_sender_name FROM public.profiles WHERE id = NEW.sender_id;
  v_preview := CASE WHEN NEW.image_url IS NOT NULL THEN '📷 Photo' ELSE LEFT(COALESCE(NEW.content, ''), 80) END;
  INSERT INTO public.notifications (user_id, type, title, body, link)
  VALUES (v_recipient, 'new_message',
    COALESCE(v_sender_name, 'Someone') || ' sent a message',
    v_preview,
    '/chat/' || NEW.conversation_id::text);
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_notify_new_message
AFTER INSERT ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.notify_new_message();