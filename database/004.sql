ALTER TABLE usage_sessions ADD COLUMN relay_bytes bigint NOT NULL DEFAULT 0 CHECK(relay_bytes>=0);
CREATE INDEX usage_sessions_updated ON usage_sessions(updated_at);
