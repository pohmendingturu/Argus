# INSTRUKSI LENGKAP REDESIGN FRONTEND ARGUS
## Redesign Dashboard dan Seluruh Area Aplikasi Setelah Login

Saya ingin melakukan redesign dan penyempurnaan antarmuka ARGUS, sebuah Software Intelligence & Security Platform.

Tujuan redesign ini adalah membuat ARGUS terlihat lebih profesional, modern, minimalis, konsisten, dan memiliki identitas visual yang kuat sebagai platform analisis software dan keamanan.

Namun, terdapat satu aturan yang sangat penting:

**JANGAN MENGUBAH TAMPILAN AWAL APLIKASI, HALAMAN INDEX, REGISTER, DAN LOGIN.**

Ketiga halaman tersebut sudah memiliki tampilan awal yang ingin saya pertahankan.

---

# 1. ATURAN UTAMA DAN BATASAN PERUBAHAN

Sebelum melakukan implementasi, pahami dan patuhi seluruh batasan berikut.

### Halaman yang tidak boleh diubah

Pertahankan sepenuhnya tampilan, desain, layout, warna, tipografi, animasi, komponen, dan interaksi yang sudah ada pada:

- `index.tsx`
- `register.tsx`
- `login.tsx`

Jangan melakukan redesign, refactoring visual, penggantian komponen, atau penyesuaian styling pada ketiga halaman tersebut.

Jangan mengubah:
- Posisi dan ukuran elemen.
- Warna dan background.
- Tipografi.
- Animasi dan transisi.
- Ilustrasi dan aset visual.
- Efek hover.
- Responsivitas.
- Form dan interaksi pengguna.

Jika ketiga file tersebut menggunakan komponen, stylesheet, atau konfigurasi bersama dengan halaman lain, pastikan perubahan pada komponen bersama tidak ikut mengubah tampilannya.

Jika diperlukan, pisahkan styling dashboard dan halaman autentikasi agar keduanya tidak saling memengaruhi.

**Ketiga halaman tersebut harus tetap memiliki tampilan yang sama seperti sebelum redesign.**

### Area yang boleh diubah

Redesign hanya berlaku untuk area aplikasi setelah pengguna berhasil masuk.

Area yang menjadi cakupan pekerjaan:

- Dashboard.
- Projects.
- Project Detail.
- Scans.
- Findings.
- Finding Detail.
- Reports.
- Settings.
- Sidebar.
- Header.
- Komponen UI internal.
- Layout aplikasi setelah autentikasi.

Jangan mengubah halaman lain di luar cakupan tersebut tanpa alasan teknis yang jelas.

---

# 2. PEMERIKSAAN STRUKTUR PROYEK

Sebelum menulis atau mengubah kode, lakukan pemeriksaan terhadap seluruh struktur frontend.

Periksa:

1. Struktur direktori aplikasi.
2. Seluruh file routing dan halaman.
3. Komponen UI yang sudah tersedia.
4. Komponen layout.
5. CSS global dan stylesheet lainnya.
6. Dependensi dalam `package.json`.
7. State management.
8. Sistem autentikasi.
9. Integrasi API dengan Laravel Rust.
10. Struktur data yang diterima frontend.
11. Implementasi fitur Argus Free yang sudah berjalan.

Identifikasi hubungan antara halaman, komponen, stylesheet, dan API.

Jangan berasumsi bahwa file yang namanya mirip memiliki fungsi yang sama. Baca implementasinya terlebih dahulu.

Sebelum melakukan perubahan, buat daftar:

- File yang akan diubah.
- File yang akan dibuat.
- File yang tidak boleh disentuh.
- Dependensi yang perlu ditambahkan.
- Potensi konflik antar-komponen.

Jangan langsung membuat ulang struktur direktori hanya untuk mengikuti struktur rekomendasi.

---

# 3. IDENTITAS VISUAL ARGUS

Gunakan konsep desain:

**Dark Intelligence Interface**

ARGUS harus memiliki tampilan seperti platform software intelligence dan security analysis profesional.

Karakter desain:

- Dark mode sebagai tampilan utama.
- Minimalis dan bersih.
- Profesional dan serius.
- Tidak terlalu ramai.
- Fokus pada informasi teknis.
- Hierarki visual yang jelas.
- Penggunaan ruang yang efisien.
- Navigasi mudah dipahami.
- Komponen konsisten di seluruh halaman.

Hindari desain yang terlihat seperti template dashboard admin generik.

Hindari:
- Neon berlebihan.
- Gradient yang terlalu mencolok.
- Glassmorphism berlebihan.
- Shadow yang terlalu tebal.
- Border yang terlalu ramai.
- Animasi dekoratif yang tidak memiliki fungsi.
- Terlalu banyak kartu dalam satu halaman.

### Palet warna

Gunakan warna berikut sebagai design tokens:

| Elemen | Warna |
|---|---|
| Background utama | `#0B0E13` |
| Surface | `#141923` |
| Elevated Surface | `#1B2230` |
| Border | `#293241` |
| Primary Text | `#E8EDF5` |
| Secondary Text | `#8B96A8` |
| Primary Accent | `#56B9E9` |
| Secondary Accent | `#8B7CF6` |
| Success | `#38C995` |
| Warning | `#F0B45B` |
| Danger | `#F16D78` |

Gunakan Inter sebagai font utama dan Geist Mono untuk elemen teknis seperti kode, path, ID, dan log.

Jangan memaksakan perubahan pada stylesheet autentikasi apabila stylesheet tersebut digunakan bersama.

---

# 4. STRUKTUR LAYOUT APLIKASI

Setelah pengguna berhasil login, pengguna akan masuk ke layout utama ARGUS.

Layout utama terdiri dari:

### Sidebar

Sidebar menjadi navigasi utama aplikasi.

Menu:

1. Dashboard
2. Projects
3. Scans
4. Findings
5. Reports
6. Settings

Ketentuan:
- Sidebar memiliki tampilan minimalis.
- Ikon menggunakan Lucide React jika sudah tersedia atau dapat ditambahkan.
- Menu aktif memiliki indikator visual yang jelas.
- Navigasi harus benar-benar terhubung dengan halaman.
- Sidebar dapat mendukung mode collapse jika sesuai dengan implementasi.
- Pada layar kecil, sidebar harus beradaptasi menjadi navigasi yang sesuai.

### Header

Header menampilkan:
- Judul halaman.
- Breadcrumb jika diperlukan.
- Informasi akun pengguna.
- Kontrol navigasi.
- Notifikasi jika fitur tersebut tersedia.

Jangan menampilkan elemen dekoratif yang tidak memiliki fungsi.

### Main Content

Area konten utama harus memiliki:
- Padding konsisten.
- Lebar konten yang terkontrol.
- Hierarki judul yang jelas.
- Jarak antarkomponen yang konsisten.
- Responsivitas yang baik.

Gunakan layout yang sama di seluruh halaman setelah login.

---

# 5. REDESIGN DASHBOARD

Dashboard menjadi pusat informasi ARGUS.

Dashboard harus memberikan gambaran kondisi proyek dan hasil analisis secara cepat.

### Informasi utama

Tampilkan:
- Total Projects.
- Total Scans.
- Total Findings.
- Critical Findings.
- High Findings.

### Project Health

Tampilkan ringkasan kondisi proyek berdasarkan hasil analisis yang tersedia.

Jangan membuat nilai kesehatan proyek secara acak.

Jika sistem belum memiliki perhitungan Project Health yang valid, jangan menampilkan angka palsu. Gunakan ringkasan status yang benar-benar didukung oleh data.

### Findings Overview

Tampilkan distribusi temuan berdasarkan tingkat keparahan:

- Critical.
- High.
- Medium.
- Low.
- Informational.

Gunakan grafik jika memang membantu pengguna memahami data.

### Recent Scans

Tampilkan aktivitas pemindaian terbaru dengan informasi:

- Nama proyek.
- Waktu pemindaian.
- Status pemindaian.
- Jumlah temuan.
- Ringkasan tingkat keparahan.

### Recent Projects

Tampilkan proyek terbaru dan informasi ringkasnya.

Dashboard harus informatif, bukan sekadar kumpulan kartu statistik.

---

# 6. REDESIGN PROJECTS

Halaman Projects digunakan untuk mengelola proyek yang dianalisis oleh ARGUS.

Fitur yang harus dipertahankan:

- Membuat proyek.
- Upload ZIP.
- Melihat daftar proyek.
- Melihat informasi proyek.
- Menghapus proyek jika diizinkan.
- Mengarsipkan proyek jika fitur tersedia.
- Membuka halaman detail proyek.

Tampilan daftar proyek dapat menggunakan tabel atau kartu, pilih pendekatan yang paling sesuai dengan jumlah informasi.

Informasi proyek dapat mencakup:

- Nama proyek.
- Bahasa pemrograman.
- Framework.
- Tanggal dibuat.
- Pemindaian terakhir.
- Status proyek.

Pastikan upload ZIP tetap berfungsi dan tidak hanya menjadi elemen visual.

---

# 7. REDESIGN PROJECT DETAIL

Halaman detail proyek harus menjadi workspace untuk satu proyek.

Susun informasi menggunakan tab atau navigasi internal yang sesuai:

- Overview.
- Structure.
- Findings.
- Scan History.
- Settings.

### Overview

Menampilkan:
- Informasi proyek.
- Bahasa pemrograman.
- Framework.
- Ringkasan hasil analisis.
- Pemindaian terakhir.
- Statistik temuan.

### Structure

Menampilkan:
- Struktur direktori.
- Daftar file.
- Klasifikasi file.
- Informasi bahasa pemrograman.
- Informasi entry point dan konfigurasi jika terdeteksi.

### Findings

Menampilkan temuan yang berasal dari proyek tersebut.

### Scan History

Menampilkan riwayat pemindaian proyek.

### Settings

Menampilkan pengaturan proyek yang memang didukung oleh backend.

Jangan membuat kontrol pengaturan yang belum memiliki implementasi.

---

# 8. REDESIGN SCANS

Halaman Scans menampilkan riwayat dan status proses analisis.

Informasi yang ditampilkan:

- Nama proyek.
- ID pemindaian.
- Waktu pemindaian.
- Durasi.
- Status.
- Jumlah temuan.
- Ringkasan hasil.

Status pemindaian dapat mencakup:
- Queued.
- Running.
- Completed.
- Failed.
- Cancelled jika didukung.

### Scan Progress

Tampilkan tahapan proses analisis secara jelas:

1. Upload.
2. Extract.
3. Detect.
4. Analyze.
5. Inspect.
6. Report.

Setiap tahapan harus mencerminkan status proses sebenarnya.

Jangan menggunakan progres animasi palsu atau menganggap pemindaian selesai hanya karena animasinya mencapai 100%.

---

# 9. REDESIGN FINDINGS EXPLORER

Findings Explorer merupakan salah satu bagian terpenting ARGUS.

Halaman ini digunakan untuk mengeksplorasi seluruh temuan analisis.

Tampilkan tabel dengan kolom:

- Severity.
- Finding.
- Category.
- Project.
- File.
- Line.
- Status.

Sediakan:
- Pencarian.
- Filter severity.
- Filter kategori.
- Filter status.
- Pengurutan.
- Navigasi detail temuan.

Status temuan:

- Open.
- Resolved.
- Ignored.

Pastikan filter dan pencarian benar-benar bekerja menggunakan data aktual.

Gunakan indikator warna yang konsisten untuk setiap severity.

---

# 10. REDESIGN FINDING DETAIL

Halaman detail temuan harus menyajikan informasi teknis secara jelas.

Tampilkan:

- Judul temuan.
- Severity.
- Rule ID.
- Kategori.
- Deskripsi.
- Nama proyek.
- Lokasi file.
- Nomor baris.
- Bukti kode yang aman ditampilkan.
- Dampak potensial.
- Rekomendasi perbaikan.
- Sumber deteksi.
- Status temuan.

Jika bukti kode mengandung secret, token, password, atau credential, pastikan nilainya sudah disensor.

Jangan menyatakan temuan potensial sebagai kerentanan yang sudah terbukti.

Gunakan istilah yang sesuai dengan tingkat kepastian hasil scanner.

---

# 11. REDESIGN REPORTS

Halaman Reports digunakan untuk melihat dan mengelola laporan hasil analisis.

Tampilkan:

- Ringkasan pemindaian.
- Informasi proyek.
- Total temuan.
- Distribusi severity.
- Temuan berdasarkan kategori.
- Informasi tools yang digunakan.
- Waktu pemindaian.
- Versi scanner atau ruleset jika tersedia.

Pertahankan fitur ekspor laporan JSON dan PDF jika sudah tersedia.

Jangan membuat tombol ekspor yang tidak memiliki implementasi.

---

# 12. REDESIGN SETTINGS

Halaman Settings digunakan untuk mengatur preferensi pengguna dan aplikasi.

Susun pengaturan berdasarkan kategori yang benar-benar didukung.

Contohnya:

- Profile.
- Account.
- Security.
- Appearance.
- Notification Preferences.

Jangan membuat fitur pengaturan yang belum didukung backend.

---

# 13. ANIMASI DAN MICRO-INTERACTIONS

Gunakan Motion untuk React jika belum tersedia.

Animasi yang diperbolehkan:

- Transisi halaman.
- Perubahan menu aktif.
- Hover pada tombol dan kartu.
- Kemunculan komponen.
- Transisi modal.
- Dropdown.
- Perubahan tampilan status.
- Animasi grafik ketika ditampilkan.

Animasi harus:
- Halus.
- Cepat.
- Tidak mengganggu.
- Tidak membebani performa.
- Mendukung `prefers-reduced-motion`.

Jangan memberikan animasi pada semua elemen hanya untuk membuat aplikasi terlihat modern.

---

# 14. DEPENDENSI

Periksa dependensi sebelum melakukan instalasi.

Dependensi yang dapat digunakan:

- `motion`
- `lucide-react`
- `recharts`
- `@tanstack/react-table`
- `sonner`
- Radix UI jika diperlukan.

Gunakan import Motion melalui `motion/react`.

Jangan memasang dependensi yang sudah memiliki alternatif di proyek.

Jangan mengganti sistem state management yang sudah digunakan tanpa alasan teknis.

Jangan mengganti sistem routing Next.js yang sudah ada.

---

# 15. RESPONSIVITAS

Pastikan seluruh area setelah login dapat digunakan dengan baik pada:

- Desktop.
- Laptop.
- Tablet.
- Smartphone.

Perhatikan:
- Sidebar.
- Header.
- Tabel.
- Grafik.
- Modal.
- Dropdown.
- Form.
- Konten proyek.
- Informasi teknis.

Jangan sampai terjadi horizontal overflow yang tidak diperlukan.

---

# 16. FILE DAN BAGIAN YANG TIDAK BOLEH DIUBAH

Pekerjaan ini hanya berfokus pada frontend.

Jangan mengubah:

- `apps/api/` — Laravel Rust.
- `apps/worker/` — Python Analysis Worker.
- Database dan migration.
- API contract.
- Sistem autentikasi backend.
- Sistem otorisasi.
- Logika scanner.
- Mekanisme upload ZIP.
- Proses komunikasi backend dengan worker.

Khusus halaman autentikasi frontend, jangan mengubah:

- `index.tsx`
- `register.tsx`
- `login.tsx`

Pertahankan seluruh tampilan dan interaksinya.

Jika nama atau lokasi file aktual berbeda, identifikasi file yang memiliki fungsi setara dan tetap lindungi halaman tersebut dari perubahan.

Jangan melakukan perubahan global yang secara tidak langsung mengubah tampilan ketiga halaman tersebut.

---

# 17. PENGUJIAN SETELAH IMPLEMENTASI

Setelah redesign selesai, lakukan pemeriksaan:

1. Jalankan TypeScript check.
2. Jalankan linting.
3. Jalankan build Next.js.
4. Periksa seluruh routing.
5. Periksa navigasi sidebar.
6. Periksa autentikasi.
7. Periksa upload ZIP.
8. Periksa integrasi API.
9. Periksa tampilan dashboard.
10. Periksa tabel dan filter.
11. Periksa detail temuan.
12. Periksa responsivitas.
13. Pastikan tidak ada error runtime.

Bandingkan tampilan halaman `index.tsx`, `register.tsx`, dan `login.tsx` sebelum dan sesudah implementasi untuk memastikan tidak ada perubahan visual yang tidak disengaja.

---

# 18. LAPORAN AKHIR

Setelah pekerjaan selesai, berikan laporan yang mencakup:

### A. File yang Diubah
Sebutkan setiap file yang diubah dan jelaskan alasannya.

### B. File Baru
Sebutkan file baru beserta tanggung jawabnya.

### C. Dependensi
Jelaskan dependensi yang ditambahkan, diperbarui, atau tidak jadi digunakan.

### D. Halaman yang Selesai
Sebutkan halaman yang berhasil diperbarui.

### E. Fitur yang Dipertahankan
Jelaskan bahwa seluruh fungsi dan integrasi lama tetap bekerja.

### F. Halaman yang Dilindungi
Pastikan `index.tsx`, `register.tsx`, dan `login.tsx` tidak mengalami perubahan tampilan.

### G. Hasil Pengujian
Berikan hasil TypeScript, linting, build, dan pengujian fungsional.

### H. Masalah yang Ditemukan
Jelaskan masalah yang belum dapat diselesaikan dan alasannya.

---

# PRINSIP IMPLEMENTASI

1. Jangan membangun ulang aplikasi dari nol.
2. Jangan mengubah tampilan halaman awal, register, dan login.
3. Jangan merusak fitur yang sudah berjalan.
4. Jangan mengarang data atau status pemindaian.
5. Jangan membuat tombol yang tidak berfungsi.
6. Jangan mengubah backend untuk kebutuhan visual.
7. Jangan menghapus komponen lama tanpa alasan.
8. Jangan memasang dependensi secara berlebihan.
9. Gunakan struktur proyek aktual sebagai acuan.
10. Implementasikan perubahan secara bertahap dan periksa hasilnya.

**HASIL AKHIR YANG DIHARAPKAN:**

ARGUS memiliki tampilan dashboard dan workspace internal yang profesional, modern, minimalis, konsisten, responsif, dan layak digunakan sebagai Software Intelligence & Security Platform.

Sementara itu, halaman awal, register, dan login harus tetap sama persis seperti desain yang sudah ada sebelum redesign.

Jangan mulai implementasi sebelum memahami keseluruhan struktur frontend dan mengidentifikasi batasan perubahan di atas.

# Instruksi Implementasi Redesign UI ARGUS

Saya ingin melakukan pembaruan dan penyempurnaan tampilan antarmuka (UI) ARGUS agar terlihat lebih profesional, modern, minimalis, konsisten, dan sesuai dengan identitasnya sebagai Software Intelligence & Security Platform.

Redesign ini harus berfokus pada frontend tanpa merusak fitur, logika aplikasi, maupun integrasi backend yang sudah berjalan.

## 1. Pemeriksaan Sebelum Implementasi

Sebelum mengubah kode, periksa seluruh struktur proyek frontend terlebih dahulu.

Pelajari:
- Struktur direktori dan file.
- Komponen UI yang sudah tersedia.
- Halaman yang sudah diimplementasikan.
- Dependensi yang sudah terpasang.
- Sistem routing.
- State management.
- Integrasi API dengan Laravel Rust.
- Sistem autentikasi.
- Implementasi fitur Argus Free yang sudah berjalan.

Jangan langsung membuat struktur baru atau mengganti komponen yang sudah ada tanpa memahami fungsinya.

## 2. File Konfigurasi dan Dependensi

Periksa dan sesuaikan file berikut jika memang diperlukan:

- `apps/web/package.json`
- `apps/web/package-lock.json`
- `apps/web/src/app/globals.css`
- `apps/web/next.config.ts`

Gunakan dependensi yang sudah tersedia terlebih dahulu. Tambahkan dependensi baru hanya jika memang dibutuhkan.

Dependensi yang dapat digunakan:
- Motion untuk animasi dan transisi.
- Lucide React untuk ikon.
- Recharts untuk visualisasi data.
- TanStack Table untuk tabel interaktif jika diperlukan.
- Sonner untuk notifikasi.
- Radix UI atau shadcn/ui untuk komponen antarmuka yang aksesibel.

Jangan memasang seluruh dependensi tersebut jika fungsinya sudah dapat ditangani oleh implementasi yang tersedia.

## 3. Layout dan Navigasi

Periksa dan sesuaikan komponen layout utama, termasuk:

- Sidebar navigasi.
- Header aplikasi.
- Area konten utama.
- Navigasi responsif.
- Sistem tema dan design tokens.

Navigasi utama Argus harus mencakup:

1. Dashboard.
2. Projects.
3. Scans.
4. Findings.
5. Reports.
6. Settings.

Pastikan seluruh navigasi terhubung dengan halaman yang benar.

## 4. Halaman yang Perlu Disempurnakan

Periksa dan sesuaikan halaman-halaman berikut sesuai struktur routing aktual proyek:

- Dashboard: menampilkan ringkasan proyek, pemindaian, temuan keamanan, tingkat risiko, dan aktivitas terbaru.
- Projects: menampilkan daftar proyek, informasi proyek, serta fitur upload ZIP.
- Project Detail: menampilkan informasi proyek, bahasa pemrograman, framework, struktur direktori, riwayat pemindaian, dan temuan.
- Scans: menampilkan riwayat dan status proses pemindaian.
- Findings: menyediakan tabel temuan dengan pencarian, filter, kategori, tingkat keparahan, dan status.
- Finding Detail: menampilkan informasi lengkap mengenai temuan, lokasi file, baris kode, bukti yang sudah disensor jika mengandung rahasia, serta rekomendasi perbaikan.
- Reports: menampilkan ringkasan hasil analisis dan menyediakan akses ekspor laporan.
- Settings: menyediakan pengaturan akun dan preferensi aplikasi.

Jangan menganggap halaman sudah memiliki fungsi hanya karena komponennya sudah tersedia. Periksa implementasi dan integrasinya terlebih dahulu.

## 5. Komponen UI

Gunakan kembali komponen yang sudah tersedia apabila masih sesuai.

Jika diperlukan, buat atau sempurnakan komponen seperti:

- Stat Card.
- Project Card.
- Findings Table.
- Severity Badge.
- Finding Filters.
- Project Upload.
- Scan Progress.
- Scan History.
- Findings Chart.
- Empty State.
- Modal.
- Dropdown.
- Notification.

Pastikan setiap komponen memiliki fungsi yang jelas dan tidak hanya menjadi elemen dekoratif.

## 6. Identitas Visual

Gunakan pendekatan desain Dark Intelligence Interface.

Karakter visual yang diinginkan:

- Dark mode sebagai tampilan utama.
- Minimalis dan profesional.
- Bersih, tidak terlalu ramai.
- Mengutamakan keterbacaan informasi.
- Menggunakan border tipis dan kontras yang terkontrol.
- Tidak menggunakan efek neon secara berlebihan.
- Tidak menggunakan glassmorphism secara berlebihan.
- Animasi halus dan tidak mengganggu aktivitas pengguna.

Gunakan palet warna berikut sebagai acuan:

- Background: `#0B0E13`
- Surface: `#141923`
- Elevated Surface: `#1B2230`
- Border: `#293241`
- Primary Text: `#E8EDF5`
- Secondary Text: `#8B96A8`
- Primary Accent: `#56B9E9`
- Secondary Accent: `#8B7CF6`
- Success: `#38C995`
- Warning: `#F0B45B`
- Danger: `#F16D78`

Gunakan Inter sebagai font utama dan Geist Mono untuk informasi teknis seperti kode, path, dan log.

## 7. Animasi dan Interaksi

Gunakan Motion secara selektif untuk:

- Transisi halaman.
- Animasi sidebar.
- Kemunculan kartu dashboard.
- Hover pada komponen interaktif.
- Modal dan dropdown.
- Perubahan status pemindaian.
- Visualisasi grafik.

Hindari animasi berlebihan yang memperlambat aplikasi. Hormati preferensi `prefers-reduced-motion`.

Pastikan tombol, filter, pencarian, navigasi, dan kontrol lainnya benar-benar berfungsi.

Jangan membuat animasi progres pemindaian palsu. Status dan progres harus mencerminkan data proses pemindaian yang sebenarnya.

## 8. Responsivitas

Pastikan seluruh halaman dapat digunakan dengan baik pada:

- Desktop.
- Laptop.
- Tablet.
- Smartphone.

Perhatikan sidebar, tabel, grafik, modal, navigasi, dan elemen interaktif agar tidak mengalami overflow atau merusak tata letak.

## 9. Batasan Perubahan

Untuk pekerjaan redesign UI ini, jangan mengubah:

- Backend Laravel Rust di `apps/api/`.
- Python Analysis Worker di `apps/worker/`.
- Struktur database dan migration.
- API contract.
- Sistem autentikasi dan otorisasi.
- Logika proses scanning.
- Mekanisme upload dan pemrosesan ZIP.

Jangan menghapus, mengganti, atau menonaktifkan fitur Argus Free yang sudah berjalan.

Jika ditemukan masalah pada integrasi frontend dan backend, dokumentasikan terlebih dahulu. Jangan melakukan perubahan backend secara sepihak dalam pekerjaan redesign ini.

## 10. Pelaporan Hasil Implementasi

Setelah implementasi selesai, berikan laporan yang menjelaskan:

1. File yang diubah beserta alasan perubahannya.
2. File baru yang dibuat beserta fungsinya.
3. Dependensi yang ditambahkan atau diperbarui.
4. Komponen lama yang dipertahankan.
5. Fitur yang berhasil dipertahankan.
6. Integrasi API yang tetap berfungsi.
7. Halaman yang sudah selesai diperbarui.
8. Masalah atau pekerjaan yang masih perlu diselesaikan.

Lakukan pemeriksaan build, TypeScript, dan linting setelah perubahan.

Jika memungkinkan, jalankan pengujian fungsional untuk memastikan navigasi, autentikasi, upload proyek, pemindaian, dan tampilan hasil analisis tetap bekerja.

---

**PRINSIP UTAMA:**

Lakukan redesign berdasarkan implementasi aktual proyek, bukan berdasarkan asumsi.

Jangan membangun ulang aplikasi dari nol. Jangan mengubah file yang tidak berhubungan dengan pekerjaan ini. Pertahankan seluruh fungsi yang sudah berjalan dan lakukan perubahan secara bertahap, terukur, serta aman.

Hasil akhirnya harus membuat ARGUS terlihat seperti platform Software Intelligence & Security profesional, bukan sekadar dashboard admin dengan warna gelap.

### Aturan Perubahan File — ARGUS UI Redesign

Sebelum melakukan perubahan, periksa terlebih dahulu seluruh struktur proyek frontend dan pahami implementasi yang sudah ada.

1. Identifikasi file yang perlu diubah dan file baru yang perlu dibuat.
2. Buat daftar perubahan file beserta alasan teknisnya sebelum melakukan implementasi.
3. Jangan membuat ulang komponen yang sebenarnya sudah tersedia dan berfungsi.
4. Jangan menghapus fitur, fungsi, API integration, state management, atau business logic yang sudah berjalan.
5. Jangan mengubah backend Laravel Rust, Python Worker, database, maupun API contract untuk pekerjaan redesign UI.
6. Pertahankan seluruh fitur Argus Free yang sudah diimplementasikan.
7. Gunakan dependensi yang sudah tersedia sebelum menambahkan dependensi baru.
8. Terapkan desain secara konsisten menggunakan design tokens.
9. Pastikan seluruh halaman responsif dan interaktif.
10. Setelah selesai, berikan laporan perubahan yang mencakup:
   - File yang diubah.
   - File baru yang dibuat.
   - Dependensi yang ditambahkan atau dihapus.
   - Fungsi yang dipertahankan.
   - Potensi masalah atau integrasi yang perlu diuji.

**Prinsip utama:** Ubah seperlunya, pertahankan sebanyak mungkin, dan jangan merusak implementasi yang sudah berjalan.

apps/web/src/components/
├── layout/
│   ├── Sidebar.tsx
│   ├── Header.tsx
│   └── AppLayout.tsx
│
├── dashboard/
│   ├── StatCard.tsx
│   ├── ProjectHealth.tsx
│   ├── FindingsChart.tsx
│   └── RecentScans.tsx
│
├── projects/
│   ├── ProjectCard.tsx
│   ├── ProjectTable.tsx
│   ├── ProjectUpload.tsx
│   └── ProjectOverview.tsx
│
├── findings/
│   ├── FindingsTable.tsx
│   ├── SeverityBadge.tsx
│   ├── FindingFilters.tsx
│   └── FindingDetail.tsx
│
├── scans/
│   ├── ScanProgress.tsx
│   └── ScanHistory.tsx
│
└── ui/
    ├── Button.tsx
    ├── Card.tsx
    ├── Modal.tsx
    ├── Badge.tsx
    └── EmptyState.tsx

# ARGUS — FRONTEND IMPLEMENTATION & DEPENDENCY INTEGRATION GUIDE

## 1. Tujuan Implementasi

Terapkan desain ARGUS menggunakan konsep Dark Intelligence Interface ke seluruh frontend aplikasi.

Implementasi harus mencakup:

- Design System.
- Global Styling.
- Typography.
- Color Tokens.
- Layout Architecture.
- Sidebar Navigation.
- Reusable UI Components.
- Dashboard.
- Project Management.
- Scan Interface.
- Findings Explorer.
- Finding Detail.
- Reports.
- Settings.
- Responsive Design.
- Animation System.

Tujuannya adalah membuat seluruh halaman memiliki identitas visual yang konsisten, bukan mempercantik satu halaman saja.

## 2. Aturan Sebelum Implementasi

Sebelum mengubah kode:

1. Periksa seluruh struktur frontend yang sudah ada.
2. Periksa `package.json`.
3. Identifikasi dependency yang sudah terpasang.
4. Periksa komponen UI yang sudah tersedia.
5. Periksa global stylesheet dan konfigurasi Tailwind.
6. Periksa seluruh halaman dan routing.
7. Identifikasi komponen yang dapat digunakan kembali.
8. Identifikasi komponen yang perlu diperbaiki atau dibuat baru.

Jangan langsung menghapus atau mengganti implementasi yang sudah ada.

Jangan membuat ulang komponen jika komponen lama masih dapat dikembangkan.

Pertahankan fungsi, API integration, autentikasi, routing, dan business logic yang sudah berjalan.

Perubahan desain tidak boleh merusak fitur aplikasi.

## 3. Dependency yang Direkomendasikan

Gunakan dependency tambahan secara selektif.

### A. Animation

Dependency:

`motion`

Instalasi:

```bash
npm install motion
```

Gunakan package `motion` dengan import dari:

```typescript
import { motion, AnimatePresence } from "motion/react";
```

Penggunaan:

- Page transitions.
- Sidebar active indicator.
- Modal transitions.
- Dropdown animations.
- Dashboard card entrance.
- Scan progress animations.
- Chart reveal.
- Interactive hover effects.

Gunakan animasi yang halus dan ringan.

Jangan menganimasikan seluruh elemen secara bersamaan.

### B. Icon System

Dependency:

`lucide-react`

Instalasi:

```bash
npm install lucide-react
```

Gunakan Lucide sebagai sistem ikon utama.

Contoh:

```tsx
import {
  LayoutDashboard,
  FolderKanban,
  ScanSearch,
  ShieldAlert,
  FileChartLine,
  Settings
} from "lucide-react";
```

Aturan:

- Gunakan ikon dengan ukuran konsisten.
- Gunakan stroke width yang seragam.
- Hindari mencampur banyak icon library.
- Jangan menggunakan emoji sebagai ikon utama aplikasi.

### C. Charts

Dependency:

`recharts`

Instalasi:

```bash
npm install recharts
```

Gunakan untuk:

- Findings Distribution.
- Severity Breakdown.
- Project Health Overview.
- Scan History Trends.
- Code Quality Overview.

Charts harus responsif dan menggunakan data aktual dari backend.

Jangan membuat grafik dekoratif yang tidak memiliki informasi berguna.

### D. Data Table

Dependency:

`@tanstack/react-table`

Instalasi:

```bash
npm install @tanstack/react-table
```

Gunakan untuk:

- Findings Explorer.
- Project List.
- Scan History.
- Reports List.

Fitur:

- Sorting.
- Filtering.
- Pagination.
- Column visibility.
- Search.
- Row selection jika dibutuhkan.

TanStack Table merupakan headless library, sehingga seluruh visualisasi tabel tetap menggunakan komponen desain ARGUS.

### E. Form Validation

Dependency:

`zod`

Instalasi:

```bash
npm install zod
```

Gunakan untuk validasi input frontend dan validasi struktur data API.

Jika form sudah menggunakan React Hook Form, integrasikan dengan `@hookform/resolvers`.

Jangan membuat validasi frontend sebagai pengganti validasi backend.

### F. Toast Notification

Dependency:

`sonner`

Instalasi:

```bash
npm install sonner
```

Gunakan untuk:

- Project created.
- Upload completed.
- Scan started.
- Scan completed.
- Scan failed.
- Finding status updated.
- Report exported.

Notifikasi harus informatif dan tidak mengganggu pengguna.

### G. Component Primitives

Pertimbangkan menggunakan:

- Radix UI untuk accessible component primitives.
- shadcn/ui sebagai pendekatan komponen yang dapat dimiliki dan dikustomisasi dalam repository.

Jangan memasang seluruh komponen shadcn/ui sekaligus.

Pilih hanya komponen yang dibutuhkan:

- Dialog.
- Dropdown Menu.
- Tooltip.
- Select.
- Tabs.
- Popover.
- Alert Dialog.
- Checkbox.

Sesuaikan tampilannya dengan Design System ARGUS.

Periksa dependency yang sudah tersedia sebelum instalasi untuk menghindari duplikasi.

## 4. Implementasi Design Tokens

Buat sistem token desain terpusat.

Gunakan CSS variables agar warna, radius, dan elemen desain dapat dikelola dari satu tempat.

Contoh implementasi pada global stylesheet:

```css
:root {
  --argus-background: #0B0E13;
  --argus-surface: #141923;
  --argus-elevated: #1B2230;
  --argus-border: #293241;

  --argus-text: #E8EDF5;
  --argus-muted: #8B96A8;

  --argus-accent: #56B9E9;
  --argus-secondary: #8B7CF6;

  --argus-success: #38C995;
  --argus-warning: #F0B45B;
  --argus-danger: #F16D78;
  --argus-info: #68A8F5;

  --argus-radius-sm: 6px;
  --argus-radius-md: 10px;
  --argus-radius-lg: 12px;
}
```

Gunakan token tersebut pada komponen.

Jangan menulis warna HEX secara berulang pada setiap halaman.

Jika mendukung Light Mode, buat token alternatif melalui selector theme yang konsisten.

## 5. Implementasi Typography

Gunakan Inter untuk antarmuka dan Geist Mono untuk informasi teknis.

Gunakan mekanisme font loading yang sesuai dengan versi Next.js yang terpasang.

Jika menggunakan `next/font/google`, periksa apakah environment deployment memiliki akses build yang diperlukan.

Jangan mengimpor font dari banyak sumber berbeda.

Tetapkan hierarki typography terpusat:

- Display.
- Page Heading.
- Section Heading.
- Card Heading.
- Body.
- Caption.
- Label.
- Code.

## 6. Struktur Komponen Frontend

Susun komponen agar reusable dan mudah dirawat.

Contoh struktur yang direkomendasikan:

```text
apps/web/src/
├── app/
│   ├── dashboard/
│   ├── projects/
│   ├── scans/
│   ├── findings/
│   ├── reports/
│   └── settings/
│
├── components/
│   ├── layout/
│   │   ├── AppSidebar.tsx
│   │   ├── AppHeader.tsx
│   │   ├── AppShell.tsx
│   │   └── MobileNavigation.tsx
│   │
│   ├── dashboard/
│   │   ├── MetricCard.tsx
│   │   ├── ProjectHealth.tsx
│   │   ├── FindingsChart.tsx
│   │   ├── RecentScans.tsx
│   │   └── RecentActivity.tsx
│   │
│   ├── projects/
│   │   ├── ProjectCard.tsx
│   │   ├── ProjectTable.tsx
│   │   ├── ProjectOverview.tsx
│   │   └── ProjectStructure.tsx
│   │
│   ├── scans/
│   │   ├── ScanPipeline.tsx
│   │   ├── ScanProgress.tsx
│   │   └── ScanStatus.tsx
│   │
│   ├── findings/
│   │   ├── FindingsTable.tsx
│   │   ├── SeverityBadge.tsx
│   │   ├── FindingDetail.tsx
│   │   └── CodeEvidence.tsx
│   │
│   ├── reports/
│   └── ui/
│
├── hooks/
├── lib/
├── types/
└── styles/
```

Struktur ini merupakan target organisasi, bukan perintah untuk memindahkan semua file secara membabi buta.

Sesuaikan dengan struktur aktual repository dan konvensi routing yang sudah digunakan.

## 7. Implementasi Layout

Buat `AppShell` sebagai layout utama untuk halaman aplikasi yang membutuhkan autentikasi.

AppShell terdiri dari:

- Sidebar.
- Header.
- Main Content.
- Responsive Navigation.

Seluruh halaman internal harus menggunakan layout yang sama.

Jangan memasukkan landing page ke dalam dashboard layout.

Landing page memiliki layout publik tersendiri.

## 8. Implementasi Setiap Halaman

### Dashboard

Implementasikan:

- Metric Cards.
- Project Health.
- Findings Distribution.
- Recent Scans.
- Recent Activities.

Gunakan skeleton loading, empty state, dan error state.

### Projects

Implementasikan:

- Project List.
- New Project.
- ZIP Upload.
- Project Details.
- Project Structure.
- Project Scan History.

### Scans

Implementasikan:

- Scan List.
- Scan Detail.
- Scan Pipeline.
- Progress Indicator.
- Scanner Status.
- Scan Error State.

Progres harus berdasarkan status pekerjaan sebenarnya.

### Findings

Implementasikan:

- Findings Table.
- Search.
- Filter.
- Sorting.
- Severity Badge.
- Finding Detail.
- Finding Status Management.

### Reports

Implementasikan:

- Report List.
- Scan Summary.
- Findings Summary.
- Severity Distribution.
- JSON Export.
- PDF Export.

### Settings

Implementasikan:

- Profile.
- Account.
- Security.
- Appearance.
- Notification Preferences.

## 9. Animation Implementation

Gunakan Motion for React.

Contoh sederhana:

```tsx
import { motion } from "motion/react";

export function DashboardCard() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
    >
      {/* Card content */}
    </motion.div>
  );
}
```

Buat animation variants yang reusable.

Jangan membuat konfigurasi animasi berbeda untuk setiap card jika efeknya sama.

Gunakan `prefers-reduced-motion` untuk mengurangi gerakan bagi pengguna yang membutuhkannya.

Hindari animasi berat pada tabel besar dan daftar panjang.

## 10. Data Integration

Seluruh komponen harus menggunakan data yang berasal dari backend Laravel Rust.

Jangan membuat business logic di komponen UI.

Pisahkan:

- UI Components.
- API Client.
- Data Fetching.
- State Management.
- Type Definitions.
- Validation.

Gunakan TypeScript types yang sesuai dengan kontrak API.

Jangan menganggap data dari frontend dapat dipercaya.

Backend tetap bertanggung jawab terhadap autentikasi, otorisasi, validasi, dan integritas data.

Jika suatu endpoint belum tersedia:

1. Buat UI yang sesuai.
2. Gunakan empty state atau status belum tersedia.
3. Tandai integrasi yang masih menunggu backend.
4. Jangan menyimulasikan hasil scan sebagai hasil sungguhan.

## 11. Performance Optimization

Perhatikan:

- Dynamic import untuk komponen berat.
- Lazy loading untuk visualisasi yang tidak langsung terlihat.
- Hindari re-render berlebihan.
- Hindari dependency yang tidak diperlukan.
- Gunakan pagination atau virtualized rendering jika tabel sangat besar.
- Optimalkan ukuran bundle.
- Gunakan responsive images.
- Hindari animasi yang menyebabkan layout shift.

Jangan mengoptimalkan secara berlebihan sebelum mengetahui bottleneck aktual.

## 12. Accessibility

Pastikan:

- Kontras warna memadai.
- Semua tombol memiliki label yang jelas.
- Navigasi dapat digunakan dengan keyboard.
- Modal memiliki fokus yang benar.
- Form memiliki label.
- Status tidak hanya dibedakan dengan warna.
- Animasi menghormati reduced-motion.
- Komponen interaktif menggunakan semantic HTML.

## 13. Testing & Verification

Setelah implementasi:

1. Jalankan TypeScript type checking.
2. Jalankan ESLint.
3. Jalankan build production.
4. Periksa seluruh routing.
5. Uji responsive layout.
6. Uji dark dan light mode.
7. Uji seluruh interaksi komponen.
8. Uji loading, empty, dan error states.
9. Pastikan API integration tetap berfungsi.
10. Periksa browser console dan network errors.

Jangan menyatakan implementasi selesai jika build atau integrasi mengalami error.

## 14. Batasan Implementasi

- Jangan mengganti stack utama ARGUS.
- Jangan menambahkan bahasa pemrograman baru.
- Jangan mengganti backend Laravel Rust dengan backend lain.
- Jangan membuat autentikasi kedua.
- Jangan mengubah database schema tanpa kebutuhan dan persetujuan.
- Jangan menghapus komponen lama sebelum memastikan tidak digunakan.
- Jangan mengubah endpoint API tanpa memeriksa dampaknya.
- Jangan menggunakan mock data sebagai hasil analisis sungguhan.
- Jangan menambahkan dependency hanya untuk dekorasi.
- Jangan mengorbankan performa demi animasi.

## 15. Tahapan Pengerjaan

Kerjakan secara bertahap:

### Phase 1 — Audit & Foundation
- Audit frontend.
- Audit dependency.
- Siapkan design tokens.
- Siapkan typography.
- Siapkan global styling.

### Phase 2 — Layout System
- AppShell.
- Sidebar.
- Header.
- Responsive navigation.

### Phase 3 — Core UI Components
- Buttons.
- Cards.
- Badges.
- Tables.
- Dialogs.
- Dropdowns.
- Tooltips.
- Toasts.
- Skeletons.

### Phase 4 — Application Pages
- Dashboard.
- Projects.
- Scans.
- Findings.
- Reports.
- Settings.

### Phase 5 — Motion & Interaction
- Page transitions.
- Loading animations.
- Hover states.
- Interactive components.

### Phase 6 — Testing & Stabilization
- Build verification.
- Responsive testing.
- Accessibility.
- API integration.
- Performance.

## 16. Final Objective

Hasil akhir harus menjadi frontend ARGUS yang:

- Memiliki identitas visual konsisten.
- Profesional dan modern.
- Mudah digunakan developer.
- Responsif.
- Memiliki animasi yang halus.
- Memiliki komponen reusable.
- Terintegrasi dengan backend Laravel Rust.
- Tidak merusak fitur yang sudah ada.
- Mudah dikembangkan pada tahap berikutnya.

**Prinsip utama implementasi:**

Build upon the existing architecture. Improve the experience without breaking the system.

ARGUS — Understand. Analyze. Improve. Protect.

# ARGUS — UI/UX DESIGN SYSTEM & INTERFACE GUIDELINES

## 1. Identitas Desain

ARGUS harus memiliki identitas visual sebagai **Professional Software Intelligence & Security Platform**.

Tampilan ARGUS tidak boleh terlihat seperti dashboard admin biasa, template SaaS generik, atau aplikasi cybersecurity yang terlalu banyak menggunakan elemen neon dan dekorasi futuristik.

ARGUS harus memberikan kesan:
- Professional
- Intelligent
- Minimalist
- Technical
- Secure
- Modern
- Trustworthy

Konsep visual utama adalah **Dark Intelligence Interface**.

Desain harus mengutamakan keterbacaan informasi, efisiensi penggunaan, konsistensi komponen, dan pengalaman developer.

## 2. Color System

Gunakan dark mode sebagai tampilan utama ARGUS.

### Primary Colors

- Background: `#0B0E13`
- Surface: `#141923`
- Elevated Surface: `#1B2230`
- Border: `#293241`
- Primary Text: `#E8EDF5`
- Secondary Text: `#8B96A8`

### Accent Colors

- Primary Accent: `#56B9E9`
- Secondary Accent: `#8B7CF6`
- Success: `#38C995`
- Warning: `#F0B45B`
- Danger: `#F16D78`
- Information: `#68A8F5`

### Color Usage

- Background digunakan sebagai dasar seluruh halaman.
- Surface digunakan untuk panel, card, dan sidebar.
- Elevated Surface digunakan untuk elemen yang membutuhkan pemisahan visual.
- Border digunakan secara halus untuk membedakan komponen.
- Primary Accent digunakan untuk tombol utama, link aktif, dan indikator interaksi.
- Success, Warning, dan Danger digunakan untuk status analisis dan tingkat severity.

Jangan menggunakan semua warna secara berlebihan. Pertahankan dominasi warna netral.

## 3. Typography

Gunakan:

- Inter sebagai font utama antarmuka.
- Geist Mono sebagai font untuk kode, log, identifier, dan informasi teknis.

Typography harus memiliki hierarki yang jelas.

- Heading menggunakan weight medium hingga bold.
- Body text menggunakan ukuran yang nyaman dibaca.
- Label menggunakan ukuran kecil tetapi tetap jelas.
- Informasi teknis menggunakan monospace.
- Hindari terlalu banyak variasi ukuran font.

## 4. Layout Architecture

Gunakan layout dashboard dengan sidebar permanen pada desktop.

### Sidebar Navigation

Sidebar berisi:

1. Dashboard
2. Projects
3. Scans
4. Findings
5. Reports
6. Settings

Sidebar harus:
- Minimalis.
- Memiliki ikon dan label.
- Memiliki active state yang jelas.
- Mendukung collapse jika diperlukan.
- Menggunakan animasi transisi sederhana.

Pada layar kecil, sidebar berubah menjadi navigasi yang sesuai untuk perangkat mobile.

### Main Content

Area utama harus memiliki:
- Page title.
- Breadcrumb jika diperlukan.
- Informasi kontekstual.
- Action buttons.
- Konten utama.

Gunakan spacing konsisten dengan skala dasar 4px.

Hindari layout yang terlalu padat.

## 5. Dashboard

Dashboard merupakan halaman overview kondisi proyek pengguna.

### Dashboard Components

Tampilkan:

- Total Projects.
- Total Scans.
- Total Findings.
- Critical Findings.
- High Findings.
- Project Health Overview.
- Findings Distribution.
- Recent Scans.
- Recent Activities.

### Design Direction

Gunakan kombinasi:
- Metric cards.
- Charts.
- Activity list.
- Recent scan table.
- Project overview.

Informasi paling penting harus mudah ditemukan.

Jangan memenuhi dashboard dengan terlalu banyak kartu statistik yang tidak memiliki kegunaan.

Semua statistik harus berasal dari data aktual. Jika menggunakan data demonstrasi, tandai sebagai data demo.

## 6. Project Management

Halaman Projects digunakan untuk mengelola proyek yang dianalisis oleh ARGUS.

Tampilkan:
- Project name.
- Description.
- Programming languages.
- Frameworks.
- Last scan.
- Scan status.
- Findings summary.
- Project health.

Sediakan tombol New Project untuk membuat proyek dan mengunggah ZIP.

Gunakan tabel atau project cards yang sederhana dan mudah dipindai.

Setiap proyek memiliki halaman workspace tersendiri.

### Project Workspace

Tab yang tersedia:

- Overview
- Structure
- Findings
- Scan History
- Settings

Project Structure menampilkan hierarki folder dan file proyek.

Informasi bahasa pemrograman dan framework harus berasal dari hasil deteksi aktual.

## 7. Scan Interface

Scan Interface merupakan salah satu bagian penting dari identitas ARGUS.

Tampilkan proses analisis dalam bentuk pipeline:

1. Upload Project
2. Extract Archive
3. Detect Languages
4. Analyze Project Structure
5. Code Quality Analysis
6. Security Analysis
7. Dependency Analysis
8. Generate Report

Setiap tahap harus memiliki status:

- Pending
- Running
- Completed
- Failed

Gunakan progress indicator dan animasi yang halus.

Jangan menampilkan persentase progres palsu. Status dan progres harus mencerminkan pekerjaan aktual dari backend dan worker.

Sediakan informasi:
- Scan ID.
- Project Name.
- Scan Started.
- Scan Duration.
- Scanner Information.
- Scan Status.

## 8. Findings Explorer

Findings Explorer digunakan untuk menjelajahi seluruh hasil analisis.

Gunakan tabel sebagai tampilan utama.

Kolom tabel:

- Severity.
- Finding Title.
- Category.
- File.
- Line.
- Status.

Sediakan fitur:

- Search.
- Filtering.
- Sorting.
- Severity Filter.
- Category Filter.
- File Filter.
- Status Filter.

### Severity Classification

- Critical
- High
- Medium
- Low
- Informational

Gunakan warna severity secara konsisten.

Status finding:

- Open
- Resolved
- Ignored

## 9. Finding Detail

Ketika pengguna membuka suatu finding, tampilkan halaman atau detail panel yang berisi:

1. Finding Title.
2. Severity.
3. Rule ID.
4. Category.
5. Description.
6. File Location.
7. Line Number.
8. Code Evidence.
9. Why It Matters.
10. Recommendation.
11. Detection Source.
12. Finding Status.

Gunakan syntax highlighting untuk potongan kode.

Informasi sensitif harus disamarkan.

Jangan mengklaim sebuah kerentanan sebagai confirmed vulnerability apabila hasil scanner hanya menunjukkan indikasi atau pola yang berpotensi berbahaya.

## 10. Reports & Scan History

Halaman Reports digunakan untuk menampilkan ringkasan hasil analisis.

Tampilkan:
- Project information.
- Scan summary.
- Severity distribution.
- Findings summary.
- Security analysis.
- Code quality summary.
- Dependency analysis.
- Recommendations.

Sediakan ekspor:

- JSON.
- PDF.

Scan History menampilkan daftar pemindaian sebelumnya, status, tanggal, durasi, dan ringkasan hasil.

Jika mendukung perbandingan antar-scan, tampilkan perubahan jumlah temuan secara jelas.

## 11. Settings

Halaman Settings digunakan untuk mengelola preferensi akun dan aplikasi.

Bagian yang disediakan:

- Account Settings.
- Profile.
- Appearance.
- Security.
- Notification Preferences.

Sediakan Light Mode sebagai alternatif, tetapi Dark Mode tetap menjadi tampilan utama.

## 12. Component Design

Seluruh komponen harus menggunakan design system yang konsisten.

### Buttons

- Primary Button.
- Secondary Button.
- Outline Button.
- Ghost Button.
- Danger Button.

### Cards

- Metric Card.
- Project Card.
- Scan Card.
- Finding Card.
- Activity Card.

### Tables

Gunakan tabel yang bersih, mudah dibaca, mendukung sorting dan filtering, serta memiliki empty state yang informatif.

### Badges

Gunakan badge untuk:
- Severity.
- Scan Status.
- Finding Status.
- Project Status.

### Other Components

- Modal.
- Dropdown.
- Tooltip.
- Tabs.
- Search Input.
- Filter Popover.
- Pagination.
- Toast Notification.
- Loading Skeleton.
- Empty State.
- Confirmation Dialog.

Hindari membuat terlalu banyak variasi komponen dengan fungsi yang sama.

## 13. Animation & Motion Design

Gunakan Motion for React sebagai library animasi utama.

Animasi yang diperbolehkan:

- Page Transition: Fade dan subtle slide.
- Sidebar: Smooth active indicator.
- Dashboard Cards: Staggered entrance.
- Scan Progress: Animated progress.
- Charts: Progressive reveal.
- Modal: Smooth fade dan scale.
- Buttons: Subtle hover feedback.
- Finding Detail: Smooth panel transition.

Animasi harus mendukung pengalaman pengguna, bukan sekadar dekorasi.

Hindari:
- Animasi berlebihan.
- Parallax yang tidak diperlukan.
- Efek neon yang terus berkedip.
- Gerakan yang mengganggu pembacaan.
- Animasi berat yang memperlambat aplikasi.

Dukung `prefers-reduced-motion`.

## 14. Responsive Design

ARGUS harus mendukung:

- Desktop.
- Laptop.
- Tablet.
- Mobile.

Prioritaskan pengalaman desktop karena ARGUS merupakan developer-oriented platform.

Namun, seluruh halaman tetap harus dapat digunakan pada layar kecil.

Tabel harus memiliki strategi responsive yang tepat, misalnya horizontal scrolling atau perubahan menjadi layout ringkas.

## 15. Visual Guidelines

Gunakan aturan berikut:

- Minimalis tetapi kaya informasi.
- Dark mode sebagai identitas utama.
- Border tipis dan halus.
- Radius komponen sekitar 8–12px.
- Shadow digunakan secara minimal.
- Hindari glassmorphism berlebihan.
- Hindari gradient berlebihan.
- Hindari dekorasi yang tidak memiliki fungsi.
- Gunakan whitespace secara konsisten.
- Jaga konsistensi ikon.
- Utamakan keterbacaan kode dan informasi teknis.

ARGUS harus terlihat seperti alat investigasi software profesional, bukan dashboard admin generik.

## 16. Technical Design Requirements

Implementasi UI harus mengikuti stack ARGUS:

- Next.js sebagai frontend framework.
- TypeScript untuk seluruh implementasi frontend.
- Tailwind CSS untuk styling.
- Motion for React untuk animasi.
- Komponen UI yang reusable.
- API integration melalui backend Laravel Rust.
- Data dashboard harus berasal dari API aktual.

Jangan membuat sistem autentikasi kedua di frontend.

Jangan menyimpan data sensitif atau secret backend di browser.

Jangan menggunakan mock data sebagai pengganti integrasi backend tanpa memberikan penanda yang jelas.

Pertahankan struktur komponen yang sudah ada jika implementasinya masih sesuai.

Jangan mengganti library atau dependency yang sudah digunakan tanpa memeriksa kebutuhan dan kompatibilitasnya terlebih dahulu.

## 17. Final Design Objective

Tujuan akhir desain ARGUS adalah menghasilkan platform yang memiliki tiga karakter utama:

**Professional**

Tampilan serius, bersih, dan dapat dipercaya.

**Intelligent**

Informasi teknis tersusun jelas dan mudah dianalisis.

**Distinctive**

Memiliki identitas visual sendiri yang tidak terlihat seperti template dashboard SaaS generik.

ARGUS harus terasa seperti alat yang digunakan developer untuk memahami, menganalisis, meningkatkan, dan melindungi proyek software mereka.

Prinsip utama:

**Understand. Analyze. Improve. Protect.**


peta direktori saat ini:

apps
apps/api
apps/api/database
apps/api/database/migrations
apps/api/database/migrations/0001_initial_schema.sql
apps/api/database/seeders
apps/api/src
apps/api/src/config
apps/api/src/config/cors.rs
apps/api/src/config/database.rs
apps/api/src/config/mod.rs
apps/api/src/console
apps/api/src/events
apps/api/src/http
apps/api/src/http/handlers
apps/api/src/http/handlers/auth
apps/api/src/http/handlers/auth/mod.rs
apps/api/src/http/handlers/findings
apps/api/src/http/handlers/findings/mod.rs
apps/api/src/http/handlers/internal_worker
apps/api/src/http/handlers/internal_worker/mod.rs
apps/api/src/http/handlers/projects
apps/api/src/http/handlers/projects/mod.rs
apps/api/src/http/handlers/reports
apps/api/src/http/handlers/reports/mod.rs
apps/api/src/http/handlers/scans
apps/api/src/http/handlers/scans/mod.rs
apps/api/src/http/handlers/mod.rs
apps/api/src/http/middleware
apps/api/src/http/middleware/auth.rs
apps/api/src/http/middleware/mod.rs
apps/api/src/http/mod.rs
apps/api/src/jobs
apps/api/src/listeners
apps/api/src/models
apps/api/src/policies
apps/api/src/routes
apps/api/src/services
apps/api/src/app.rs
apps/api/src/lib.rs
apps/api/src/main.rs
apps/api/src/testing.rs
apps/api/storage/app/private/uploads
apps/api/storage/app/private/uploads/.gitkeep
apps/api/target
apps/api/tests
apps/api/.env
apps/api/.env.example
apps/api/build.rs
apps/api/Cargo.lock
apps/api/Cargo.toml
apps/api/Dockerfile
apps/web
apps/web/.next
apps/web/node_modules
apps/web/public
apps/web/public/favicon.svg
apps/web/public/logo.svg
apps/web/public/sharedlink.png
apps/web/src
apps/web/src/components
apps/web/src/components/layout
apps/web/src/components/layout/AppShell.tsx
apps/web/src/components/ui
apps/web/src/components/ui/AnimatedContent.tsx
apps/web/src/components/ui/Dither.tsx
apps/web/src/components/ui/LogoLoop.tsx
apps/web/src/components/ui/MagicBento.tsx
apps/web/src/components/ui/PixelCard.tsx
apps/web/src/components/ui/ShinyText.tsx
apps/web/src/components/ui/SpecularButton.tsx
apps/web/src/components/ui/SpotlightCard.tsx
apps/web/src/hooks
apps/web/src/lib
apps/web/src/lib/api.ts
apps/web/src/lib/auth.ts
apps/web/src/pages
apps/web/src/pages/findings
apps/web/src/pages/findings/[id].tsx
apps/web/src/pages/findings/index.tsx
apps/web/src/pages/projects
apps/web/src/pages/projects/[id].tsx
apps/web/src/pages/projects/index.tsx
apps/web/src/pages/reports
apps/web/src/pages/reports/index.tsx
apps/web/src/pages/scans
apps/web/src/pages/scans/index.tsx
apps/web/src/pages/_app.tsx
apps/web/src/pages/dashboard.tsx
apps/web/src/pages/index.tsx
apps/web/src/pages/login.tsx
apps/web/src/pages/register.tsx
apps/web/src/pages/settings.tsx
apps/web/src/styles
apps/web/src/styles/globals.css
apps/web/src/types
apps/web/src/types/finding.ts
apps/web/src/types/project.ts
apps/web/.env
apps/web/.env.example
apps/web/Dockerfile
apps/web/next-env.d.ts
apps/web/next.config.ts
apps/web/package-lock.json
apps/web/package.json
apps/web/postcss.config.js
apps/web/tailwind.config.ts
apps/web/tsconfig.json
apps/web/tsconfig.tsbuildinfo
apps/worker
apps/worker/.pytest_cache
apps/worker/.pytest_cache/v/cache
apps/worker/.pytest_cache/v/cache/lastfailed
apps/worker/.pytest_cache/v/cache/nodeids
apps/worker/.pytest_cache/.gitignore
apps/worker/.pytest_cache/CACHEDIR.TAG
apps/worker/.pytest_cache/README.md
apps/worker/.venv
apps/worker/app
apps/worker/app/__pycache__
apps/worker/app/__pycache__/config.cpython-315.pyc
apps/worker/app/__pycache__/main.cpython-315.pyc
apps/worker/app/__pycache__/normalizer.cpython-315.pyc
apps/worker/app/detectors
apps/worker/app/detectors/__pycache__
apps/worker/app/detectors/__pycache__/__init__.cpython-315.pyc
apps/worker/app/detectors/__pycache__/framework.cpython-315.pyc
apps/worker/app/detectors/__pycache__/language.cpython-315.pyc
apps/worker/app/detectors/__pycache__/structure.cpython-315.pyc
apps/worker/app/detectors/__init__.py
apps/worker/app/detectors/framework.py
apps/worker/app/detectors/language.py
apps/worker/app/detectors/structure.py
apps/worker/app/orchestrator
apps/worker/app/orchestrator/__pycache__
apps/worker/app/orchestrator/__pycache__/__init__.cpython-315.pyc
apps/worker/app/orchestrator/__pycache__/runner.cpython-315.pyc
apps/worker/app/orchestrator/__init__.py
apps/worker/app/orchestrator/runner.py
apps/worker/app/scanners
apps/worker/app/scanners/__pycache__
apps/worker/app/scanners/__pycache__/__init__.cpython-315.pyc
apps/worker/app/scanners/__pycache__/gitleaks.cpython-315.pyc
apps/worker/app/scanners/__pycache__/osv.cpython-315.pyc
apps/worker/app/scanners/__pycache__/semgrep.cpython-315.pyc
apps/worker/app/scanners/__init__.py
apps/worker/app/scanners/gitleaks.py
apps/worker/app/scanners/osv.py
apps/worker/app/scanners/semgrep.py
apps/worker/app/security
apps/worker/app/config.py
apps/worker/app/main.py
apps/worker/app/normalizer.py
apps/worker/app/sandbox.py
apps/worker/argus_worker.egg-info
apps/worker/argus_worker.egg-info/dependency_links.txt
apps/worker/argus_worker.egg-info/PKG-INFO
apps/worker/argus_worker.egg-info/requires.txt
apps/worker/argus_worker.egg-info/SOURCES.txt
apps/worker/argus_worker.egg-info/top_level.txt
apps/worker/tests
apps/worker/tests/__pycache__
apps/worker/tests/__pycache__/test_detectors.cpython-315-pytest-9.1.1.pyc
apps/worker/tests/__pycache__/test_detectors.cpython-315-pytest-9.2.0.pyc
apps/worker/tests/test_detectors.py
apps/worker/.env
apps/worker/.env.example
apps/worker/Dockerfile
apps/worker/pyproject.toml
docs
docs/api
docs/api/api-contract.md
docs/architecture
docs/development
docs/security
infrastructure
infrastructure/docker
infrastructure/monitoring
infrastructure/sandbox
infrastructure/scripts
infrastructure/scripts/setup.sh
scanners
scanners/gitleaks
scanners/gitleaks/gitleaks.toml
scanners/osv
scanners/osv/config.yml
scanners/semgrep
scanners/semgrep/default.yml
scripts
.env.example
.gitignore
docker-compose.yml
perbaikan.md
README.md