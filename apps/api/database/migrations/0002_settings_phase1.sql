-- Argus Free Edition — Settings Phase 1 (0002)
-- Adds username/avatar metadata to users and server-side session tracking.

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS username VARCHAR(30),
    ADD COLUMN IF NOT EXISTS avatar_path TEXT;

-- Unik secara case-insensitive hanya untuk baris yang sudah mengisi username
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower
    ON users (LOWER(username))
    WHERE username IS NOT NULL;

-- Tabel sesi aktif (menyimpan SHA-256 hash token, BUKAN token mentah)
CREATE TABLE IF NOT EXISTS user_sessions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash      VARCHAR(64) NOT NULL UNIQUE,
    device_name     VARCHAR(120) NOT NULL DEFAULT 'Unknown device',
    user_agent      TEXT,
    ip_address      VARCHAR(64),
    last_active_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at      TIMESTAMPTZ NOT NULL,
    revoked_at      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_active
    ON user_sessions (user_id, revoked_at, last_active_at DESC);