-- Preserve existing user IDs and foreign keys; restrict the commercial profile at authorization time.
ALTER TABLE users ADD COLUMN commercial_only INTEGER NOT NULL DEFAULT 0 CHECK(commercial_only IN (0,1));
