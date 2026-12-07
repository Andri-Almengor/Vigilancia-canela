-- The single owner may opt in to one high-entropy emergency code.
ALTER TABLE owner ADD COLUMN recovery_hash text UNIQUE;
ALTER TABLE owner ADD COLUMN recovery_created_at timestamptz;
