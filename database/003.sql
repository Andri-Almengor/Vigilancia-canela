ALTER TABLE device_credentials ADD COLUMN expires_at timestamptz;
UPDATE device_credentials SET expires_at=created_at+interval '30 days';
ALTER TABLE device_credentials ALTER COLUMN expires_at SET NOT NULL;
ALTER TABLE device_credentials ALTER COLUMN expires_at SET DEFAULT (now()+interval '30 days');
