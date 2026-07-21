-- Push-notification device registry.
-- Stores one row per (user, FCM token). A user may have several devices.
-- Idempotent: this table was originally created out-of-band, so every
-- statement is written to be safe to re-run against an existing database.

CREATE TABLE IF NOT EXISTS user_devices (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  fcm_token   text NOT NULL,
  platform    text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, fcm_token)
);

-- Columns added after the initial out-of-band creation.
ALTER TABLE user_devices ADD COLUMN IF NOT EXISTS platform   text;
ALTER TABLE user_devices ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

-- Fast lookup by user_id when fanning out notifications.
CREATE INDEX IF NOT EXISTS idx_user_devices_user_id ON user_devices(user_id);

-- The same physical device (token) should only ever belong to one user; if it
-- reappears under a new user, the old mapping should be replaced. A unique
-- index on fcm_token lets the backend upsert cleanly and keeps prunes simple.
-- First collapse any pre-existing duplicates (keep the most recent mapping),
-- otherwise creating the unique index would fail.
DELETE FROM user_devices a
USING user_devices b
WHERE a.fcm_token = b.fcm_token
  AND (a.updated_at < b.updated_at
       OR (a.updated_at = b.updated_at AND a.ctid < b.ctid));

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_devices_fcm_token ON user_devices(fcm_token);

-- Row-level security: users manage only their own device tokens.
ALTER TABLE user_devices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own devices" ON user_devices;
CREATE POLICY "Users manage own devices"
  ON user_devices
  FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Service role (Edge Functions / backend) can read + prune all tokens.
DROP POLICY IF EXISTS "Service role can read all" ON user_devices;
CREATE POLICY "Service role full access"
  ON user_devices
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
