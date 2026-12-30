use argus_api::{
    app::{build_app, AppState},
    config::database::create_pg_pool,
};
use std::net::SocketAddr;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

#[tokio::main]
async fn main() {
    let _ = dotenvy::dotenv();

    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "info".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    let db = match std::env::var("DATABASE_URL") {
        Ok(url) if !url.trim().is_empty() => match create_pg_pool(&url).await {
            Ok(pool) => {
                tracing::info!("Connected to PostgreSQL");
                Some(pool)
            }
            Err(err) => {
                tracing::warn!("Failed to connect to PostgreSQL: {err}");
                None
            }
        },
        _ => {
            tracing::warn!("DATABASE_URL is not set; starting without database connection");
            None
        }
    };

    let host = std::env::var("APP_HOST").unwrap_or_else(|_| "127.0.0.1".to_string());
    let port: u16 = std::env::var("APP_PORT")
        .or_else(|_| std::env::var("PORT"))
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(8000);

    let addr: SocketAddr = format!("{host}:{port}")
        .parse()
        .expect("Invalid APP_HOST or APP_PORT");

    let app = build_app(AppState { db });

    tracing::info!("Argus API listening on http://{addr}");
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("Failed to bind TCP listener");

    axum::serve(listener, app).await.expect("Server error");
}