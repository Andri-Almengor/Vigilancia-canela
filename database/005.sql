-- A subscription is linked to an authenticated owner session; logout/expiry removes it.
CREATE TABLE push_subscriptions (
 endpoint text PRIMARY KEY CHECK(length(endpoint) BETWEEN 10 AND 2048),
 session_hash text NOT NULL REFERENCES sessions(token_hash) ON DELETE CASCADE,
 p256dh text NOT NULL,
 auth_secret text NOT NULL,
 motion boolean NOT NULL,
 sound boolean NOT NULL,
 presence boolean NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_session_idx ON push_subscriptions(session_hash);
