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
    pub severity: Option<String>,
    pub category: Option<String>,
    pub status: Option<String>,
    pub search: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateFindingStatusRequest {
    pub status: String,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct FindingResponse {
    pub id: Uuid,
    pub scan_id: Uuid,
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

    let severity = filter.severity.as_deref().map(str::trim).filter(|s| !s.is_empty());
    let category = filter.category.as_deref().map(str::trim).filter(|s| !s.is_empty());
    let status = filter.status.as_deref().map(str::trim).filter(|s| !s.is_empty());
    let search_pattern = filter
        .search
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| format!("%{s}%"));

    let findings = sqlx::query_as::<_, FindingResponse>(
        r#"
        SELECT id, scan_id, rule_id, category, severity, title, file, line,
               description, recommendation, source, status, evidence_masked,
               created_at, updated_at
        FROM findings
        WHERE scan_id = $1
          AND ($2::text IS NULL OR severity = $2)
          AND ($3::text IS NULL OR category = $3)
          AND ($4::text IS NULL OR status = $4)
          AND (
              $5::text IS NULL
              OR title ILIKE $5
              OR file ILIKE $5
              OR rule_id ILIKE $5
          )
        ORDER BY
            CASE severity
                WHEN 'critical' THEN 1
                WHEN 'high' THEN 2
                WHEN 'medium' THEN 3
                WHEN 'low' THEN 4
                ELSE 5
            END,
            created_at DESC
        "#,
    )
    .bind(scan_id)
    .bind(severity)
    .bind(category)
    .bind(status)
    .bind(search_pattern)
    .fetch_all(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to fetch findings" })),
        )
    })?;

    Ok(Json(json!({ "findings": findings })))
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
        SELECT f.id, f.scan_id, f.rule_id, f.category, f.severity, f.title, f.file, f.line,
               f.description, f.recommendation, f.source, f.status, f.evidence_masked,
               f.created_at, f.updated_at
        FROM findings f
        INNER JOIN scans s ON s.id = f.scan_id
        INNER JOIN projects p ON p.id = s.project_id
        WHERE f.id = $1 AND p.user_id = $2
        "#,
    )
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
        RETURNING f.id, f.scan_id, f.rule_id, f.category, f.severity, f.title, f.file, f.line,
                  f.description, f.recommendation, f.source, f.status, f.evidence_masked,
                  f.created_at, f.updated_at
        "#,
    )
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