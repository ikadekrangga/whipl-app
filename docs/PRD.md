# PRD — Whipl

> Product Requirements Document · Versi 1.0 · Status: Draft untuk implementasi
> Dokumen terkait: `SYSTEM_ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `API_SPECIFICATION.md`, `SECURITY_GUIDELINES.md`, `TASKS.md`

---

## 1. Product Overview

**Whipl** adalah platform web pembelajaran yang memvisualisasikan eksekusi algoritma langkah demi langkah, dengan gaya seperti VisuAlgo. Fokus awalnya adalah algoritma berbasis **array 2D** yang dipakai di pengolahan citra digital: indexing, loop bersarang, konvolusi, filter, morfologi, dan segmentasi.

Materi dikelompokkan ke dalam **series**. Setiap series berisi beberapa **lesson** yang saling berkaitan. Setiap lesson terdiri dari penjelasan teks dan satu atau lebih **visualizer** interaktif.

Whipl punya dua mode visualisasi:

1. **Visualizer bawaan (guided).** Algoritma ditulis dan diuji oleh tim Whipl. Pengguna mengedit input (matriks, kernel, *structuring element*), lalu menjalankan algoritma dengan Step/Play sambil melihat pseudocode yang di-*highlight*.
2. **Playground (kode sendiri).** Pengguna mengetik kode Python + NumPy sendiri. Kode dijalankan **di browser** (Pyodide di Web Worker), setiap baris dilacak, lalu hasilnya diputar ulang dengan tampilan grid yang sama seperti visualizer bawaan.

### 1.1 Product Vision

> Membuat cara kerja algoritma array dan pengolahan citra terlihat, bukan hanya terbaca, sehingga mahasiswa bisa berpindah dari "paham rumus" ke "bisa menulis kodenya sendiri".

### 1.2 Ruang lingkup rilis

| Rilis | Isi |
|---|---|
| **MVP (v1.0)** | Katalog series, lesson, 4 series awal dengan visualizer bawaan, Playground Python, akun pengguna, progress belajar, snippet tersimpan, CMS admin/author |
| **v1.1** | Kuis per lesson, login Google (OAuth), berbagi snippet lewat link publik |
| **v2.0** | Series baru di luar citra (sorting, graph), kontribusi author eksternal, mode kelas untuk dosen |

**Target deployment saat ini: lokal saja** (stack production-like di `https://whipl.localhost`, tanpa domain dan tanpa cloud). Deploy publik ke cloud dicatat sebagai pekerjaan yang ditunda (`TASKS.md` Lampiran C).

Fitur v1.1 dan v2.0 **tidak** diimplementasikan di MVP. Arsitekturnya tetap disiapkan agar fitur tersebut bisa ditambahkan tanpa perubahan besar (lihat §6.6).

---

## 2. Problem Statement

1. **Algoritma citra sulit dibayangkan dari teks dan rumus.** Erosi, dilasi, dan konvolusi melibatkan jendela yang bergeser di atas matriks. Slide kuliah hanya menampilkan gambar sebelum dan sesudah, tidak menampilkan proses di tiap posisi.
2. **Alat visualisasi yang ada tidak mencakup topik ini.** VisuAlgo fokus ke struktur data dan algoritma graf. Python Tutor bisa menelusuri kode, tetapi tidak mendukung NumPy dan tidak menampilkan array 2D sebagai grid.
3. **Mahasiswa diuji dengan live coding manual.** Ujian sering melarang fungsi siap pakai (`cv2.erode`), sehingga mahasiswa harus paham loop dan indexing, bukan hanya tahu nama fungsinya.
4. **Kode buatan sendiri sulit di-debug.** Pemula tidak tahu baris mana yang salah ketika hasil erosinya keliru, karena tidak bisa melihat isi array di tiap langkah.

## 3. Product Objectives

| ID | Objektif | Metrik keberhasilan (diukur 3 bulan setelah rilis) |
|---|---|---|
| O1 | Pengguna memahami algoritma lewat visualisasi | ≥ 60% pengguna terdaftar menyelesaikan minimal 1 lesson |
| O2 | Pengguna berlatih menulis kode sendiri | ≥ 40% pengguna aktif menjalankan Playground minimal 3 kali per minggu |
| O3 | Konten mudah ditambah | Series baru dengan visualizer bawaan yang sudah ada bisa dipublikasikan **tanpa deploy kode** (cukup lewat CMS) |
| O4 | Platform andal | p95 latency API baca < 200 ms; availability ≥ 99,5% per bulan setelah migrasi ke cloud |
| O5 | Biaya rendah | Eksekusi kode tidak memakai CPU server (seluruhnya client-side) |

## 4. Target Users dan Personas

| Persona | Deskripsi | Kebutuhan utama | Dasar |
|---|---|---|---|
| **P1 — Mahasiswa pemula** (contoh: mahasiswa Informatika semester 5 yang mengambil Pengolahan Citra Digital) | Baru mengenal NumPy, sedang menyiapkan ujian live coding | Melihat algoritma berjalan langkah demi langkah, lalu mencoba menulis versinya sendiri | Persona asal kebutuhan produk ini |
| **P2 — Pelajar mandiri** | Belajar computer vision atau data secara otodidak | Materi terstruktur per series dan progress yang tersimpan | Pengguna sekunder dengan kebutuhan yang sama dengan P1 |
| **P3 — Author konten** | Asisten dosen atau anggota tim yang menulis lesson | Membuat dan mengedit series/lesson tanpa menyentuh kode | Dibutuhkan untuk objektif O3 |
| **P4 — Admin** | Pengelola platform | Mengelola pengguna, role, dan melihat audit log | Dibutuhkan untuk keamanan dan operasional |

---

## 5. Konsep Konten

### 5.1 Hierarki

```
Category  (mis. "Pengolahan Citra Digital")
 └── Series  (mis. "Morphological Image Processing")
      └── Lesson  (mis. "Erosi")
           ├── Konten teks (Markdown)
           └── Visualization[]  (mis. visualizer "morph.erosion" + konfigurasi)
```

- **Category** mengelompokkan series berdasarkan bidang. Satu series berada di satu category.
- **Series** adalah urutan lesson yang saling berkaitan.
- **Lesson** adalah satu unit belajar dengan urutan di dalam series.
- **Visualization** adalah instance dari **visualizer type** yang terdaftar di kode (mis. `loop.pointwise`, `conv.sliding_window`, `morph.erosion`) beserta konfigurasinya (input default, parameter, pseudocode yang ditampilkan). Satu lesson bisa punya beberapa visualization.

**Prinsip skalabilitas konten.** Menambah category, series, lesson, atau visualization cukup dengan data di CMS. Kode baru hanya diperlukan saat menambah **visualizer type** baru, dan itu cukup dengan menambah satu modul plugin (lihat `SYSTEM_ARCHITECTURE.md` §5).

### 5.2 Konten awal (seed) MVP

| Category | Series | Lesson | Visualizer type |
|---|---|---|---|
| Pemrograman Dasar | **S1 — Array & Loop Fundamentals** | 1. Array 2D, `shape`, dan indexing `img[y, x]` | `array.indexing` |
| | | 2. Slicing dan padding | `array.slicing`, `array.padding` |
| | | 3. Loop bersarang untuk menelusuri piksel | `loop.traversal` |
| | | 4. Operasi per piksel: negatif, threshold, invers biner | `loop.pointwise` |
| Pengolahan Citra Digital | **S2 — Konvolusi & Filter** | 1. Sliding window | `conv.sliding_window` |
| | | 2. Korelasi vs konvolusi | `conv.correlation`, `conv.convolution` |
| | | 3. Filter linear: mean, Gaussian, Sobel, Laplacian | `conv.convolution` (preset kernel) |
| | | 4. Filter non-linear: median, min, max | `filter.rank` |
| | **S3 — Morphological Image Processing** | 1. Citra biner dan *structuring element* | `morph.structuring_element` |
| | | 2. Erosi | `morph.erosion` |
| | | 3. Dilasi | `morph.dilation` |
| | | 4. Opening dan closing | `morph.opening`, `morph.closing` |
| | | 5. Boundary extraction dan hole filling | `morph.boundary`, `morph.hole_filling` |
| | **S4 — Segmentasi Citra** | 1. Thresholding global dan Otsu | `seg.otsu` |
| | | 2. Connected components labeling (BFS) | `seg.connected_components` |
| | | 3. Region growing | `seg.region_growing` |

Catatan: **Array** dan **Loop** digabung menjadi satu series (S1) karena loop di platform ini selalu dipakai untuk menelusuri array. Memisahkannya akan membuat dua series yang sangat pendek dan saling bergantung.

---

## 6. Functional Requirements

Format: setiap fitur punya **tujuan**, **alur**, **validasi**, **kondisi error**, dan **kriteria keberhasilan**. ID dipakai di `TASKS.md`.

### FR-01 Katalog series

- **Tujuan:** pengguna menemukan dan memilih materi.
- **Alur:** Beranda → daftar category → kartu series (judul, ringkasan, jumlah lesson, tingkat kesulitan, progress bila login) → halaman series berisi daftar lesson berurutan.
- **Validasi:** hanya series dan lesson berstatus `published` yang tampil ke publik.
- **Error:** slug tidak ditemukan atau belum dipublikasikan → halaman 404.
- **Keberhasilan:** halaman katalog ter-render statis (ISR) dengan LCP < 2,5 s di koneksi 4G.

### FR-02 Halaman lesson

- **Tujuan:** menyajikan materi dan visualizer dalam satu halaman.
- **Alur:** konten Markdown (judul, penjelasan, rumus KaTeX) → visualizer → tombol "Tandai selesai" → navigasi lesson sebelumnya/berikutnya.
- **Validasi:** Markdown disanitasi saat render (tidak ada HTML mentah atau script).
- **Error:** visualizer type tidak dikenal oleh frontend → tampilkan kotak "Visualizer belum tersedia", sisa halaman tetap tampil, dan error dilaporkan ke Sentry.
- **Keberhasilan:** konten teks tetap bisa dibaca walau JavaScript visualizer gagal dimuat.

### FR-03 Visualizer bawaan (player)

- **Tujuan:** menampilkan eksekusi algoritma langkah demi langkah.
- **Komponen UI:**
  - **Panel input:** grid matriks yang bisa diedit (klik untuk ubah nilai, atau toggle 0/1 untuk citra biner), tombol *Acak*, *Reset*, dan pemilih ukuran (3×3 sampai 10×10).
  - **Panel parameter:** sesuai visualizer, mis. nilai threshold T, preset kernel, editor kernel 3×3, pilihan SE (kotak/silang/custom), jenis padding (zero/replicate).
  - **Kanvas grid:** semua array yang relevan (input, padded, jendela, kernel, output) dengan pewarnaan state sel: `current`, `window`, `read`, `written`, `match`, `mismatch`.
  - **Panel pseudocode** dengan baris aktif di-*highlight*.
  - **Panel variabel:** nilai `y`, `x`, isi jendela, hasil perhitungan.
  - **Panel narasi:** satu kalimat penjelasan per langkah, mis. "Semua posisi SE bernilai 1 → output 1".
  - **Kontrol:** Step mundur, Step maju, Play/Pause, slider kecepatan (0,25×–4×), lompat ke awal/akhir, slider posisi langkah.
  - **Shortcut keyboard:** `←`/`→` untuk step, `Space` untuk play/pause.
- **Validasi input:** nilai sel bilangan bulat 0–255 (biner: 0/1); kernel bilangan real −99..99; ukuran sesuai batas visualizer.
- **Error:** input tidak valid → sel diberi tanda merah beserta pesan, dan tombol Play dinonaktifkan sampai input diperbaiki.
- **Keberhasilan:** output langkah terakhir **sama persis** dengan implementasi referensi untuk input yang sama (diuji otomatis, lihat `TASKS.md` Phase 5).

### FR-04 Playground (kode sendiri)

- **Tujuan:** pengguna menulis kode Python + NumPy sendiri dan melihat eksekusinya divisualisasikan.
- **Alur:**
  1. Pengguna membuka Playground dari menu atau dari tombol "Coba tulis sendiri" di lesson. Bila dibuka dari lesson, editor diisi template kosong berisi input matriks lesson tersebut, **tanpa solusi**.
  2. Pengguna mengetik kode di editor (CodeMirror 6, syntax highlight Python).
  3. Pengguna menekan **Run & Visualize**. Pyodide dimuat secara *lazy* saat pertama kali, dengan indikator progres unduhan.
  4. Kode dijalankan di Web Worker. Tracer merekam setiap baris yang dieksekusi beserta snapshot variabel.
  5. Hasil diputar dengan player yang sama dengan FR-03: setiap ndarray/list 2D tampil sebagai grid, sel yang berubah diberi state `written`, jendela hasil slicing (view) diberi state `window` pada array induknya, dan posisi `[y, x]` diberi state `current` bila ada variabel integer `y`/`x` (atau `i`/`j`, `r`/`c`).
  6. Output `print()` tampil di panel konsol, sinkron dengan langkah.
- **Batasan (ditampilkan di UI):** maksimal 2.000 langkah dan 5 detik waktu eksekusi; array lebih besar dari 20×20 ditampilkan sebagai ringkasan (shape, dtype, min, max), bukan grid; library yang tersedia hanya pustaka standar Python dan NumPy; tidak ada akses file maupun jaringan.
- **Error:**
  - Syntax error → baris ditandai di editor beserta pesan error Python.
  - Runtime error → player berhenti di langkah terakhir yang sukses, lalu menampilkan traceback yang sudah dipersingkat ke baris kode pengguna.
  - Melebihi 2.000 langkah → eksekusi dihentikan, langkah yang sudah terekam tetap bisa diputar, dan muncul pesan "Batas langkah tercapai, perkecil ukuran matriks".
  - Melebihi 5 detik (mis. infinite loop) → worker di-*terminate* dan dibuat ulang, lalu muncul pesan timeout.
  - Pyodide gagal dimuat → pesan dengan tombol *Coba lagi*.
- **Keberhasilan:** kode konvolusi manual 5×5 dengan kernel 3×3 (± 300 langkah) selesai direkam dalam < 2 detik di laptop kelas menengah setelah Pyodide termuat.

### FR-05 Akun pengguna

- **Tujuan:** menyimpan progress dan snippet.
- **Fitur MVP:** registrasi email + password, login, logout, lupa password (link reset via email, berlaku 30 menit, sekali pakai), halaman profil (nama tampilan, ubah password, hapus akun).
- **Validasi:** email format RFC 5322 dan unik (case-insensitive); password minimal 10 karakter dan tidak ada di daftar password bocor (cek k-anonymity HIBP, opsional lewat feature flag); nama tampilan 2–50 karakter.
- **Error:** kredensial salah → pesan generik "Email atau password salah" (tidak membocorkan apakah email terdaftar); 5 kali gagal dalam 15 menit → login diblok sementara (lihat `SECURITY_GUIDELINES.md` §3).
- **Keberhasilan:** visualizer dan Playground tetap bisa dipakai **tanpa login**. Login hanya diperlukan untuk menyimpan.

### FR-06 Progress belajar

- **Tujuan:** pengguna tahu sejauh mana belajarnya.
- **Alur:** "Tandai selesai" di lesson → status lesson `completed` → persentase progress series diperbarui di halaman series dan dashboard.
- **Status:** `not_started` (implisit, tanpa baris di DB), `in_progress` (otomatis saat visualizer dijalankan sampai langkah terakhir minimal sekali), `completed` (manual).
- **Error:** gagal menyimpan → toast error dengan tombol retry; status lokal di-*rollback* (optimistic update).
- **Keberhasilan:** progress konsisten antar perangkat setelah refresh.

### FR-07 Snippet tersimpan

- **Tujuan:** menyimpan kode Playground untuk dilatih ulang.
- **Alur:** Save di Playground → beri judul → muncul di "Snippet Saya" (daftar, buka, ganti nama, hapus).
- **Validasi:** judul 1–100 karakter; kode maksimal 20.000 karakter; maksimal 200 snippet per pengguna.
- **Error:** melebihi kuota → pesan untuk menghapus snippet lama dulu.
- **Keberhasilan:** snippet yang dibuka kembali identik byte-per-byte dengan yang disimpan.

### FR-08 CMS (author & admin)

- **Tujuan:** objektif O3, yaitu konten bisa ditambah tanpa deploy kode.
- **Fitur:** CRUD category, series, lesson, dan visualization; urutan lesson diatur dengan drag-and-drop; editor Markdown dengan preview langsung; form konfigurasi visualization dari JSON Schema milik visualizer type; workflow status `draft` → `published` → `archived`.
- **Validasi:** slug unik per level, huruf kecil, `a-z0-9-`; konfigurasi visualization divalidasi terhadap JSON Schema visualizer type di **backend**.
- **Error:** publish lesson yang belum punya konten → ditolak dengan pesan; konflik edit (dua author mengedit bersamaan) → optimistic locking memakai kolom `version`, sehingga penyimpanan kedua ditolak dengan pesan "Konten telah diubah orang lain, muat ulang".
- **Keberhasilan:** lesson yang dipublikasikan tampil di situs publik dalam ≤ 60 detik (on-demand revalidation).

### FR-09 Manajemen pengguna & audit (admin)

- **Fitur:** daftar pengguna (cari, filter role), ubah role, nonaktifkan akun, dan lihat audit log (filter aktor, aksi, rentang waktu).
- **Validasi:** admin tidak bisa menurunkan role dirinya sendiri; harus selalu ada minimal satu admin aktif.
- **Keberhasilan:** setiap aksi admin dan author tercatat di audit log.

### FR-10 Pencarian

- **Tujuan:** menemukan lesson berdasarkan kata kunci (mis. "erosi", "padding").
- **Implementasi:** PostgreSQL full-text search pada judul, ringkasan, dan konten lesson. Tidak memakai search engine terpisah di MVP (alasan: jumlah konten < 1.000 lesson).
- **Keberhasilan:** hasil muncul < 300 ms (p95).

### 6.6 Fitur di luar MVP (disiapkan, tidak dibangun)

| Fitur | Persiapan di MVP |
|---|---|
| Kuis | Lesson punya struktur `visualizations[]` yang generik, sehingga kuis bisa jadi tipe blok baru |
| OAuth Google | Tabel `user_identities` dibuat dari awal (provider + subject) |
| Berbagi snippet | Kolom `visibility` di `snippets` (default `private`) |

---

## 7. Non-Functional Requirements

| ID | Kategori | Requirement | Cara ukur |
|---|---|---|---|
| NFR-01 | Performa | LCP < 2,5 s, INP < 200 ms, CLS < 0,1 (p75) di halaman katalog dan lesson | Lighthouse CI + RUM (Web Vitals ke analytics) |
| NFR-02 | Performa | API baca p95 < 200 ms, API tulis p95 < 400 ms | Prometheus histogram |
| NFR-03 | Performa | Player bisa memutar 2.000 frame pada 60 fps di grid 10×10 | Uji Playwright + performance trace |
| NFR-04 | Kapasitas | Menangani 500 pengguna aktif bersamaan dan 200 RPS ke API dengan error < 0,1% | Load test k6 di stack production-like lokal |
| NFR-05 | Ketersediaan | 99,5% uptime bulanan (**berlaku setelah migrasi ke cloud**; di lokal diganti: mematikan satu replika tidak menyebabkan request gagal) | Uptime monitor eksternal (cloud) / test failover (lokal) |
| NFR-06 | Pemulihan | Lokal: restore dari backup terakhir ≤ 1 jam. Cloud (ditunda): RPO ≤ 15 menit, RTO ≤ 1 jam | Drill restore |
| NFR-07 | Keamanan | Lolos OWASP ASVS Level 1; tidak ada temuan *high/critical* di dependency scan maupun DAST | CI (Trivy, `pnpm audit`, ZAP baseline) |
| NFR-08 | Aksesibilitas | WCAG 2.2 AA; player bisa dioperasikan penuh dengan keyboard; state sel tidak hanya dibedakan lewat warna (ada pola/ikon) | axe-core di Playwright |
| NFR-09 | Kompatibilitas | Dua versi terakhir Chrome, Firefox, Safari, dan Edge; layar 360 px ke atas | Matriks Playwright |
| NFR-10 | Maintainability | Coverage ≥ 80% di `packages/visualizer-engine` dan modul domain API; lint dan typecheck tanpa error | CI |
| NFR-11 | Privasi | Data pribadi hanya email dan nama tampilan; hapus akun menghapus data dalam ≤ 30 hari (termasuk dari backup yang berotasi) | Review |
| NFR-12 | Bahasa | UI berbahasa Indonesia; string UI dikumpulkan di file i18n agar bahasa Inggris bisa ditambah | Review |

---

## 8. User Stories dan Acceptance Criteria

Format acceptance criteria: *Given / When / Then*. Semua AC harus bisa diuji otomatis.

### Epic E1 — Menjelajah materi

**US-01** Sebagai pengunjung, saya ingin melihat daftar series per category agar bisa memilih materi.
- AC1: *Given* ada 4 series published dan 1 draft, *when* saya membuka `/series`, *then* tampil 4 kartu dan series draft tidak muncul.
- AC2: *Given* saya sudah login dan menyelesaikan 2 dari 5 lesson S3, *when* saya membuka `/series`, *then* kartu S3 menampilkan progress "40%".

**US-02** Sebagai pengunjung, saya ingin membuka lesson dan membaca materinya.
- AC1: *Given* lesson published, *when* saya membuka `/series/{s}/{l}`, *then* judul, konten, dan visualizer tampil dengan HTTP 200.
- AC2: *Given* konten lesson berisi `<script>alert(1)</script>`, *when* halaman dirender, *then* script tidak dieksekusi dan tampil sebagai teks atau dihapus.
- AC3: *Given* slug tidak ada, *then* respons HTTP 404 dengan halaman 404 Whipl.

**US-03** Sebagai pengunjung, saya ingin mencari lesson dengan kata kunci.
- AC1: *Given* lesson "Erosi" published, *when* saya mencari "erosi", *then* lesson tersebut muncul di 3 hasil teratas.

### Epic E2 — Visualizer bawaan

**US-04** Sebagai pelajar, saya ingin menjalankan algoritma langkah demi langkah.
- AC1: *Given* visualizer `morph.erosion` dengan input default 7×7 dan SE kotak 3×3, *when* saya menekan Step maju 3 kali, *then* indikator menunjukkan langkah 3 dari N, satu baris pseudocode ter-*highlight*, dan jendela 3×3 ter-*highlight* di grid padded.
- AC2: *When* saya menekan Play, *then* langkah maju otomatis sesuai kecepatan dan berhenti di langkah terakhir.
- AC3: *Given* langkah terakhir, *then* grid output sama dengan hasil fungsi referensi untuk input yang sama.
- AC4: *When* fokus berada di player dan saya menekan `→`, *then* langkah maju satu.

**US-05** Sebagai pelajar, saya ingin mengubah input agar bisa menguji kasus sendiri.
- AC1: *When* saya mengubah sel menjadi 300, *then* sel ditandai invalid, muncul pesan "Nilai 0–255", dan Play nonaktif.
- AC2: *When* saya menekan Acak, *then* matriks baru valid dibuat dan player kembali ke langkah 0.

**US-06** Sebagai pelajar, saya ingin melihat perbedaan korelasi dan konvolusi.
- AC1: *Given* kernel tidak simetris, *when* mode konvolusi dipilih, *then* ada langkah khusus yang menampilkan kernel sebelum dan sesudah diputar 180°.
- AC2: *Given* kernel simetris, *then* output korelasi dan konvolusi sama, dan narasi menyebutkan alasannya.

### Epic E3 — Playground

**US-07** Sebagai pelajar, saya ingin menjalankan kode Python saya sendiri dan melihatnya sebagai grid.
- AC1: *Given* kode yang membuat `img = np.array([[1,2],[3,4]])` lalu `img[0,0] = 9`, *when* Run, *then* langkah setelah assignment menampilkan sel (0,0) bernilai 9 dengan state `written`.
- AC2: *Given* kode loop `for y ...: for x ...:`, *then* sel `[y, x]` di setiap array 2D yang memuat indeks itu mendapat state `current`.
- AC3: *Given* `win = pad[y:y+3, x:x+3]`, *then* sel yang dicakup `win` di grid `pad` mendapat state `window`.
- AC4: *Given* `while True: pass`, *when* Run, *then* dalam ≤ 6 detik muncul pesan timeout dan Playground bisa dipakai lagi tanpa reload halaman.
- AC5: *Given* kode `import os; os.listdir('/')`, *then* tidak ada akses ke data pengguna atau jaringan (Pyodide memakai filesystem virtual dalam memori) dan tidak ada request jaringan keluar dari worker.
- AC6: *Given* syntax error di baris 3, *then* baris 3 ditandai di editor beserta pesan error.

**US-08** Sebagai pelajar yang login, saya ingin menyimpan snippet.
- AC1: *When* saya menyimpan snippet berjudul "Erosi v1", *then* snippet muncul paling atas di "Snippet Saya".
- AC2: *Given* snippet milik pengguna lain, *when* saya memanggil `GET /api/v1/me/snippets/{idLain}`, *then* respons 404 (bukan 403, agar keberadaan resource tidak bocor).

### Epic E4 — Akun & progress

**US-09** Sebagai pengunjung, saya ingin mendaftar dan login.
- AC1: *Given* email belum terdaftar dan password valid, *when* register, *then* akun dibuat, sesi aktif, dan cookie `whipl_sid` bersifat `HttpOnly; Secure; SameSite=Lax`.
- AC2: *Given* 5 kali login gagal untuk email yang sama dalam 15 menit, *then* percobaan ke-6 mendapat 429 dengan header `Retry-After`.
- AC3: *When* logout, *then* sesi dihapus di server dan cookie lama tidak bisa dipakai lagi.

**US-10** Sebagai pengguna, saya ingin mereset password.
- AC1: *When* saya meminta reset untuk email apa pun, *then* respons selalu 202 dengan pesan yang sama (anti-enumerasi).
- AC2: *Given* token reset sudah dipakai atau lebih dari 30 menit, *then* token ditolak.
- AC3: *Given* reset berhasil, *then* semua sesi lain milik pengguna itu dicabut.

**US-11** Sebagai pengguna, saya ingin menandai lesson selesai.
- AC1: *When* saya menandai selesai, *then* `PUT /me/progress/{lessonId}` mengembalikan 200 dan progress series bertambah.

### Epic E5 — CMS

**US-12** Sebagai author, saya ingin membuat lesson baru di series yang ada.
- AC1: *Given* role `author`, *when* saya membuat lesson dengan slug yang sudah dipakai di series yang sama, *then* 409 dengan pesan slug duplikat.
- AC2: *Given* konfigurasi visualization tidak sesuai JSON Schema visualizer type, *then* 422 beserta path field yang salah.
- AC3: *When* saya mempublikasikan lesson, *then* lesson tampil di situs publik dalam ≤ 60 detik dan tercatat di audit log.

**US-13** Sebagai learner, saya tidak boleh mengakses CMS.
- AC1: *Given* role `learner`, *when* memanggil endpoint `/api/v1/admin/*`, *then* 403; *when* membuka `/studio`, *then* diarahkan ke beranda.

**US-14** Sebagai admin, saya ingin mengubah role pengguna.
- AC1: *When* admin mengubah role pengguna A menjadi `author`, *then* audit log mencatat aktor, target, role lama, dan role baru.
- AC2: *Given* hanya ada satu admin, *when* admin itu menurunkan role dirinya sendiri, *then* 409.

---

## 9. Sitemap dan Information Architecture

```
/                              Beranda: value proposition, category & series unggulan, CTA "Mulai belajar"
├── /series                    Katalog semua series per category
│   └── /series/[seriesSlug]   Detail series: deskripsi, daftar lesson, progress
│       └── /series/[seriesSlug]/[lessonSlug]   Halaman lesson + visualizer
├── /playground                Playground kode sendiri
│   └── /playground?snippet=[id]
├── /search?q=                 Hasil pencarian
├── /login, /register, /forgot-password, /reset-password?token=
├── /me                        Dashboard: progress per series, lesson terakhir
│   ├── /me/snippets
│   └── /me/settings           Profil, password, hapus akun
├── /studio                    CMS (role author/admin)
│   ├── /studio/categories
│   ├── /studio/series, /studio/series/[id]
│   ├── /studio/lessons/[id]   Editor lesson + konfigurasi visualization
│   ├── /studio/users          (admin)
│   └── /studio/audit-logs     (admin)
├── /about, /privacy, /terms
└── 404, 500
```

**Navigasi utama:** Series · Playground · Cari · (Masuk | Avatar → Dashboard, Snippet, Pengaturan, Studio*, Keluar). *Studio hanya tampil untuk author/admin.

---

## 10. User Flow dan System Workflow

### 10.1 User flow: belajar satu lesson

```mermaid
flowchart TD
  classDef bw fill:#fff,stroke:#000,color:#000
  S([START]):::bw --> A[Buka /series]:::bw --> B[Pilih series]:::bw --> C[Pilih lesson]:::bw
  C --> D[Baca materi]:::bw --> E[Jalankan visualizer]:::bw --> F{Paham?}:::bw
  F -- Belum --> G[Ubah input, ulangi]:::bw --> E
  F -- Ya --> H[Coba tulis sendiri di Playground]:::bw --> I[Tandai selesai]:::bw --> Z([END]):::bw
```

### 10.2 System workflow: Playground

```mermaid
sequenceDiagram
  participant U as User
  participant UI as Playground UI (main thread)
  participant W as Python Worker (Pyodide)
  participant P as Player
  U->>UI: Klik Run & Visualize
  UI->>W: postMessage({code, limits})
  Note over UI: Timer 5 s dimulai
  W->>W: Muat Pyodide + NumPy (lazy, sekali)
  W->>W: compile() → sys.settrace(tracer) → exec()
  W-->>UI: {status: "ok" | "error" | "limit", frames[], stdout, error?}
  alt Timeout 5 s
    UI->>W: terminate()
    UI->>UI: Buat worker baru, tampilkan pesan timeout
  end
  UI->>P: load(frames)
  P-->>U: Grid, highlight baris, panel variabel
```

### 10.3 System workflow: publish lesson

```mermaid
sequenceDiagram
  participant A as Author (Studio)
  participant API as API (NestJS)
  participant DB as PostgreSQL
  participant R as Redis
  participant WEB as Web (Next.js)
  A->>API: POST /admin/lessons/{id}/publish (version)
  API->>API: RBAC, cek version, validasi konten & visualization
  API->>DB: UPDATE status, published_at, version+1 + INSERT audit_log (1 transaksi)
  API->>R: Invalidasi cache katalog
  API->>WEB: POST /api/revalidate (secret) paths
  WEB-->>A: Halaman publik ter-update ≤ 60 s
```

---

## 11. UI/UX Requirements

1. **Gaya visual:** bersih dan fokus pada grid. Latar terang, grid dengan garis tipis, angka monospace. Mode gelap tersedia dan mengikuti preferensi sistem.
2. **Warna state sel** (konsisten di semua visualizer, didefinisikan sebagai token di design system):

   | State | Arti | Warna + penanda non-warna |
   |---|---|---|
   | `current` | Piksel yang sedang diproses | Oranye + border tebal |
   | `window` | Cakupan jendela/kernel | Biru muda + border putus-putus |
   | `read` | Sel yang sedang dibaca | Kuning + titik di sudut |
   | `written` | Sel yang baru ditulis | Hijau + ikon ✓ kecil |
   | `match` / `mismatch` | Cek SE cocok / tidak cocok (morfologi) | Hijau / merah + ikon ✓ / ✕ |

3. **Layout lesson (desktop ≥ 1024 px):** konten teks di kolom kiri (maks. 70 karakter per baris), visualizer sticky di kolom kanan. **Mobile:** teks di atas, visualizer di bawah, kontrol player menempel di bawah layar.
4. **Layout player:** grid di tengah; pseudocode di samping (desktop) atau dalam tab (mobile); panel variabel dan narasi di bawah grid.
5. **Animasi:** transisi antar langkah ≤ 150 ms; dimatikan jika `prefers-reduced-motion`.
6. **Empty state:** "Snippet Saya" kosong → ajakan ke Playground; hasil pencarian kosong → saran kata kunci.
7. **Loading:** skeleton untuk katalog; progress bar unduhan Pyodide (MB terunduh) di Playground.
8. **Copywriting:** bahasa Indonesia baku tapi santai; istilah teknis tetap dalam bahasa Inggris dan dicetak miring di teks lesson.
9. **Komponen:** dibangun di atas primitive yang aksesibel (Radix UI / shadcn/ui) dengan design token di Tailwind.

---

## 12. Ringkasan Teknis (detail di dokumen lain)

| Area | Keputusan | Dokumen |
|---|---|---|
| Arsitektur | Monorepo (pnpm + Turborepo): `apps/web` (Next.js), `apps/api` (NestJS + Fastify), `packages/visualizer-engine`, `packages/shared` | `SYSTEM_ARCHITECTURE.md` |
| Data | PostgreSQL + Prisma, Redis (cache, sesi, rate limit) | `DATABASE_DESIGN.md` |
| API | REST `/api/v1`, JSON, error `application/problem+json` | `API_SPECIFICATION.md` |
| Eksekusi kode | Pyodide di Web Worker, **tidak ada eksekusi kode di server** | `SYSTEM_ARCHITECTURE.md` §5 |
| Auth | Sesi server-side di Redis + cookie HttpOnly, Argon2id, RBAC 3 role | `SECURITY_GUIDELINES.md` |
| Infra | Saat ini: Docker Compose lokal (Nginx + TLS mkcert + 2 replika web/api + PostgreSQL + Redis). Ditunda: Cloudflare, managed PostgreSQL & Redis, staging/production cloud | `DEPLOYMENT_GUIDE.md` §0 |
| Observability | Log JSON (pino) → Loki, metrik → Prometheus/Grafana, error → Sentry | `SYSTEM_ARCHITECTURE.md` §9 |
| CI/CD | Saat ini: GitHub Actions (CI + release tag yang menguji stack production-like). Ditunda: deploy otomatis ke staging/production cloud | `DEPLOYMENT_GUIDE.md` §6 |
| Testing | Vitest, Supertest, Playwright, k6, OWASP ZAP | `DEVELOPMENT_GUIDELINES.md` §5 |

## 13. Development Roadmap dan Milestones

| Milestone | Isi (Phase di `IMPLEMENTATION_ROADMAP.md`) | Kriteria selesai |
|---|---|---|
| M1 — Fondasi | Phase 1–3 | Stack lokal (web, api, db, redis, nginx) jalan; CI hijau; migrasi dan seed berjalan |
| M2 — Akun | Phase 4 | Register/login/logout/reset lolos test integrasi |
| M3 — Engine | Phase 5 | Semua plugin visualizer MVP lolos test kesetaraan referensi |
| M4 — Konten | Phase 6–8 | API lengkap; katalog → lesson → visualizer berjalan di browser |
| M5 — Playground | Phase 9 | Playground sesuai US-07 dan US-08 |
| M6 — CMS | Phase 10 | Author mempublikasikan lesson baru tanpa deploy (objektif O3) |
| M7 — Hardening | Phase 11–12 | Security test, load test, dan performance budget lolos |
| M8 — Local production | Phase 13–14 | Stack production-like lokal di `https://whipl.localhost` dengan blue-green, monitoring, alert, dan backup yang sudah di-drill |

## 14. Risiko dan Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Ukuran Pyodide besar (± 10–15 MB dengan NumPy) | Playground lambat dimuat pertama kali | Lazy load hanya di Playground, self-host di CDN dengan cache `immutable`, progress bar unduhan |
| `sys.settrace` memperlambat eksekusi | Kode besar timeout | Batas 2.000 langkah, snapshot array hanya untuk ≤ 400 elemen, anjuran matriks kecil di UI |
| Hasil visualizer bawaan salah | Pengguna belajar konsep keliru | Setiap visualizer diuji terhadap implementasi referensi (property-based test dengan input acak) |
| Penyalahgunaan endpoint auth (brute force, credential stuffing) | Akun diambil alih | Rate limit di Nginx dan aplikasi, lockout bertahap, Cloudflare WAF |
| Pemilik proyek seorang diri (bus factor 1) | Pengembangan terhenti | Dokumentasi ini, ADR, dan konvensi ketat agar mudah diambil alih |

## 15. Glosarium

- **Frame:** satu langkah eksekusi yang direkam (baris aktif, variabel, grid, state sel).
- **Visualizer type:** modul kode yang menghasilkan frame untuk satu algoritma (mis. `morph.erosion`).
- **Visualization:** pemakaian visualizer type di sebuah lesson dengan konfigurasi tertentu.
- **SE (Structuring Element):** matriks kecil yang menentukan tetangga mana yang dicek dalam operasi morfologi.
