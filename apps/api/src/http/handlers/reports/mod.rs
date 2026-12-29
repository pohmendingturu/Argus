use crate::{app::AppState, http::middleware::auth::AuthUser};
use axum::{
    extract::{Path, Query, State},
    http::{header, StatusCode},
    response::IntoResponse,
    Json,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use uuid::Uuid;

#[derive(Debug, Deserialize)]
pub struct ExportQuery {
    pub format: Option<String>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
struct ScanReportMeta {
    pub scan_id: Uuid,
    pub project_id: Uuid,
    pub project_name: String,
    pub status: String,
    pub duration_ms: Option<i32>,
    pub started_at: Option<DateTime<Utc>>,
    pub completed_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
struct ToolRow {
    pub tool_name: String,
    pub tool_version: Option<String>,
    pub ruleset_version: Option<String>,
    pub status: String,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
struct SummaryRow {
    pub total_findings: i32,
    pub critical_count: i32,
    pub high_count: i32,
    pub medium_count: i32,
    pub low_count: i32,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
struct CategoryCountRow {
    pub category: String,
    pub count: i64,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
struct FindingExportRow {
    pub id: Uuid,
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
}

async fn load_report_payload(
    pool: &sqlx::PgPool,
    user_id: Uuid,
    scan_id: Uuid,
    include_findings: bool,
) -> Result<Value, (StatusCode, Json<Value>)> {
    let meta = sqlx::query_as::<_, ScanReportMeta>(
        r#"
        SELECT s.id AS scan_id, s.project_id, p.name AS project_name,
               s.status, s.duration_ms, s.started_at, s.completed_at, s.created_at
        FROM scans s
        INNER JOIN projects p ON p.id = s.project_id
        WHERE s.id = $1 AND p.user_id = $2
        "#,
    )
    .bind(scan_id)
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to fetch scan report" })),
        )
    })?
    .ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(json!({ "message": "Scan not found" })),
        )
    })?;

    let tools = sqlx::query_as::<_, ToolRow>(
        r#"
        SELECT tool_name, tool_version, ruleset_version, status
        FROM scan_tools
        WHERE scan_id = $1
        ORDER BY tool_name ASC
        "#,
    )
    .bind(scan_id)
    .fetch_all(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to fetch scanner metadata" })),
        )
    })?;

    let summary = sqlx::query_as::<_, SummaryRow>(
        r#"
        SELECT total_findings, critical_count, high_count, medium_count, low_count
        FROM scan_summaries
        WHERE scan_id = $1
        "#,
    )
    .bind(scan_id)
    .fetch_optional(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to fetch scan summary" })),
        )
    })?;

    let by_category = sqlx::query_as::<_, CategoryCountRow>(
        r#"
        SELECT category, COUNT(*)::bigint AS count
        FROM findings
        WHERE scan_id = $1
        GROUP BY category
        ORDER BY category ASC
        "#,
    )
    .bind(scan_id)
    .fetch_all(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to aggregate findings by category" })),
        )
    })?;

    let mut payload = json!({
        "scan": meta,
        "tools": tools,
        "summary": summary.unwrap_or(SummaryRow {
            total_findings: 0,
            critical_count: 0,
            high_count: 0,
            medium_count: 0,
            low_count: 0,
        }),
        "by_category": by_category,
    });

    if include_findings {
        let findings = sqlx::query_as::<_, FindingExportRow>(
            r#"
            SELECT id, rule_id, category, severity, title, file, line,
                   description, recommendation, source, status, evidence_masked
            FROM findings
            WHERE scan_id = $1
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
        .fetch_all(pool)
        .await
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "message": "Failed to fetch findings for export" })),
            )
        })?;

        payload["findings"] = json!(findings);
        payload["exported_at"] = json!(Utc::now());
    }

    Ok(payload)
}

pub async fn get_scan_report(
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

    let report = load_report_payload(pool, auth_user.id, scan_id, false).await?;
    Ok(Json(json!({ "report": report })))
}

pub async fn export_scan_report(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Path(scan_id): Path<Uuid>,
    Query(query): Query<ExportQuery>,
) -> Result<impl IntoResponse, (StatusCode, Json<Value>)> {
    let fmt = query
        .format
        .as_deref()
        .unwrap_or("json")
        .trim()
        .to_lowercase();

    if fmt != "json" {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Only format=json is currently supported" })),
        ));
    }

    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let report = load_report_payload(pool, auth_user.id, scan_id, true).await?;
    let body = serde_json::to_string_pretty(&report).map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to serialize report" })),
        )
    })?;

    let filename = format!("argus-report-{scan_id}.json");
    Ok((
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, "application/json; charset=utf-8".to_string()),
            (
                header::CONTENT_DISPOSITION,
                format!("attachment; filename=\"{filename}\""),
            ),
        ],
        body,
    ))
}