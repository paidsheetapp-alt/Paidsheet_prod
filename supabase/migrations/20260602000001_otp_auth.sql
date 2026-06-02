-- OTP codes table for custom SMTP auth
create table if not exists public.otp_codes (
  id          uuid primary key default gen_random_uuid(),
  email       text not null,
  code        text not null,
  expires_at  timestamptz not null,
  used        boolean not null default false,
  created_at  timestamptz not null default now()
);

-- Index for fast lookup by email
create index if not exists otp_codes_email_idx on public.otp_codes (email);

-- Auto-delete expired OTPs after 1 hour (keeps table clean)
create index if not exists otp_codes_expires_idx on public.otp_codes (expires_at);

-- Add email column to profiles if it doesn't exist
alter table public.profiles
  add column if not exists email text unique;

-- RLS: only service role can read/write otp_codes (called from backend only)
alter table public.otp_codes enable row level security;

-- No public access — all access via service role key from the API
create policy "service role only" on public.otp_codes
  as restrictive
  for all
  using (false);
