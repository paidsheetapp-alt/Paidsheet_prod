-- OTP brute-force hardening (2026-07-26)
-- Adds a per-code failed-attempt counter so a single issued OTP can be guessed
-- only a few times before it is burned. Combined with the per-IP + per-email
-- send rate limits, this makes the 6-digit code space effectively unguessable.
-- Idempotent.

ALTER TABLE public.otp_codes
  ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0;
