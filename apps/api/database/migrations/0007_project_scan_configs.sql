CREATE TABLE IF NOT EXISTS project_scan_configs (
    project_id UUID PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
    enable_security_analysis BOOLEAN NOT NULL DEFAULT TRUE,
    enable_code_quality BOOLEAN NOT NULL DEFAULT TRUE,
    enable_secret_detection BOOLEAN NOT NULL DEFAULT TRUE,
    enable_dependency_analysis BOOLEAN NOT NULL DEFAULT TRUE,
    default_severity_filter VARCHAR(20) NOT NULL DEFAULT 'all',
    excluded_paths JSONB NOT NULL DEFAULT '["node_modules/","vendor/","dist/","build/","coverage/",".git/"]'::jsonb,
    scan_timeout_seconds INTEGER NOT NULL DEFAULT 300,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);