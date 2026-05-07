-- Role on profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT CHECK (role IN ('asker','doer','both'));

-- Tasks
CREATE TABLE public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asker_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  base_amount NUMERIC(10,2) NOT NULL CHECK (base_amount >= 0),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','assigned','completed','cancelled')),
  accepted_bid_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Tasks viewable by authenticated" ON public.tasks FOR SELECT TO authenticated USING (true);
CREATE POLICY "Asker can insert own tasks" ON public.tasks FOR INSERT TO authenticated WITH CHECK (auth.uid() = asker_id);
CREATE POLICY "Asker can update own tasks" ON public.tasks FOR UPDATE TO authenticated USING (auth.uid() = asker_id);
CREATE TRIGGER tasks_updated_at BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Bids
CREATE TABLE public.bids (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  doer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount NUMERIC(10,2) NOT NULL CHECK (amount >= 0),
  message TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (task_id, doer_id)
);
ALTER TABLE public.bids ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Bids visible to doer or task asker" ON public.bids FOR SELECT TO authenticated
  USING (auth.uid() = doer_id OR auth.uid() IN (SELECT asker_id FROM public.tasks WHERE id = task_id));
CREATE POLICY "Doer can insert own bid" ON public.bids FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = doer_id
    AND amount >= (SELECT base_amount FROM public.tasks WHERE id = task_id)
    AND (SELECT status FROM public.tasks WHERE id = task_id) = 'open'
    AND (SELECT asker_id FROM public.tasks WHERE id = task_id) <> auth.uid());

-- Conversations
CREATE TABLE public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL UNIQUE REFERENCES public.tasks(id) ON DELETE CASCADE,
  bid_id UUID NOT NULL REFERENCES public.bids(id) ON DELETE CASCADE,
  asker_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  doer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Conversation visible to participants" ON public.conversations FOR SELECT TO authenticated
  USING (auth.uid() = asker_id OR auth.uid() = doer_id);

-- Helper
CREATE OR REPLACE FUNCTION public.is_conversation_participant(_conv UUID, _user UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.conversations WHERE id = _conv AND (asker_id = _user OR doer_id = _user));
$$;

-- Messages
CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content TEXT,
  image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (content IS NOT NULL OR image_url IS NOT NULL)
);
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Messages visible to conversation participants" ON public.messages FOR SELECT TO authenticated
  USING (public.is_conversation_participant(conversation_id, auth.uid()));
CREATE POLICY "Participants can send messages" ON public.messages FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = sender_id AND public.is_conversation_participant(conversation_id, auth.uid()));

-- Accept bid function
CREATE OR REPLACE FUNCTION public.accept_bid(_bid_id UUID)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_task_id UUID; v_asker UUID; v_doer UUID; v_status TEXT; v_conv UUID;
BEGIN
  SELECT b.task_id, t.asker_id, b.doer_id, t.status
    INTO v_task_id, v_asker, v_doer, v_status
  FROM public.bids b JOIN public.tasks t ON t.id = b.task_id
  WHERE b.id = _bid_id;
  IF v_task_id IS NULL THEN RAISE EXCEPTION 'Bid not found'; END IF;
  IF v_asker <> auth.uid() THEN RAISE EXCEPTION 'Only the asker can accept'; END IF;
  IF v_status <> 'open' THEN RAISE EXCEPTION 'Task is not open'; END IF;

  UPDATE public.bids SET status = 'accepted' WHERE id = _bid_id;
  UPDATE public.bids SET status = 'rejected' WHERE task_id = v_task_id AND id <> _bid_id;
  UPDATE public.tasks SET status = 'assigned', accepted_bid_id = _bid_id WHERE id = v_task_id;

  INSERT INTO public.conversations (task_id, bid_id, asker_id, doer_id)
  VALUES (v_task_id, _bid_id, v_asker, v_doer)
  RETURNING id INTO v_conv;
  RETURN v_conv;
END;
$$;

-- Realtime
ALTER TABLE public.messages REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER TABLE public.bids REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.bids;
ALTER TABLE public.tasks REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.tasks;

-- Storage bucket for chat images
INSERT INTO storage.buckets (id, name, public) VALUES ('chat-images', 'chat-images', true)
ON CONFLICT (id) DO NOTHING;
CREATE POLICY "Chat images public read" ON storage.objects FOR SELECT USING (bucket_id = 'chat-images');
CREATE POLICY "Auth users upload chat images" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'chat-images' AND auth.uid()::text = (storage.foldername(name))[1]);