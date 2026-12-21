-- Trovayro catalogue storage. Observations are append-only; never fabricate
-- checkout-confirmed prices, identity or permission.
CREATE TABLE IF NOT EXISTS products (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, variant TEXT NOT NULL,
 category TEXT NOT NULL, search_text TEXT NOT NULL,
 gtin TEXT UNIQUE, mpn TEXT, identity_state TEXT NOT NULL CHECK(identity_state IN ('research','verified')),
 editorial_approved INTEGER NOT NULL DEFAULT 0 CHECK(editorial_approved IN (0,1)),
 payload TEXT NOT NULL CHECK(json_valid(payload)), created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS product_category ON products(category,id);
CREATE TABLE IF NOT EXISTS offer_observations (
 id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id),
 retailer_key TEXT NOT NULL, retrieved_at TEXT NOT NULL, observed_at TEXT,
 evidence_state TEXT NOT NULL CHECK(evidence_state IN ('research','authorized')),
 payload TEXT NOT NULL CHECK(json_valid(payload))
);
CREATE INDEX IF NOT EXISTS offer_product_freshness ON offer_observations(product_id,retailer_key,retrieved_at DESC,id DESC);
CREATE TABLE IF NOT EXISTS review_observations (
 id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id),
 review_group TEXT NOT NULL, observed_at TEXT NOT NULL,
 payload TEXT NOT NULL CHECK(json_valid(payload))
);
CREATE INDEX IF NOT EXISTS review_product ON review_observations(product_id,review_group,observed_at DESC);
CREATE TABLE IF NOT EXISTS promotion_observations (
 id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id),
 merchant_key TEXT NOT NULL, observed_at TEXT NOT NULL, valid_until TEXT,
 state TEXT NOT NULL CHECK(state IN ('unverified','verified','expired')),
 payload TEXT NOT NULL CHECK(json_valid(payload))
);
CREATE INDEX IF NOT EXISTS promotion_product ON promotion_observations(product_id,state,valid_until);
CREATE TABLE IF NOT EXISTS ingest_runs (
 id TEXT PRIMARY KEY, source_kind TEXT NOT NULL, created_at TEXT NOT NULL,
 accepted INTEGER NOT NULL, rejected INTEGER NOT NULL, note TEXT NOT NULL
);
