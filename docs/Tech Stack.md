# Tech Stack — LKS Santri Karya

## 1. Keputusan utama

Riwayat checklist harian menggunakan endpoint Laravel baca-saja terautentikasi dan pemilih tanggal JavaScript; tidak menambah tabel atau mengubah rumus nilai.

Migrasi PostgreSQL forward-only mengizinkan pencatat checklist dan dispensasi bernilai null untuk mempertahankan catatan peserta lain saat akun pencatat dihapus.

Pengecualian peserta tersimpan pada snapshot periode melalui migration forward-only; tidak menghapus akun atau checklist.

Pembatalan pengecualian menggunakan transaksi dan audit pada periode aktif; daftar peserta memuat audit secara berkelompok untuk halaman peserta aktif dan tertutup.

LKS Santri Karya dibangun sebagai aplikasi web **Laravel modular monolith**. Backend dan antarmuka berada dalam satu repositori serta satu deployment. Pendekatan ini sengaja dipilih untuk MVP internal: alur bisnis dan kontrol akses berada di satu tempat, deployment sederhana, dan tidak ada biaya koordinasi API/SPA terpisah.

| Lapisan | Pilihan | Peran |
|---|---|---|
| Bahasa backend | PHP 8.4.1+ | Versi minimum aktual dari dependensi Laravel yang terkunci. |
| Framework | Laravel 13 | Routing, autentikasi, ORM, validasi, Policy, migrasi, scheduler, dan testing. |
| Interaktivitas UI | JavaScript vanilla | Checklist, filter, modal administrasi, dan pemuatan data parsial melalui endpoint internal. |
| Rendering | Blade + prototype statis | Blade melayani shell terautentikasi; `frontend/app.js` dan CSS mengisi antarmuka operasi. |
| Styling | CSS kustom | Token visual dan breakpoint berada pada `frontend/styles.css` serta `frontend/overrides.css`. |
| JavaScript bundler | Tidak digunakan saat ini | Aset prototype disajikan oleh `PrototypeDashboardController`; Vite belum menjadi bagian runtime. |
| Database | PostgreSQL 18 | Data relasional, constraint, agregasi, dan JSONB audit. |
| Grafik | CSS/HTML | Grafik batang dan perbandingan periode dirender langsung dari data endpoint; Chart.js belum digunakan. |
| Test | Pest | Feature test, policy test, dan unit test perhitungan. |
| Lingkungan dev | Docker Compose | Menyamakan PHP, PostgreSQL, dan Node antar mesin. |
| Web server produksi | Nginx + PHP-FPM | Menjalankan aplikasi Laravel. |

Laravel menyediakan starter kit resmi untuk autentikasi. Aplikasi ini memakai UI JavaScript kustom di atas Blade, bukan Livewire. [Laravel Starter Kits](https://laravel.com/framework/docs/starter-kits).

## 2. Mengapa stack ini

### Laravel + JavaScript vanilla, bukan SPA terpisah

- LKS didominasi form, tabel, filter, dan perhitungan; kebutuhan ini cocok untuk shell Blade dengan interaksi parsial JavaScript.
- Satu model autentikasi dan otorisasi mengurangi duplikasi API token, validasi, dan state frontend.
- Developer dapat menulis aturan bisnis PHP sekali dan mengujinya langsung.
- Aplikasi tetap dapat menambahkan API terautentikasi jika aplikasi mobile benar-benar menjadi scope berikutnya.

### PostgreSQL, bukan spreadsheet atau database dokumen

- Struktur LKS memiliki relasi jelas: pengguna, struktur organisasi, periode, aktivitas, dan checklist.
- Constraint unik mencegah checklist ganda dan peserta ganda dalam satu periode.
- Agregasi rekap serta indeks komposit sesuai untuk laporan yang sering difilter.
- PostgreSQL adalah database relasional modern dengan dokumentasi resmi untuk fitur SQL dan administrasi. [Dokumentasi PostgreSQL](https://www.postgresql.org/docs/current/preface.html).

### CSS kustom + grafik HTML

- CSS kustom mempertahankan sistem tinta/kertas yang dipakai oleh prototype, tanpa dependency runtime tambahan.
- Grafik batang dan perbandingan periode dirender dari endpoint rekap yang telah terotorisasi; library chart baru dipertimbangkan jika kebutuhan visual tidak lagi dapat dipenuhi elemen HTML yang ada.

## 3. Paket dan kemampuan platform

| Kebutuhan | Solusi | Catatan |
|---|---|---|
| Login dan reset kata sandi | Laravel official starter kit | Hanya admin yang membuat/menonaktifkan akun; pendaftaran publik dinonaktifkan. |
| Otorisasi | Laravel Policies dan middleware peran | Policy menentukan kepemilikan LKS dan cakupan leader. |
| Validasi form | Laravel Form Request + validasi browser | Validasi server-side adalah sumber kebenaran. |
| Perhitungan nilai | `LksScoreCalculator` | Service PHP murni yang mudah diuji; menerapkan prorata peserta, kategori snapshot Magang/Reguler, serta dispensasi menstruasi dari snapshot aktivitas. |
| Rekap Excel | `PeriodSpreadsheetController` dan `LksSpreadsheetWriter` | Baris preview dan workbook XLSX dibentuk dari snapshot dan skor yang sama; ZIP dibuat memakai ekstensi PHP yang sudah ada. |
| Tabel dan filter | JavaScript vanilla + pagination Laravel | Filter periode, gender, leader, dan departemen sesuai peran; rekap organisasi Admin memakai rentang tanggal akhir periode yang divalidasi server, pencarian lokal nama/departemen, dan matriks snapshot tahunan yang dapat digeser horizontal. |
| Grafik | CSS/HTML | Data grafik berasal dari endpoint/controller internal yang sudah terotorisasi. |
| Audit | Model `AuditLog` | Simpan event penting, bukan semua page view. |
| Date/time | Carbon + timezone aplikasi `Asia/Jakarta` | Tanggal checklist disimpan sebagai `date`; waktu audit dalam UTC. |
| Asset build | Tidak digunakan | Aset CSS/JS prototype disajikan langsung oleh controller aset. |

Tidak dipakai pada versi pertama: microservices, GraphQL, message broker, Redis wajib, event sourcing, aplikasi mobile native, Elasticsearch, atau workflow engine.

## 4. Standar engineering

### Backend

- PSR-12 dan Laravel Pint untuk format PHP.
- Eloquent untuk transaksi umum; query builder/SQL terukur hanya untuk agregasi rekap yang terbukti membutuhkan optimasi.
- Business rule berada di Service/Action dan Policy, bukan di Blade atau controller.
- Setiap perubahan schema menggunakan migration dan seeder minimal untuk role serta aktivitas awal.

### Frontend dan UX

- Blade sebagai shell default; JavaScript kustom pada `frontend/app.js` menangani interaksi yang membutuhkan data tanpa memuat ulang halaman.
- Semua halaman memenuhi mode **operate**: tugas utama terlihat jelas, status mudah dipindai, dan aksi berisiko meminta konfirmasi.
- Pengisian checklist dioptimalkan untuk layar 390 px dan desktop, dengan target sentuh memadai, indikator simpan, dan status berbasis teks, bukan warna saja.
- Seluruh pekerjaan UI mengikuti skill Impeccable dan aturan `AGENTS.md`.

### Testing

| Risiko | Jenis uji minimum |
|---|---|
| Rumus capaian/nilai/status | Pest unit test untuk target, bobot, pembatasan 100%, dan ambang 90%. |
| Akses data | Feature/Policy test untuk Santri, Leader, dan Admin. |
| Checklist | Feature test untuk periode aktif, tanggal di luar periode, aktivitas terlarang, dan constraint ganda. |
| Rekap | Feature test pada filter gender, leader, departemen, serta snapshot historis. |
| UI kritis | Browser/manual smoke test checklist di mobile dan desktop. |

Uji endpoint riwayat checklist pribadi, PDF, dan Excel rekap terpilih dari root repositori dengan `bash scripts/test-personal-history.sh`. Script memerlukan Docker serta image lokal `lks-santri-karya-app:latest` dan `postgres:18-alpine`. Database PostgreSQL dan storage uji bersifat sementara, source backend dipasang baca-saja, dan tidak menggunakan database Compose yang ada. Script menandai migrasi lama `2026_10_15_000002_remove_legacy_signature_uploads` sebagai dilewati pada database uji baru karena migrasi tersebut menghapus file; skema uji karena itu tidak memverifikasi migrasi tersebut. Test menggunakan transaksi dan tidak menjalankan reset database.

## 5. Lingkungan lokal

```text
Docker Compose
├── app       PHP-FPM + Laravel
├── nginx     Web server lokal
├── postgres  Database aplikasi
└── node      Build asset saat diperlukan
```

Konfigurasi sensitif berada pada `.env`, tidak dikomit. Contoh environment yang diperlukan: `APP_KEY`, `APP_ENV`, `APP_URL`, `DB_*`, `MAIL_*`, dan timezone aplikasi.

## 6. Deployment awal

```text
Internet
  → HTTPS / Nginx
  → PHP-FPM / Laravel application
  → PostgreSQL
```

Kebutuhan produksi minimum:

- HTTPS dan redirect HTTP ke HTTPS.
- Backup PostgreSQL harian serta uji pemulihan berkala.
- `php artisan migrate --force` pada pipeline deployment.
- Migration yang menyimpan aturan atau riwayat periode bersifat forward-only. Jangan memakai `migrate:rollback` sebagai strategi rollback produksi; pulihkan kode lalu gunakan migration korektif yang tidak menghapus data bila diperlukan.
- Jalankan migration forward-only sebelum kode aplikasi yang memakai kolom kebijakan baru. Sampai migration tersedia, aplikasi harus mempertahankan perilaku historis yang aman dan tidak menerapkan aturan baru secara diam-diam.
- Migration `2026_12_02_000002_add_weekly_target_capacity_to_lks_periods` menambahkan penanda aturan kapasitas mingguan; periode tertutup saat migrasi memakai aturan sebelumnya, sedangkan periode aktif dan periode baru memakai aturan baru. Jalankan migrasi sebelum kode baru dan cadangkan database sesuai prosedur deployment.
- Brevo SMTP untuk tautan reset password; konfigurasi dan verifikasinya ada pada [Panduan Brevo untuk Email Reset Password](Email Reset Password.md).
- Scheduler Laravel aktif untuk pekerjaan rutin masa depan; tidak diperlukan worker queue permanen sebelum ada job asynchronous yang disetujui.
- Log aplikasi terpusat atau setidaknya rotasi log server.

## 7. Batas evolusi

API mobile, ekspor berat, notifikasi, atau laporan yang membutuhkan waktu lama dapat ditambahkan kemudian melalui queue dan API Laravel. Keduanya tidak dibangun lebih awal karena belum termasuk acceptance criteria MVP.

QR rekap memakai BaconQrCode dan Dompdf yang sudah tersedia; penyimpanan verifikasi rekap memakai tabel PostgreSQL baru dengan migration forward-only.

Urutan penerbitan rekap menggunakan BIGSERIAL PostgreSQL; migrasi hanya menambah kolom dan indeks tanpa menghapus data.
