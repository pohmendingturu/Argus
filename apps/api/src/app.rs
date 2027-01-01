use crate::http::handlers::{auth, findings, internal_worker, projects, reports, scans, settings};
use axum::{
    extract::State,
    routing::{delete, get, patch, post},
    Json, Router,
};
use serde_json::{json, Value};
use sqlx::PgPool;
use tower_http::cors::{Any, CorsLayer};

#[derive(Clone)]
pub struct AppState {
    pub db: Option<PgPool>,
}

async fn health(State(state): State<AppState>) -> Json<Value> {
    let db_status = match state.db {
        Some(ref pool) => match sqlx::query_scalar::<_, i32>("SELECT 1")
            .fetch_one(pool)
            .await
        {
            Ok(_) => "connected",
            Err(_) => "error",
        },
        None => "not_configured",
    };

    Json(json!({
        "status": "ok",
        "service": "argus-api",
        "database": db_status
    }))
}

pub fn build_app(state: AppState) -> Router {
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    Router::new()
        .route("/api/v1/health", get(health))
        .route("/api/v1/auth/register", post(auth::register))
        .route("/api/v1/auth/login", post(auth::login))
        .route("/api/v1/auth/2fa/verify", post(auth::verify_2fa_login))
        .route("/api/v1/auth/logout", post(auth::logout))
        .route("/api/v1/auth/me", get(auth::me))
        .route("/api/v1/settings/profile", patch(settings::update_profile))
        .route(
            "/api/v1/settings/avatar",
            post(settings::upload_avatar).delete(settings::delete_avatar),
        )
        .route(
            "/api/v1/settings/email/request",
            post(settings::request_email_change),
        )
        .route(
            "/api/v1/settings/email/confirm",
            post(settings::confirm_email_change),
        )
        .route("/api/v1/settings/password", post(settings::change_password))
        .route("/api/v1/settings/2fa", get(settings::get_totp_status))
        .route("/api/v1/settings/2fa/setup", post(settings::setup_totp))
        .route("/api/v1/settings/2fa/enable", post(settings::enable_totp))
        .route("/api/v1/settings/2fa/disable", post(settings::disable_totp))
        .route(
            "/api/v1/settings/2fa/recovery-codes",
            post(settings::regenerate_recovery_codes),
        )
        .route("/api/v1/settings/sessions", get(settings::list_sessions))
        .route(
            "/api/v1/settings/sessions/revoke-others",
            post(settings::revoke_other_sessions),
        )
        .route(
            "/api/v1/settings/sessions/:id",
            delete(settings::revoke_session),
        )
        .route(
            "/api/v1/settings/security-activity",
            get(settings::security_activity),
        )
        .route(
            "/api/v1/settings/preferences",
            get(settings::get_preferences).patch(settings::update_preferences),
        )
        .route(
            "/api/v1/settings/scan-config",
            get(settings::get_scan_config).patch(settings::update_scan_config),
        )
        .route(
            "/api/v1/settings/notification-preferences",
            get(settings::get_notification_preferences)
                .patch(settings::update_notification_preferences),
        )
        .route(
            "/api/v1/settings/notifications/test-email",
            post(settings::send_test_notification_email),
        )
        .route(
            "/api/v1/settings/notifications",
            get(settings::list_notifications),
        )
        .route(
            "/api/v1/settings/notifications/read-all",
            post(settings::mark_all_notifications_read),
        )
        .route(
            "/api/v1/settings/notifications/:id/read",
            post(settings::mark_notification_read),
        )
        .route(
            "/api/v1/settings/scan-history",
            delete(settings::delete_scan_history),
        )
        .route(
            "/api/v1/settings/export-data",
            get(settings::export_account_data),
        )
        .route(
            "/api/v1/settings/delete-account",
            post(settings::delete_account),
        )
        .route("/api/v1/settings/about", get(settings::get_about_info))
        .route(
            "/api/v1/projects",
            get(projects::list_projects).post(projects::create_project),
        )
        .route(
            "/api/v1/projects/:project_id",
            get(projects::get_project)
                .patch(projects::update_project)
                .delete(projects::delete_project),
        )
        .route(
            "/api/v1/projects/:project_id/scan-config",
            get(projects::get_project_scan_config)
                .patch(projects::update_project_scan_config),
        )
        .route(
            "/api/v1/projects/:project_id/upload",
            post(projects::upload_project_zip),
        )
        .route(
            "/api/v1/projects/:project_id/scans",
            get(scans::list_project_scans).post(scans::create_scan),
        )
        .route("/api/v1/scans/:scan_id", get(scans::get_scan))
        .route(
            "/api/v1/scans/:scan_id/findings",
            get(findings::list_scan_findings),
        )
        .route("/api/v1/findings", get(findings::list_findings))
        .route("/api/v1/findings/:finding_id", get(findings::get_finding))
        .route(
            "/api/v1/findings/:finding_id/status",
            patch(findings::update_finding_status),
        )
        .route("/api/v1/scans/:scan_id/report", get(reports::get_scan_report))
        .route(
            "/api/v1/scans/:scan_id/report/export",
            get(reports::export_scan_report),
        )
        .route(
            "/api/v1/internal/worker/claim",
            post(internal_worker::claim_job),
        )
        .route(
            "/api/v1/internal/worker/scans/:scan_id/complete",
            post(internal_worker::complete_job),
        )
        .with_state(state)
        .layer(cors)
}