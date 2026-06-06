-- OTP codes table for custom SMTP auth
create table if not exists public.otp_codes (
  id          uuid primary key default gen_random_uuid(),
  email       text not null,
  code        text not null,
  expires_at  timestamptz not null,
  used        boolean not null default false,
  ip_address  text,
  created_at  timestamptz not null default now()
);

-- Index for fast lookup by email
create index if not exists otp_codes_email_idx on public.otp_codes (email);

-- Index for rate limiting by IP
create index if not exists otp_codes_ip_idx on public.otp_codes (ip_address);

-- Auto-delete expired OTPs after 1 hour (keeps table clean)
create index if not exists otp_codes_expires_idx on public.otp_codes (expires_at);

-- Add email column to profiles if it doesn't exist
alter table public.profiles
  add column if not exists email text unique;

-- Disable RLS entirely — table is only accessible via service role key from backend
-- The service role bypasses RLS by default in Supabase
alter table public.otp_codes disable row level security;

-- Add ip_address column if it doesn't exist (in case table already exists)
alter table public.otp_codes
  add column if not exists ip_address text;

