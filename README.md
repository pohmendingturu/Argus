# ARGUS

## Free Edition — Software Intelligence & Security Platform

**Understand. Analyze. Improve. Protect.**

---

# 1. Gambaran Umum

Argus adalah platform Software Intelligence & Security yang membantu developer memeriksa, memahami, dan meningkatkan kualitas proyek perangkat lunak.

Pada tahap pengembangan pertama, Argus difokuskan pada versi Free.

Argus Free menyediakan fitur analisis proyek yang dapat digunakan developer untuk mendeteksi potensi masalah kualitas kode, kerentanan keamanan, dependensi, dan struktur proyek.

Argus dirancang agar developer dapat mengunggah proyek perangkat lunak dan memperoleh laporan analisis dalam satu dashboard.

## 1.1 Identitas Produk

- **Nama:** Argus
- **Versi:** Free Edition
- **Kategori:** Software Intelligence & Security Platform
- **Platform:** Web-based
- **Model penggunaan:** Gratis
- **Target pengguna:** Developer individu, mahasiswa teknologi, freelancer, dan pengembang perangkat lunak.

## 1.2 Tujuan Utama

Argus Free memiliki lima tujuan:

1. Memeriksa kualitas source code.
2. Mendeteksi potensi kerentanan keamanan.
3. Memeriksa dependensi proyek.
4. Memahami struktur proyek.
5. Memberikan laporan dan rekomendasi perbaikan.

Argus bukan IDE, bukan sekadar linter, dan bukan hanya vulnerability scanner.

Argus menggabungkan berbagai alat analisis ke dalam satu sistem terpadu.

---

# 2. Fitur Utama Argus Free

## 2.1 Project Management

Modul untuk mengelola proyek yang akan dianalisis.

Fitur:

- Membuat proyek.
- Mengunggah proyek melalui ZIP.
- Menghapus proyek.
- Mengarsipkan proyek.
- Menampilkan nama proyek.
- Mendeteksi bahasa pemrograman.
- Mendeteksi framework.
- Menampilkan struktur direktori.
- Melihat informasi proyek.
- Mengatur konfigurasi scan sederhana.

### Project Information

Setiap proyek menampilkan:

- Project name.
- Programming languages.
- Detected frameworks.
- Total files.
- Total directories.
- Project size.
- Last scan.
- Project status.

---

## 2.2 Code Quality Analysis

Modul untuk menganalisis kualitas source code.

Fitur:

- Code smell detection.
- Duplicate code detection.
- Dead code detection jika didukung scanner.
- Complexity analysis jika didukung bahasa dan tool.
- Suspicious code patterns.
- Coding convention checks.
- Potential bug detection.

### Hasil Analisis

Setiap temuan menampilkan:

- Finding title.
- Finding description.
- File location.
- Line number.
- Severity.
- Rule ID.
- Recommendation.
- Scanner source.

---

## 2.3 Security Analysis

Modul untuk mendeteksi potensi masalah keamanan.

Fitur:

- SQL Injection pattern detection.
- Cross-Site Scripting pattern detection.
- Command Injection pattern detection.
- Insecure code pattern detection.
- Hardcoded secrets detection.
- Sensitive data exposure checks.
- Insecure configuration checks.
- Known vulnerable dependency detection.

### Security Severity

Argus menggunakan empat tingkat keparahan:

| Severity | Keterangan |
|---|---|
| Critical | Risiko sangat serius |
| High | Risiko tinggi |
| Medium | Risiko menengah |
| Low | Risiko rendah |

Setiap temuan harus menyertakan sumber deteksi dan bukti yang relevan.

Argus harus membedakan potensi kerentanan dari kerentanan yang telah terkonfirmasi.

---

## 2.4 Secret Detection

Modul khusus untuk menemukan kredensial sensitif yang tidak sengaja masuk ke source code.

Fitur:

- API key detection.
- Token detection.
- Password pattern detection.
- Private key detection.
- Database credential detection.
- Environment secret detection.

Secret yang ditemukan tidak boleh ditampilkan secara utuh atau disimpan sebagai teks biasa.

Nilai sensitif harus disamarkan dalam dashboard dan laporan.

---

## 2.5 Dependency Analysis

Modul untuk memeriksa library dan paket yang digunakan proyek.

Fitur:

- Dependency detection.
- Package version inspection.
- Outdated dependency detection jika tersedia data versinya.
- Known vulnerability detection.
- License information jika tersedia.
- Dependency risk classification.

### File yang Didukung

Dukungan awal dapat mencakup:

- `package.json`
- `package-lock.json`
- `pnpm-lock.yaml`
- `yarn.lock`
- `composer.json`
- `composer.lock`
- `requirements.txt`
- `poetry.lock`
- `pyproject.toml`
- `Cargo.toml`
- `Cargo.lock`

Tidak semua manifest menyediakan informasi versi terkunci. Argus harus membedakan versi yang dideklarasikan dengan versi yang benar-benar terkunci.

---

## 2.6 Project Structure Analysis

Modul untuk memahami susunan proyek.

Fitur:

- Folder structure inspection.
- File classification.
- Programming language detection.
- Framework detection.
- Entry-point detection.
- Configuration file detection.
- Suspicious file detection.
- Basic project organization checks.

Analisis ini bertujuan memberikan gambaran kondisi proyek, bukan mengklaim bahwa semua struktur folder yang tidak biasa merupakan kesalahan.

---

## 2.7 Finding Explorer

Modul untuk melihat seluruh masalah yang ditemukan scanner.

Fitur:

- Daftar temuan.
- Filter berdasarkan severity.
- Filter berdasarkan kategori.
- Filter berdasarkan file.
- Pencarian temuan.
- Detail temuan.
- Status temuan.
- Rekomendasi perbaikan.

### Finding Status

- Open.
- Resolved.
- Ignored.

Status temuan harus dapat diperbarui oleh pemilik proyek.

---

## 2.8 Reports & Scan History

Modul untuk menyimpan dan menampilkan hasil analisis.

Fitur:

- Scan summary.
- Total findings.
- Findings by severity.
- Findings by category.
- Scan history.
- Project health overview.
- JSON report export.
- PDF report export.

Laporan harus menyimpan informasi scanner dan versi aturan yang digunakan agar hasil analisis dapat ditelusuri.

---

# 3. Dashboard Argus Free

Dashboard merupakan pusat pengelolaan seluruh aktivitas pengguna.

## 3.1 Dashboard Overview

Menampilkan:

- Total projects.
- Total scans.
- Total findings.
- Critical findings.
- High findings.
- Recent scans.
- Recent projects.
- Project health summary.

## 3.2 Sidebar Navigation

Navigasi utama:

1. Dashboard.
2. Projects.
3. Scans.
4. Findings.
5. Reports.
6. Settings.

## 3.3 Halaman Project

Menampilkan:

- Informasi proyek.
- Bahasa pemrograman.
- Framework.
- Struktur direktori.
- Riwayat scan.
- Ringkasan temuan.
- Tombol menjalankan scan.

## 3.4 Halaman Scan Result

Menampilkan:

- Scan status.
- Scan duration.
- Scanner information.
- Total findings.
- Severity breakdown.
- Findings list.
- Recommendations.

## 3.5 Halaman Finding Detail

Menampilkan:

- Finding title.
- Severity.
- Category.
- Description.
- File location.
- Line number.
- Code evidence jika aman ditampilkan.
- Recommendation.
- Scanner source.
- Finding status.

---

# 4. Technology Stack

Argus Free menggunakan stack modular dengan pembagian tanggung jawab yang jelas.

## 4.1 Frontend

| Teknologi | Fungsi |
|---|---|
| Next.js | Frontend framework |
| TypeScript | Bahasa pemrograman frontend |
| Tailwind CSS | Styling |

Tanggung jawab:

- Dashboard.
- Project management.
- Upload interface.
- Scan interface.
- Finding explorer.
- Reports.
- Settings.
- Komunikasi dengan backend melalui REST API.

Next.js tetap menjadi aplikasi frontend terpisah. Argus tidak diwajibkan menggunakan Inertia hanya karena Laravel Rust menyediakan dukungan Inertia.

## 4.2 Backend

| Teknologi | Fungsi |
|---|---|
| Laravel Rust | Backend web framework |
| Rust | Bahasa pemrograman backend |
| Cargo | Dependency management dan build system |
| Axum | Fondasi HTTP framework |
| Tokio | Asynchronous runtime |

Tanggung jawab:

- REST API.
- Authentication.
- Authorization.
- User management.
- Project management.
- ZIP upload validation.
- Scan management.
- Job dispatching.
- Finding management.
- Report management.
- Scan history.
- Database operations.

Laravel Rust digunakan sebagai framework backend utama Argus.

Laravel Rust membawa pendekatan dan konvensi Laravel ke dalam ekosistem Rust. Framework ini dibangun di atas Axum dan Tokio serta menyediakan fitur routing, middleware, authentication, validation, database models, migrations, queues, dan testing.

**PHP dan Composer tidak digunakan sebagai fondasi backend Argus.**

Untuk autentikasi frontend Next.js yang terpisah, mekanisme API authentication harus mengikuti kemampuan resmi Laravel Rust. Jangan mengasumsikan Laravel Sanctum versi PHP otomatis kompatibel dengan Laravel Rust.

## 4.3 Analysis Worker

| Teknologi | Fungsi |
|---|---|
| Python | Bahasa pemrograman worker |

Tanggung jawab:

- Menjalankan scanner.
- Mengelola proses analisis.
- Project inspection.
- Language detection.
- Framework detection.
- Membaca output scanner.
- Menormalisasi hasil.
- Mengklasifikasikan temuan.
- Mengirim hasil kepada backend.

Python menjadi komponen utama Analysis Worker Argus Free.

Python tidak menggantikan Laravel Rust. Keduanya bekerja sebagai service terpisah dengan kontrak komunikasi yang jelas.

## 4.4 Database

| Teknologi | Fungsi |
|---|---|
| Supabase PostgreSQL | Database utama |
| SQL | Query database |

Tanggung jawab:

- Menyimpan data pengguna.
- Menyimpan data proyek.
- Menyimpan riwayat scan.
- Menyimpan findings.
- Menyimpan ringkasan hasil analisis.
- Menyimpan metadata scanner.

Laravel Rust menjadi sumber otoritas autentikasi dan otorisasi aplikasi.

Supabase digunakan sebagai penyedia PostgreSQL terkelola, bukan sebagai sistem autentikasi kedua.

Laravel Rust menyediakan dukungan PostgreSQL melalui driver database framework. Konfigurasi database harus disesuaikan dengan koneksi PostgreSQL Supabase, termasuk SSL dan connection pooling jika diperlukan.

## 4.5 Analysis Tools

| Tool | Fungsi |
|---|---|
| Semgrep | Static code analysis dan security pattern detection |
| Gitleaks | Secret detection |
| OSV-Scanner | Dependency vulnerability scanning |

Argus menggunakan scanner yang sudah tersedia agar tidak perlu membangun seluruh mesin analisis dari awal.

Python bertugas mengintegrasikan scanner dan memproses hasilnya.

## 4.6 Infrastructure

| Teknologi | Fungsi |
|---|---|
| Docker | Isolasi proses analisis |
| Redis (opsional) | Komunikasi antrean dan koordinasi worker |
| Git | Version control |

Laravel Rust memiliki dukungan queue. Namun, komunikasi antara queue Laravel Rust dan Python Worker harus menggunakan mekanisme integrasi yang didefinisikan secara eksplisit.

Pilihan implementasi dapat berupa:

- Redis dengan kontrak job yang disepakati kedua service.
- Tabel scan_jobs dan mekanisme claim job yang aman.
- Mekanisme message broker lain jika diperlukan.

Jangan mengasumsikan Python Worker otomatis dapat membaca queue internal Laravel Rust tanpa adapter atau kontrak komunikasi.

Untuk tahap awal, gunakan pendekatan yang paling sederhana dan dapat diuji.

## 4.7 Bahasa Pemrograman

| Bahasa | Penggunaan |
|---|---|
| TypeScript | Frontend |
| Rust | Backend Laravel Rust |
| Python | Analysis Worker |
| SQL | Database |
| YAML | Scanner configuration dan Docker |
| Bash | Scripts dan deployment |

PHP tidak digunakan dalam backend Argus Free.

---

# 5. System Architecture

## 5.1 Alur Analisis

1. Developer masuk ke Argus.
2. Developer membuat proyek.
3. Developer mengunggah source code ZIP.
4. Next.js mengirim permintaan kepada Laravel Rust.
5. Backend memvalidasi file dan kepemilikan proyek.
6. Backend menyimpan file sementara.
7. Backend membuat pekerjaan scan.
8. Job dikirim melalui mekanisme antrean yang telah ditentukan.
9. Python Analysis Worker mengambil pekerjaan.
10. Worker memproses source code dalam lingkungan terisolasi.
11. Scanner dijalankan.
12. Worker mengumpulkan hasil.
13. Hasil dinormalisasi ke format internal Argus.
14. Worker mengirim hasil kepada Laravel Rust.
15. Backend memvalidasi hasil dan menyimpannya ke PostgreSQL.
16. Dashboard menampilkan laporan kepada developer.
17. Source code sementara dihapus sesuai kebijakan retensi.

## 5.2 Architecture Diagram

```text
Developer
    |
    v
Next.js + TypeScript
    |
    v
Laravel Rust Backend
    |
    +---- Authentication
    |
    +---- Authorization
    |
    +---- Project Management
    |
    +---- Scan Management
    |
    +---- PostgreSQL
    |
    v
Scan Job Dispatch
    |
    v
Python Analysis Worker
    |
    v
Docker Sandbox
    |
    +---- Project Inspection
    |
    +---- Semgrep
    |
    +---- Gitleaks
    |
    +---- OSV-Scanner
    |
    v
Finding Normalizer
    |
    v
Laravel Rust API
    |
    v
Supabase PostgreSQL
    |
    v
Next.js Dashboard
```

## 5.3 Backend Architecture

Laravel Rust bertanggung jawab terhadap seluruh proses bisnis utama Argus.

Pembagian modul backend:

- Authentication: identitas dan sesi pengguna.
- Authorization: pemeriksaan hak akses.
- Projects: manajemen proyek.
- Uploads: validasi dan penyimpanan upload.
- Scans: manajemen proses scan.
- Jobs: pekerjaan asynchronous backend.
- Findings: pengelolaan temuan.
- Reports: penyediaan data laporan.
- Services: logika bisnis dan integrasi eksternal.
- Policies: aturan akses data.

Gunakan model, handler, middleware, service, dan job sesuai konvensi Laravel Rust.

## 5.4 Python Worker Architecture

Python Worker merupakan service terpisah dari Laravel Rust.

Struktur tanggung jawabnya:

- Detectors: bahasa, framework, dan struktur proyek.
- Scanners: integrasi Semgrep, Gitleaks, dan OSV-Scanner.
- Orchestrator: mengatur urutan proses analisis.
- Normalizer: menyeragamkan hasil scanner.
- Sandbox: mengatur interaksi dengan lingkungan analisis.
- Queue: mengambil pekerjaan melalui kontrak komunikasi yang ditentukan.
- Security: validasi dan pengamanan proses analisis.

## 5.5 Isolated Scanning

Source code pengguna tidak boleh dieksekusi langsung di server utama.

Persyaratan:

- Container isolation.
- CPU limits.
- Memory limits.
- Execution timeout.
- File size limits.
- Restricted filesystem.
- Network restrictions.
- Temporary source storage.
- Automatic cleanup.

Scanner harus dijalankan dengan hak akses minimal.

Pemrosesan archive harus mencegah ZIP bomb, path traversal, symbolic link abuse, dan penggunaan resource secara berlebihan.

---

# 6. Finding Data Structure

Semua scanner harus menggunakan format temuan internal Argus.

Contoh:

```json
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
```

## 6.1 Field Definition

| Field | Keterangan |
|---|---|
| rule_id | Identitas aturan Argus |
| category | Kategori temuan |
| severity | Tingkat keparahan |
| title | Judul temuan |
| file | Lokasi file |
| line | Nomor baris |
| description | Penjelasan masalah |
| recommendation | Rekomendasi perbaikan |
| source | Scanner asal |
| status | Status penanganan |

Format internal harus konsisten meskipun scanner yang digunakan berbeda.

## 6.2 Normalization Responsibility

Python bertanggung jawab mengubah output scanner menjadi format internal Argus.

Laravel Rust bertanggung jawab memvalidasi kontrak data sebelum menyimpan hasil ke database.

Validasi backend tetap wajib dilakukan karena hasil dari worker tidak boleh dipercaya secara otomatis.

---

# 7. Database Design

Tabel utama:

| Tabel | Fungsi |
|---|---|
| users | Data akun pengguna |
| projects | Data proyek |
| scans | Riwayat scan |
| findings | Hasil analisis |
| scan_tools | Scanner yang digunakan |
| scan_summaries | Ringkasan hasil scan |
| scan_artifacts | Lokasi laporan dan artefak |
| audit_logs | Catatan aktivitas penting |

## 7.1 Database Relationships

```text
USERS
  |
  +---- PROJECTS
  |       |
  |       +---- SCANS
  |               |
  |               +---- FINDINGS
  |               |
  |               +---- SCAN_TOOLS
  |               |
  |               +---- SCAN_SUMMARIES
  |               |
  |               +---- SCAN_ARTIFACTS
  |
  +---- AUDIT_LOGS
```

Catatan:

- Setiap proyek harus memiliki pemilik.
- Setiap scan harus terhubung ke proyek.
- Setiap finding harus terhubung ke scan.
- Akses data harus diperiksa berdasarkan kepemilikan proyek.
- Artefak sementara harus memiliki kebijakan retensi.
- Operasi database dilakukan melalui backend Laravel Rust.
- Python Worker tidak boleh memiliki akses database penuh jika tidak dibutuhkan.

## 7.2 Database Migration

Migration dikelola menggunakan sistem migration Laravel Rust.

Gunakan model dan migration framework untuk menjaga konsistensi skema database.

Jangan menggunakan migration PHP atau menjalankan Artisan dari Laravel PHP.

---

# 8. Project Directory Structure

Argus menggunakan pendekatan monorepo.

Seluruh aplikasi berada dalam satu repository utama dengan pemisahan tanggung jawab.

Struktur berikut merupakan rancangan target yang menyesuaikan direktori backend dengan konvensi Laravel Rust dan mempertahankan frontend serta worker yang sudah dikembangkan.

```text
argus/
│
├── apps/
│   │
│   ├── api/
│   │   ├── src/
│   │   │   ├── app.rs
│   │   │   ├── lib.rs
│   │   │   ├── main.rs
│   │   │   ├── testing.rs
│   │   │   │
│   │   │   ├── http/
│   │   │   │   ├── handlers/
│   │   │   │   │   ├── auth/
│   │   │   │   │   ├── projects/
│   │   │   │   │   ├── scans/
│   │   │   │   │   ├── findings/
│   │   │   │   │   └── reports/
│   │   │   │   │
│   │   │   │   └── middleware/
│   │   │   │
│   │   │   ├── routes/
│   │   │   │   ├── api.rs
│   │   │   │   ├── web.rs
│   │   │   │   └── mod.rs
│   │   │   │
│   │   │   ├── models/
│   │   │   ├── policies/
│   │   │   ├── services/
│   │   │   ├── jobs/
│   │   │   ├── events/
│   │   │   ├── listeners/
│   │   │   │
│   │   │   ├── config/
│   │   │   │   ├── database.rs
│   │   │   │   ├── cors.rs
│   │   │   │   └── services.rs
│   │   │   │
│   │   │   └── console/
│   │   │
│   │   ├── database/
│   │   │   ├── migrations/
│   │   │   └── seeders/
│   │   │
│   │   ├── storage/
│   │   │   └── app/
│   │   │       └── private/
│   │   │           └── uploads/
│   │   │
│   │   ├── tests/
│   │   ├── Cargo.toml
│   │   ├── Cargo.lock
│   │   ├── build.rs
│   │   └── .env.example
│   │
│   ├── web/
│   │   ├── public/
│   │   ├── src/
│   │   │   ├── components/
│   │   │   │   ├── layout/
│   │   │   │   └── ui/
│   │   │   │
│   │   │   ├── hooks/
│   │   │   ├── lib/
│   │   │   │   └── api.ts
│   │   │   │
│   │   │   ├── pages/
│   │   │   │   ├── findings/
│   │   │   │   ├── projects/
│   │   │   │   ├── reports/
│   │   │   │   ├── scans/
│   │   │   │   ├── dashboard.tsx
│   │   │   │   ├── index.tsx
│   │   │   │   ├── login.tsx
│   │   │   │   ├── register.tsx
│   │   │   │   └── settings.tsx
│   │   │   │
│   │   │   ├── styles/
│   │   │   └── types/
│   │   │
│   │   ├── .env.example
│   │   ├── next.config.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── worker/
│       ├── app/
│       │   ├── detectors/
│       │   │   ├── framework.py
│       │   │   ├── language.py
│       │   │   └── structure.py
│       │   │
│       │   ├── scanners/
│       │   │   ├── gitleaks.py
│       │   │   ├── osv.py
│       │   │   └── semgrep.py
│       │   │
│       │   ├── orchestrator/
│       │   ├── normalizer.py
│       │   ├── config.py
│       │   ├── main.py
│       │   ├── sandbox.py
│       │   └── security/
│       │
│       ├── tests/
│       ├── Dockerfile
│       ├── pyproject.toml
│       └── .env.example
│
├── scanners/
│   ├── semgrep/
│   │   └── default.yml
│   ├── gitleaks/
│   │   └── gitleaks.toml
│   └── osv/
│       └── config.yml
│
├── infrastructure/
│   ├── docker/
│   ├── sandbox/
│   ├── monitoring/
│   └── scripts/
│       └── setup.sh
│
├── docs/
│   ├── architecture/
│   ├── api/
│   │   └── api-contract.md
│   ├── security/
│   └── development/
│
├── scripts/
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

### 8.1 Ketentuan Struktur Backend

Struktur `apps/api` mengikuti konvensi Laravel Rust:

- `src/app.rs`: konfigurasi aplikasi dan registrasi komponen.
- `src/main.rs`: entry point aplikasi.
- `src/lib.rs`: deklarasi modul aplikasi.
- `src/testing.rs`: konfigurasi pengujian.
- `src/routes/`: definisi route.
- `src/http/handlers/`: fungsi handler HTTP.
- `src/http/middleware/`: middleware.
- `src/models/`: model database.
- `src/policies/`: aturan authorization.
- `src/services/`: layanan dan logika bisnis.
- `src/jobs/`: queued jobs.
- `src/events/`: event aplikasi.
- `src/listeners/`: event listeners.
- `src/config/`: konfigurasi aplikasi.
- `src/console/`: console commands dan scheduler.
- `database/migrations/`: database migrations.
- `database/seeders/`: database seeders.
- `storage/`: penyimpanan file aplikasi.
- `Cargo.toml`: dependency dan konfigurasi package Rust.
- `Cargo.lock`: versi dependency yang terkunci.
- `build.rs`: build script jika diperlukan oleh framework.

Gunakan struktur dan nama modul yang dihasilkan oleh Laravel Rust CLI sebagai acuan utama. Direktori tambahan Argus dibuat mengikuti kebutuhan aplikasi, bukan mengganti struktur inti framework secara sembarangan.

### 8.2 Ketentuan Frontend

Frontend Next.js tetap menjadi aplikasi terpisah.

Struktur `apps/web` yang sudah dibuat dapat dipertahankan dan dikembangkan secara bertahap.

Tidak perlu memindahkan seluruh halaman Next.js ke dalam direktori `resources/js` Laravel Rust.

### 8.3 Ketentuan Worker

Python Worker tetap menjadi service mandiri.

Worker tidak digabungkan ke dalam source code Laravel Rust.

Komunikasi antara backend dan worker menggunakan kontrak API atau mekanisme antrean yang terdefinisi.

### 8.4 Catatan Monorepo

Struktur di atas adalah rancangan target Argus, bukan keharusan membuat seluruh folder sejak awal.

Gunakan scaffold Laravel Rust resmi terlebih dahulu, lalu integrasikan ke dalam `apps/api`.

Jangan membuat ulang seluruh struktur backend berdasarkan asumsi Laravel PHP.

---

# 9. Security Requirements

Keamanan Argus wajib diperhatikan sejak awal.

Persyaratan:

1. Setiap scan berjalan dalam lingkungan terisolasi.
2. Setiap pengguna hanya dapat mengakses proyek miliknya.
3. Semua API membutuhkan autentikasi sesuai kebutuhan.
4. Semua input harus divalidasi.
5. ZIP upload harus memiliki batas ukuran.
6. Secret yang ditemukan harus disamarkan.
7. Kredensial server tidak boleh diekspos ke browser.
8. Proses scan harus memiliki batas resource.
9. Akses jaringan sandbox harus dibatasi.
10. File sementara harus dibersihkan.
11. Aktivitas penting harus dicatat.
12. Database harus memiliki strategi backup dan recovery.
13. Worker tidak boleh dipercaya sebagai sumber data yang otomatis valid.
14. Semua komunikasi antarservice harus memiliki mekanisme autentikasi.
15. Akses file harus dibatasi berdasarkan kepemilikan proyek dan scan.

Ancaman yang perlu diuji:

- ZIP bomb.
- Path traversal.
- Malicious repository content.
- Resource exhaustion.
- Cross-user data access.
- Privilege escalation.
- Unauthorized API access.
- Credential exposure.
- Container escape.
- Unauthorized worker communication.
- Database connection exposure.

---

# 10. MVP — Argus v0.1

Target MVP adalah membangun Argus sebagai Project Analyzer yang benar-benar berfungsi.

## 10.1 Fitur MVP

- [ ] Registrasi dan login.
- [ ] Dashboard.
- [ ] Membuat proyek.
- [ ] Upload ZIP.
- [ ] Language detection.
- [ ] Framework detection.
- [ ] Project Structure Analysis dasar.
- [ ] Code Quality Analysis.
- [ ] Security Analysis.
- [ ] Secret Detection.
- [ ] Dependency Analysis.
- [ ] Finding Explorer.
- [ ] Finding Detail.
- [ ] Scan Reports.
- [ ] Scan History sederhana.

## 10.2 Tidak Termasuk MVP

- AI Assistant.
- Advanced Architecture Analysis.
- API Analysis.
- Database Analysis.
- GitHub App.
- GitLab Integration.
- CI/CD Integration.
- Team Collaboration.
- Automated Billing.
- Custom Rust Static Analysis Engine.

Custom Rust Analysis Engine bukan kebutuhan awal karena Argus sudah menggunakan Laravel Rust untuk backend dan scanner eksternal untuk analisis awal.

Pengembangan engine analisis khusus dapat dipertimbangkan setelah Argus Free stabil.

---

# 11. Development Roadmap

## Phase 1 — Foundation

- Setup monorepo.
- Setup Next.js.
- Setup Laravel Rust.
- Setup Cargo dan dependency backend.
- Setup Python Worker.
- Setup PostgreSQL.
- Menentukan kontrak API.
- Menentukan mekanisme komunikasi backend dan worker.
- Authentication.
- Authorization.
- Basic dashboard.
- Konfigurasi environment development.

## Phase 2 — Project Management

- Project creation.
- ZIP upload.
- Upload validation.
- Secure archive inspection.
- Project inspection.
- Language detection.
- Framework detection.
- Directory structure detection.
- Project metadata collection.

## Phase 3 — Analysis Engine

- Semgrep integration.
- Gitleaks integration.
- OSV-Scanner integration.
- Python Worker orchestration.
- Job queue integration.
- Docker sandbox.
- Finding normalizer.
- Scanner error handling.
- Resource limits.
- Scan status management.

## Phase 4 — Finding Management

- Finding Explorer.
- Severity classification.
- Finding detail.
- Recommendations.
- Finding status management.
- Finding filtering dan search.

## Phase 5 — Reports & History

- Scan reports.
- Scan history.
- Project overview.
- JSON export.
- PDF export.
- Scanner version tracking.
- Ruleset version tracking.

## Phase 6 — Testing & Stabilization

- Functional testing.
- Security testing.
- Scanner accuracy testing.
- Upload testing.
- Performance testing.
- Resource usage monitoring.
- Worker reliability testing.
- Backend integration testing.
- Database backup and recovery testing.

---

# 12. Development Principles

Argus dikembangkan berdasarkan prinsip berikut:

1. Modular architecture.
2. Separation of concerns.
3. Reusable analysis components.
4. Consistent finding schema.
5. Secure-by-design.
6. Testable analysis results.
7. Clear error handling.
8. Measurable resource consumption.
9. Minimal external dependencies.
10. Incremental development.
11. Strong typing pada backend Rust.
12. Kontrak komunikasi antarservice yang jelas.
13. Isolasi proses analisis.
14. Kompatibilitas frontend dan backend.

Jangan membangun scanner dari nol apabila tool yang sudah tersedia mampu memenuhi kebutuhan awal.

Jangan menambahkan teknologi hanya untuk memperbanyak stack.

Setiap komponen harus memiliki tanggung jawab yang jelas.

Gunakan kemampuan Laravel Rust sebelum memutuskan untuk membangun ulang fitur framework secara manual.

Karena Laravel Rust masih beta, setiap implementasi harus mengacu pada dokumentasi dan versi dependency yang benar-benar digunakan. Perubahan API dan konfigurasi harus diperhitungkan dalam pengembangan.

---

# 13. Kesimpulan

Argus Free merupakan tahap pertama pembangunan platform Argus.

Fokus utamanya adalah membantu developer menganalisis source code, menemukan potensi masalah, memeriksa keamanan, memahami dependensi, dan menghasilkan laporan yang dapat ditindaklanjuti.

## Stack Utama

| Komponen | Teknologi |
|---|---|
| Frontend | Next.js |
| Frontend Language | TypeScript |
| Styling | Tailwind CSS |
| Backend Framework | Laravel Rust |
| Backend Language | Rust |
| Backend Runtime | Tokio |
| HTTP Foundation | Axum |
| Backend Dependency Management | Cargo |
| Analysis Worker | Python |
| Database | Supabase PostgreSQL |
| Database Query | SQL |
| Scanner | Semgrep, Gitleaks, OSV-Scanner |
| Container Isolation | Docker |
| Queue | Laravel Rust Queue dan adapter komunikasi worker |
| Version Control | Git |

## Pembagian Tanggung Jawab

**Next.js + TypeScript + Tailwind CSS**

Bertanggung jawab atas seluruh antarmuka web Argus.

**Laravel Rust + Rust**

Bertanggung jawab atas backend utama, REST API, authentication, authorization, manajemen proyek, scan, database, queue, dan pengelolaan hasil analisis.

**Python**

Bertanggung jawab atas Analysis Worker, project inspection, integrasi scanner, proses analisis, dan finding normalization.

**Supabase PostgreSQL**

Bertanggung jawab sebagai database utama Argus.

**Docker**

Bertanggung jawab menyediakan lingkungan isolasi untuk proses analisis proyek pengguna.

Argus Free akan dibangun dan distabilkan terlebih dahulu.

Pengembangan fitur premium tidak menjadi bagian dari ruang lingkup implementasi saat ini.

---

**ARGUS — Understand. Analyze. Improve. Protect.**