-- Optional telemetry tables. Does not modify existing CareerPilot accounts.
-- Run manually on the shared database only when ready to enable collection.
BEGIN;
CREATE TABLE IF NOT EXISTS careerpilot_admin_keys (
  fingerprint text PRIMARY KEY CHECK (fingerprint ~ '^[a-f0-9]{64}$'),
  user_id text NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  provider text NOT NULL,
  last_four text NOT NULL CHECK (length(last_four) = 4),
  first_seen timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS careerpilot_admin_usage (
  provider text NOT NULL,
  event_id text NOT NULL,
  user_id text NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  model text NOT NULL,
  input_tokens bigint NOT NULL CHECK(input_tokens >= 0),
  output_tokens bigint NOT NULL CHECK(output_tokens >= 0),
  cost_usd numeric(18,8) CHECK(cost_usd >= 0),
  key_fingerprint text REFERENCES careerpilot_admin_keys(fingerprint),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(provider, event_id)
);
CREATE INDEX IF NOT EXISTS careerpilot_admin_usage_user_time ON careerpilot_admin_usage(user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS careerpilot_admin_keys_user ON careerpilot_admin_keys(user_id);
COMMIT;
