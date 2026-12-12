CREATE TABLE IF NOT EXISTS shop_listings (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('draft', 'published', 'archived')),
  revision INTEGER NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  document TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS shop_listings_status ON shop_listings(status, updated_at DESC);

CREATE TABLE IF NOT EXISTS shop_orders (
  session_id TEXT PRIMARY KEY,
  received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  total_cents INTEGER NOT NULL,
  document TEXT NOT NULL
);
