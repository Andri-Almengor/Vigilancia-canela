CREATE TABLE device_credentials (
 device_id uuid PRIMARY KEY REFERENCES devices(id) ON DELETE CASCADE,
 token_hash text NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz
);
