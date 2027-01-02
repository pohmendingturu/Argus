use crate::{app::AppState, http::middleware::auth::AuthUser};
use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use uuid::Uuid;

#[derive(Debug, Deserialize)]
pub struct FindingFilter {
    pub project_id: Option<Uuid>,
    pub scan_id: Option<Uuid>,
    pub severity: Option<String>,
    pub category: Option<String>,
    pub status: Option<String>,
    pub source: Option<String>,
    pub search: Option<String>,
    pub sort: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateFindingStatusRequest {
    pub status: String,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct FindingResponse {
    pub id: Uuid,
    pub scan_id: Uuid,
    pub project_id: Uuid,
    pub project_name: String,
    pub rule_id: String,
    pub category: String,
    pub severity: String,
    pub title: String,
    pub file: String,
    pub line: i32,
    pub description: String,
    pub recommendation: String,
    pub source: String,
    pub status: String,
    pub evidence_masked: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Default)]
pub struct FindingSummaryStats {
    pub total: i64,
    pub open: i64,
    pub resolved: i64,
    pub ignored: i64,
    pub critical: i64,
    pub high: i64,
    pub medium: i64,
    pub low: i64,
}

fn compute_summary(findings: &[FindingResponse]) -> FindingSummaryStats {
    let mut stats = FindingSummaryStats {
        total: findings.len() as i64,
        ..Default::default()
    };

    for f in findings {
        match f.status.to_lowercase().as_str() {
            "open" => stats.open += 1,
            "resolved" => stats.resolved += 1,
            "ignored" => stats.ignored += 1,
            _ => {}
        }
        match f.severity.to_lowercase().as_str() {
            "critical" => stats.critical += 1,
            "high" => stats.high += 1,
            "medium" => stats.medium += 1,
            "low" => stats.low += 1,
            _ => {}
        }
    }

    stats
}

fn sort_findings(findings: &mut [FindingResponse], sort: Option<&str>) {
    let severity_rank = |s: &str| -> u8 {
        match s.to_lowercase().as_str() {
            "critical" => 1,
            "high" => 2,
            "medium" => 3,
            "low" => 4,
            _ => 5,
        }
    };

    match sort.unwrap_or("severity_desc").trim().to_lowercase().as_str() {
        "severity_asc" => findings.sort_by(|a, b| {
            severity_rank(&b.severity)
                .cmp(&severity_rank(&a.severity))
                .then_with(|| b.created_at.cmp(&a.created_at))
        }),
        "date_desc" => findings.sort_by(|a, b| b.created_at.cmp(&a.created_at)),
        "date_asc" => findings.sort_by(|a, b| a.created_at.cmp(&b.created_at)),
        "file_asc" => findings.sort_by(|a, b| {
            a.file
                .to_lowercase()
                .cmp(&b.file.to_lowercase())
                .then_with(|| a.line.cmp(&b.line))
        }),
        "project_asc" => findings.sort_by(|a, b| {
            a.project_name
                .to_lowercase()
                .cmp(&b.project_name.to_lowercase())
                .then_with(|| severity_rank(&a.severity).cmp(&severity_rank(&b.severity)))
        }),
        _ => findings.sort_by(|a, b| {
            severity_rank(&a.severity)
                .cmp(&severity_rank(&b.severity))
                .then_with(|| b.created_at.cmp(&a.created_at))
        }),
    }
}

pub async fn list_findings(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Query(filter): Query<FindingFilter>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let severity = filter
        .severity
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let category = filter
        .category
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let status = filter
        .status
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let source = filter
        .source
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let search_pattern = filter
        .search
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| format!("%{s}%"));

    let mut findings = sqlx::query_as::<_, FindingResponse>(
        r#"
        SELECT f.id,
               f.scan_id,
               s.project_id,
               p.name AS project_name,
               f.rule_id,
               f.category,
               f.severity,
               f.title,
               f.file,
               f.line,
               f.description,
               f.recommendation,
               f.source,
               f.status,
               f.evidence_masked,
               f.created_at,
               f.updated_at
        FROM findings f
        INNER JOIN scans s ON s.id = f.scan_id
        INNER JOIN projects p ON p.id = s.project_id
        WHERE p.user_id = $1
          AND ($2::uuid IS NULL OR s.project_id = $2)
          AND ($3::uuid IS NULL OR f.scan_id = $3)
          AND ($4::text IS NULL OR LOWER(f.severity) = LOWER($4))
          AND ($5::text IS NULL OR LOWER(f.category) = LOWER($5))
          AND ($6::text IS NULL OR LOWER(f.status) = LOWER($6))
          AND ($7::text IS NULL OR LOWER(f.source) = LOWER($7))
          AND (
              $8::text IS NULL
              OR f.title ILIKE $8
              OR f.file ILIKE $8
              OR f.rule_id ILIKE $8
              OR p.name ILIKE $8
          )
        ORDER BY f.created_at DESC
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .bind(filter.project_id)
    .bind(filter.scan_id)
    .bind(severity)
    .bind(category)
    .bind(status)
    .bind(source)
    .bind(search_pattern)
    .fetch_all(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to fetch findings" })),
        )
    })?;

    sort_findings(&mut findings, filter.sort.as_deref());
    let summary = compute_summary(&findings);

    Ok(Json(json!({
        "findings": findings,
        "summary": summary
    })))
}

pub async fn list_scan_findings(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Path(scan_id): Path<Uuid>,
    Query(filter): Query<FindingFilter>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let owns_scan = sqlx::query_scalar::<_, Uuid>(
        r#"
        SELECT s.id
        FROM scans s
        INNER JOIN projects p ON p.id = s.project_id
        WHERE s.id = $1 AND p.user_id = $2
        "#,
    )
    .persistent(false)
    .bind(scan_id)
    .bind(auth_user.id)
    .fetch_optional(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Database error" })),
        )
    })?;

    if owns_scan.is_none() {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "message": "Scan not found" })),
        ));
    }

    let severity = filter
        .severity
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let category = filter
        .category
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let status = filter
        .status
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let source = filter
        .source
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let search_pattern = filter
        .search
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| format!("%{s}%"));

    let mut findings = sqlx::query_as::<_, FindingResponse>(
        r#"
        SELECT f.id,
               f.scan_id,
               s.project_id,
               p.name AS project_name,
               f.rule_id,
               f.category,
               f.severity,
               f.title,
               f.file,
               f.line,
               f.description,
               f.recommendation,
               f.source,
               f.status,
               f.evidence_masked,
               f.created_at,
               f.updated_at
        FROM findings f
        INNER JOIN scans s ON s.id = f.scan_id
        INNER JOIN projects p ON p.id = s.project_id
        WHERE f.scan_id = $1
          AND p.user_id = $2
          AND ($3::text IS NULL OR LOWER(f.severity) = LOWER($3))
          AND ($4::text IS NULL OR LOWER(f.category) = LOWER($4))
          AND ($5::text IS NULL OR LOWER(f.status) = LOWER($5))
          AND ($6::text IS NULL OR LOWER(f.source) = LOWER($6))
          AND (
              $7::text IS NULL
              OR f.title ILIKE $7
              OR f.file ILIKE $7
              OR f.rule_id ILIKE $7
              OR p.name ILIKE $7
          )
        ORDER BY f.created_at DESC
        "#,
    )
    .persistent(false)
    .bind(scan_id)
    .bind(auth_user.id)
    .bind(severity)
    .bind(category)
    .bind(status)
    .bind(source)
    .bind(search_pattern)
    .fetch_all(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to fetch findings" })),
        )
    })?;

    sort_findings(&mut findings, filter.sort.as_deref());
    let summary = compute_summary(&findings);

    Ok(Json(json!({
        "findings": findings,
        "summary": summary
    })))
}

pub async fn get_finding(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Path(finding_id): Path<Uuid>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let finding = sqlx::query_as::<_, FindingResponse>(
        r#"
        SELECT f.id,
               f.scan_id,
               s.project_id,
               p.name AS project_name,
               f.rule_id,
               f.category,
               f.severity,
               f.title,
               f.file,
               f.line,
               f.description,
               f.recommendation,
               f.source,
               f.status,
               f.evidence_masked,
               f.created_at,
               f.updated_at
        FROM findings f
        INNER JOIN scans s ON s.id = f.scan_id
        INNER JOIN projects p ON p.id = s.project_id
        WHERE f.id = $1 AND p.user_id = $2
        "#,
    )
    .persistent(false)
    .bind(finding_id)
    .bind(auth_user.id)
    .fetch_optional(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to fetch finding" })),
        )
    })?
    .ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(json!({ "message": "Finding not found" })),
        )
    })?;

    Ok(Json(json!({ "finding": finding })))
}

pub async fn update_finding_status(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Path(finding_id): Path<Uuid>,
    Json(payload): Json<UpdateFindingStatusRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let new_status = payload.status.trim().to_lowercase();
    if !matches!(new_status.as_str(), "open" | "resolved" | "ignored") {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Status must be one of: open, resolved, ignored" })),
        ));
    }

    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let finding = sqlx::query_as::<_, FindingResponse>(
        r#"
        UPDATE findings f
        SET status = $1, updated_at = NOW()
        FROM scans s
        INNER JOIN projects p ON p.id = s.project_id
        WHERE f.id = $2 AND f.scan_id = s.id AND p.user_id = $3
        RETURNING f.id,
                  f.scan_id,
                  s.project_id,
                  p.name AS project_name,
                  f.rule_id,
                  f.category,
                  f.severity,
                  f.title,
                  f.file,
                  f.line,
                  f.description,
                  f.recommendation,
                  f.source,
                  f.status,
                  f.evidence_masked,
                  f.created_at,
                  f.updated_at
        "#,
    )
    .persistent(false)
    .bind(&new_status)
    .bind(finding_id)
    .bind(auth_user.id)
    .fetch_optional(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to update finding status" })),
        )
    })?
    .ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(json!({ "message": "Finding not found" })),
        )
    })?;

    Ok(Json(json!({ "finding": finding })))
}