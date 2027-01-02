use crate::app::AppState;
use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    Json,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use uuid::Uuid;

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct ClaimedJob {
    pub scan_id: Uuid,
    pub project_id: Uuid,
    pub project_name: String,
}

#[derive(Debug, Deserialize)]
pub struct WorkerToolInput {
    pub tool_name: String,
    pub tool_version: Option<String>,
    pub ruleset_version: Option<String>,
    pub status: String,
}

#[derive(Debug, Deserialize)]
pub struct WorkerSummaryInput {
    pub total_findings: i32,
    pub critical_count: i32,
    pub high_count: i32,
    pub medium_count: i32,
    pub low_count: i32,
}

#[derive(Debug, Deserialize)]
pub struct WorkerFindingInput {
    pub rule_id: String,
    pub category: String,
    pub severity: String,
    pub title: String,
    pub file: String,
    pub line: i32,
    pub description: String,
    pub recommendation: String,
    pub source: String,
    pub evidence_masked: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CompleteScanRequest {
    pub status: String, // "completed" | "failed"
    pub duration_ms: Option<i32>,
    pub error_message: Option<String>,
    #[serde(default)]
    pub tools: Vec<WorkerToolInput>,
    pub summary: Option<WorkerSummaryInput>,
    #[serde(default)]
    pub findings: Vec<WorkerFindingInput>,
}

fn verify_worker_token(headers: &HeaderMap) -> Result<(), (StatusCode, Json<Value>)> {
    let expected = std::env::var("WORKER_API_TOKEN").unwrap_or_default();
    if expected.is_empty() {
        return Err((
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "WORKER_API_TOKEN is not configured" })),
        ));
    }

    let provided = headers
        .get("x-worker-token")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");

    if provided != expected {
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "message": "Unauthorized worker request" })),
        ));
    }

    Ok(())
}

pub async fn claim_job(
    headers: HeaderMap,
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    verify_worker_token(&headers)?;

    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let job = sqlx::query_as::<_, ClaimedJob>(
        r#"
        WITH next_scan AS (
            SELECT id
            FROM scans
            WHERE status = 'queued'
            ORDER BY created_at ASC
            FOR UPDATE SKIP LOCKED
            LIMIT 1
        )
        UPDATE scans s
        SET status = 'running', started_at = NOW(), updated_at = NOW()
        FROM next_scan n, projects p
        WHERE s.id = n.id
          AND p.id = s.project_id
        RETURNING s.id AS scan_id, s.project_id, p.name AS project_name
        "#,
    )
    .persistent(false)
    .fetch_optional(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to claim scan job" })),
        )
    })?;

    Ok(Json(json!({ "job": job })))
}

pub async fn complete_job(
    headers: HeaderMap,
    State(state): State<AppState>,
    Path(scan_id): Path<Uuid>,
    Json(payload): Json<CompleteScanRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    verify_worker_token(&headers)?;

    let final_status = payload.status.trim().to_lowercase();
    if !matches!(final_status.as_str(), "completed" | "failed") {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Status must be 'completed' or 'failed'" })),
        ));
    }

    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let mut tx = pool.begin().await.map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to start transaction" })),
        )
    })?;

    let updated = sqlx::query(
        r#"
        UPDATE scans
        SET status = $1,
            duration_ms = $2,
            error_message = $3,
            completed_at = NOW(),
            updated_at = NOW()
        WHERE id = $4
        "#,
    )
    .persistent(false)
    .bind(&final_status)
    .bind(payload.duration_ms)
    .bind(payload.error_message.as_deref())
    .bind(scan_id)
    .execute(&mut *tx)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to update scan status" })),
        )
    })?;

    if updated.rows_affected() == 0 {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "message": "Scan not found" })),
        ));
    }

    // Simpan metadata tools
    for tool in &payload.tools {
        sqlx::query(
            r#"
            INSERT INTO scan_tools (scan_id, tool_name, tool_version, ruleset_version, status)
            VALUES ($1, $2, $3, $4, $5)
            "#,
        )
        .persistent(false)
        .bind(scan_id)
        .bind(tool.tool_name.trim())
        .bind(tool.tool_version.as_deref())
        .bind(tool.ruleset_version.as_deref())
        .bind(tool.status.trim())
        .execute(&mut *tx)
        .await
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "message": "Failed to save scan tool metadata" })),
            )
        })?;
    }

    // Simpan findings (validasi severity & paksa status awal = 'open')
    for f in &payload.findings {
        let sev = f.severity.trim().to_lowercase();
        if !matches!(sev.as_str(), "critical" | "high" | "medium" | "low") {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(json!({ "message": format!("Invalid severity: {}", f.severity) })),
            ));
        }

        sqlx::query(
            r#"
            INSERT INTO findings (
                scan_id, rule_id, category, severity, title, file, line,
                description, recommendation, source, status, evidence_masked
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'open', $11)
            "#,
        )
        .persistent(false)
        .bind(scan_id)
        .bind(f.rule_id.trim())
        .bind(f.category.trim().to_lowercase())
        .bind(&sev)
        .bind(f.title.trim())
        .bind(f.file.trim())
        .bind(f.line.max(0))
        .bind(f.description.trim())
        .bind(f.recommendation.trim())
        .bind(f.source.trim().to_lowercase())
        .bind(f.evidence_masked.as_deref())
        .execute(&mut *tx)
        .await
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "message": "Failed to save finding" })),
            )
        })?;
    }

    // Upsert ringkasan scan
    let s = payload.summary.unwrap_or(WorkerSummaryInput {
        total_findings: payload.findings.len() as i32,
        critical_count: 0,
        high_count: 0,
        medium_count: 0,
        low_count: 0,
    });

    sqlx::query(
        r#"
        INSERT INTO scan_summaries (
            scan_id, total_findings, critical_count, high_count, medium_count, low_count
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (scan_id) DO UPDATE SET
            total_findings = EXCLUDED.total_findings,
            critical_count = EXCLUDED.critical_count,
            high_count = EXCLUDED.high_count,
            medium_count = EXCLUDED.medium_count,
            low_count = EXCLUDED.low_count
        "#,
    )
    .persistent(false)
    .bind(scan_id)
    .bind(s.total_findings)
    .bind(s.critical_count)
    .bind(s.high_count)
    .bind(s.medium_count)
    .bind(s.low_count)
    .execute(&mut *tx)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to update scan summary" })),
        )
    })?;

    tx.commit().await.map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to commit scan completion" })),
        )
    })?;

    Ok(Json(json!({
        "status": "ok",
        "scan_id": scan_id,
        "final_status": final_status
    })))
}