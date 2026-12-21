-- ============================================================
-- RentUp Tenant Self-Service Portal — Additive D1 Migration
-- Safe & non-destructive: does NOT alter or drop existing columns/rows.
-- ============================================================

-- 1. Add shareable token columns to rooms
ALTER TABLE rooms ADD COLUMN share_token TEXT;
ALTER TABLE rooms ADD COLUMN share_enabled INTEGER NOT NULL DEFAULT 1;

-- 2. Enforce uniqueness across non-null share tokens
CREATE UNIQUE INDEX IF NOT EXISTS idx_rooms_share_token ON rooms(share_token);

-- 3. Backfill existing rooms with cryptographically random 32-char hex tokens
-- (The Worker also lazily backfills via Web Crypto getRandomValues() on read/create.)
UPDATE rooms
SET share_token = lower(hex(randomblob(16)))
WHERE share_token IS NULL OR trim(share_token) = '';
