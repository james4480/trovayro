-- Private pilot budget; never automatically renews. 100 uncached calls maximum,
-- 10 / UTC day. A single bounded lease permits one provider request at a time.
CREATE TABLE IF NOT EXISTS search_beta_budget (
 id TEXT PRIMARY KEY CHECK(id='pilot'),
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 max_calls INTEGER NOT NULL CHECK(max_calls BETWEEN 1 AND 100),
 max_daily INTEGER NOT NULL CHECK(max_daily BETWEEN 1 AND 10),
 used INTEGER NOT NULL DEFAULT 0 CHECK(used>=0),
 day_key TEXT NOT NULL DEFAULT '',
 day_used INTEGER NOT NULL DEFAULT 0 CHECK(day_used>=0),
 active_id TEXT,
 active_until INTEGER NOT NULL DEFAULT 0,
 est_usd_micros INTEGER NOT NULL DEFAULT 0 CHECK(est_usd_micros>=0)
);
INSERT INTO search_beta_budget(id,enabled,max_calls,max_daily) VALUES('pilot',1,100,10) ON CONFLICT(id) DO NOTHING;
CREATE TABLE IF NOT EXISTS search_beta_cache (
 cache_key TEXT PRIMARY KEY,
 expires_at INTEGER NOT NULL,
 payload TEXT NOT NULL CHECK(json_valid(payload))
);
CREATE INDEX IF NOT EXISTS beta_cache_expiry ON search_beta_cache(expires_at);
CREATE TABLE IF NOT EXISTS search_beta_usage (
 request_id TEXT PRIMARY KEY,
 created_at TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('reserved','success','failed')),
 input_tokens INTEGER,
 output_tokens INTEGER,
 search_calls INTEGER,
 est_usd_micros INTEGER
);
