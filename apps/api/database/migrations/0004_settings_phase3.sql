-- Argus Free Edition — Settings Phase 3 (0004)
-- Notifications preferences & In-app notifications

CREATE TABLE IF NOT EXISTS user_notification_preferences (
    user_id                 UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    scan_completed          BOOLEAN NOT NULL DEFAULT TRUE,
    scan_failed             BOOLEAN NOT NULL DEFAULT TRUE,
    critical_findings       BOOLEAN NOT NULL DEFAULT TRUE,
    high_findings           BOOLEAN NOT NULL DEFAULT FALSE,
    project_activity        BOOLEAN NOT NULL DEFAULT FALSE,
    account_security_alerts BOOLEAN NOT NULL DEFAULT TRUE,
    in_app_enabled          BOOLEAN NOT NULL DEFAULT TRUE,
    email_enabled           BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category    VARCHAR(40) NOT NULL DEFAULT 'system'
                CHECK (category IN ('scan_completed', 'scan_failed', 'critical_finding', 'high_finding', 'project_activity', 'security', 'system')),
    title       VARCHAR(160) NOT NULL,
    message     TEXT NOT NULL DEFAULT '',
    link        VARCHAR(255),
    is_read     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
    ON notifications(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
    ON notifications(user_id, is_read)
    WHERE is_read = FALSE;