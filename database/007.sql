-- Public identifiers are separate from the session credential and its HMAC.
ALTER TABLE sessions ADD COLUMN public_id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE sessions ADD CONSTRAINT sessions_public_id_unique UNIQUE(public_id);
