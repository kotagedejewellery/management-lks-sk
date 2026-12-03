# Product Requirements Document

## Sistem LKS Santri Karya

| Atribut | Nilai |
|---|---|
| Versi | 1.0 |
| Tanggal | 28 September 2026 |
| Status | Draft |
| Produk | LKS Santri Karya |

## 1. Latar belakang

LKS Santri Karya digunakan untuk mencatat dan memantau aktivitas spiritual Santri Karya secara berkala. Saat ini proses dilakukan melalui Google Sheets: setiap aktivitas dicatat sebagai checklist harian, lalu dihitung menjadi nilai individu dan direkap menurut kelompok, gender, leader, hingga departemen.

Pengelolaan spreadsheet membutuhkan rekap manual dan akan semakin sulit dikendalikan saat jumlah pengguna serta periode bertambah. Sistem ini mendigitalisasi alur tersebut tanpa mengubah konsep LKS yang telah berjalan.

## 2. Tujuan produk

1. Memudahkan Santri Karya mencatat aktivitas spiritual harian.
2. Menghitung capaian dan nilai LKS secara otomatis.
3. Menampilkan status ketuntasan setiap aktivitas.
4. Menyediakan rekap nilai individu.
5. Menyediakan rekap berdasarkan kelompok atau struktur organisasi.
6. Menampilkan capaian spiritual tingkat departemen.
7. Mengurangi ketergantungan pada pengelolaan Google Sheets manual.

## 3. Ruang lingkup versi pertama

- Pengelolaan data Santri Karya.
- Pengelolaan periode LKS.
- Pengelolaan komponen dan target aktivitas spiritual.
- Pengisian aktivitas harian.
- Perhitungan capaian, nilai, dan status Tuntas/Belum Tuntas.
- Rekap individu, Ikhwan, Akhwat, leader, dan departemen.
- Grafik capaian spiritual departemen serta riwayat periode, dengan filter seluruh departemen aktif dan tren historis yang menandai periode tanpa peserta.
- Rekomendasi capaian menggunakan bahasa suportif, berbasis nilai dan maksimal dua aktivitas prioritas. Jika seluruh batas minimum aktivitas terpenuhi tetapi ambang nilai akhir belum tercapai, dua aktivitas dengan capaian terendah tetap ditampilkan sebagai arahan. Rekomendasi tersimpan tetap saat periode ditutup.

Sistem tidak mencakup proses di luar LKS.

## 4. Pengguna dan hak akses

### 4.1 Santri Karya

Santri Karya mencatat aktivitas harian dan melihat LKS pribadi.

- Melihat LKS pribadi.
- Mengisi checklist aktivitas.
- Melihat capaian, nilai, dan status ketuntasan.
- Melihat riwayat pribadi sesuai hak akses.

### 4.2 Leader

Leader melihat hasil anggota yang berada di bawah tanggung jawabnya.

- Melihat rekap anggota.
- Melihat nilai, persentase capaian, dan status ketuntasan anggota.

### 4.3 Admin

Admin mengelola konfigurasi serta data utama sistem.

- Mengelola data Santri Karya dan struktur organisasinya.
- Mengatur ulang password sementara akun Santri Karya aktif untuk pemulihan akses; sesi akun yang lama berakhir, akun wajib menggantinya saat masuk kembali, dan setiap password baru minimal delapan karakter serta mengikuti ketentuan huruf besar-kecil, angka, simbol, dan pemeriksaan password bocor.
- Memantau waktu terakhir permintaan tautan reset password dari akun aktif; catatan hanya berarti mailer menerima permintaan, bukan bukti email telah sampai di inbox.
- Mengelola periode, aktivitas, dan target LKS.
- Melihat seluruh rekap dan laporan departemen.

## 5. Data Santri Karya

Data minimum:

| Data | Keterangan |
|---|---|
| Nama | Nama Santri Karya |
| Gender | Ikhwan atau Akhwat |
| Tim | Tim pengguna |
| Leader | Leader pengguna |
| Departemen | Departemen pengguna |
| Kategori | Ditentukan otomatis dari tanggal mulai kerja: Magang selama tiga bulan kalender pertama, lalu Reguler; profil lama tanpa tanggal mempertahankan kategori tersimpan. |
| Level | Level pengguna, apabila digunakan |
| Status | Aktif atau Tidak Aktif |

## 6. Periode LKS

LKS berjalan dalam periode tertentu, umumnya bulanan, misalnya September 2026. Setiap periode memiliki tanggal mulai, tanggal selesai, daftar aktivitas, target tiap aktivitas, dan status.

| Status periode | Makna |
|---|---|
| Draft | Konfigurasi aktivitas, hari libur, dan tanggal masih dapat disiapkan. |
| Aktif | Snapshot peserta dipertahankan; Admin dapat mengoreksi aturan aktivitas per kategori dengan alasan dan audit. |
| Selesai | Periode ditutup; data tetap tersedia sebagai riwayat dan tidak dapat dibuka kembali. |

Status pencatatan hanya berlaku bagi periode Aktif. Admin dapat memilih **Dibuka** atau **Dijeda** tanpa mengubah status periode. Santri hanya dapat mengisi checklist saat pencatatan dibuka dan tanggal saat ini berada di dalam rentang periode. Di luar rentang, periode tetap dapat ditinjau tetapi checklist terkunci. Admin tetap dapat mengoreksi tanggal valid selama periode masih Aktif; periode Ditutup hanya-baca untuk semua peran.

## 7. Aktivitas spiritual

Aktivitas awal yang dicatat:

1. Absen Subuh
2. Shalawat Munjiyat
3. Shalat Tepat Waktu di Jam Kerja
4. Dzikir Pagi Petang
5. Tilawah Harian
6. Shalat Dhuha
7. Tahajud
8. Tilawati
9. Subuhan di Masjid
10. Puasa Kamis

Admin dapat mengatur aktivitas aktif, target, batas mingguan, jadwal, sasaran, dan dispensasi pada tiap periode sesuai kebijakan LKS. Seluruh aturan tersebut tersedia terpisah untuk Reguler dan Magang. Magang selalu berlaku sebagai Staff sehingga Admin hanya memilih jenis kelamin peserta Magang, bukan Leader atau Staff. Saat mengedit default aktivitas, Admin memilih satu kategori dan hanya aturan kategori tersebut yang dapat disimpan; periode aktif atau tertutup mempertahankan snapshot aturannya. Kode aktivitas tidak dapat diubah setelah dipakai oleh periode mana pun karena menjadi kunci snapshot, sedangkan nama aktivitas masih dapat diperbarui dan dicatat pada audit.

Setiap aktivitas dapat ditandai sebagai berlaku untuk dispensasi menstruasi. Tanda tersebut merupakan aturan snapshot periode: Admin menentukannya pada default aktivitas untuk periode baru, lalu periode draft dapat menyimpan aturannya sebelum aktivasi.

Pada periode aktif, Admin dapat mengoreksi aturan Reguler atau Magang per aktivitas dengan alasan wajib. Perubahan berlaku untuk seluruh periode aktif dan dapat mengubah nilai sementara; checklist tetap disimpan. Jadwal atau batas mingguan yang bertentangan dengan checklist yang ada ditolak, termasuk bila konflik muncul saat dispensasi dinonaktifkan atau catatan dispensasi dihapus. Formulir yang sudah kedaluwarsa karena perubahan Admin lain ditolak agar tidak menimpa perubahan tersebut. Admin dapat melihat 20 koreksi aturan terbaru per aktivitas. Periode tertutup tetap hanya-baca dan default aktivitas tidak berubah.

## 8. Pengisian LKS harian

Santri Karya membuka periode aktif. Sistem menampilkan daftar aktivitas menurut tanggal, lalu pengguna mencentang aktivitas yang sudah dilakukan. Checklist tersimpan menurut pengguna, aktivitas, tanggal, dan periode; data tersebut menjadi dasar semua perhitungan.

Santri Karya yang ditambahkan setelah periode dimulai hanya dapat mencatat sejak tanggal partisipasi yang tersimpan pada periode. Target dan minimum targetnya dihitung prorata dari tanggal tersebut hingga akhir periode, berdasarkan hari aktivitas yang masih memenuhi jadwal dan bukan hari libur.

Pada periode aktif saat penerapan dan periode berikutnya, target berlaku setiap peserta dibatasi oleh jumlah pencatatan yang tersedia sesuai batas mingguan, jadwal, libur dan dispensasi. Minimum disesuaikan proporsional dengan pembulatan ke atas. Kebijakan tersimpan pada periode, sehingga tetap berlaku setelah ditutup; periode yang sudah tertutup saat penerapan mempertahankan perhitungan lama.

Peserta Akhwat dapat mencatat rentang dispensasi menstruasi pada periode aktif. Rentang hanya boleh berada dalam masa partisipasi hingga hari ini dan tidak boleh tumpang tindih dengan rentang yang telah ada. Pada aktivitas yang dikonfigurasi berlaku, tanggal tersebut tidak dihitung sebagai hari layak maupun checklist selesai; aktivitas lain tetap berjalan normal. Catatan ini tidak ditampilkan pada rekap, Leader, atau PDF. Admin dapat mengoreksi catatan tersebut dengan alasan wajib yang tercatat pada audit.

| Tanggal | Dhuha | Tahajud | Tilawah | Dzikir | Subuh |
|---|---|---|---|---|---|
| 1 Sep | Ya | Ya | Ya | Ya | Ya |
| 2 Sep | Ya | Tidak | Ya | Ya | Ya |
| 3 Sep | Ya | Ya | Ya | Ya | Ya |

## 9. Perhitungan capaian dan nilai

Sistem membandingkan jumlah aktivitas yang selesai dengan target aktivitas.

Untuk aktivitas yang berlaku dispensasi menstruasi, target dan minimum target dihitung ulang secara proporsional terhadap hari layak setelah hari libur, tanggal partisipasi, dan tanggal dispensasi dikeluarkan. Jika tidak tersisa hari layak, aktivitas itu tidak ikut membentuk nilai, bukan dinilai 0. Checklist yang sudah tersimpan pada tanggal dispensasi tetap tersimpan sebagai audit, tetapi tidak dihitung.

Contoh: target Shalat Dhuha 20 kali dan capaian 18 kali menghasilkan capaian `18 / 20 × 100 = 90%`.

Setiap aktivitas memiliki status:

| Status | Kondisi |
|---|---|
| Tuntas | Capaian memenuhi target aktivitas. |
| Belum Tuntas | Capaian belum memenuhi target aktivitas. |

Nilai aktivitas digabungkan menjadi nilai akhir LKS. Standar ketercapaian keseluruhan saat ini adalah 90%; sistem menampilkan nilai akhir, persentase akhir, dan status ketercapaian periode.

## 10. Halaman LKS individu

Halaman LKS pribadi menampilkan:

- Identitas: nama, tim, leader, departemen, periode, kategori, dan level.
- Capaian: aktivitas, target, jumlah capaian, persentase, nilai, serta status ketuntasan.
- Hasil akhir: total nilai, persentase akhir, dan status ketercapaian.

## 11. Rekap

### Rekap Ikhwan dan Akhwat

Sistem menyediakan rekap terpisah dengan data minimum berikut.

| Nama | Tim | Leader | Nilai | Status |
|---|---|---|---:|---|
| Pengguna A | Tim A | Leader A | 92% | Tuntas |
| Pengguna B | Tim A | Leader A | 78% | Belum Tuntas |

Peringkat individu maksimal tiga capaian tertinggi dan tiga terendah hanya ditampilkan untuk peserta berlevel **Staff** pada laporan Ikhwan/Akhwat. Laporan Leader menggabungkan nilai pribadi dan rata-rata tim pada setiap baris Leader tanpa peringkat, serta menyediakan tren individu dan tim. Laporan departemen dan kategori menampilkan perbandingan agregat. Label kategori LKS (Reguler atau Magang) ditampilkan pada setiap peserta di peringkat.

### Rekap leader

Leader melihat anggota yang menjadi tanggung jawabnya, termasuk jumlah anggota, nilai masing-masing anggota, persentase capaian, dan status ketuntasan.

### Rekap departemen

Sistem menggabungkan hasil LKS berdasarkan departemen sebagai dasar laporan capaian spiritual organisasi.

| Departemen | Capaian |
|---|---:|
| Marketing | 91% |
| Finance | 88% |
| Production | 94% |
| IT | 90% |

### Grafik departemen

Grafik **Capaian Spiritual Departemen** menampilkan capaian setiap departemen menurut periode dan dapat membandingkan riwayat ketika data tersedia.

| Departemen | Jul | Agu | Sep |
|---|---:|---:|---:|
| Marketing | 86% | 89% | 91% |
| Finance | 82% | 85% | 88% |
| Production | 90% | 92% | 94% |

## 12. Alur utama

```text
Admin membuat periode
  → Admin menentukan aktivitas dan target
  → Santri Karya mengisi aktivitas harian
  → Sistem menghitung capaian dan status aktivitas
  → Sistem menghitung nilai individu
  → Rekap Ikhwan/Akhwat
  → Rekap Leader
  → Rekap Departemen dan grafik
```

## 13. Functional requirements

| ID | Kebutuhan |
|---|---|
| FR-01 | Pengguna dapat login dengan akun terdaftar. |
| FR-01a | Pengguna dapat meminta tautan reset password melalui email tanpa sistem mengungkap apakah email terdaftar atau aktif. Permintaan akun aktif dicatat tanpa token atau password; batasnya satu menit per email dan lima permintaan per menit dari satu alamat IP. |
| FR-02 | Admin dapat menambah, mengubah, menonaktifkan, dan mengatur ulang password sementara Santri Karya aktif serta menetapkan tim, leader, dan departemen. |
| FR-03 | Admin dapat membuat, mengatur tanggal, mengaktifkan, menjeda/melanjutkan pencatatan, dan menutup periode LKS. |
| FR-04 | Admin dapat mengatur nama aktivitas, target, dan status aktif. |
| FR-05 | Santri Karya dapat mencentang aktivitas berdasarkan tanggal. |
| FR-06 | Checklist pengguna tersimpan di sistem. |
| FR-07 | Sistem menghitung capaian setiap aktivitas secara otomatis. |
| FR-08 | Sistem menentukan status Tuntas atau Belum Tuntas. |
| FR-09 | Sistem menghitung nilai LKS individu secara otomatis. |
| FR-10 | Sistem menyediakan rekap Ikhwan. |
| FR-11 | Sistem menyediakan rekap Akhwat. |
| FR-12 | Sistem menyediakan rekap anggota berdasarkan leader. |
| FR-13 | Sistem menyediakan capaian berdasarkan departemen. |
| FR-14 | Sistem menampilkan matriks tren capaian spiritual Departemen, Leader, Ikhwan dan Akhwat, serta Jenis LKS per periode. Capaian Leader dapat diurutkan berdasarkan nilai individu, rata-rata tim, atau nama, dengan nilai individu sebagai urutan awal. Tren Leader menampilkan nilai individu atau rata-rata tim sesuai pilihan dan diurutkan berdasarkan nilai periode terakhir yang ditampilkan. Perubahan yang melibatkan periode aktif diberi label sementara. Satu tampilan memuat maksimal enam periode dan menyediakan navigasi ke rentang sebelum atau sesudahnya tanpa mengubah periode laporan maupun tindak lanjut; urutannya tetap stabil ketika tanggal mulai periode sama. Nilai 0% berbeda dari tanda — saat data tidak tersedia; sel rata-rata kelompok Leader, gender, dan kategori menampilkan jumlah peserta. |
| FR-15 | Pengguna berhak dapat melihat data periode sebelumnya. |
| FR-16 | Pengguna yang berhak dapat melihat preview PDF LKS atau rekap sebelum mengunduh file yang sama. |
| FR-17 | Dashboard Santri memberi peringatan tekstual berwarna peringatan hanya bila belum ada aktivitas LKS hari ini yang berlaku tercatat. Progres yang belum lengkap setelah pencatatan dimulai tidak diperlakukan sebagai peringatan. |
| FR-18 | Riwayat pribadi menampilkan detail periode tertutup yang diizinkan, tanpa rekap atau CSV tahunan. Riwayat tim Leader dapat menampilkan ringkasan capaian anggota pada periode tertutup dalam tahun yang dipilih serta mengunduh CSV tim. Kolom persentase CSV tim dan matriks Admin diberi label `(%)` serta disimpan sebagai angka agar dapat dihitung ulang di spreadsheet. Dashboard Admin menampilkan rekap organisasi untuk periode tertutup berdasarkan rentang tanggal akhir periode yang dipilih, dengan jumlah periode, rata-rata tertimbang, akumulasi tuntas/belum tuntas per peserta-periode, unduh CSV, dan tautan ke Rekap periode yang sudah ada. Admin juga dapat membuka serta mencari matriks snapshot untuk Staff Ikhwan, Staff Akhwat, Leader, atau Departemen: setiap baris menampilkan nilai per periode yang diikuti, rata-rata, jumlah periode, dan peringkat rata-rata pada rentang terpilih; tanda — berarti subjek belum menjadi peserta pada periode itu, bukan nilai 0%. Baris peserta menampilkan departemen terakhir pada rentang tersebut dan jumlah periode tetap terlihat agar peringkat dapat ditafsirkan dengan tepat. |

## 14. Business rules

Admin dapat mengecualikan akun nonaktif dari perhitungan agregat periode aktif dengan alasan audit. Snapshot dan checklist tetap tersimpan; pengecualian tetap berlaku setelah periode ditutup dan tidak mengubah periode lain.

Admin dapat menyertakan kembali peserta yang dikecualikan selama periode masih aktif dengan alasan audit. Riwayat pengecualian, pelaku, alasan, dan catatan harian tersedia bagi Admin pada periode aktif maupun tertutup. Catatan pribadi tetap dapat dilihat saat akun diaktifkan kembali; laporan agregat tetap mengikuti status pengecualian snapshot.

Peserta yang pernah dikecualikan atau disertakan kembali tetap tersimpan pada daftar peserta untuk menjaga riwayat audit, termasuk apabila belum memiliki checklist.

Admin dapat menghapus permanen akun Santri Karya beserta catatan LKS-nya setelah memeriksa dampak dan mengonfirmasi email akun. Hasil periode terdahulu dihitung ulang berdasarkan peserta yang tersisa; catatan peserta lain tetap dipertahankan.

| ID | Aturan |
|---|---|
| BR-01 | Satu pengguna memiliki satu data LKS dalam satu periode. |
| BR-02 | Checklist Santri hanya dapat dilakukan pada periode aktif dengan pencatatan dibuka dan pada tanggal saat ini di dalam rentang periode; periode ditutup bersifat hanya-baca. |
| BR-02a | Ambang nilai akhir periode mengikuti peserta: Leader memakai ambang Leader, Staff Reguler memakai ambang Staff Reguler, dan Staff Magang memakai ambang Staff Magang; default masing-masing 90%, 85%, dan 75%. Ambang yang sudah tersimpan pada periode tertutup tidak diubah oleh aturan kategori baru. |
| BR-02b | Peserta yang masuk setelah periode dimulai tidak dapat mencatat sebelum `participation_start_date`; target dan minimum target aktivitasnya diprorata terhadap hari layak tersisa. Penambahan ditolak bila tidak ada hari aktivitas yang layak tersisa. Periode tertutup yang sudah ada mempertahankan perhitungan historisnya. |
| BR-02c | Dispensasi menstruasi hanya dapat dicatat untuk Akhwat pada periode Aktif dan tanggal yang telah berlangsung. Rentang tidak boleh bertumpang tindih. Hanya aktivitas snapshot yang ditandai dapat memakai dispensasi; dispensasi tidak memberi nilai otomatis dan periode Ditutup tidak dapat diubah. Koreksi Admin wajib menyimpan alasan audit. |
| BR-03 | Setiap aktivitas dapat memiliki target berbeda. |
| BR-03a | Target, batas mingguan, jadwal, sasaran, status aktif, dan dispensasi aktivitas dapat berbeda antara Reguler dan Magang. |
| BR-03b | Dengan `employment_started_on`, kategori snapshot peserta adalah Magang sebelum tanggal ulang tiga bulan dan Reguler sejak tanggal ulang tersebut. Bila tanggal yang sama tidak ada pada bulan ketiga, tanggal ulang adalah hari terakhir bulan itu; snapshot yang sudah dibuat tidak dihitung ulang. |
| BR-03c | Profil lama tanpa `employment_started_on` mempertahankan kategori tersimpan. Admin dapat memfilter profil yang perlu dilengkapi tanggalnya; filter ini tidak mengubah kategori atau snapshot apa pun. |
| BR-03d | Aktivitas dianggap tersedia pada periode apabila Reguler atau Magang aktif. Kode aktivitas yang telah dipakai pada periode mana pun bersifat permanen; perubahan nama tetap diperbolehkan dan diaudit. |
| BR-04 | Nilai dihitung otomatis dari checklist. |
| BR-05 | Status aktivitas ditentukan oleh pencapaian target. |
| BR-06 | Standar ketercapaian keseluruhan mengikuti konfigurasi LKS yang berlaku. |
| BR-07 | Rekap departemen bersumber dari data LKS anggota departemen tersebut. |
| BR-08 | Data periode selesai tetap disimpan sebagai riwayat. Santri Reguler dan Magang dapat melihat checklist pribadi per tanggal pada periode tertutup dalam mode baca saja; catatan yang tidak dihitung tetap ditampilkan beserta keterangannya. |

Admin dapat memilih preview dan mengunduh Excel rekap seluruh organisasi, satu departemen berdasarkan snapshot periode, seluruh peserta Leader beserta kelompok yang belum memiliki nilai individu, atau peringkat Staff Ikhwan dan Akhwat. Rekap seluruh organisasi hanya menghitung Staff dan dikelompokkan berdasarkan departemen. Peringkat menggunakan aturan Staff tertinggi dan terendah yang sudah ada; dokumen periode aktif diberi label sementara. Excel mencantumkan organisasi, rentang periode dan pejabat sesuai snapshot, tanpa QR verifikasi.
| BR-09 | PDF individu dari periode tertutup memiliki QR verifikasi. Rekam verifikasi diterbitkan sekali untuk setiap peserta dan periode, lalu dipakai ulang pada preview maupun unduhan berikutnya. |

## 15. Halaman minimum

1. Login
2. Dashboard
3. LKS Saya
4. Riwayat LKS
5. Rekap Ikhwan
6. Rekap Akhwat
7. Rekap Leader
8. Rekap Departemen
9. Data Santri Karya
10. Pengaturan Periode
11. Pengaturan Aktivitas

## 16. Dashboard

Untuk Santri Karya, dashboard menampilkan periode aktif, progres LKS, nilai sementara, dan aktivitas yang belum mencapai target.

Untuk Leader dan Admin, dashboard menampilkan jumlah peserta, rata-rata capaian, jumlah Tuntas, jumlah Belum Tuntas, dan capaian departemen.

Dashboard Admin dapat menyaring ringkasan dan capaian departemen berdasarkan jenis LKS: seluruh peserta, Reguler, atau Magang. Filter hanya mengubah sudut pandang laporan; Rekap menampilkan ambang sesuai kategori yang dipilih. Target aktivitas Magang mengikuti konfigurasi Magang secara terpisah dari ambang kelulusan 75%. Rekap organisasi dapat difilter dengan tanggal mulai dan sampai berdasarkan tanggal akhir periode; hanya periode tertutup yang dihitung, sedangkan capaian periode aktif tetap ditampilkan sebagai nilai sementara pada ringkasan dashboard.

## 17. Non-functional requirements

- Dapat digunakan melalui browser desktop dan smartphone.
- Memiliki tampilan sederhana serta pengisian checklist yang cepat.
- Menjaga data antar pengguna terpisah sesuai hak akses.
- Menyimpan riwayat setiap periode.

## 18. Acceptance criteria

Versi awal diterima apabila:

1. Santri Karya dapat melakukan checklist aktivitas.
2. Checklist tersimpan menurut tanggal dan periode.
3. Sistem menghitung capaian secara otomatis.
4. Sistem menampilkan status Tuntas/Belum Tuntas.
5. Sistem menghasilkan nilai LKS individu.
6. Sistem membuat rekap Ikhwan dan Akhwat.
7. Leader dapat melihat rekap anggotanya.
8. Sistem menghasilkan rekap departemen dan grafiknya.
9. Data periode sebelumnya dapat dilihat kembali.

## 19. Batasan versi pertama

Gamification, AI, notifikasi kompleks, integrasi eksternal, approval bertingkat, sistem reward, dan fitur sosial tidak termasuk scope versi pertama.

## 20. Ringkasan

LKS Santri Karya mendigitalisasi alur: **input aktivitas harian → hitung capaian → nilai individu → rekap leader → rekap departemen → laporan capaian spiritual**. Fokus versi pertama adalah alur yang lebih mudah digunakan, terstruktur, dan tidak bergantung pada spreadsheet manual.

PDF rekap periode tertutup yang telah diterbitkan mempertahankan QR dan halaman verifikasinya. Excel rekap baru tidak menerbitkan QR. Halaman publik PDF lama hanya menampilkan jenis rekap, periode, kode, dan waktu penerbitan; QR tidak membuktikan keutuhan isi atau tanda tangan elektronik.

Halaman QR rekap memberi tahu jika rekap dengan cakupan sama pernah diterbitkan sesudahnya; tidak menjamin data belum berubah sejak penerbitan. Rekam lama tanpa cakupan diberi status belum dapat dibandingkan. Waktu verifikasi individu dan rekap ditampilkan dalam WIB.
# Penjelasan target pada rekap

Rincian Rekap dan Riwayat menampilkan jumlah selesai, target aturan kategori, target berlaku, minimum dan persentase setiap aktivitas. Tanggal mulai partisipasi ditampilkan ketika lebih lambat dari awal periode. Penjelasan ini tidak mengubah perhitungan nilai.

