-- Argus Free Edition — Initial Schema (0001)
-- Owner: apps/api (Laravel Rust / Axum + Tokio)
-- Database: Supabase PostgreSQL

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. users
CREATE TABLE IF NOT EXISTS users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(120) NOT NULL,
    email           VARCHAR(255) NOT NULL UNIQUE,
    password_hash   TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. projects
CREATE TABLE IF NOT EXISTS projects (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name            VARCHAR(150) NOT NULL,
    description     TEXT,
    status          VARCHAR(20) NOT NULL DEFAULT 'active'
                    CHECK (status IN ('active', 'archived')),
    languages       JSONB NOT NULL DEFAULT '[]'::jsonb,
    frameworks      JSONB NOT NULL DEFAULT '[]'::jsonb,
    total_files     INTEGER NOT NULL DEFAULT 0 CHECK (total_files >= 0),
    total_dirs      INTEGER NOT NULL DEFAULT 0 CHECK (total_dirs >= 0),
    size_bytes      BIGINT NOT NULL DEFAULT 0 CHECK (size_bytes >= 0),
    last_scan_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);

-- 3. scans
CREATE TABLE IF NOT EXISTS scans (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id      UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    status          VARCHAR(20) NOT NULL DEFAULT 'queued'
                    CHECK (status IN ('queued', 'running', 'completed', 'failed')),
    duration_ms     INTEGER CHECK (duration_ms IS NULL OR duration_ms >= 0),
    error_message   TEXT,
    started_at      TIMESTAMPTZ,
    completed_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scans_project_created ON scans(project_id, created_at DESC);

-- 4. scan_tools
CREATE TABLE IF NOT EXISTS scan_tools (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scan_id         UUID NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
    tool_name       VARCHAR(50) NOT NULL,
    tool_version    VARCHAR(50),
    ruleset_version VARCHAR(50),
    status          VARCHAR(20) NOT NULL DEFAULT 'completed'
                    CHECK (status IN ('completed', 'failed', 'skipped')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scan_tools_scan_id ON scan_tools(scan_id);

-- 5. scan_summaries
CREATE TABLE IF NOT EXISTS scan_summaries (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scan_id         UUID NOT NULL UNIQUE REFERENCES scans(id) ON DELETE CASCADE,
    total_findings  INTEGER NOT NULL DEFAULT 0 CHECK (total_findings >= 0),
    critical_count  INTEGER NOT NULL DEFAULT 0 CHECK (critical_count >= 0),
    high_count      INTEGER NOT NULL DEFAULT 0 CHECK (high_count >= 0),
    medium_count    INTEGER NOT NULL DEFAULT 0 CHECK (medium_count >= 0),
    low_count       INTEGER NOT NULL DEFAULT 0 CHECK (low_count >= 0),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. findings
CREATE TABLE IF NOT EXISTS findings (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scan_id         UUID NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
    rule_id         VARCHAR(100) NOT NULL,
    category        VARCHAR(50) NOT NULL,
    severity        VARCHAR(20) NOT NULL
                    CHECK (severity IN ('critical', 'high', 'medium', 'low')),
    title           VARCHAR(255) NOT NULL,
    file            TEXT NOT NULL,
    line            INTEGER NOT NULL DEFAULT 0 CHECK (line >= 0),
    description     TEXT NOT NULL DEFAULT '',
    recommendation  TEXT NOT NULL DEFAULT '',
    source          VARCHAR(50) NOT NULL,
    status          VARCHAR(20) NOT NULL DEFAULT 'open'
                    CHECK (status IN ('open', 'resolved', 'ignored')),
    evidence_masked TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_findings_scan_severity ON findings(scan_id, severity);
CREATE INDEX IF NOT EXISTS idx_findings_scan_category ON findings(scan_id, category);
CREATE INDEX IF NOT EXISTS idx_findings_scan_status ON findings(scan_id, status);

-- 7. scan_artifacts
CREATE TABLE IF NOT EXISTS scan_artifacts (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scan_id         UUID NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
    artifact_type   VARCHAR(30) NOT NULL
                    CHECK (artifact_type IN ('report_json', 'report_pdf', 'source_zip')),
    storage_path    TEXT NOT NULL,
    expires_at      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scan_artifacts_scan_id ON scan_artifacts(scan_id);

-- 8. audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID REFERENCES users(id) ON DELETE SET NULL,
    action          VARCHAR(100) NOT NULL,
    resource_type   VARCHAR(50),
    resource_id     UUID,
    metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_created ON audit_logs(user_id, created_at DESC);
