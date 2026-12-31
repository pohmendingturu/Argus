-- Argus Free Edition — Settings Phase 2 (0003)
-- Adds user_preferences and user_scan_configs tables.

CREATE TABLE IF NOT EXISTS user_preferences (
    user_id              UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    theme                VARCHAR(16) NOT NULL DEFAULT 'dark'
                         CHECK (theme IN ('dark', 'light', 'system')),
    language             VARCHAR(8) NOT NULL DEFAULT 'id'
                         CHECK (language IN ('id', 'en')),
    timezone             VARCHAR(64) NOT NULL DEFAULT 'auto',
    date_format          VARCHAR(16) NOT NULL DEFAULT 'DD/MM/YYYY'
                         CHECK (date_format IN ('DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD')),
    default_landing_page VARCHAR(32) NOT NULL DEFAULT '/dashboard'
                         CHECK (default_landing_page IN ('/dashboard', '/projects')),
    compact_mode         BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_scan_configs (
    user_id                   UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    enable_security_analysis  BOOLEAN NOT NULL DEFAULT TRUE,
    enable_code_quality       BOOLEAN NOT NULL DEFAULT TRUE,
    enable_secret_detection   BOOLEAN NOT NULL DEFAULT TRUE,
    enable_dependency_analysis BOOLEAN NOT NULL DEFAULT TRUE,
    default_severity_filter   VARCHAR(20) NOT NULL DEFAULT 'all'
                              CHECK (default_severity_filter IN ('all', 'critical', 'high', 'medium', 'low')),
    excluded_paths            JSONB NOT NULL DEFAULT '["node_modules/","vendor/","dist/","build/","coverage/",".git/"]'::jsonb,
    scan_timeout_seconds      INTEGER NOT NULL DEFAULT 300
                              CHECK (scan_timeout_seconds >= 60 AND scan_timeout_seconds <= 600),
    updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);