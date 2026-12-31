use reqwest::Client;

#[derive(Clone)]
pub struct StorageConfig {
    pub supabase_url: String,
    pub service_role_key: String,
    pub bucket: String,
}

impl StorageConfig {
    pub fn from_env() -> Result<Self, String> {
        let supabase_url = std::env::var("SUPABASE_URL")
            .unwrap_or_default()
            .trim()
            .trim_end_matches('/')
            .to_string();
        let service_role_key = std::env::var("SUPABASE_SERVICE_ROLE_KEY")
            .unwrap_or_default()
            .trim()
            .to_string();
        let bucket = std::env::var("SUPABASE_AVATAR_BUCKET")
            .unwrap_or_else(|_| "avatars".to_string())
            .trim()
            .to_string();

        if supabase_url.is_empty() || service_role_key.is_empty() {
            return Err(
                "Supabase Storage is not configured (set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)"
                    .to_string(),
            );
        }

        Ok(Self {
            supabase_url,
            service_role_key,
            bucket,
        })
    }

    pub fn public_url(&self, object_path: &str) -> String {
        format!(
            "{}/storage/v1/object/public/{}/{}",
            self.supabase_url, self.bucket, object_path
        )
    }
}

pub async fn upload_avatar_bytes(
    object_path: &str,
    content_type: &str,
    bytes: Vec<u8>,
) -> Result<String, String> {
    let cfg = StorageConfig::from_env()?;
    let url = format!(
        "{}/storage/v1/object/{}/{}",
        cfg.supabase_url, cfg.bucket, object_path
    );

    let client = Client::new();
    let res = client
        .post(&url)
        .header("Authorization", format!("Bearer {}", cfg.service_role_key))
        .header("apikey", &cfg.service_role_key)
        .header("Content-Type", content_type)
        .header("x-upsert", "true")
        .body(bytes)
        .send()
        .await
        .map_err(|e| format!("Failed to reach Supabase Storage: {e}"))?;

    if !res.status().is_success() {
        let status = res.status();
        let body = res.text().await.unwrap_or_default();
        return Err(format!("Supabase Storage upload failed ({status}): {body}"));
    }

    Ok(cfg.public_url(object_path))
}

pub async fn delete_avatar_object(object_path: &str) -> Result<(), String> {
    let cfg = StorageConfig::from_env()?;
    let url = format!(
        "{}/storage/v1/object/{}/{}",
        cfg.supabase_url, cfg.bucket, object_path
    );

    let client = Client::new();
    let res = client
        .delete(&url)
        .header("Authorization", format!("Bearer {}", cfg.service_role_key))
        .header("apikey", &cfg.service_role_key)
        .send()
        .await
        .map_err(|e| format!("Failed to reach Supabase Storage: {e}"))?;

    if !res.status().is_success() && res.status().as_u16() != 404 {
        let status = res.status();
        let body = res.text().await.unwrap_or_default();
        return Err(format!("Supabase Storage delete failed ({status}): {body}"));
    }

    Ok(())
}