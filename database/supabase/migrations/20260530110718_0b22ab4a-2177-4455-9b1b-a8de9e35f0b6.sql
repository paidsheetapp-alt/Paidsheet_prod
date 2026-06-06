ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'other';
CREATE INDEX IF NOT EXISTS idx_tasks_category_status ON public.tasks (category, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_status_created ON public.tasks (status, created_at DESC);