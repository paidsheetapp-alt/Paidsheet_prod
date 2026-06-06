-- Fix foreign key constraints for custom auth
-- Drop FK constraints that reference the 'users' table (which doesn't have our custom auth users)

-- Drop FK on profiles.id
ALTER TABLE public.profiles 
DROP CONSTRAINT IF EXISTS profiles_id_fkey;

-- Drop FK on tasks.asker_id
ALTER TABLE public.tasks 
DROP CONSTRAINT IF EXISTS tasks_asker_id_fkey;

-- Drop FK on tasks.accepted_bid_id (if it exists)
ALTER TABLE public.tasks 
DROP CONSTRAINT IF EXISTS tasks_accepted_bid_id_fkey;

-- Drop FK on bids.task_id
ALTER TABLE public.bids 
DROP CONSTRAINT IF EXISTS bids_task_id_fkey;

-- Drop FK on bids.doer_id
ALTER TABLE public.bids 
DROP CONSTRAINT IF EXISTS bids_doer_id_fkey;

-- Drop FK on conversations
ALTER TABLE public.conversations 
DROP CONSTRAINT IF EXISTS conversations_task_id_fkey;

ALTER TABLE public.conversations 
DROP CONSTRAINT IF EXISTS conversations_asker_id_fkey;

ALTER TABLE public.conversations 
DROP CONSTRAINT IF EXISTS conversations_doer_id_fkey;

-- Disable RLS on all tables (we handle auth in the backend)
ALTER TABLE public.profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.bids DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.ratings DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_codes DISABLE ROW LEVEL SECURITY;
