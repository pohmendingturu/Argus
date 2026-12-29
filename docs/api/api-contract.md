# Argus Free — API Contract (Draft Fondasi)

## 1. Prinsip Umum
- Base URL backend: `/api/v1` (apps/api)
- `apps/web` hanya berkomunikasi dengan `apps/api` melalui REST API.
- `apps/web` tidak mengakses Supabase PostgreSQL secara langsung.
- Semua komunikasi antarservice (`apps/api` <-> `apps/worker`) wajib terautentikasi.
- Validasi dan otorisasi selalu dilakukan di server (`apps/api`).

## 2. Daftar Endpoint Awal

### Auth
- `POST /api/v1/auth/register` — Registrasi akun baru
- `POST /api/v1/auth/login` — Login pengguna
- `POST /api/v1/auth/logout` — Logout pengguna
- `GET /api/v1/auth/me` — Informasi pengguna aktif

### Projects
- `GET /api/v1/projects` — Daftar proyek milik pengguna
- `POST /api/v1/projects` — Buat proyek baru
- `GET /api/v1/projects/{project_id}` — Detail proyek
- `DELETE /api/v1/projects/{project_id}` — Hapus proyek
- `POST /api/v1/projects/{project_id}/upload` — Upload source code ZIP (multipart/form-data)

### Scans
- `POST /api/v1/projects/{project_id}/scans` — Jalankan scan baru
- `GET /api/v1/scans/{scan_id}` — Status & ringkasan scan
- `GET /api/v1/projects/{project_id}/scans` — Riwayat scan proyek

### Findings
- `GET /api/v1/scans/{scan_id}/findings` — Daftar temuan (filter severity, category, file, search)
- `GET /api/v1/findings/{finding_id}` — Detail temuan
- `PATCH /api/v1/findings/{finding_id}/status` — Update status (`open`, `resolved`, `ignored`)

### Reports
- `GET /api/v1/scans/{scan_id}/report` — Ringkasan laporan scan
- `GET /api/v1/scans/{scan_id}/report/export?format=json|pdf` — Export laporan

## 3. Format Internal Finding Schema (Worker -> API)
{
  "rule_id": "ARGUS-SEC-001",
  "category": "security",
  "severity": "high",
  "title": "Potential SQL Injection",
  "file": "src/database/query.ts",
  "line": 42,
  "description": "Potentially unsafe SQL query construction.",
  "recommendation": "Use parameterized queries.",
  "source": "semgrep",
  "status": "open"
}
