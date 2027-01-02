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
use std::fmt::Write as _;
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
    pub project_description: Option<String>,
    pub languages: Option<Value>,
    pub frameworks: Option<Value>,
    pub total_files: i32,
    pub total_dirs: i32,
    pub size_bytes: i64,
    pub status: String,
    pub duration_ms: Option<i32>,
    pub error_message: Option<String>,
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
    pub critical_count: i64,
    pub high_count: i64,
    pub medium_count: i64,
    pub low_count: i64,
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

struct FullReportData {
    meta: ScanReportMeta,
    tools: Vec<ToolRow>,
    summary: SummaryRow,
    by_category: Vec<CategoryCountRow>,
    findings: Vec<FindingExportRow>,
    argus_version: String,
    generated_at: DateTime<Utc>,
}

async fn load_full_report(
    pool: &sqlx::PgPool,
    user_id: Uuid,
    scan_id: Uuid,
) -> Result<FullReportData, (StatusCode, Json<Value>)> {
    let meta = sqlx::query_as::<_, ScanReportMeta>(
        r#"
        SELECT s.id AS scan_id,
               s.project_id,
               p.name AS project_name,
               p.description AS project_description,
               p.languages,
               p.frameworks,
               COALESCE(p.total_files, 0)::int AS total_files,
               COALESCE(p.total_dirs, 0)::int AS total_dirs,
               COALESCE(p.size_bytes, 0)::bigint AS size_bytes,
               s.status,
               s.duration_ms,
               s.error_message,
               s.started_at,
               s.completed_at,
               s.created_at
        FROM scans s
        INNER JOIN projects p ON p.id = s.project_id
        WHERE s.id = $1 AND p.user_id = $2
        "#,
    )
    .persistent(false)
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
            Json(json!({ "message": "Scan report not found" })),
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
    .persistent(false)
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
    .persistent(false)
    .bind(scan_id)
    .fetch_optional(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to fetch scan summary" })),
        )
    })?
    .unwrap_or(SummaryRow {
        total_findings: 0,
        critical_count: 0,
        high_count: 0,
        medium_count: 0,
        low_count: 0,
    });

    let by_category = sqlx::query_as::<_, CategoryCountRow>(
        r#"
        SELECT category,
               COUNT(*)::bigint AS count,
               COUNT(*) FILTER (WHERE LOWER(severity) = 'critical')::bigint AS critical_count,
               COUNT(*) FILTER (WHERE LOWER(severity) = 'high')::bigint AS high_count,
               COUNT(*) FILTER (WHERE LOWER(severity) = 'medium')::bigint AS medium_count,
               COUNT(*) FILTER (WHERE LOWER(severity) = 'low')::bigint AS low_count
        FROM findings
        WHERE scan_id = $1
        GROUP BY category
        ORDER BY category ASC
        "#,
    )
    .persistent(false)
    .bind(scan_id)
    .fetch_all(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to aggregate findings by category" })),
        )
    })?;

    let findings = sqlx::query_as::<_, FindingExportRow>(
        r#"
        SELECT id, rule_id, category, severity, title, file, line,
               description, recommendation, source, status, evidence_masked
        FROM findings
        WHERE scan_id = $1
        ORDER BY
            CASE LOWER(severity)
                WHEN 'critical' THEN 1
                WHEN 'high' THEN 2
                WHEN 'medium' THEN 3
                WHEN 'low' THEN 4
                ELSE 5
            END,
            created_at DESC
        "#,
    )
    .persistent(false)
    .bind(scan_id)
    .fetch_all(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to fetch findings for report" })),
        )
    })?;

    Ok(FullReportData {
        meta,
        tools,
        summary,
        by_category,
        findings,
        argus_version: env!("CARGO_PKG_VERSION").to_string(),
        generated_at: Utc::now(),
    })
}

fn report_to_json(data: &FullReportData, include_exported_at: bool) -> Value {
    let mut payload = json!({
        "argus_version": data.argus_version,
        "project": {
            "id": data.meta.project_id,
            "name": data.meta.project_name,
            "description": data.meta.project_description,
            "languages": data.meta.languages.clone().unwrap_or_else(|| json!([])),
            "frameworks": data.meta.frameworks.clone().unwrap_or_else(|| json!([])),
            "total_files": data.meta.total_files,
            "total_dirs": data.meta.total_dirs,
            "size_bytes": data.meta.size_bytes,
        },
        "scan": {
            "scan_id": data.meta.scan_id,
            "project_id": data.meta.project_id,
            "project_name": data.meta.project_name,
            "status": data.meta.status,
            "duration_ms": data.meta.duration_ms,
            "error_message": data.meta.error_message,
            "started_at": data.meta.started_at,
            "completed_at": data.meta.completed_at,
            "created_at": data.meta.created_at,
        },
        "tools": data.tools,
        "summary": data.summary,
        "by_category": data.by_category,
        "findings": data.findings,
        "recommendations": data.findings.iter().map(|f| json!({
            "id": f.id,
            "rule_id": f.rule_id,
            "title": f.title,
            "severity": f.severity,
            "category": f.category,
            "file": f.file,
            "line": f.line,
            "description": f.description,
            "recommendation": f.recommendation,
            "source": f.source,
            "status": f.status,
        })).collect::<Vec<_>>(),
    });

    if include_exported_at {
        payload["exported_at"] = json!(data.generated_at);
    }

    payload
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

    let data = load_full_report(pool, auth_user.id, scan_id).await?;
    Ok(Json(json!({ "report": report_to_json(&data, false) })))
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

    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let data = load_full_report(pool, auth_user.id, scan_id).await?;

    match fmt.as_str() {
        "json" => {
            let payload = report_to_json(&data, true);
            let body = serde_json::to_string_pretty(&payload).map_err(|_| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(json!({ "message": "Failed to serialize report" })),
                )
            })?;
            let filename = format!("argus-report-{scan_id}.json");
            Ok((
                StatusCode::OK,
                [
                    (
                        header::CONTENT_TYPE,
                        "application/json; charset=utf-8".to_string(),
                    ),
                    (
                        header::CONTENT_DISPOSITION,
                        format!("attachment; filename=\"{filename}\""),
                    ),
                ],
                body.into_bytes(),
            ))
        }
        "pdf" => {
            let pdf_bytes = build_report_pdf(&data);
            let filename = format!("argus-report-{scan_id}.pdf");
            Ok((
                StatusCode::OK,
                [
                    (header::CONTENT_TYPE, "application/pdf".to_string()),
                    (
                        header::CONTENT_DISPOSITION,
                        format!("attachment; filename=\"{filename}\""),
                    ),
                ],
                pdf_bytes,
            ))
        }
        _ => Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Unsupported format. Use format=json or format=pdf" })),
        )),
    }
}

/* ---------------- Pure-Rust PDF 1.4 Report Generator ---------------- */

fn sanitize_pdf_text(input: &str) -> String {
    input
        .chars()
        .map(|c| match c {
            ' '..='~' => c,
            '\n' | '\r' | '\t' => ' ',
            '—' | '–' => '-',
            '“' | '”' => '"',
            '‘' | '’' => '\'',
            _ => '?',
        })
        .collect()
}

fn escape_pdf_literal(input: &str) -> String {
    let mut out = String::with_capacity(input.len() + 8);
    for ch in sanitize_pdf_text(input).chars() {
        match ch {
            '\\' => out.push_str("\\\\"),
            '(' => out.push_str("\\("),
            ')' => out.push_str("\\)"),
            _ => out.push(ch),
        }
    }
    out
}

fn wrap_text(text: &str, max_chars: usize) -> Vec<String> {
    let cleaned = sanitize_pdf_text(text);
    let mut lines = Vec::new();
    let mut current = String::new();

    for word in cleaned.split_whitespace() {
        if current.is_empty() {
            if word.len() > max_chars {
                current.push_str(&word[..max_chars]);
                lines.push(current);
                current = word[max_chars..].to_string();
            } else {
                current.push_str(word);
            }
        } else if current.len() + 1 + word.len() <= max_chars {
            current.push(' ');
            current.push_str(word);
        } else {
            lines.push(current);
            current = word.to_string();
        }
    }

    if !current.is_empty() {
        lines.push(current);
    }
    if lines.is_empty() {
        lines.push("-".to_string());
    }
    lines
}

fn format_json_string_list(value: &Option<Value>) -> String {
    match value {
        Some(Value::Array(arr)) => {
            let items: Vec<String> = arr
                .iter()
                .filter_map(|v| v.as_str().map(|s| s.to_string()))
                .collect();
            if items.is_empty() {
                "Not detected".to_string()
            } else {
                items.join(", ")
            }
        }
        _ => "Not detected".to_string(),
    }
}

fn format_duration(duration_ms: Option<i32>) -> String {
    match duration_ms {
        Some(ms) if ms >= 1000 => format!("{:.2}s", ms as f64 / 1000.0),
        Some(ms) if ms >= 0 => format!("{ms}ms"),
        _ => "N/A".to_string(),
    }
}

fn format_bytes(bytes: i64) -> String {
    if bytes < 1024 {
        format!("{bytes} B")
    } else if bytes < 1024 * 1024 {
        format!("{:.1} KB", bytes as f64 / 1024.0)
    } else {
        format!("{:.2} MB", bytes as f64 / (1024.0 * 1024.0))
    }
}

struct PdfBuilder {
    pages: Vec<String>,
    current: String,
    y: f32,
}

impl PdfBuilder {
    fn new() -> Self {
        Self {
            pages: Vec::new(),
            current: String::new(),
            y: 790.0,
        }
    }

    fn push_page(&mut self) {
        if !self.current.is_empty() {
            self.pages.push(std::mem::take(&mut self.current));
        }
        self.y = 790.0;
    }

    fn ensure_space(&mut self, needed: f32) {
        if self.y - needed < 56.0 {
            self.push_page();
        }
    }

    fn rect_fill(&mut self, x: f32, y: f32, w: f32, h: f32, r: f32, g: f32, b: f32) {
        let _ = writeln!(
            self.current,
            "q {r:.3} {g:.3} {b:.3} rg {x:.1} {y:.1} {w:.1} {h:.1} re f Q"
        );
    }

    fn line(&mut self, x1: f32, y1: f32, x2: f32, y2: f32, r: f32, g: f32, b: f32) {
        let _ = writeln!(
            self.current,
            "q {r:.3} {g:.3} {b:.3} RG 0.6 w {x1:.1} {y1:.1} m {x2:.1} {y2:.1} l S Q"
        );
    }

    fn text(&mut self, font: &str, size: f32, x: f32, y: f32, r: f32, g: f32, b: f32, s: &str) {
        let _ = writeln!(
            self.current,
            "BT /{font} {size:.1} Tf {r:.3} {g:.3} {b:.3} rg 1 0 0 1 {x:.1} {y:.1} Tm ({}) Tj ET",
            escape_pdf_literal(s)
        );
    }

    fn section_title(&mut self, num: &str, title: &str) {
        self.ensure_space(40.0);
        self.y -= 8.0;
        let label = format!("{num}. {title}");
        self.text("F2", 12.0, 48.0, self.y, 0.08, 0.08, 0.10, &label);
        self.y -= 6.0;
        self.line(48.0, self.y, 547.0, self.y, 0.80, 0.80, 0.84);
        self.y -= 16.0;
    }

    fn kv_row(&mut self, key: &str, value: &str) {
        let wrapped = wrap_text(value, 66);
        self.ensure_space((wrapped.len() as f32) * 14.0 + 4.0);
        self.text("F2", 9.0, 52.0, self.y, 0.30, 0.30, 0.35, key);
        for (idx, line) in wrapped.iter().enumerate() {
            let line_y = self.y - (idx as f32) * 13.0;
            self.text("F1", 9.0, 195.0, line_y, 0.10, 0.10, 0.12, line);
        }
        self.y -= (wrapped.len() as f32) * 13.0 + 4.0;
    }

    fn paragraph(&mut self, text: &str, max_chars: usize, size: f32) {
        for line in wrap_text(text, max_chars) {
            self.ensure_space(size + 5.0);
            self.text("F1", size, 52.0, self.y, 0.18, 0.18, 0.22, &line);
            self.y -= size + 4.5;
        }
        self.y -= 4.0;
    }

    fn bar_row(&mut self, label: &str, count: i64, total: i64, rgb: (f32, f32, f32)) {
        self.ensure_space(22.0);
        let pct = if total > 0 {
            (count as f32 / total as f32).clamp(0.0, 1.0)
        } else {
            0.0
        };
        self.text("F2", 9.0, 52.0, self.y, 0.15, 0.15, 0.18, label);
        self.rect_fill(145.0, self.y - 2.0, 310.0, 10.0, 0.92, 0.92, 0.94);
        if pct > 0.0 {
            self.rect_fill(145.0, self.y - 2.0, 310.0 * pct, 10.0, rgb.0, rgb.1, rgb.2);
        }
        let val_text = format!("{count} ({:.0}%)", pct * 100.0);
        self.text("F1", 8.5, 465.0, self.y, 0.25, 0.25, 0.30, &val_text);
        self.y -= 18.0;
    }

    fn finish(mut self, report_id: &str) -> Vec<u8> {
        if !self.current.is_empty() {
            self.pages.push(std::mem::take(&mut self.current));
        }

        let total_pages = self.pages.len();
        for (idx, content) in self.pages.iter_mut().enumerate() {
            let footer = format!(
                "Argus Free Edition  |  Report {report_id}  |  Page {} of {total_pages}",
                idx + 1
            );
            let _ = writeln!(
                content,
                "q 0.82 0.82 0.85 RG 0.5 w 48.0 40.0 m 547.0 40.0 l S Q"
            );
            let _ = writeln!(
                content,
                "BT /F1 8.0 Tf 0.45 0.45 0.50 rg 1 0 0 1 48.0 28.0 Tm ({}) Tj ET",
                escape_pdf_literal(&footer)
            );
        }

        let mut objects: Vec<String> = Vec::new();
        // Obj 1: Catalog
        objects.push("<< /Type /Catalog /Pages 2 0 R >>".to_string());
        // Obj 2: Pages placeholder (filled after knowing page ids)
        objects.push(String::new());
        // Obj 3: Helvetica (/F1)
        objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>".to_string());
        // Obj 4: Helvetica-Bold (/F2)
        objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>".to_string());

        let mut page_ids = Vec::new();
        for stream in &self.pages {
            let content_id = objects.len() + 1;
            objects.push(format!(
                "<< /Length {} >>\nstream\n{stream}endstream",
                stream.len()
            ));
            let page_id = objects.len() + 1;
            page_ids.push(page_id);
            objects.push(format!(
                "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] \
                 /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> \
                 /Contents {content_id} 0 R >>"
            ));
        }

        let kids = page_ids
            .iter()
            .map(|id| format!("{id} 0 R"))
            .collect::<Vec<_>>()
            .join(" ");
        objects[1] = format!(
            "<< /Type /Pages /Kids [{kids}] /Count {} >>",
            page_ids.len()
        );

        let mut pdf = Vec::new();
        pdf.extend_from_slice(b"%PDF-1.4\n");

        let mut offsets = Vec::with_capacity(objects.len() + 1);
        offsets.push(0usize);

        for (idx, body) in objects.iter().enumerate() {
            offsets.push(pdf.len());
            let obj_num = idx + 1;
            pdf.extend_from_slice(format!("{obj_num} 0 obj\n{body}\nendobj\n").as_bytes());
        }

        let xref_offset = pdf.len();
        pdf.extend_from_slice(format!("xref\n0 {}\n", objects.len() + 1).as_bytes());
        pdf.extend_from_slice(b"0000000000 65535 f \n");
        for offset in offsets.iter().skip(1) {
            pdf.extend_from_slice(format!("{offset:010} 00000 n \n").as_bytes());
        }

        pdf.extend_from_slice(
            format!(
                "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n",
                objects.len() + 1
            )
            .as_bytes(),
        );

        pdf
    }
}

fn build_report_pdf(data: &FullReportData) -> Vec<u8> {
    let mut pdf = PdfBuilder::new();
    let scan_id = data.meta.scan_id.to_string();

    // 1. Cover Page
    pdf.rect_fill(0.0, 620.0, 595.0, 222.0, 0.06, 0.06, 0.08);
    pdf.text("F2", 11.0, 48.0, 785.0, 0.72, 0.72, 0.78, "ARGUS FREE EDITION");
    pdf.text(
        "F2",
        28.0,
        48.0,
        735.0,
        1.0,
        1.0,
        1.0,
        "Software Analysis Report",
    );
    pdf.text(
        "F1",
        11.0,
        48.0,
        705.0,
        0.78,
        0.78,
        0.84,
        "Understand. Analyze. Improve. Protect.",
    );
    pdf.text(
        "F2",
        14.0,
        48.0,
        652.0,
        1.0,
        1.0,
        1.0,
        &data.meta.project_name,
    );

    pdf.y = 570.0;
    pdf.text(
        "F2",
        10.0,
        48.0,
        pdf.y,
        0.35,
        0.35,
        0.40,
        "REPORT SNAPSHOT",
    );
    pdf.y -= 18.0;
    pdf.kv_row("Scan ID", &scan_id);
    pdf.kv_row("Project ID", &data.meta.project_id.to_string());
    pdf.kv_row("Scan Status", &data.meta.status.to_uppercase());
    pdf.kv_row("Argus Version", &format!("v{}", data.argus_version));
    pdf.kv_row(
        "Generated At",
        &data.generated_at.format("%Y-%m-%d %H:%M:%S UTC").to_string(),
    );
    pdf.kv_row("Total Findings", &data.summary.total_findings.to_string());
    pdf.kv_row("Critical Findings", &data.summary.critical_count.to_string());
    pdf.kv_row("High Findings", &data.summary.high_count.to_string());
    pdf.kv_row("Medium Findings", &data.summary.medium_count.to_string());
    pdf.kv_row("Low Findings", &data.summary.low_count.to_string());

    pdf.push_page();

    // 2. Project Information
    pdf.section_title("2", "Project Information");
    pdf.kv_row("Project Name", &data.meta.project_name);
    pdf.kv_row("Project ID", &data.meta.project_id.to_string());
    pdf.kv_row(
        "Programming Languages",
        &format_json_string_list(&data.meta.languages),
    );
    pdf.kv_row(
        "Frameworks",
        &format_json_string_list(&data.meta.frameworks),
    );
    pdf.kv_row("Total Files", &data.meta.total_files.to_string());
    pdf.kv_row("Total Directories", &data.meta.total_dirs.to_string());
    pdf.kv_row("Project Size", &format_bytes(data.meta.size_bytes));

    // 3. Scan Information
    pdf.section_title("3", "Scan Information");
    pdf.kv_row("Scan ID", &scan_id);
    pdf.kv_row("Scan Status", &data.meta.status.to_uppercase());
    pdf.kv_row(
        "Start Time",
        &data
            .meta
            .started_at
            .map(|d| d.format("%Y-%m-%d %H:%M:%S UTC").to_string())
            .unwrap_or_else(|| "N/A".to_string()),
    );
    pdf.kv_row(
        "Completion Time",
        &data
            .meta
            .completed_at
            .map(|d| d.format("%Y-%m-%d %H:%M:%S UTC").to_string())
            .unwrap_or_else(|| "N/A".to_string()),
    );
    pdf.kv_row("Scan Duration", &format_duration(data.meta.duration_ms));
    pdf.kv_row("Argus Version", &format!("v{}", data.argus_version));

    if data.tools.is_empty() {
        pdf.kv_row("Scanner Engines", "No scanner metadata recorded");
    } else {
        for tool in &data.tools {
            let detail = format!(
                "v{}  |  Ruleset: {}  |  Status: {}",
                tool.tool_version.as_deref().unwrap_or("unknown"),
                tool.ruleset_version.as_deref().unwrap_or("default"),
                tool.status
            );
            pdf.kv_row(&format!("Engine: {}", tool.tool_name), &detail);
        }
    }

    // 4. Executive Summary
    pdf.section_title("4", "Executive Summary");
    let exec_text = format!(
        "This report summarizes static security, code quality, secret detection, and dependency analysis \
         performed by Argus Free Edition on project \"{}\". The scan finished with status \"{}\" and recorded \
         {} total finding(s): {} Critical, {} High, {} Medium, and {} Low. Sensitive secrets are masked and \
         never exposed in full.",
        data.meta.project_name,
        data.meta.status,
        data.summary.total_findings,
        data.summary.critical_count,
        data.summary.high_count,
        data.summary.medium_count,
        data.summary.low_count,
    );
    pdf.paragraph(&exec_text, 92, 9.5);

    // 5. Findings Summary
    pdf.section_title("5", "Findings Summary");
    pdf.kv_row("Total Findings", &data.summary.total_findings.to_string());
    pdf.kv_row("Critical", &data.summary.critical_count.to_string());
    pdf.kv_row("High", &data.summary.high_count.to_string());
    pdf.kv_row("Medium", &data.summary.medium_count.to_string());
    pdf.kv_row("Low", &data.summary.low_count.to_string());

    // 6. Severity Distribution
    pdf.section_title("6", "Severity Distribution");
    let total = i64::from(data.summary.total_findings);
    pdf.bar_row("CRITICAL", i64::from(data.summary.critical_count), total, (0.86, 0.15, 0.15));
    pdf.bar_row("HIGH", i64::from(data.summary.high_count), total, (0.92, 0.35, 0.05));
    pdf.bar_row("MEDIUM", i64::from(data.summary.medium_count), total, (0.85, 0.65, 0.05));
    pdf.bar_row("LOW", i64::from(data.summary.low_count), total, (0.25, 0.45, 0.85));

    // 7. Findings Breakdown
    pdf.section_title("7", "Findings Breakdown");
    if data.by_category.is_empty() {
        pdf.paragraph("No findings recorded for this scan.", 92, 9.0);
    } else {
        for cat in &data.by_category {
            let line = format!(
                "{} total  (Critical: {}, High: {}, Medium: {}, Low: {})",
                cat.count, cat.critical_count, cat.high_count, cat.medium_count, cat.low_count
            );
            pdf.kv_row(&cat.category.to_uppercase(), &line);
        }
    }

    // 8. Detailed Findings
    pdf.section_title("8", "Detailed Findings");
    if data.findings.is_empty() {
        pdf.paragraph("No security, quality, secret, or dependency findings were detected.", 92, 9.0);
    } else {
        for (i, f) in data.findings.iter().enumerate() {
            pdf.ensure_space(74.0);
            let header = format!(
                "#{:02}  [{}]  {}  ({})",
                i + 1,
                f.severity.to_uppercase(),
                f.title,
                f.rule_id
            );
            for line in wrap_text(&header, 88) {
                pdf.ensure_space(14.0);
                pdf.text("F2", 9.5, 52.0, pdf.y, 0.08, 0.08, 0.12, &line);
                pdf.y -= 13.0;
            }
            pdf.text(
                "F1",
                8.5,
                52.0,
                pdf.y,
                0.35,
                0.35,
                0.40,
                &format!(
                    "Category: {}  |  Source: {}  |  Location: {}:{}  |  Status: {}",
                    f.category, f.source, f.file, f.line, f.status
                ),
            );
            pdf.y -= 12.0;
            pdf.paragraph(&format!("Description: {}", f.description), 92, 8.5);
            if let Some(evidence) = &f.evidence_masked {
                if !evidence.trim().is_empty() {
                    pdf.paragraph(&format!("Masked Evidence: {evidence}"), 92, 8.0);
                }
            }
            pdf.y -= 4.0;
        }
    }

    // 9. Recommendations
    pdf.section_title("9", "Recommendations");
    if data.findings.is_empty() {
        pdf.paragraph("No remediation actions required for this scan.", 92, 9.0);
    } else {
        for (i, f) in data.findings.iter().enumerate() {
            pdf.ensure_space(46.0);
            let heading = format!(
                "#{:02}  [{}]  {}  ({}:{})",
                i + 1,
                f.severity.to_uppercase(),
                f.title,
                f.file,
                f.line
            );
            for line in wrap_text(&heading, 88) {
                pdf.ensure_space(14.0);
                pdf.text("F2", 9.0, 52.0, pdf.y, 0.10, 0.10, 0.14, &line);
                pdf.y -= 12.5;
            }
            pdf.paragraph(&format!("Recommendation: {}", f.recommendation), 92, 8.5);
        }
    }

    // 10. Report Metadata
    pdf.section_title("10", "Report Metadata");
    pdf.kv_row("Product", "Argus Free Edition");
    pdf.kv_row("Argus Version", &format!("v{}", data.argus_version));
    pdf.kv_row("Report Format", "PDF 1.4 (Generated by Argus Rust API)");
    pdf.kv_row("Scan ID", &scan_id);
    pdf.kv_row(
        "Generated At",
        &data.generated_at.format("%Y-%m-%d %H:%M:%S UTC").to_string(),
    );
    pdf.kv_row(
        "Security Note",
        "Sensitive values and detected secrets are masked and never exported in plaintext.",
    );

    pdf.finish(&scan_id)
}