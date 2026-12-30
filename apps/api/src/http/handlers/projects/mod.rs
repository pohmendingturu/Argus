use crate::{app::AppState, http::middleware::auth::AuthUser};
use axum::{
    extract::{Multipart, Path, State},
    http::StatusCode,
    Json,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::PathBuf;
use tokio::fs;
use uuid::Uuid;

const MAX_ZIP_BYTES: usize = 50 * 1024 * 1024; // 50 MB

#[derive(Debug, Deserialize)]
pub struct CreateProjectRequest {
    pub name: String,
    pub description: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateProjectRequest {
    pub name: Option<String>,
    pub description: Option<String>,
    pub status: Option<String>, // "active" | "archived"
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct ProjectResponse {
    pub id: Uuid,
    pub name: String,
    pub description: Option<String>,
    pub status: String,
    pub languages: Value,
    pub frameworks: Value,
    pub total_files: i32,
    pub total_dirs: i32,
    pub size_bytes: i64,
    pub last_scan_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

pub async fn list_projects(
    auth_user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let projects = sqlx::query_as::<_, ProjectResponse>(
        r#"
        SELECT id, name, description, status, languages, frameworks,
               total_files, total_dirs, size_bytes, last_scan_at,
               created_at, updated_at
        FROM projects
        WHERE user_id = $1
        ORDER BY created_at DESC
        "#,
    )
    .bind(auth_user.id)
    .fetch_all(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to fetch projects" })),
        )
    })?;

    Ok(Json(json!({ "projects": projects })))
}

pub async fn create_project(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<CreateProjectRequest>,
) -> Result<(StatusCode, Json<Value>), (StatusCode, Json<Value>)> {
    let name = payload.name.trim();
    if name.is_empty() || name.len() > 150 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Project name must be between 1 and 150 characters" })),
        ));
    }

    let description = payload
        .description
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());

    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let project = sqlx::query_as::<_, ProjectResponse>(
        r#"
        INSERT INTO projects (user_id, name, description)
        VALUES ($1, $2, $3)
        RETURNING id, name, description, status, languages, frameworks,
                  total_files, total_dirs, size_bytes, last_scan_at,
                  created_at, updated_at
        "#,
    )
    .bind(auth_user.id)
    .bind(name)
    .bind(description)
    .fetch_one(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to create project" })),
        )
    })?;

    Ok((StatusCode::CREATED, Json(json!({ "project": project }))))
}

pub async fn get_project(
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

    let project = sqlx::query_as::<_, ProjectResponse>(
        r#"
        SELECT id, name, description, status, languages, frameworks,
               total_files, total_dirs, size_bytes, last_scan_at,
               created_at, updated_at
        FROM projects
        WHERE id = $1 AND user_id = $2
        "#,
    )
    .bind(project_id)
    .bind(auth_user.id)
    .fetch_optional(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to fetch project" })),
        )
    })?
    .ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(json!({ "message": "Project not found" })),
        )
    })?;

    Ok(Json(json!({ "project": project })))
}

pub async fn update_project(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Path(project_id): Path<Uuid>,
    Json(payload): Json<UpdateProjectRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let next_status = match payload.status.as_deref() {
        Some(raw) => {
            let s = raw.trim().to_lowercase();
            if !matches!(s.as_str(), "active" | "archived") {
                return Err((
                    StatusCode::BAD_REQUEST,
                    Json(json!({ "message": "Status must be 'active' or 'archived'" })),
                ));
            }
            Some(s)
        }
        None => None,
    };

    let next_name = match payload.name.as_deref() {
        Some(raw) => {
            let n = raw.trim();
            if n.is_empty() || n.len() > 150 {
                return Err((
                    StatusCode::BAD_REQUEST,
                    Json(json!({ "message": "Project name must be between 1 and 150 characters" })),
                ));
            }
            Some(n.to_string())
        }
        None => None,
    };

    let next_description = payload
        .description
        .as_deref()
        .map(str::trim)
        .map(str::to_string);

    let project = sqlx::query_as::<_, ProjectResponse>(
        r#"
        UPDATE projects
        SET name = COALESCE($1, name),
            description = COALESCE($2, description),
            status = COALESCE($3, status),
            updated_at = NOW()
        WHERE id = $4 AND user_id = $5
        RETURNING id, name, description, status, languages, frameworks,
                  total_files, total_dirs, size_bytes, last_scan_at,
                  created_at, updated_at
        "#,
    )
    .bind(next_name)
    .bind(next_description)
    .bind(next_status)
    .bind(project_id)
    .bind(auth_user.id)
    .fetch_optional(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to update project" })),
        )
    })?
    .ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(json!({ "message": "Project not found" })),
        )
    })?;

    Ok(Json(json!({ "project": project })))
}

pub async fn delete_project(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Path(project_id): Path<Uuid>,
) -> Result<StatusCode, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let result = sqlx::query("DELETE FROM projects WHERE id = $1 AND user_id = $2")
        .bind(project_id)
        .bind(auth_user.id)
        .execute(pool)
        .await
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "message": "Failed to delete project" })),
            )
        })?;

    if result.rows_affected() == 0 {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "message": "Project not found" })),
        ));
    }

    Ok(StatusCode::NO_CONTENT)
}

pub async fn upload_project_zip(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Path(project_id): Path<Uuid>,
    mut multipart: Multipart,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let exists = sqlx::query_scalar::<_, Uuid>(
        "SELECT id FROM projects WHERE id = $1 AND user_id = $2",
    )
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

    if exists.is_none() {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "message": "Project not found" })),
        ));
    }

    let mut saved_bytes: usize = 0;
    let mut found_file = false;

    while let Some(field) = multipart.next_field().await.map_err(|_| {
        (
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Invalid multipart upload" })),
        )
    })? {
        let filename = field.file_name().unwrap_or("").to_lowercase();
        if !filename.ends_with(".zip") {
            continue;
        }

        let data = field.bytes().await.map_err(|_| {
            (
                StatusCode::BAD_REQUEST,
                Json(json!({ "message": "Failed to read uploaded file" })),
            )
        })?;

        if data.len() > MAX_ZIP_BYTES {
            return Err((
                StatusCode::PAYLOAD_TOO_LARGE,
                Json(json!({ "message": "ZIP file exceeds the 50 MB limit" })),
            ));
        }

        let upload_dir = PathBuf::from("storage/app/private/uploads");
        fs::create_dir_all(&upload_dir).await.map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "message": "Failed to prepare upload directory" })),
            )
        })?;

        let target_path = upload_dir.join(format!("{project_id}.zip"));
        fs::write(&target_path, &data).await.map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "message": "Failed to store uploaded archive" })),
            )
        })?;

        saved_bytes = data.len();
        found_file = true;
        break;
    }

    if !found_file {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "No .zip file provided in upload" })),
        ));
    }

    sqlx::query("UPDATE projects SET size_bytes = $1, updated_at = NOW() WHERE id = $2")
        .bind(saved_bytes as i64)
        .bind(project_id)
        .execute(pool)
        .await
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "message": "Failed to update project size" })),
            )
        })?;

    Ok(Json(json!({
        "message": "ZIP uploaded successfully",
        "project_id": project_id,
        "size_bytes": saved_bytes
    })))
}