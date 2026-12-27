-- Existing totals have no daily detail. Attribute once to last reported date, not to today.
ALTER TABLE usage_sessions ADD COLUMN direct_bytes bigint NOT NULL DEFAULT 0 CHECK(direct_bytes>=0);
CREATE TABLE usage_daily (
 day date NOT NULL,
 session_id uuid NOT NULL REFERENCES usage_sessions(id) ON DELETE CASCADE,
 received bigint NOT NULL CHECK(received>=0),
 sent bigint NOT NULL CHECK(sent>=0),
 relay bigint NOT NULL CHECK(relay>=0),
 direct bigint NOT NULL CHECK(direct>=0),
 CHECK(relay+direct<=received+sent),
 PRIMARY KEY(day,session_id)
);
INSERT INTO usage_daily(day,session_id,received,sent,relay,direct)
SELECT (updated_at AT TIME ZONE 'America/Costa_Rica')::date,id,bytes_received,bytes_sent,least(relay_bytes,bytes_received+bytes_sent),0
FROM usage_sessions WHERE bytes_received+bytes_sent>0;
