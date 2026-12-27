CREATE TABLE owner (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  username text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE TABLE devices (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  video boolean NOT NULL,
  microphone boolean NOT NULL,
  speaker boolean NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  primary_audio boolean NOT NULL DEFAULT false CHECK(NOT primary_audio OR speaker),
  last_seen_at timestamptz,
  registered_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_primary_audio ON devices(primary_audio) WHERE primary_audio;
CREATE TABLE activity (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  device_id uuid REFERENCES devices(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activity_date ON activity(created_at DESC);
CREATE TABLE usage_sessions (
  id uuid PRIMARY KEY,
  device_id uuid REFERENCES devices(id) ON DELETE SET NULL,
  bytes_received bigint NOT NULL DEFAULT 0 CHECK(bytes_received>=0),
  bytes_sent bigint NOT NULL DEFAULT 0 CHECK(bytes_sent>=0),
  started_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
