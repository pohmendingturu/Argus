use crate::{
    app::AppState,
    http::{
        handlers::settings,
        middleware::auth::{AuthUser, Claims},
    },
    services::totp,
};
use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use axum::{
    extract::State,
    http::{header, HeaderMap, StatusCode},
    Json,
};
use chrono::{DateTime, Duration, Utc};
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use uuid::Uuid;

#[derive(Debug, Deserialize)]
pub struct RegisterRequest {
    pub name: String,
    pub email: String,
    pub password: String,
}

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub email: String,
    pub password: String,
}

#[derive(Debug, Deserialize)]
pub struct Verify2FALoginRequest {
    pub challenge_token: String,
    pub code: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct TwoFactorChallengeClaims {
    sub: Uuid,
    email: String,
    purpose: String,
    exp: usize,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct UserResponse {
    pub id: Uuid,
    pub name: String,
    pub username: Option<String>,
    pub email: String,
    pub avatar_path: Option<String>,
    pub created_at: DateTime<Utc>,
}

fn create_jwt(
    user_id: Uuid,
    email: &str,
) -> Result<(String, DateTime<Utc>), (StatusCode, Json<Value>)> {
    let secret = std::env::var("JWT_SECRET").map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "JWT_SECRET is not configured" })),
        )
    })?;

    let expires_at = Utc::now() + Duration::hours(24);
    let claims = Claims {
        sub: user_id,
        email: email.to_string(),
        exp: expires_at.timestamp() as usize,
    };

    let token = encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to generate token" })),
        )
    })?;

    Ok((token, expires_at))
}

fn create_2fa_challenge_token(
    user_id: Uuid,
    email: &str,
) -> Result<String, (StatusCode, Json<Value>)> {
    let secret = std::env::var("JWT_SECRET").map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "JWT_SECRET is not configured" })),
        )
    })?;

    let expires_at = Utc::now() + Duration::minutes(5);
    let claims = TwoFactorChallengeClaims {
        sub: user_id,
        email: email.to_string(),
        purpose: "2fa_challenge".to_string(),
        exp: expires_at.timestamp() as usize,
    };

    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
    .map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to create 2FA challenge" })),
        )
    })
}

fn extract_ip(headers: &HeaderMap) -> Option<String> {
    headers
        .get("x-forwarded-for")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.split(',').next())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .or_else(|| {
            headers
                .get("x-real-ip")
                .and_then(|v| v.to_str().ok())
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_string)
        })
}

async fn record_session(
    pool: &sqlx::PgPool,
    user_id: Uuid,
    raw_token: &str,
    expires_at: DateTime<Utc>,
    headers: &HeaderMap,
) {
    let token_hash = settings::hash_token(raw_token);
    let user_agent = headers
        .get(header::USER_AGENT)
        .and_then(|v| v.to_str().ok());
    let device_name = settings::parse_device_label(user_agent);
    let ip_address = extract_ip(headers);

    let _ = sqlx::query(
        r#"
        INSERT INTO user_sessions (user_id, token_hash, device_name, user_agent, ip_address, expires_at)
        VALUES ($1, $2, $3, $4, $5, $6)
        "#,
    )
    .persistent(false)
    .bind(user_id)
    .bind(token_hash)
    .bind(device_name)
    .bind(user_agent)
    .bind(ip_address)
    .bind(expires_at)
    .execute(pool)
    .await;
}

pub async fn register(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<RegisterRequest>,
) -> Result<(StatusCode, Json<Value>), (StatusCode, Json<Value>)> {
    let name = payload.name.trim();
    let email = payload.email.trim().to_lowercase();

    if name.is_empty() || email.is_empty() || !email.contains('@') {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Valid name and email are required" })),
        ));
    }

    if payload.password.len() < 8 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "Password must be at least 8 characters" })),
        ));
    }

    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let salt = SaltString::generate(&mut OsRng);
    let password_hash = Argon2::default()
        .hash_password(payload.password.as_bytes(), &salt)
        .map_err(|_| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "message": "Failed to hash password" })),
            )
        })?
        .to_string();

    let user = sqlx::query_as::<_, UserResponse>(
        r#"
        INSERT INTO users (name, email, password_hash)
        VALUES ($1, $2, $3)
        RETURNING id, name, username, email, avatar_path, created_at
        "#,
    )
    .persistent(false)
    .bind(name)
    .bind(&email)
    .bind(&password_hash)
    .fetch_one(pool)
    .await
    .map_err(|err| {
        if let sqlx::Error::Database(db_err) = &err {
            if db_err.code().as_deref() == Some("23505") {
                return (
                    StatusCode::CONFLICT,
                    Json(json!({ "message": "Email is already registered" })),
                );
            }
        }
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Failed to create user" })),
        )
    })?;

    let (token, expires_at) = create_jwt(user.id, &user.email)?;
    record_session(pool, user.id, &token, expires_at, &headers).await;
    settings::record_audit_log(pool, user.id, "auth.registered", json!({})).await;

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "token": token,
            "user": user
        })),
    ))
}

#[derive(sqlx::FromRow)]
struct LoginRow {
    id: Uuid,
    name: String,
    username: Option<String>,
    email: String,
    avatar_path: Option<String>,
    created_at: DateTime<Utc>,
    password_hash: String,
    totp_enabled: bool,
}

pub async fn login(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<LoginRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let email = payload.email.trim().to_lowercase();

    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let row = sqlx::query_as::<_, LoginRow>(
        r#"
        SELECT id, name, username, email, avatar_path, created_at, password_hash, totp_enabled
        FROM users
        WHERE email = $1
        "#,
    )
    .persistent(false)
    .bind(&email)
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
            StatusCode::UNAUTHORIZED,
            Json(json!({ "message": "Invalid email or password" })),
        )
    })?;

    let parsed_hash = PasswordHash::new(&row.password_hash).map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "Invalid password hash format" })),
        )
    })?;

    Argon2::default()
        .verify_password(payload.password.as_bytes(), &parsed_hash)
        .map_err(|_| {
            (
                StatusCode::UNAUTHORIZED,
                Json(json!({ "message": "Invalid email or password" })),
            )
        })?;

    if row.totp_enabled {
        let challenge_token = create_2fa_challenge_token(row.id, &row.email)?;
        return Ok(Json(json!({
            "requires_2fa": true,
            "challenge_token": challenge_token
        })));
    }

    let user = UserResponse {
        id: row.id,
        name: row.name,
        username: row.username,
        email: row.email,
        avatar_path: row.avatar_path,
        created_at: row.created_at,
    };

    let (token, expires_at) = create_jwt(user.id, &user.email)?;
    record_session(pool, user.id, &token, expires_at, &headers).await;
    settings::record_audit_log(pool, user.id, "auth.login", json!({})).await;

    Ok(Json(json!({
        "token": token,
        "user": user
    })))
}

#[derive(sqlx::FromRow)]
struct TwoFactorUserRow {
    id: Uuid,
    name: String,
    username: Option<String>,
    email: String,
    avatar_path: Option<String>,
    created_at: DateTime<Utc>,
    totp_enabled: bool,
    totp_secret: Option<String>,
}

pub async fn verify_2fa_login(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<Verify2FALoginRequest>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let secret = std::env::var("JWT_SECRET").map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "JWT_SECRET is not configured" })),
        )
    })?;

    let token_data = decode::<TwoFactorChallengeClaims>(
        payload.challenge_token.trim(),
        &DecodingKey::from_secret(secret.as_bytes()),
        &Validation::default(),
    )
    .map_err(|_| {
        (
            StatusCode::UNAUTHORIZED,
            Json(json!({ "message": "2FA session expired. Please sign in again." })),
        )
    })?;

    if token_data.claims.purpose != "2fa_challenge" {
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "message": "Invalid challenge token" })),
        ));
    }

    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let row = sqlx::query_as::<_, TwoFactorUserRow>(
        r#"
        SELECT id, name, username, email, avatar_path, created_at, totp_enabled, totp_secret
        FROM users
        WHERE id = $1
        "#,
    )
    .persistent(false)
    .bind(token_data.claims.sub)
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
            StatusCode::UNAUTHORIZED,
            Json(json!({ "message": "User not found" })),
        )
    })?;

    if !row.totp_enabled {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "message": "2FA is not enabled for this account" })),
        ));
    }

    let mut verified_with_recovery = false;
    let totp_ok = row
        .totp_secret
        .as_deref()
        .map(|s| totp::verify_totp_code(s, &payload.code))
        .unwrap_or(false);

    if !totp_ok {
        let normalized = totp::normalize_recovery_code(&payload.code);
        if normalized.len() == 8 {
            let code_hash = settings::hash_token(&normalized);
            let recovery_id: Option<Uuid> = sqlx::query_scalar(
                r#"
                UPDATE user_recovery_codes
                SET used_at = NOW()
                WHERE user_id = $1 AND code_hash = $2 AND used_at IS NULL
                RETURNING id
                "#,
            )
            .persistent(false)
            .bind(row.id)
            .bind(code_hash)
            .fetch_optional(pool)
            .await
            .map_err(|_| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(json!({ "message": "Database error" })),
                )
            })?;

            if recovery_id.is_some() {
                verified_with_recovery = true;
            }
        }
    }

    if !totp_ok && !verified_with_recovery {
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "message": "Invalid authenticator or recovery code" })),
        ));
    }

    let user = UserResponse {
        id: row.id,
        name: row.name,
        username: row.username,
        email: row.email,
        avatar_path: row.avatar_path,
        created_at: row.created_at,
    };

    let (token, expires_at) = create_jwt(user.id, &user.email)?;
    record_session(pool, user.id, &token, expires_at, &headers).await;
    settings::record_audit_log(
        pool,
        user.id,
        "auth.login",
        json!({ "method": if verified_with_recovery { "recovery_code" } else { "totp" } }),
    )
    .await;

    Ok(Json(json!({
        "token": token,
        "user": user
    })))
}

pub async fn logout(State(state): State<AppState>, headers: HeaderMap) -> Json<Value> {
    if let (Some(pool), Some(raw_token)) = (
        state.db.as_ref(),
        settings::extract_bearer_token(&headers),
    ) {
        let token_hash = settings::hash_token(raw_token);
        let _ = sqlx::query(
            "UPDATE user_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL",
        )
        .persistent(false)
        .bind(token_hash)
        .execute(pool)
        .await;
    }

    Json(json!({ "message": "Logged out successfully" }))
}

pub async fn me(
    auth_user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let pool = state.db.as_ref().ok_or_else(|| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "message": "Database is not connected" })),
        )
    })?;

    let user = sqlx::query_as::<_, UserResponse>(
        "SELECT id, name, username, email, avatar_path, created_at FROM users WHERE id = $1",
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

    Ok(Json(json!({ "user": user })))
}