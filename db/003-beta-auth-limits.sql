-- Persistent, bounded beta password-check windows. Keys are a constant
-- global identifier or a SHA-256 HMAC of the Cloudflare client IP.
-- No credentials, guesses or raw IP addresses are stored.
CREATE TABLE IF NOT EXISTS search_beta_auth_limits (
 bucket TEXT PRIMARY KEY,
 attempts INTEGER NOT NULL CHECK(attempts>=0),
 expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS beta_auth_expiry ON search_beta_auth_limits(expires_at);

-- Independent random key: never derive an IP pseudonym from the beta
-- password (which would create an offline password-guessing verifier).
CREATE TABLE IF NOT EXISTS search_beta_auth_config (
 id TEXT PRIMARY KEY CHECK(id='pilot'),
 ip_key TEXT NOT NULL CHECK(length(ip_key)=64)
);
INSERT INTO search_beta_auth_config(id,ip_key) VALUES('pilot',lower(hex(randomblob(32)))) ON CONFLICT(id) DO NOTHING;
