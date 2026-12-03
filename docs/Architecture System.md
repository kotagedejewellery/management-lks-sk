# Architecture System — LKS Santri Karya

## 1. Ringkasan arsitektur

Rekap Excel Admin memakai kalkulator dan snapshot periode yang sama dengan laporan; parameter cakupan memilih organisasi Staff, departemen snapshot, Leader, atau peringkat Staff tanpa mengubah data periode. Preview dan workbook dihasilkan dari baris yang sama; penyimpanan verifikasi PDF lama tetap tersedia untuk dokumen yang sudah diterbitkan.

Riwayat checklist pribadi memakai endpoint baca untuk periode tertutup yang memilih snapshot peserta berdasarkan akun terautentikasi; data aktivitas, jadwal, hari libur, dan dispensasi berasal dari snapshot periode dan hanya dikirim kepada pemiliknya.

Penghapusan akun Santri dilakukan secara transaksional setelah konfirmasi Admin; snapshot dan checklist milik akun dihapus, sedangkan catatan peserta lain dipertahankan dengan pencatat anonim bila diperlukan. Laporan dihitung kembali dari peserta yang tersisa.

Pengecualian peserta nonaktif ditetapkan pada snapshot periode aktif dan diterapkan oleh kalkulator laporan bersama; catatan dan audit tetap tersimpan setelah penutupan.

Admin dapat membatalkan pengecualian selama periode aktif dengan audit. Rekap pribadi memakai snapshot milik pengguna meskipun dikecualikan dari agregat; daftar peserta Admin menampilkan audit dan catatan untuk periode aktif maupun tertutup.

LKS Santri Karya memakai arsitektur **modular monolith**: satu aplikasi Laravel, satu database PostgreSQL, dan satu deployment. Batas modul dibuat jelas di dalam kode agar aturan LKS tetap terpisah dari antarmuka dan pelaporan, tanpa membuat microservice yang belum diperlukan.

```mermaid
flowchart LR
    U[Santri Karya / Leader / Admin] --> B[Browser Desktop atau Smartphone]
    B --> N[Nginx + HTTPS]
    N --> A[Laravel Application]
    A --> W[Blade + JavaScript UI]
    A --> I[Identity & Access]
    A --> O[Organization]
    A --> L[LKS Domain]
    A --> R[Reporting]
    I --> DB[(PostgreSQL)]
    O --> DB
    L --> DB
    R --> DB
    R --> C[Grafik CSS/HTML di Browser]
```

## 2. Prinsip arsitektur

1. **Checklist adalah sumber kebenaran.** Nilai, status, dan rekap selalu dapat dijelaskan dari checklist, target, bobot, serta ambang periode menurut level dan kategori LKS peserta. Dispensasi menstruasi hanya mengeluarkan hari layak pada aktivitas snapshot yang ditandai; ia tidak membuat checklist atau kredit nilai.
2. **Konfigurasi periode tidak mengubah masa lalu.** Aktivasi periode membuat snapshot peserta dan aktivitas agar riwayat tetap akurat. Snapshot memuat kategori hasil masa kerja serta seluruh aturan Reguler/Magang yang terpisah.
3. **Akses dibatasi di server.** Menyembunyikan menu bukan otorisasi; route, Policy, query, dan endpoint grafik wajib memeriksa hak akses.
4. **Satu aturan perhitungan.** `LksScoreCalculator` digunakan oleh dashboard, LKS Saya, rekap, dan grafik.
5. **Sederhana dahulu.** Tidak ada API publik, microservice, cache cluster, atau queue wajib pada MVP.

## 3. Batas modul

| Modul | Tanggung jawab | Tidak bertanggung jawab atas |
|---|---|---|
| Identity & Access | Akun, login, peran, Policy, reset kata sandi | Struktur organisasi dan nilai LKS |
| Organization | Profil Santri, gender, tim, leader, departemen | Konfigurasi periode dan checklist |
| LKS | Periode, aktivitas, snapshot, checklist, kalkulasi | Rendering grafik dan manajemen akun |
| Reporting | Query rekap, filter, dataset grafik, tampilan laporan | Mengubah data checklist atau rumus bisnis |
| UI | Blade, JavaScript vanilla, navigasi, validasi pengalaman | Otorisasi final dan kalkulasi langsung |

Struktur direktori target:

```text
app/
  Domains/
    Identity/
    Organization/
    Lks/
      Actions/
      Models/
      Services/LksScoreCalculator.php
      Policies/
    Reporting/
  Http/Controllers/
    PrototypeDashboardController.php
    Lks/
  Http/
    Middleware/
    Requests/
resources/views/
  layouts/
  livewire/
routes/
  web.php
database/
  migrations/
  seeders/
docs/
```

Folder merupakan batas pengelompokan, bukan alasan membuat abstraction tambahan. Model kecil atau query sederhana tetap boleh dekat dengan modul pemakainya.

## 4. Komponen aplikasi

### 4.1 Identity & Access

- Laravel authentication menangani sesi login dan pemulihan kata sandi.
- Role utama: `santri`, `leader`, `admin`.
- Role dapat dikombinasikan; leader dapat tetap mengisi LKS pribadi.
- Policy menentukan apakah pengguna hanya melihat dirinya, anggota langsungnya, atau semua data.
- Akun tidak aktif tidak dapat masuk dan tidak otomatis dihapus dari riwayat.

### 4.2 Organization

- Menyimpan profil LKS, gender, departemen, tim, dan leader.
- Admin mengelola data master dan status aktif.
- Perubahan profil tidak menulis ulang hasil periode yang sudah aktif/selesai; snapshot periode menyimpan keadaan saat peserta dimasukkan.

### 4.3 LKS Domain

- Admin membuat periode dalam status `draft`.
- Admin menyalin aktivitas master ke konfigurasi periode dan mengatur target/bobot.
- Aktivasi periode secara atomik memvalidasi konfigurasi lalu membuat snapshot peserta aktif.
- Santri mengisi checklist pada periode aktif sesuai hak dan rentang tanggal. Snapshot peserta yang masuk belakangan membatasi tanggal awal checklist sekaligus menjadi dasar prorata target; penambahan ditolak apabila tidak ada hari aktivitas layak tersisa.
- `weekly_target_capacity_enabled` menyimpan versi perhitungan pada periode. Versi baru membatasi target seluruh peserta sesuai kapasitas mingguan, sedangkan periode yang telah ditutup saat migrasi tetap memakai perhitungan sebelumnya.
- Penutupan periode mengunci perubahan melalui Policy/Service dan mencatat audit.

### 4.4 Reporting

- Rekap menggunakan snapshot peserta agar department, leader, dan gender periode tidak berubah di laporan historis.
- Rekap organisasi Admin hanya menghitung periode tertutup; rentang laporan membatasi tanggal akhir periode dan diterapkan identik pada metrik, daftar periode, serta ekspor CSV.
- Matriks tahunan Admin dibangun dari hasil `LksScoreCalculator` atas snapshot periode tertutup yang sama. Setiap periode memuat aktivitas, hari libur, dispensasi, dan checklist bersama satu kali sebelum skor peserta dihitung, sehingga rumus dan hasil tidak berubah tetapi query tidak berulang per peserta. Nilai kosong hanya berarti subjek tidak menjadi peserta pada periode tersebut; peringkat dan rata-rata dihitung kembali untuk rentang yang dipilih tanpa menulis data baru.
- Dataset grafik hanya berisi hasil agregat yang dapat diakses pemanggil. Dataset tren departemen Admin mengembalikan satu jendela berisi maksimal enam periode serta anchor aman untuk membuka jendela sebelumnya atau berikutnya; urutan anchor memakai pasangan `start_date` dan `id` agar stabil ketika tanggal mulai sama. Navigasi tren tidak mengubah periode rekap atau data tindak lanjut.
- Versi pertama menghitung nilai saat diminta; optimasi cache/materialized view baru ditambahkan jika pengukuran performa membuktikan perlu.

## 5. Alur data utama

### 5.1 Aktivasi periode

```mermaid
sequenceDiagram
    actor Admin
    participant UI as Admin UI
    participant Service as ActivatePeriodAction
    participant DB as PostgreSQL

    Admin->>UI: Aktifkan periode
    UI->>Service: period_id
    Service->>DB: Validasi periode belum berakhir, target, aktivitas aktif
    Service->>DB: Pastikan tidak ada periode aktif lain
    Service->>DB: Buat participant snapshots dari Santri aktif
    Service->>DB: Ubah status menjadi active + audit log
    Service-->>UI: Periode aktif
```

Admin dapat mengaktifkan periode draft sebelum tanggal mulai agar persiapan selesai lebih awal. Periode yang sudah aktif tetapi belum dimulai tetap menampilkan status menunggu pada dashboard dan checklist terkunci sampai tanggal mulai. Aktivasi gagal seluruhnya bila periode sudah berakhir, tidak ada aktivitas aktif, atau sudah ada periode aktif lain.

### 5.2 Pengisian checklist

```mermaid
sequenceDiagram
    actor Santri
    participant UI as LKS Saya (Blade + JavaScript)
    participant Policy as LKS Policy
    participant Service as RecordChecklistAction
    participant DB as PostgreSQL

    Santri->>UI: Centang/lepaskan aktivitas pada tanggal
    UI->>Policy: Verifikasi pemilik data dan periode aktif
    Policy-->>UI: Diizinkan
    UI->>Service: participant, activity, tanggal, status
    Service->>DB: Validasi rentang periode dan hari aktivitas
    Service->>DB: Upsert lks_checklists
    Service->>DB: Tulis audit bila diubah admin
    Service-->>UI: Capaian dan nilai sementara terbaru
```

`RecordChecklistAction` tidak menerima `user_id` bebas dari browser. Identitas peserta ditentukan dari sesi pengguna dan period snapshot yang sah.

### 5.3 Perhitungan dan rekap

```text
lks_checklists (completed)
  + period_activities (target, weight, aktif)
  + participation_start_date (batas checklist dan prorata peserta terlambat)
  + period_menstruation_dispensations (privat, hanya untuk aktivitas yang ditandai)
  + lks_periods (ambang Leader, Staff Reguler, dan Staff Magang)
  → LksScoreCalculator
  → hasil individu
  → agregasi snapshot peserta menurut gender / leader / departemen
  → tabel rekap dan dataset grafik CSS/HTML
```

## 6. Otorisasi

| Aksi | Santri | Leader | Admin |
|---|---:|---:|---:|
| Melihat LKS pribadi | Ya | Ya | Ya |
| Mengubah checklist pribadi pada periode aktif | Ya | Ya | Ya |
| Melihat LKS anggota | Tidak | Hanya anggota langsung | Ya |
| Melihat rekap Ikhwan/Akhwat | Tidak | Hanya dalam cakupan anggota | Ya |
| Melihat rekap departemen | Tidak | Hanya cakupan yang disetujui | Ya |
| Melihat matriks tahunan individu/departemen | Tidak | Tidak | Ya |
| Mengelola Santri dan struktur | Tidak | Tidak | Ya |
| Mengelola periode/aktivitas | Tidak | Tidak | Ya |
| Menutup periode | Tidak | Tidak | Ya |

Detail cakupan leader untuk rekap departemen perlu dikonfirmasi saat aturan organisasi final ditetapkan. Sampai itu disetujui, leader hanya dapat melihat peserta yang `leader_user_id_snapshot`-nya sama dengan dirinya.

## 7. Rancangan UX untuk mode operate

Panduan ini menerapkan arah Impeccable pada kebutuhan operasional; ia bukan keputusan visual permanen seperti warna atau logo yang belum tersedia.

### LKS Saya: fokus satu tugas

- Periode aktif, progres total, dan tombol aksi hari ini muncul tanpa pengguna harus mencari di tabel panjang.
- Daftar tanggal dan aktivitas dirancang mobile-first; kontrol checklist memiliki target sentuh yang nyaman dan label aktivitas tetap terlihat.
- Perubahan memberi umpan balik segera: status tersimpan, jumlah capaian, dan progres terkini. Kegagalan simpan menjelaskan aksi pemulihan, bukan hanya menampilkan error teknis.
- Aktivitas yang belum tuntas disampaikan sebagai informasi tindakan, tanpa gamification atau nada menghakimi.
- Saat periode belum aktif atau telah ditutup, halaman menjelaskan kondisi dan menyediakan tautan ke riwayat bila relevan.

### Rekap: fokus pemindaian dan keputusan

- Filter periode selalu terlihat, lalu filter yang sesuai peran: gender, leader, dan departemen.
- Urutan awal memprioritaskan anggota yang belum tuntas, namun pengguna dapat mengubah urutan secara eksplisit.
- Kolom tetap ringkas: nama, unit organisasi relevan, nilai, dan status. Detail aktivitas dibuka pada halaman/detail terpisah agar tabel tetap mudah dibaca di ponsel.
- Grafik mendukung tabel, bukan menggantikannya; data ringkas dan tooltip harus tetap dapat diakses.

### Aksesibilitas dan responsivitas

- Status menggunakan teks `Tuntas`/`Belum Tuntas` selain warna dan ikon.
- Form dapat digunakan dengan keyboard, fokus terlihat, dan error dihubungkan dengan field terkait.
- Tabel rekap memiliki alternatif kartu atau kolom prioritas di layar kecil; tidak mengandalkan scroll horizontal sebagai satu-satunya cara menggunakan data.
- Kontras, ukuran teks, zoom browser, loading state, empty state, serta error state diperiksa sebelum UI dianggap selesai.

Semua perubahan antarmuka berikutnya wajib mengikuti `AGENTS.md`: jalankan `impeccable context` satu kali per sesi dan selesaikan workflow Impeccable yang relevan sebelum implementasi.

## 8. Keamanan dan integritas

- Password di-hash oleh Laravel; tidak pernah disimpan atau dicatat dalam log.
- HTTPS wajib di produksi; session cookie `secure`, `httpOnly`, dan `sameSite` dikonfigurasi sesuai deployment.
- CSRF protection aktif pada seluruh form web.
- Validasi server dilakukan untuk seluruh request HTTP.
- Policy membatasi akses object-level, bukan hanya berdasarkan tampilan menu.
- Rate limit diterapkan pada login dan reset kata sandi.
- Audit log menyimpan perubahan konfigurasi dan koreksi data signifikan.
- Backup database harian dan prosedur restore diuji sebelum go-live.

## 9. Operasi dan observabilitas

| Area | MVP |
|---|---|
| Log aplikasi | Laravel log dengan rotasi dan level error/warning. |
| Error tracking | Dapat ditambahkan setelah pemilihan layanan disetujui; tidak menjadi prasyarat fitur. |
| Backup | Dump PostgreSQL harian, disimpan di lokasi terpisah. |
| Scheduler | Cron memanggil Laravel scheduler setiap menit; belum ada job bisnis wajib pada MVP. |
| Health check | Endpoint ringan terautentikasi server atau pemeriksaan proses deployment. |
| Migrasi | Selalu melalui Laravel migration; tidak ada perubahan schema manual di produksi. Migration yang memengaruhi riwayat periode bersifat forward-only dan dikoreksi melalui migration baru, bukan rollback destruktif. |

## 10. Batas evolusi

| Kebutuhan masa depan | Jalur evolusi yang disiapkan |
|---|---|
| Aplikasi mobile | Tambah API Laravel terautentikasi tanpa memindahkan domain LKS. |
| Laporan besar/ekspor | Queue dan job ekspor setelah kebutuhan nyata ada. |
| Notifikasi | Laravel Notification setelah aturan waktu dan penerima disetujui. |
| Performa rekap tinggi | Materialized view/cache terkelola setelah metrik membuktikan kebutuhan. |
| Struktur leader bertingkat | Tambahkan hierarchy organisasi setelah aturan cakupan akses disetujui. |

Tidak satu pun evolusi ini diinisialisasi pada MVP agar scope tetap sesuai PRD.

Verifikasi rekap disimpan pada tabel lks_summary_verifications terpisah dari verifikasi individu. Identitas periode dan fingerprint isi menentukan rekam yang dipakai ulang; URL publik khusus menampilkan metadata terbatas tanpa isi laporan.

Migrasi forward-only menambahkan scope_key dan urutan penerbitan pada verifikasi rekap. Scope membedakan organisasi, Leader, Staff, dan departemen berdasarkan ID, sedangkan fingerprint versi menyertakan hash logo; rekam lama tanpa scope tetap aman dan tidak disimpulkan statusnya.
