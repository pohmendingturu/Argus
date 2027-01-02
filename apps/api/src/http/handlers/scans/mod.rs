use crate::{app::AppState, http::middleware::auth::AuthUser};
use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use chrono::{DateTime, Utc};
use serde::Serialize;
use serde_json::{json, Value};
use uuid::Uuid;

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct ScanResponse {
    pub id: Uuid,
    pub project_id: Uuid,
    pub status: String,
    pub duration_ms: Option<i32>,
    pub error_message: Option<String>,
    pub started_at: Option<DateTime<Utc>>,
    pub completed_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, sqlx::FromRow)]
struct ScanSummaryRow {
    pub total_findings: i32,
    pub critical_count: i32,
    pub high_count: i32,
    pub medium_count: i32,
    pub low_count: i32,
}

#[derive(Debug, Serialize)]
pub struct ScanSummaryResponse {
    pub total_findings: i32,
    pub critical_count: i32,
    pub high_count: i32,
    pub medium_count: i32,
    pub low_count: i32,
    pub security_score: Option<f64>,
}

fn compute_security_score(row: &ScanSummaryRow) -> f64 {
    let penalty = (row.critical_count.max(0) as f64) * 2.5
        + (row.high_count.max(0) as f64) * 1.0
        + (row.medium_count.max(0) as f64) * 0.4
        + (row.low_count.max(0) as f64) * 0.1;
    let raw = (10.0 - penalty).max(0.0);
    (raw * 10.0).round() / 10.0
}

pub async fn create_scan(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Path(project_id): Path<Uuid>,
) -> Result<(StatusCode, Json<Value>), (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let owns_project = sqlx::query_scalar::<_, Uuid>(
        "SELECT id FROM projects WHERE id = $1 AND user_id = $2",
    )
    .persistent(false)
    .bind(project_id)
    .bind(auth_user.id)
    .fetch_optional(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Database error" })),
        )
    })?;

    if owns_project.is_none() {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "message": "Project not found" })),
        ));
    }

    let scan = sqlx::query_as::<_, ScanResponse>(
        r#"
        INSERT INTO scans (project_id, status)
        VALUES ($1, 'queued')
        RETURNING id, project_id, status, duration_ms, error_message,
                  started_at, completed_at, created_at, updated_at
        "#,
    )
    .persistent(false)
    .bind(project_id)
    .fetch_one(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to create scan job" })),
        )
    })?;

    sqlx::query(
        r#"
        INSERT INTO scan_summaries (scan_id, total_findings, critical_count, high_count, medium_count, low_count)
        VALUES ($1, 0, 0, 0, 0, 0)
        "#,
    )
    .persistent(false)
    .bind(scan.id)
    .execute(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to initialize scan summary" })),
        )
    })?;

    Ok((StatusCode::CREATED, Json(json!({ "scan": scan }))))
}

pub async fn list_project_scans(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Path(project_id): Path<Uuid>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let owns_project = sqlx::query_scalar::<_, Uuid>(
        "SELECT id FROM projects WHERE id = $1 AND user_id = $2",
    )
    .persistent(false)
    .bind(project_id)
    .bind(auth_user.id)
    .fetch_optional(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Database error" })),
        )
    })?;

    if owns_project.is_none() {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "message": "Project not found" })),
        ));
    }

    let scans = sqlx::query_as::<_, ScanResponse>(
        r#"
        SELECT id, project_id, status, duration_ms, error_message,
               started_at, completed_at, created_at, updated_at
        FROM scans
        WHERE project_id = $1
        ORDER BY created_at DESC
        "#,
    )
    .persistent(false)
    .bind(project_id)
    .fetch_all(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to fetch scans" })),
        )
    })?;

    Ok(Json(json!({ "scans": scans })))
}

pub async fn get_scan(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Path(scan_id): Path<Uuid>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let scan = sqlx::query_as::<_, ScanResponse>(
        r#"
        SELECT s.id, s.project_id, s.status, s.duration_ms, s.error_message,
               s.started_at, s.completed_at, s.created_at, s.updated_at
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
            Json(json!({ "message": "Failed to fetch scan" })),
        )
    })?
    .ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(json!({ "message": "Scan not found" })),
        )
    })?;

    let summary_row = sqlx::query_as::<_, ScanSummaryRow>(
        r#"
        SELECT total_findings, critical_count, high_count, medium_count, low_count
        FROM scan_summaries
        WHERE scan_id = $1
        "#,
    )
    .persistent(false)
    .bind(scan.id)
    .fetch_optional(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to fetch scan summary" })),
        )
    })?;

    let is_completed = scan.status.eq_ignore_ascii_case("completed");
    let summary = summary_row.map(|row| ScanSummaryResponse {
        security_score: if is_completed {
            Some(compute_security_score(&row))
        } else {
            None
        },
        total_findings: row.total_findings,
        critical_count: row.critical_count,
        high_count: row.high_count,
        medium_count: row.medium_count,
        low_count: row.low_count,
    });

    Ok(Json(json!({
        "scan": scan,
        "summary": summary
    })))
}