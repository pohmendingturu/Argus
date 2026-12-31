use chrono::Utc;
use data_encoding::BASE32_NOPAD;
use hmac::{Hmac, Mac};
use qrcode::{render::svg, QrCode};
use rand::RngCore;
use sha1::Sha1;

type HmacSha1 = Hmac<Sha1>;

pub fn generate_secret_base32() -> String {
    let mut bytes = [0u8; 20]; // 160-bit secret (RFC 4226 recommended)
    rand::rngs::OsRng.fill_bytes(&mut bytes);
    BASE32_NOPAD.encode(&bytes)
}

pub fn build_otpauth_uri(issuer: &str, account_email: &str, secret_base32: &str) -> String {
    format!(
        "otpauth://totp/{issuer}:{account_email}?secret={secret_base32}&issuer={issuer}&algorithm=SHA1&digits=6&period=30"
    )
}

pub fn generate_qr_svg_data_url(otpauth_uri: &str) -> Result<String, String> {
    let code = QrCode::new(otpauth_uri.as_bytes())
        .map_err(|e| format!("Failed to generate QR code: {e}"))?;
    let svg_xml = code
        .render::<svg::Color>()
        .min_dimensions(200, 200)
        .dark_color(svg::Color("#000000"))
        .light_color(svg::Color("#ffffff"))
        .build();
    let encoded = data_encoding::BASE64.encode(svg_xml.as_bytes());
    Ok(format!("data:image/svg+xml;base64,{encoded}"))
}

fn totp_code_for_counter(secret_bytes: &[u8], counter: u64) -> Option<u32> {
    let mut mac = HmacSha1::new_from_slice(secret_bytes).ok()?;
    mac.update(&counter.to_be_bytes());
    let result = mac.finalize().into_bytes();

    let offset = (result[result.len() - 1] & 0x0f) as usize;
    let bin_code = ((result[offset] as u32 & 0x7f) << 24)
        | ((result[offset + 1] as u32 & 0xff) << 16)
        | ((result[offset + 2] as u32 & 0xff) << 8)
        | (result[offset + 3] as u32 & 0xff);

    Some(bin_code % 1_000_000)
}

/// Verifies a 6-digit TOTP code with ±1 time step (30s) drift tolerance.
pub fn verify_totp_code(secret_base32: &str, code_input: &str) -> bool {
    let cleaned: String = code_input.chars().filter(|c| c.is_ascii_digit()).collect();
    if cleaned.len() != 6 {
        return false;
    }
    let Ok(expected) = cleaned.parse::<u32>() else {
        return false;
    };
    let Ok(secret_bytes) = BASE32_NOPAD.decode(secret_base32.trim().to_uppercase().as_bytes())
    else {
        return false;
    };

    let current_step = (Utc::now().timestamp().max(0) as u64) / 30;
    for drift in [-1i64, 0, 1] {
        let step = if drift < 0 {
            current_step.saturating_sub(drift.unsigned_abs())
        } else {
            current_step.saturating_add(drift as u64)
        };
        if totp_code_for_counter(&secret_bytes, step) == Some(expected) {
            return true;
        }
    }
    false
}

/// Generates 8 readable one-time recovery codes formatted as `XXXX-XXXX`.
pub fn generate_recovery_codes() -> Vec<String> {
    const ALPHABET: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let mut codes = Vec::with_capacity(8);
    let mut buf = [0u8; 8];

    for _ in 0..8 {
        rand::rngs::OsRng.fill_bytes(&mut buf);
        let chars: String = buf
            .iter()
            .map(|b| ALPHABET[(*b as usize) % ALPHABET.len()] as char)
            .collect();
        codes.push(format!("{}-{}", &chars[0..4], &chars[4..8]));
    }
    codes
}

pub fn normalize_recovery_code(raw: &str) -> String {
    raw.trim()
        .to_uppercase()
        .replace('-', "")
        .replace(' ', "")
}