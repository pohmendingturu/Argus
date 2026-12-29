# Argus — Free Edition

Software Intelligence & Security Platform (monorepo).

## Struktur Utama
- `apps/api` — Backend REST API (Laravel Rust + Axum + Tokio)
- `apps/web` — Frontend terpisah (Next.js Pages Router + TypeScript + Tailwind CSS)
- `apps/worker` — Analysis Worker (Python: Semgrep, Gitleaks, OSV-Scanner)
- `scanners` — Konfigurasi aturan scanner
- `infrastructure` — Docker, sandbox, monitoring, dan skrip setup
- `docs` — Dokumentasi arsitektur, keamanan, dan kontrak API
