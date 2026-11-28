BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE invite_codes ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP;

UPDATE invite_codes SET expires_at = created_at + INTERVAL '7 days' WHERE expires_at IS NULL;

COMMIT;
