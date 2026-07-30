-- Notification preferences (2026-07-26)
-- Lets users opt out of the "new task posted" broadcast so notify-new-task no
-- longer blasts every doer. Default true (opt-out, not opt-in). Idempotent.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS notify_new_tasks boolean NOT NULL DEFAULT true;

-- Column is readable/writable under the existing per-user profile policies;
-- expose it to authenticated in the column grant established by the lockdown.
GRANT SELECT (notify_new_tasks) ON public.profiles TO authenticated;
