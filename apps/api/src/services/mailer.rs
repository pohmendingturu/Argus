use lettre::{
    message::{header::ContentType, Mailbox},
    transport::smtp::authentication::Credentials,
    AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor,
};

#[derive(Clone)]
pub struct SmtpConfig {
    pub host: String,
    pub port: u16,
    pub username: String,
    pub password: String,
    pub from_email: String,
    pub from_name: String,
}

impl SmtpConfig {
    pub fn from_env() -> Result<Self, String> {
        let host = std::env::var("SMTP_HOST").unwrap_or_default().trim().to_string();
        let port = std::env::var("SMTP_PORT")
            .unwrap_or_else(|_| "587".to_string())
            .trim()
            .parse::<u16>()
            .unwrap_or(587);
        let username = std::env::var("SMTP_USERNAME").unwrap_or_default().trim().to_string();
        let password = std::env::var("SMTP_PASSWORD").unwrap_or_default();
        let from_email = std::env::var("SMTP_FROM_EMAIL")
            .unwrap_or_default()
            .trim()
            .to_string();
        let from_name = std::env::var("SMTP_FROM_NAME")
            .unwrap_or_else(|_| "Argus Free".to_string())
            .trim()
            .to_string();

        if host.is_empty() || username.is_empty() || password.is_empty() || from_email.is_empty() {
            return Err(
                "SMTP is not configured (set SMTP_HOST, SMTP_USERNAME, SMTP_PASSWORD, SMTP_FROM_EMAIL)"
                    .to_string(),
            );
        }

        Ok(Self {
            host,
            port,
            username,
            password,
            from_email,
            from_name,
        })
    }
}

pub fn is_smtp_configured() -> bool {
    SmtpConfig::from_env().is_ok()
}

pub async fn send_email(to_email: &str, subject: &str, body_text: &str) -> Result<(), String> {
    let cfg = SmtpConfig::from_env()?;

    let from_mailbox: Mailbox = format!("{} <{}>", cfg.from_name, cfg.from_email)
        .parse()
        .map_err(|e| format!("Invalid SMTP_FROM_EMAIL: {e}"))?;
    let to_mailbox: Mailbox = to_email
        .parse()
        .map_err(|e| format!("Invalid recipient email: {e}"))?;

    let email = Message::builder()
        .from(from_mailbox)
        .to(to_mailbox)
        .subject(subject)
        .header(ContentType::TEXT_PLAIN)
        .body(body_text.to_string())
        .map_err(|e| format!("Failed to build email: {e}"))?;

    let creds = Credentials::new(cfg.username, cfg.password);

    let mailer = if cfg.port == 465 {
        AsyncSmtpTransport::<Tokio1Executor>::relay(&cfg.host)
            .map_err(|e| format!("Invalid SMTP host: {e}"))?
            .port(cfg.port)
            .credentials(creds)
            .build()
    } else {
        AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(&cfg.host)
            .map_err(|e| format!("Invalid SMTP host: {e}"))?
            .port(cfg.port)
            .credentials(creds)
            .build()
    };

    mailer
        .send(email)
        .await
        .map_err(|e| format!("SMTP send failed: {e}"))?;

    Ok(())
}