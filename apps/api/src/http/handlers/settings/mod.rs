use crate::{
    app::AppState,
    http::middleware::auth::AuthUser,
    services::{mailer, storage, totp},
};
use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use axum::{
    extract::{Multipart, Path, State},
    http::{header, HeaderMap, StatusCode},
    Json,
};
use chrono::{DateTime, Duration, Utc};
use rand::RngCore;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use uuid::Uuid;

pub fn hash_token(raw_token: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(raw_token.as_bytes());
    hex::encode(hasher.finalize())
}

pub fn extract_bearer_token(headers: &HeaderMap) -> Option<&str> {
    headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
}

pub fn parse_device_label(user_agent: Option<&str>) -> String {
    let ua = user_agent.unwrap_or("").to_lowercase();
    let os = if ua.contains("android") {
        "Android"
    } else if ua.contains("iphone") || ua.contains("ipad") {
        "iOS"
    } else if ua.contains("windows") {
        "Windows"
    } else if ua.contains("mac os") || ua.contains("macintosh") {
        "macOS"
    } else if ua.contains("linux") {
        "Linux"
    } else {
        "Unknown OS"
    };

    let browser = if ua.contains("edg/") {
        "Edge"
    } else if ua.contains("chrome/") {
        "Chrome"
    } else if ua.contains("firefox/") {
        "Firefox"
    } else if ua.contains("safari/") {
        "Safari"
    } else {
        "Browser"
    };

    format!("{browser} on {os}")
}

fn validate_username(raw: &str) -> Result<String, &'static str> {
    let u = raw.trim().to_lowercase();
    if u.len() < 3 || u.len() > 30 {
        return Err("Username must be between 3 and 30 characters");
    }
    if !u
        .chars()
        .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_' || c == '-')
    {
        return Err("Username may only contain lowercase letters, numbers, '_' and '-'");
    }
    Ok(u)
}

fn default_excluded_paths() -> Vec<String> {
    vec![
        "node_modules/".to_string(),
        "vendor/".to_string(),
        "dist/".to_string(),
        "build/".to_string(),
        "coverage/".to_string(),
        ".git/".to_string(),
    ]
}

fn validate_excluded_paths(paths: &[String]) -> Result<Vec<String>, &'static str> {
    if paths.len() > 50 {
        return Err("Maximum 50 excluded paths allowed");
    }
    let mut cleaned: Vec<String> = Vec::new();
    for raw in paths {
        let p = raw.trim();
        if p.is_empty() {
            continue;
        }
        if p.len() > 120 {
            return Err("Each excluded path must be at most 120 characters");
        }
        if p.contains("..") || p.starts_with('/') || p.contains('\0') {
            return Err("Excluded paths must be relative and cannot contain '..'");
        }
        if !cleaned.iter().any(|existing| existing == p) {
            cleaned.push(p.to_string());
        }
    }
    Ok(cleaned)
}

pub async fn record_audit_log(
    pool: &sqlx::PgPool,
    user_id: Uuid,
    action: &str,
    metadata: Value,
) {
    let _ = sqlx::query(
        r#"
        INSERT INTO audit_logs (user_id, action, resource_type, resource_id, metadata)
        VALUES ($1, $2, 'user', $1, $3)
        "#,
    )
    .persistent(false)
    .bind(user_id)
    .bind(action)
    .bind(metadata)
    .execute(pool)
    .await;
}

pub async fn create_notification(
    pool: &sqlx::PgPool,
    user_id: Uuid,
    category: &str,
    title: &str,
    message: &str,
    link: Option<&str>,
) {
    let _ = sqlx::query(
        r#"
        INSERT INTO notifications (user_id, category, title, message, link)
        VALUES ($1, $2, $3, $4, $5)
        "#,
    )
    .persistent(false)
    .bind(user_id)
    .bind(category)
    .bind(title)
    .bind(message)
    .bind(link)
    .execute(pool)
    .await;
}

// =======================
// PHASE 1: PROFILE
// =======================

#[derive(Debug, Deserialize)]
pub struct UpdateProfileRequest {
    pub name: String,
    pub username: Option<String>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct ProfileResponse {
    pub id: Uuid,
    pub name: String,
    pub username: Option<String>,
    pub email: String,
    pub avatar_path: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

pub async fn update_profile(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<UpdateProfileRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let name = payload.name.trim();
    if name.is_empty() || name.len() > 120 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Name is required and must be at most 120 characters" })),
        ));
    }

    let username = match payload.username.as_deref() {
        Some(raw) if !raw.trim().is_empty() => Some(validate_username(raw).map_err(|msg| {
            (StatusCode::BAD_REQUEST, Json(json!({ "message": msg })))
        })?),
        _ => None,
    };

    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let user = sqlx::query_as::<_, ProfileResponse>(
        r#"
        UPDATE users
        SET name = $1, username = $2, updated_at = NOW()
        WHERE id = $3
        RETURNING id, name, username, email, avatar_path, created_at, updated_at
        "#,
    )
    .persistent(false)
    .bind(name)
    .bind(&username)
    .bind(auth_user.id)
    .fetch_one(pool)
    .await
    .map_err(|err| {
        if let sqlx::Error::Database(db_err) = &err {
            if db_err.code().as_deref() == Some("23505") {
                return (
                    StatusCode::CONFLICT,
                    Json(json!({ "message": "Username is already taken" })),
                );
            }
        }
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to update profile" })),
        )
    })?;

    record_audit_log(
        pool,
        auth_user.id,
        "profile.updated",
        json!({ "has_username": username.is_some() }),
    )
    .await;

    Ok(Json(json!({ "user": user })))
}

// =======================
// PHASE 1: SECURITY
// =======================

#[derive(Debug, Deserialize)]
pub struct ChangePasswordRequest {
    pub current_password: String,
    pub new_password: String,
    pub confirm_password: String,
}

pub async fn change_password(
    auth_user: AuthUser,
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<ChangePasswordRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if payload.new_password.len() < 8 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "New password must be at least 8 characters" })),
        ));
    }
    if payload.new_password != payload.confirm_password {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Password confirmation does not match" })),
        ));
    }
    if payload.new_password == payload.current_password {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "New password must be different from current password" })),
        ));
    }

    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let current_hash = sqlx::query_scalar::<_, String>(
        "SELECT password_hash FROM users WHERE id = $1",
    )
    .persistent(false)
    .bind(auth_user.id)
    .fetch_optional(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Database error" })),
        )
    })?
    .ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(json!({ "message": "User not found" })),
        )
    })?;

    let parsed_hash = PasswordHash::new(&current_hash).map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Invalid stored password format" })),
        )
    })?;

    Argon2::default()
        .verify_password(payload.current_password.as_bytes(), &parsed_hash)
        .map_err(|_| {
            (
                StatusCode::UNAUTHORIZED,
                Json(json!({ "message": "Current password is incorrect" })),
            )
        })?;

    let salt = SaltString::generate(&mut OsRng);
    let new_hash = Argon2::default()
        .hash_password(payload.new_password.as_bytes(), &salt)
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "message": "Failed to hash new password" })),
            )
        })?
        .to_string();

    sqlx::query("UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2")
        .persistent(false)
        .bind(&new_hash)
        .bind(auth_user.id)
        .execute(pool)
        .await
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "message": "Failed to update password" })),
            )
        })?;

    let current_token_hash = extract_bearer_token(&headers).map(hash_token);
    let revoked = if let Some(hash) = current_token_hash {
        sqlx::query(
            r#"
            UPDATE user_sessions
            SET revoked_at = NOW()
            WHERE user_id = $1 AND revoked_at IS NULL AND token_hash <> $2
            "#,
        )
        .persistent(false)
        .bind(auth_user.id)
        .bind(hash)
        .execute(pool)
        .await
        .map(|r| r.rows_affected())
        .unwrap_or(0)
    } else {
        0
    };

    record_audit_log(
        pool,
        auth_user.id,
        "security.password_changed",
        json!({ "revoked_other_sessions": revoked }),
    )
    .await;

    create_notification(
        pool,
        auth_user.id,
        "security",
        "Password diubah",
        "Password akun Argus kamu baru saja diperbarui. Jika ini bukan kamu, segera cabut sesi aktif.",
        Some("/settings"),
    )
    .await;

    Ok(Json(json!({
        "message": "Password updated successfully",
        "revoked_other_sessions": revoked
    })))
}

#[derive(Debug, Serialize, sqlx::FromRow)]
struct SessionRow {
    id: Uuid,
    token_hash: String,
    device_name: String,
    user_agent: Option<String>,
    ip_address: Option<String>,
    last_active_at: DateTime<Utc>,
    created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
pub struct SessionResponse {
    pub id: Uuid,
    pub device_name: String,
    pub user_agent: Option<String>,
    pub ip_address: Option<String>,
    pub last_active_at: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
    pub is_current: bool,
}

pub async fn list_sessions(
    auth_user: AuthUser,
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let current_hash = extract_bearer_token(&headers).map(hash_token);

    let rows = sqlx::query_as::<_, SessionRow>(
        r#"
        SELECT id, token_hash, device_name, user_agent, ip_address, last_active_at, created_at
        FROM user_sessions
        WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > NOW()
        ORDER BY last_active_at DESC
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .fetch_all(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to fetch active sessions" })),
        )
    })?;

    let sessions: Vec<SessionResponse> = rows
        .into_iter()
        .map(|row| {
            let is_current = current_hash
                .as_deref()
                .map(|h| h == row.token_hash)
                .unwrap_or(false);
            SessionResponse {
                id: row.id,
                device_name: row.device_name,
                user_agent: row.user_agent,
                ip_address: row.ip_address,
                last_active_at: row.last_active_at,
                created_at: row.created_at,
                is_current,
            }
        })
        .collect();

    Ok(Json(json!({ "sessions": sessions })))
}

pub async fn revoke_session(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Path(session_id): Path<Uuid>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let result = sqlx::query(
        r#"
        UPDATE user_sessions
        SET revoked_at = NOW()
        WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
        "#,
    )
    .persistent(false)
    .bind(session_id)
    .bind(auth_user.id)
    .execute(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to revoke session" })),
        )
    })?;

    if result.rows_affected() == 0 {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "message": "Active session not found" })),
        ));
    }

    record_audit_log(
        pool,
        auth_user.id,
        "security.session_revoked",
        json!({ "session_id": session_id }),
    )
    .await;

    Ok(Json(json!({ "message": "Session revoked" })))
}

pub async fn revoke_other_sessions(
    auth_user: AuthUser,
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let current_hash = extract_bearer_token(&headers).map(hash_token).ok_or_else(|| {
        (
            StatusCode::UNAUTHORIZED,
            Json(json!({ "message": "Missing Authorization header" })),
        )
    })?;

    let revoked = sqlx::query(
        r#"
        UPDATE user_sessions
        SET revoked_at = NOW()
        WHERE user_id = $1 AND revoked_at IS NULL AND token_hash <> $2
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .bind(&current_hash)
    .execute(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to revoke other sessions" })),
        )
    })?
    .rows_affected();

    record_audit_log(
        pool,
        auth_user.id,
        "security.other_sessions_revoked",
        json!({ "revoked_count": revoked }),
    )
    .await;

    Ok(Json(json!({
        "message": "Other sessions revoked",
        "revoked_count": revoked
    })))
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct AuditLogResponse {
    pub id: Uuid,
    pub action: String,
    pub metadata: Value,
    pub created_at: DateTime<Utc>,
}

pub async fn security_activity(
    auth_user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let logs = sqlx::query_as::<_, AuditLogResponse>(
        r#"
        SELECT id, action, metadata, created_at
        FROM audit_logs
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT 30
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .fetch_all(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to fetch security activity" })),
        )
    })?;

    Ok(Json(json!({ "activities": logs })))
}

// =======================
// PHASE 2: APPEARANCE & PREFERENCES
// =======================

#[derive(Debug, Serialize, Deserialize, sqlx::FromRow)]
pub struct UserPreferencesResponse {
    pub theme: String,
    pub language: String,
    pub timezone: String,
    pub date_format: String,
    pub default_landing_page: String,
    pub compact_mode: bool,
}

impl Default for UserPreferencesResponse {
    fn default() -> Self {
        Self {
            theme: "dark".to_string(),
            language: "id".to_string(),
            timezone: "auto".to_string(),
            date_format: "DD/MM/YYYY".to_string(),
            default_landing_page: "/dashboard".to_string(),
            compact_mode: false,
        }
    }
}

pub async fn get_preferences(
    auth_user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let prefs = sqlx::query_as::<_, UserPreferencesResponse>(
        r#"
        SELECT theme, language, timezone, date_format, default_landing_page, compact_mode
        FROM user_preferences
        WHERE user_id = $1
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .fetch_optional(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to fetch preferences" })),
        )
    })?
    .unwrap_or_default();

    Ok(Json(json!({ "preferences": prefs })))
}

pub async fn update_preferences(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<UserPreferencesResponse>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let theme = payload.theme.trim().to_lowercase();
    let language = payload.language.trim().to_lowercase();
    let timezone = payload.timezone.trim();
    let date_format = payload.date_format.trim();
    let landing = payload.default_landing_page.trim();

    if !matches!(theme.as_str(), "dark" | "light" | "system") {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Invalid theme value" })),
        ));
    }
    if !matches!(language.as_str(), "id" | "en") {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Invalid language value" })),
        ));
    }
    if timezone.is_empty() || timezone.len() > 64 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Invalid timezone value" })),
        ));
    }
    if !matches!(date_format, "DD/MM/YYYY" | "MM/DD/YYYY" | "YYYY-MM-DD") {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Invalid date format" })),
        ));
    }
    if !matches!(landing, "/dashboard" | "/projects") {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Invalid default landing page" })),
        ));
    }

    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let saved = sqlx::query_as::<_, UserPreferencesResponse>(
        r#"
        INSERT INTO user_preferences (
            user_id, theme, language, timezone, date_format, default_landing_page, compact_mode, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
        ON CONFLICT (user_id) DO UPDATE SET
            theme = EXCLUDED.theme,
            language = EXCLUDED.language,
            timezone = EXCLUDED.timezone,
            date_format = EXCLUDED.date_format,
            default_landing_page = EXCLUDED.default_landing_page,
            compact_mode = EXCLUDED.compact_mode,
            updated_at = NOW()
        RETURNING theme, language, timezone, date_format, default_landing_page, compact_mode
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .bind(&theme)
    .bind(&language)
    .bind(timezone)
    .bind(date_format)
    .bind(landing)
    .bind(payload.compact_mode)
    .fetch_one(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to save preferences" })),
        )
    })?;

    record_audit_log(
        pool,
        auth_user.id,
        "preferences.updated",
        json!({ "theme": theme, "language": language, "compact_mode": payload.compact_mode }),
    )
    .await;

    Ok(Json(json!({ "preferences": saved })))
}

// =======================
// PHASE 2: SCAN CONFIGURATION
// =======================

#[derive(Debug, Serialize, sqlx::FromRow)]
struct ScanConfigRow {
    enable_security_analysis: bool,
    enable_code_quality: bool,
    enable_secret_detection: bool,
    enable_dependency_analysis: bool,
    default_severity_filter: String,
    excluded_paths: Value,
    scan_timeout_seconds: i32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ScanConfigPayload {
    pub enable_security_analysis: bool,
    pub enable_code_quality: bool,
    pub enable_secret_detection: bool,
    pub enable_dependency_analysis: bool,
    pub default_severity_filter: String,
    pub excluded_paths: Vec<String>,
    pub scan_timeout_seconds: i32,
}

impl Default for ScanConfigPayload {
    fn default() -> Self {
        Self {
            enable_security_analysis: true,
            enable_code_quality: true,
            enable_secret_detection: true,
            enable_dependency_analysis: true,
            default_severity_filter: "all".to_string(),
            excluded_paths: default_excluded_paths(),
            scan_timeout_seconds: 300,
        }
    }
}

pub async fn get_scan_config(
    auth_user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let row = sqlx::query_as::<_, ScanConfigRow>(
        r#"
        SELECT enable_security_analysis, enable_code_quality, enable_secret_detection,
               enable_dependency_analysis, default_severity_filter, excluded_paths,
               scan_timeout_seconds
        FROM user_scan_configs
        WHERE user_id = $1
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .fetch_optional(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to fetch scan configuration" })),
        )
    })?;

    let config = match row {
        Some(r) => ScanConfigPayload {
            enable_security_analysis: r.enable_security_analysis,
            enable_code_quality: r.enable_code_quality,
            enable_secret_detection: r.enable_secret_detection,
            enable_dependency_analysis: r.enable_dependency_analysis,
            default_severity_filter: r.default_severity_filter,
            excluded_paths: serde_json::from_value(r.excluded_paths)
                .unwrap_or_else(|_| default_excluded_paths()),
            scan_timeout_seconds: r.scan_timeout_seconds,
        },
        None => ScanConfigPayload::default(),
    };

    Ok(Json(json!({ "scan_config": config })))
}

pub async fn update_scan_config(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<ScanConfigPayload>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    if !payload.enable_security_analysis
        && !payload.enable_code_quality
        && !payload.enable_secret_detection
        && !payload.enable_dependency_analysis
    {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "At least one analysis module must be enabled" })),
        ));
    }

    let severity = payload.default_severity_filter.trim().to_lowercase();
    if !matches!(
        severity.as_str(),
        "all" | "critical" | "high" | "medium" | "low"
    ) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Invalid default severity filter" })),
        ));
    }

    if !(60..=600).contains(&payload.scan_timeout_seconds) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Scan timeout must be between 60 and 600 seconds" })),
        ));
    }

    let cleaned_paths = validate_excluded_paths(&payload.excluded_paths).map_err(|msg| {
        (StatusCode::BAD_REQUEST, Json(json!({ "message": msg })))
    })?;
    let paths_json = json!(cleaned_paths);

    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    sqlx::query(
        r#"
        INSERT INTO user_scan_configs (
            user_id, enable_security_analysis, enable_code_quality,
            enable_secret_detection, enable_dependency_analysis,
            default_severity_filter, excluded_paths, scan_timeout_seconds, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
        ON CONFLICT (user_id) DO UPDATE SET
            enable_security_analysis = EXCLUDED.enable_security_analysis,
            enable_code_quality = EXCLUDED.enable_code_quality,
            enable_secret_detection = EXCLUDED.enable_secret_detection,
            enable_dependency_analysis = EXCLUDED.enable_dependency_analysis,
            default_severity_filter = EXCLUDED.default_severity_filter,
            excluded_paths = EXCLUDED.excluded_paths,
            scan_timeout_seconds = EXCLUDED.scan_timeout_seconds,
            updated_at = NOW()
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .bind(payload.enable_security_analysis)
    .bind(payload.enable_code_quality)
    .bind(payload.enable_secret_detection)
    .bind(payload.enable_dependency_analysis)
    .bind(&severity)
    .bind(&paths_json)
    .bind(payload.scan_timeout_seconds)
    .execute(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to save scan configuration" })),
        )
    })?;

    record_audit_log(
        pool,
        auth_user.id,
        "scan_config.updated",
        json!({
            "timeout_seconds": payload.scan_timeout_seconds,
            "excluded_count": cleaned_paths.len()
        }),
    )
    .await;

    Ok(Json(json!({
        "scan_config": ScanConfigPayload {
            enable_security_analysis: payload.enable_security_analysis,
            enable_code_quality: payload.enable_code_quality,
            enable_secret_detection: payload.enable_secret_detection,
            enable_dependency_analysis: payload.enable_dependency_analysis,
            default_severity_filter: severity,
            excluded_paths: cleaned_paths,
            scan_timeout_seconds: payload.scan_timeout_seconds,
        }
    })))
}

// =======================
// PHASE 3: NOTIFICATIONS
// =======================

#[derive(Debug, Serialize, Deserialize, sqlx::FromRow)]
pub struct NotificationPreferencesResponse {
    pub scan_completed: bool,
    pub scan_failed: bool,
    pub critical_findings: bool,
    pub high_findings: bool,
    pub project_activity: bool,
    pub account_security_alerts: bool,
    pub in_app_enabled: bool,
    pub email_enabled: bool,
}

impl Default for NotificationPreferencesResponse {
    fn default() -> Self {
        Self {
            scan_completed: true,
            scan_failed: true,
            critical_findings: true,
            high_findings: false,
            project_activity: false,
            account_security_alerts: true,
            in_app_enabled: true,
            email_enabled: false,
        }
    }
}

pub async fn get_notification_preferences(
    auth_user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let prefs = sqlx::query_as::<_, NotificationPreferencesResponse>(
        r#"
        SELECT scan_completed, scan_failed, critical_findings, high_findings,
               project_activity, account_security_alerts, in_app_enabled, email_enabled
        FROM user_notification_preferences
        WHERE user_id = $1
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .fetch_optional(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to fetch notification preferences" })),
        )
    })?
    .unwrap_or_default();

    Ok(Json(json!({ "notification_preferences": prefs })))
}

pub async fn update_notification_preferences(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<NotificationPreferencesResponse>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    // Security alerts are always kept ON for account safety
    let saved = sqlx::query_as::<_, NotificationPreferencesResponse>(
        r#"
        INSERT INTO user_notification_preferences (
            user_id, scan_completed, scan_failed, critical_findings, high_findings,
            project_activity, account_security_alerts, in_app_enabled, email_enabled, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7, $8, NOW())
        ON CONFLICT (user_id) DO UPDATE SET
            scan_completed = EXCLUDED.scan_completed,
            scan_failed = EXCLUDED.scan_failed,
            critical_findings = EXCLUDED.critical_findings,
            high_findings = EXCLUDED.high_findings,
            project_activity = EXCLUDED.project_activity,
            account_security_alerts = TRUE,
            in_app_enabled = EXCLUDED.in_app_enabled,
            email_enabled = EXCLUDED.email_enabled,
            updated_at = NOW()
        RETURNING scan_completed, scan_failed, critical_findings, high_findings,
                  project_activity, account_security_alerts, in_app_enabled, email_enabled
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .bind(payload.scan_completed)
    .bind(payload.scan_failed)
    .bind(payload.critical_findings)
    .bind(payload.high_findings)
    .bind(payload.project_activity)
    .bind(payload.in_app_enabled)
    .bind(payload.email_enabled)
    .fetch_one(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to save notification preferences" })),
        )
    })?;

    record_audit_log(
        pool,
        auth_user.id,
        "notifications.preferences_updated",
        json!({ "in_app_enabled": saved.in_app_enabled, "email_enabled": saved.email_enabled }),
    )
    .await;

    Ok(Json(json!({ "notification_preferences": saved })))
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct NotificationItem {
    pub id: Uuid,
    pub category: String,
    pub title: String,
    pub message: String,
    pub link: Option<String>,
    pub is_read: bool,
    pub created_at: DateTime<Utc>,
}

pub async fn list_notifications(
    auth_user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let items = sqlx::query_as::<_, NotificationItem>(
        r#"
        SELECT id, category, title, message, link, is_read, created_at
        FROM notifications
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT 25
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .fetch_all(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to fetch notifications" })),
        )
    })?;

    let unread_count = items.iter().filter(|n| !n.is_read).count();

    Ok(Json(json!({
        "notifications": items,
        "unread_count": unread_count
    })))
}

pub async fn mark_notification_read(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Path(notification_id): Path<Uuid>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let result = sqlx::query(
        r#"
        UPDATE notifications
        SET is_read = TRUE
        WHERE id = $1 AND user_id = $2
        "#,
    )
    .persistent(false)
    .bind(notification_id)
    .bind(auth_user.id)
    .execute(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to update notification" })),
        )
    })?;

    if result.rows_affected() == 0 {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "message": "Notification not found" })),
        ));
    }

    Ok(Json(json!({ "message": "Notification marked as read" })))
}

pub async fn mark_all_notifications_read(
    auth_user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let updated = sqlx::query(
        r#"
        UPDATE notifications
        SET is_read = TRUE
        WHERE user_id = $1 AND is_read = FALSE
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .execute(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to mark notifications as read" })),
        )
    })?
    .rows_affected();

    Ok(Json(json!({
        "message": "All notifications marked as read",
        "updated_count": updated
    })))
}

// =======================
// PHASE 3: DATA & PRIVACY
// =======================

pub async fn delete_scan_history(
    auth_user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let deleted = sqlx::query(
        r#"
        DELETE FROM scans
        WHERE project_id IN (SELECT id FROM projects WHERE user_id = $1)
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .execute(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to delete scan history" })),
        )
    })?
    .rows_affected();

    let _ = sqlx::query(
        "UPDATE projects SET last_scan_at = NULL, updated_at = NOW() WHERE user_id = $1",
    )
    .persistent(false)
    .bind(auth_user.id)
    .execute(pool)
    .await;

    record_audit_log(
        pool,
        auth_user.id,
        "privacy.scan_history_deleted",
        json!({ "deleted_scans": deleted }),
    )
    .await;

    Ok(Json(json!({
        "message": "Scan history deleted",
        "deleted_scans": deleted
    })))
}

#[derive(Debug, Serialize, sqlx::FromRow)]
struct ExportProjectRow {
    id: Uuid,
    name: String,
    description: Option<String>,
    status: String,
    languages: Value,
    frameworks: Value,
    total_files: i32,
    total_dirs: i32,
    size_bytes: i64,
    last_scan_at: Option<DateTime<Utc>>,
    created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
struct ExportScanRow {
    id: Uuid,
    project_id: Uuid,
    status: String,
    duration_ms: Option<i32>,
    created_at: DateTime<Utc>,
    completed_at: Option<DateTime<Utc>>,
    total_findings: Option<i32>,
    critical_count: Option<i32>,
    high_count: Option<i32>,
    medium_count: Option<i32>,
    low_count: Option<i32>,
}

pub async fn export_account_data(
    auth_user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let profile = sqlx::query_as::<_, ProfileResponse>(
        r#"
        SELECT id, name, username, email, avatar_path, created_at, updated_at
        FROM users
        WHERE id = $1
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .fetch_one(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to fetch profile for export" })),
        )
    })?;

    let preferences = sqlx::query_as::<_, UserPreferencesResponse>(
        r#"
        SELECT theme, language, timezone, date_format, default_landing_page, compact_mode
        FROM user_preferences
        WHERE user_id = $1
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .fetch_optional(pool)
    .await
    .ok()
    .flatten()
    .unwrap_or_default();

    let scan_config_row = sqlx::query_as::<_, ScanConfigRow>(
        r#"
        SELECT enable_security_analysis, enable_code_quality, enable_secret_detection,
               enable_dependency_analysis, default_severity_filter, excluded_paths,
               scan_timeout_seconds
        FROM user_scan_configs
        WHERE user_id = $1
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .fetch_optional(pool)
    .await
    .ok()
    .flatten();

    let scan_config = match scan_config_row {
        Some(r) => ScanConfigPayload {
            enable_security_analysis: r.enable_security_analysis,
            enable_code_quality: r.enable_code_quality,
            enable_secret_detection: r.enable_secret_detection,
            enable_dependency_analysis: r.enable_dependency_analysis,
            default_severity_filter: r.default_severity_filter,
            excluded_paths: serde_json::from_value(r.excluded_paths)
                .unwrap_or_else(|_| default_excluded_paths()),
            scan_timeout_seconds: r.scan_timeout_seconds,
        },
        None => ScanConfigPayload::default(),
    };

    let notification_preferences = sqlx::query_as::<_, NotificationPreferencesResponse>(
        r#"
        SELECT scan_completed, scan_failed, critical_findings, high_findings,
               project_activity, account_security_alerts, in_app_enabled, email_enabled
        FROM user_notification_preferences
        WHERE user_id = $1
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .fetch_optional(pool)
    .await
    .ok()
    .flatten()
    .unwrap_or_default();

    let projects = sqlx::query_as::<_, ExportProjectRow>(
        r#"
        SELECT id, name, description, status, languages, frameworks,
               total_files, total_dirs, size_bytes, last_scan_at, created_at
        FROM projects
        WHERE user_id = $1
        ORDER BY created_at DESC
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .fetch_all(pool)
    .await
    .unwrap_or_default();

    let scans = sqlx::query_as::<_, ExportScanRow>(
        r#"
        SELECT s.id, s.project_id, s.status, s.duration_ms, s.created_at, s.completed_at,
               ss.total_findings, ss.critical_count, ss.high_count, ss.medium_count, ss.low_count
        FROM scans s
        JOIN projects p ON p.id = s.project_id
        LEFT JOIN scan_summaries ss ON ss.scan_id = s.id
        WHERE p.user_id = $1
        ORDER BY s.created_at DESC
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .fetch_all(pool)
    .await
    .unwrap_or_default();

    record_audit_log(
        pool,
        auth_user.id,
        "privacy.data_exported",
        json!({ "projects_count": projects.len(), "scans_count": scans.len() }),
    )
    .await;

    Ok(Json(json!({
        "exported_at": Utc::now(),
        "product": "Argus Free Edition",
        "account": profile,
        "preferences": preferences,
        "scan_config": scan_config,
        "notification_preferences": notification_preferences,
        "projects": projects,
        "scans": scans
    })))
}

#[derive(Debug, Deserialize)]
pub struct DeleteAccountRequest {
    pub email: String,
    pub password: String,
}

#[derive(sqlx::FromRow)]
struct UserAuthRow {
    email: String,
    password_hash: String,
}

pub async fn delete_account(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<DeleteAccountRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let row = sqlx::query_as::<_, UserAuthRow>(
        "SELECT email, password_hash FROM users WHERE id = $1",
    )
    .persistent(false)
    .bind(auth_user.id)
    .fetch_optional(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Database error" })),
        )
    })?
    .ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(json!({ "message": "User not found" })),
        )
    })?;

    if payload.email.trim().to_lowercase() != row.email.trim().to_lowercase() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Email confirmation does not match your account email" })),
        ));
    }

    let parsed_hash = PasswordHash::new(&row.password_hash).map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Invalid stored password format" })),
        )
    })?;

    Argon2::default()
        .verify_password(payload.password.as_bytes(), &parsed_hash)
        .map_err(|_| {
            (
                StatusCode::UNAUTHORIZED,
                Json(json!({ "message": "Password is incorrect" })),
            )
        })?;

    let _ = sqlx::query(
        r#"
        INSERT INTO audit_logs (user_id, action, resource_type, resource_id, metadata)
        VALUES (NULL, 'privacy.account_deleted', 'user', NULL, $1)
        "#,
    )
    .persistent(false)
    .bind(json!({ "deleted_at": Utc::now() }))
    .execute(pool)
    .await;

    sqlx::query("DELETE FROM users WHERE id = $1")
        .persistent(false)
        .bind(auth_user.id)
        .execute(pool)
        .await
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "message": "Failed to delete account" })),
            )
        })?;

    Ok(Json(json!({ "message": "Account permanently deleted" })))
}

// =======================
// PHASE 3: ABOUT ARGUS
// =======================

#[derive(Debug, Serialize, sqlx::FromRow)]
struct ScannerToolVersionRow {
    tool_name: String,
    tool_version: Option<String>,
    ruleset_version: Option<String>,
}

pub async fn get_about_info(
    _auth_user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let tools = if let Some(pool) = state.db.as_ref() {
        sqlx::query_as::<_, ScannerToolVersionRow>(
            r#"
            SELECT DISTINCT ON (tool_name) tool_name, tool_version, ruleset_version
            FROM scan_tools
            ORDER BY tool_name, created_at DESC
            "#,
        )
        .persistent(false)
        .fetch_all(pool)
        .await
        .unwrap_or_default()
    } else {
        Vec::new()
    };

    Ok(Json(json!({
        "name": "Argus",
        "edition": "Free",
        "version": env!("CARGO_PKG_VERSION"),
        "scanners": tools
    })))
}

// =======================
// PHASE 4A: AVATAR UPLOAD (SUPABASE STORAGE)
// =======================

const MAX_AVATAR_BYTES: usize = 2 * 1024 * 1024; // 2 MB

fn detect_image_type(bytes: &[u8]) -> Option<(&'static str, &'static str)> {
    if bytes.len() >= 8 && bytes[..8] == [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A] {
        return Some(("image/png", "png"));
    }
    if bytes.len() >= 3 && bytes[..3] == [0xFF, 0xD8, 0xFF] {
        return Some(("image/jpeg", "jpg"));
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some(("image/webp", "webp"));
    }
    None
}

fn extract_avatar_object_path(avatar_url: &str, bucket: &str) -> Option<String> {
    let marker = format!("/storage/v1/object/public/{bucket}/");
    avatar_url
        .split(&marker)
        .nth(1)
        .map(|s| s.split('?').next().unwrap_or(s).to_string())
        .filter(|s| !s.is_empty())
}

pub async fn upload_avatar(
    auth_user: AuthUser,
    State(state): State<AppState>,
    mut multipart: Multipart,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let mut file_bytes: Option<Vec<u8>> = None;

    while let Some(field) = multipart.next_field().await.map_err(|_| {
        (
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Invalid multipart form data" })),
        )
    })? {
        if field.name() == Some("avatar") || field.name() == Some("file") {
            let data = field.bytes().await.map_err(|_| {
                (
                    StatusCode::BAD_REQUEST,
                    Json(json!({ "message": "Failed to read uploaded file" })),
                )
            })?;
            if data.len() > MAX_AVATAR_BYTES {
                return Err((
                    StatusCode::PAYLOAD_TOO_LARGE,
                    Json(json!({ "message": "Avatar file size must be at most 2 MB" })),
                ));
            }
            file_bytes = Some(data.to_vec());
            break;
        }
    }

    let bytes = file_bytes.ok_or_else(|| {
        (
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Missing avatar file field" })),
        )
    })?;

    let (content_type, ext) = detect_image_type(&bytes).ok_or_else(|| {
        (
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Only PNG, JPG, and WebP images are allowed" })),
        )
    })?;

    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let object_path = format!("{}/{}.{}", auth_user.id, Uuid::new_v4(), ext);
    let public_url = storage::upload_avatar_bytes(&object_path, content_type, bytes)
        .await
        .map_err(|msg| (StatusCode::BAD_GATEWAY, Json(json!({ "message": msg }))))?;

    let previous_avatar: Option<String> = sqlx::query_scalar(
        "SELECT avatar_path FROM users WHERE id = $1",
    )
    .persistent(false)
    .bind(auth_user.id)
    .fetch_optional(pool)
    .await
    .ok()
    .flatten()
    .flatten();

    let user = sqlx::query_as::<_, ProfileResponse>(
        r#"
        UPDATE users
        SET avatar_path = $1, updated_at = NOW()
        WHERE id = $2
        RETURNING id, name, username, email, avatar_path, created_at, updated_at
        "#,
    )
    .persistent(false)
    .bind(&public_url)
    .bind(auth_user.id)
    .fetch_one(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to save avatar URL" })),
        )
    })?;

    if let (Some(prev), Ok(cfg)) = (previous_avatar, storage::StorageConfig::from_env()) {
        if let Some(prev_path) = extract_avatar_object_path(&prev, &cfg.bucket) {
            let _ = storage::delete_avatar_object(&prev_path).await;
        }
    }

    record_audit_log(pool, auth_user.id, "profile.avatar_updated", json!({})).await;

    Ok(Json(json!({ "user": user, "avatar_url": public_url })))
}

pub async fn delete_avatar(
    auth_user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let previous_avatar: Option<String> = sqlx::query_scalar(
        "SELECT avatar_path FROM users WHERE id = $1",
    )
    .persistent(false)
    .bind(auth_user.id)
    .fetch_optional(pool)
    .await
    .ok()
    .flatten()
    .flatten();

    let user = sqlx::query_as::<_, ProfileResponse>(
        r#"
        UPDATE users
        SET avatar_path = NULL, updated_at = NOW()
        WHERE id = $1
        RETURNING id, name, username, email, avatar_path, created_at, updated_at
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .fetch_one(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to remove avatar" })),
        )
    })?;

    if let (Some(prev), Ok(cfg)) = (previous_avatar, storage::StorageConfig::from_env()) {
        if let Some(prev_path) = extract_avatar_object_path(&prev, &cfg.bucket) {
            let _ = storage::delete_avatar_object(&prev_path).await;
        }
    }

    record_audit_log(pool, auth_user.id, "profile.avatar_removed", json!({})).await;

    Ok(Json(json!({ "user": user })))
}

// =======================
// PHASE 4A: EMAIL CHANGE (SMTP VERIFICATION)
// =======================

#[derive(Debug, Deserialize)]
pub struct RequestEmailChangePayload {
    pub new_email: String,
    pub password: String,
}

#[derive(Debug, Deserialize)]
pub struct ConfirmEmailChangePayload {
    pub token: String,
}

pub async fn request_email_change(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<RequestEmailChangePayload>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let new_email = payload.new_email.trim().to_lowercase();
    if new_email.is_empty() || !new_email.contains('@') || new_email.len() > 255 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Please enter a valid new email address" })),
        ));
    }

    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let row = sqlx::query_as::<_, UserAuthRow>(
        "SELECT email, password_hash FROM users WHERE id = $1",
    )
    .persistent(false)
    .bind(auth_user.id)
    .fetch_optional(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Database error" })),
        )
    })?
    .ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(json!({ "message": "User not found" })),
        )
    })?;

    if new_email == row.email.trim().to_lowercase() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "New email must be different from your current email" })),
        ));
    }

    let parsed_hash = PasswordHash::new(&row.password_hash).map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Invalid stored password format" })),
        )
    })?;

    Argon2::default()
        .verify_password(payload.password.as_bytes(), &parsed_hash)
        .map_err(|_| {
            (
                StatusCode::UNAUTHORIZED,
                Json(json!({ "message": "Password is incorrect" })),
            )
        })?;

    let existing: Option<Uuid> = sqlx::query_scalar(
        "SELECT id FROM users WHERE LOWER(email) = $1",
    )
    .persistent(false)
    .bind(&new_email)
    .fetch_optional(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Database error" })),
        )
    })?;

    if existing.is_some() {
        return Err((
            StatusCode::CONFLICT,
            Json(json!({ "message": "Email address is already in use" })),
        ));
    }

    let mut raw_bytes = [0u8; 32];
    rand::rngs::OsRng.fill_bytes(&mut raw_bytes);
    let raw_token = hex::encode(raw_bytes);
    let token_hash = hash_token(&raw_token);
    let expires_at = Utc::now() + Duration::minutes(30);

    sqlx::query(
        r#"
        INSERT INTO email_change_requests (user_id, new_email, token_hash, expires_at)
        VALUES ($1, $2, $3, $4)
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .bind(&new_email)
    .bind(&token_hash)
    .bind(expires_at)
    .execute(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to create email change request" })),
        )
    })?;

    let web_origin = std::env::var("WEB_ORIGIN")
        .unwrap_or_else(|_| "http://localhost:3000".to_string())
        .trim_end_matches('/')
        .to_string();
    let verify_url = format!("{web_origin}/settings?verify_email_token={raw_token}");

    let body = format!(
        "Halo,\n\nKami menerima permintaan untuk mengganti alamat email akun Argus kamu ke {new_email}.\n\nKlik tautan berikut untuk memverifikasi (berlaku 30 menit):\n{verify_url}\n\nAtau masukkan token verifikasi ini di halaman Settings:\n{raw_token}\n\nJika kamu tidak meminta perubahan ini, abaikan email ini."
    );

    mailer::send_email(&new_email, "Verifikasi Pergantian Email — Argus", &body)
        .await
        .map_err(|msg| (StatusCode::BAD_GATEWAY, Json(json!({ "message": msg }))))?;

    record_audit_log(
        pool,
        auth_user.id,
        "security.email_change_requested",
        json!({ "new_email": new_email }),
    )
    .await;

    Ok(Json(json!({
        "message": "Verification email sent. Please check your inbox."
    })))
}

#[derive(sqlx::FromRow)]
struct EmailChangeRow {
    id: Uuid,
    user_id: Uuid,
    new_email: String,
}

pub async fn confirm_email_change(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<ConfirmEmailChangePayload>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let raw_token = payload.token.trim();
    if raw_token.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Verification token is required" })),
        ));
    }

    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let token_hash = hash_token(raw_token);
    let req = sqlx::query_as::<_, EmailChangeRow>(
        r#"
        SELECT id, user_id, new_email
        FROM email_change_requests
        WHERE token_hash = $1 AND user_id = $2 AND used_at IS NULL AND expires_at > NOW()
        "#,
    )
    .persistent(false)
    .bind(&token_hash)
    .bind(auth_user.id)
    .fetch_optional(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Database error" })),
        )
    })?
    .ok_or_else(|| {
        (
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Invalid or expired verification token" })),
        )
    })?;

    let user = sqlx::query_as::<_, ProfileResponse>(
        r#"
        UPDATE users
        SET email = $1, updated_at = NOW()
        WHERE id = $2
        RETURNING id, name, username, email, avatar_path, created_at, updated_at
        "#,
    )
    .persistent(false)
    .bind(&req.new_email)
    .bind(req.user_id)
    .fetch_one(pool)
    .await
    .map_err(|err| {
        if let sqlx::Error::Database(db_err) = &err {
            if db_err.code().as_deref() == Some("23505") {
                return (
                    StatusCode::CONFLICT,
                    Json(json!({ "message": "Email address is already in use" })),
                );
            }
        }
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to update email address" })),
        )
    })?;

    let _ = sqlx::query("UPDATE email_change_requests SET used_at = NOW() WHERE id = $1")
        .persistent(false)
        .bind(req.id)
        .execute(pool)
        .await;

    record_audit_log(
        pool,
        auth_user.id,
        "security.email_changed",
        json!({ "new_email": req.new_email }),
    )
    .await;

    create_notification(
        pool,
        auth_user.id,
        "security",
        "Email akun diubah",
        "Alamat email akun Argus kamu telah berhasil diverifikasi dan diperbarui.",
        Some("/settings"),
    )
    .await;

    Ok(Json(json!({
        "message": "Email address updated successfully",
        "user": user
    })))
}

// =======================
// PHASE 4A: SMTP TEST EMAIL
// =======================

pub async fn send_test_notification_email(
    auth_user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let email: String = sqlx::query_scalar("SELECT email FROM users WHERE id = $1")
        .persistent(false)
        .bind(auth_user.id)
        .fetch_optional(pool)
        .await
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "message": "Database error" })),
            )
        })?
        .ok_or_else(|| {
            (
                StatusCode::NOT_FOUND,
                Json(json!({ "message": "User not found" })),
            )
        })?;

    mailer::send_email(
        &email,
        "Test Notifikasi Email — Argus",
        "Halo,\n\nIni adalah email pengujian dari Argus Free Edition. Konfigurasi SMTP kamu sudah aktif dan siap mengirim notifikasi.",
    )
    .await
    .map_err(|msg| (StatusCode::BAD_GATEWAY, Json(json!({ "message": msg }))))?;

    record_audit_log(pool, auth_user.id, "notifications.test_email_sent", json!({})).await;

    Ok(Json(json!({ "message": "Test email sent successfully" })))
}

// =======================
// PHASE 4B: TWO-FACTOR AUTHENTICATION (TOTP)
// =======================

#[derive(Debug, Deserialize)]
pub struct TotpCodePayload {
    pub code: String,
}

#[derive(Debug, Deserialize)]
pub struct TotpPasswordPayload {
    pub password: String,
}

async fn replace_recovery_codes(
    pool: &sqlx::PgPool,
    user_id: Uuid,
) -> Result<Vec<String>, sqlx::Error> {
    sqlx::query("DELETE FROM user_recovery_codes WHERE user_id = $1")
        .persistent(false)
        .bind(user_id)
        .execute(pool)
        .await?;

    let plain_codes = totp::generate_recovery_codes();
    for code in &plain_codes {
        let normalized = totp::normalize_recovery_code(code);
        let code_hash = hash_token(&normalized);
        sqlx::query("INSERT INTO user_recovery_codes (user_id, code_hash) VALUES ($1, $2)")
            .persistent(false)
            .bind(user_id)
            .bind(code_hash)
            .execute(pool)
            .await?;
    }
    Ok(plain_codes)
}

pub async fn get_totp_status(
    auth_user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let enabled: bool = sqlx::query_scalar("SELECT totp_enabled FROM users WHERE id = $1")
        .persistent(false)
        .bind(auth_user.id)
        .fetch_optional(pool)
        .await
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "message": "Database error" })),
            )
        })?
        .unwrap_or(false);

    let remaining_codes: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM user_recovery_codes WHERE user_id = $1 AND used_at IS NULL",
    )
    .persistent(false)
    .bind(auth_user.id)
    .fetch_one(pool)
    .await
    .unwrap_or(0);

    Ok(Json(json!({
        "enabled": enabled,
        "remaining_recovery_codes": remaining_codes
    })))
}

pub async fn setup_totp(
    auth_user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let (email, enabled): (String, bool) =
        sqlx::query_as("SELECT email, totp_enabled FROM users WHERE id = $1")
            .persistent(false)
            .bind(auth_user.id)
            .fetch_optional(pool)
            .await
            .map_err(|_| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(json!({ "message": "Database error" })),
                )
            })?
            .ok_or_else(|| {
                (
                    StatusCode::NOT_FOUND,
                    Json(json!({ "message": "User not found" })),
                )
            })?;

    if enabled {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "2FA is already enabled" })),
        ));
    }

    let secret = totp::generate_secret_base32();
    let otpauth_uri = totp::build_otpauth_uri("Argus", &email, &secret);
    let qr_data_url = totp::generate_qr_svg_data_url(&otpauth_uri)
        .map_err(|msg| (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "message": msg }))))?;

    sqlx::query("UPDATE users SET totp_pending_secret = $1, updated_at = NOW() WHERE id = $2")
        .persistent(false)
        .bind(&secret)
        .bind(auth_user.id)
        .execute(pool)
        .await
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "message": "Failed to store pending 2FA secret" })),
            )
        })?;

    Ok(Json(json!({
        "secret": secret,
        "otpauth_uri": otpauth_uri,
        "qr_code_data_url": qr_data_url
    })))
}

pub async fn enable_totp(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<TotpCodePayload>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let pending_secret: Option<String> =
        sqlx::query_scalar("SELECT totp_pending_secret FROM users WHERE id = $1")
            .persistent(false)
            .bind(auth_user.id)
            .fetch_optional(pool)
            .await
            .map_err(|_| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(json!({ "message": "Database error" })),
                )
            })?
            .flatten();

    let secret = pending_secret.ok_or_else(|| {
        (
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "No pending 2FA setup found. Start setup first." })),
        )
    })?;

    if !totp::verify_totp_code(&secret, &payload.code) {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Invalid 6-digit verification code" })),
        ));
    }

    sqlx::query(
        r#"
        UPDATE users
        SET totp_enabled = TRUE, totp_secret = $1, totp_pending_secret = NULL, updated_at = NOW()
        WHERE id = $2
        "#,
    )
    .persistent(false)
    .bind(&secret)
    .bind(auth_user.id)
    .execute(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to enable 2FA" })),
        )
    })?;

    let recovery_codes = replace_recovery_codes(pool, auth_user.id)
        .await
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "message": "Failed to generate recovery codes" })),
            )
        })?;

    record_audit_log(pool, auth_user.id, "security.2fa_enabled", json!({})).await;
    create_notification(
        pool,
        auth_user.id,
        "security",
        "2FA diaktifkan",
        "Two-factor authentication (TOTP) telah aktif untuk akun Argus kamu.",
        Some("/settings"),
    )
    .await;

    Ok(Json(json!({
        "enabled": true,
        "recovery_codes": recovery_codes
    })))
}

pub async fn disable_totp(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<TotpPasswordPayload>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let password_hash: String = sqlx::query_scalar("SELECT password_hash FROM users WHERE id = $1")
        .persistent(false)
        .bind(auth_user.id)
        .fetch_optional(pool)
        .await
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "message": "Database error" })),
            )
        })?
        .ok_or_else(|| {
            (
                StatusCode::NOT_FOUND,
                Json(json!({ "message": "User not found" })),
            )
        })?;

    let parsed = PasswordHash::new(&password_hash).map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Invalid stored password format" })),
        )
    })?;

    Argon2::default()
        .verify_password(payload.password.as_bytes(), &parsed)
        .map_err(|_| {
            (
                StatusCode::UNAUTHORIZED,
                Json(json!({ "message": "Password is incorrect" })),
            )
        })?;

    sqlx::query(
        r#"
        UPDATE users
        SET totp_enabled = FALSE, totp_secret = NULL, totp_pending_secret = NULL, updated_at = NOW()
        WHERE id = $1
        "#,
    )
    .persistent(false)
    .bind(auth_user.id)
    .execute(pool)
    .await
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to disable 2FA" })),
        )
    })?;

    let _ = sqlx::query("DELETE FROM user_recovery_codes WHERE user_id = $1")
        .persistent(false)
        .bind(auth_user.id)
        .execute(pool)
        .await;

    record_audit_log(pool, auth_user.id, "security.2fa_disabled", json!({})).await;

    Ok(Json(json!({ "enabled": false })))
}

pub async fn regenerate_recovery_codes(
    auth_user: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<TotpPasswordPayload>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let (password_hash, enabled): (String, bool) =
        sqlx::query_as("SELECT password_hash, totp_enabled FROM users WHERE id = $1")
            .persistent(false)
            .bind(auth_user.id)
            .fetch_optional(pool)
            .await
            .map_err(|_| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(json!({ "message": "Database error" })),
                )
            })?
            .ok_or_else(|| {
                (
                    StatusCode::NOT_FOUND,
                    Json(json!({ "message": "User not found" })),
                )
            })?;

    if !enabled {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Enable 2FA before generating recovery codes" })),
        ));
    }

    let parsed = PasswordHash::new(&password_hash).map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Invalid stored password format" })),
        )
    })?;

    Argon2::default()
        .verify_password(payload.password.as_bytes(), &parsed)
        .map_err(|_| {
            (
                StatusCode::UNAUTHORIZED,
                Json(json!({ "message": "Password is incorrect" })),
            )
        })?;

    let recovery_codes = replace_recovery_codes(pool, auth_user.id)
        .await
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "message": "Failed to regenerate recovery codes" })),
            )
        })?;

    record_audit_log(
        pool,
        auth_user.id,
        "security.2fa_recovery_regenerated",
        json!({}),
    )
    .await;

    Ok(Json(json!({ "recovery_codes": recovery_codes })))
}