CREATE TABLE station_pairings (
 id uuid PRIMARY KEY,
 claim_hash text NOT NULL UNIQUE,
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 80),
 video boolean NOT NULL,
 microphone boolean NOT NULL,
 speaker boolean NOT NULL,
 CHECK(video OR microphone OR speaker),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '5 minutes',
 approved_by text REFERENCES sessions(token_hash) ON DELETE CASCADE
);
CREATE INDEX station_pairings_expiry ON station_pairings(expires_at);
