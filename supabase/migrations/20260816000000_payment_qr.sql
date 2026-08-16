-- Payment QR code on profiles.
-- Users upload a Google Pay / UPI QR image so counterparties can pay them after
-- a task is done. The image lives in the public `avatars` bucket under
-- {user_id}/qr/{file} (folder[1] = auth.uid(), so existing owner-scoped write
-- policies apply). Only the URL is stored here.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS payment_qr_url TEXT;

-- SELECT on profiles is column-scoped for `authenticated` (see the RLS lockdown
-- migration). Re-grant the full readable set including the new column so both the
-- owner and counterparties can read it.
GRANT SELECT (id, full_name, year, branch, roll_number, avatar_url, bio, role, payment_qr_url, created_at, updated_at)
  ON public.profiles TO authenticated;
