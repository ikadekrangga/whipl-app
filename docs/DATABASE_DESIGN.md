# DATABASE_DESIGN — Whipl

> PostgreSQL 17 · ORM: Prisma · Semua waktu `timestamptz` (UTC) · Primary key UUID v7 (urut waktu, index-friendly) kecuali `audit_logs`.

---

## 1. Entity Relationship Diagram

```mermaid
erDiagram
  USERS ||--o{ USER_IDENTITIES : has
  USERS ||--o{ PASSWORD_RESET_TOKENS : requests
  USERS ||--o{ LESSON_PROGRESS : tracks
  USERS ||--o{ SNIPPETS : owns
  USERS ||--o{ AUDIT_LOGS : performs
  CATEGORIES ||--o{ SERIES : groups
  SERIES ||--o{ LESSONS : contains
  LESSONS ||--o{ VISUALIZATIONS : embeds
  LESSONS ||--o{ LESSON_PROGRESS : "is tracked in"
  LESSONS ||--o{ SNIPPETS : "optional context"

  USERS {
    uuid id PK
    citext email UK
    text password_hash
    text display_name
    user_role role
    user_status status
    timestamptz email_verified_at
    timestamptz last_login_at
    timestamptz created_at
    timestamptz updated_at
  }
  USER_IDENTITIES {
    uuid id PK
    uuid user_id FK
    text provider
    text provider_subject
    timestamptz created_at
  }
  PASSWORD_RESET_TOKENS {
    uuid id PK
    uuid user_id FK
    text token_hash UK
    timestamptz expires_at
    timestamptz used_at
    inet request_ip
    timestamptz created_at
  }
  CATEGORIES {
    uuid id PK
    text slug UK
    text name
    text description
    int order_index
    timestamptz created_at
    timestamptz updated_at
  }
  SERIES {
    uuid id PK
    uuid category_id FK
    text slug UK
    text title
    text summary
    text description_md
    difficulty difficulty
    int order_index
    content_status status
    int version
    timestamptz published_at
    uuid created_by FK
    uuid updated_by FK
    timestamptz created_at
    timestamptz updated_at
  }
  LESSONS {
    uuid id PK
    uuid series_id FK
    text slug
    text title
    text summary
    text content_md
    int order_index
    int estimated_minutes
    content_status status
    int version
    tsvector search_vector
    timestamptz published_at
    uuid created_by FK
    uuid updated_by FK
    timestamptz created_at
    timestamptz updated_at
  }
  VISUALIZATIONS {
    uuid id PK
    uuid lesson_id FK
    text visualizer_type
    int visualizer_version
    text title
    jsonb config
    int order_index
    timestamptz created_at
    timestamptz updated_at
  }
  LESSON_PROGRESS {
    uuid user_id PK, FK
    uuid lesson_id PK, FK
    progress_status status
    timestamptz started_at
    timestamptz completed_at
    timestamptz updated_at
  }
  SNIPPETS {
    uuid id PK
    uuid user_id FK
    uuid lesson_id FK
    text title
    text code
    snippet_visibility visibility
    timestamptz created_at
    timestamptz updated_at
  }
  AUDIT_LOGS {
    bigint id PK
    uuid actor_id FK
    text action
    text entity_type
    text entity_id
    jsonb metadata
    inet ip
    text user_agent
    text request_id
    timestamptz created_at
  }
```

---

## 2. Enum

| Enum | Nilai |
|---|---|
| `user_role` | `learner`, `author`, `admin` |
| `user_status` | `active`, `disabled` |
| `content_status` | `draft`, `published`, `archived` |
| `difficulty` | `beginner`, `intermediate`, `advanced` |
| `progress_status` | `in_progress`, `completed` |
| `snippet_visibility` | `private`, `unlisted` (unlisted baru dipakai di v1.1) |

---

## 3. Definisi Tabel dan Aturan

### 3.1 `users`

| Kolom | Tipe | Aturan |
|---|---|---|
| `id` | uuid | PK, UUID v7 dibuat aplikasi |
| `email` | citext | NOT NULL, UNIQUE, maks. 254 karakter, dinormalisasi (trim + lowercase) |
| `password_hash` | text | NULL hanya untuk akun yang murni OAuth (v1.1). Format Argon2id (PHC string) |
| `display_name` | text | NOT NULL, 2–50 karakter (CHECK) |
| `role` | user_role | NOT NULL, default `learner` |
| `status` | user_status | NOT NULL, default `active` |
| `email_verified_at` | timestamptz | NULL |
| `last_login_at` | timestamptz | NULL |
| `created_at`, `updated_at` | timestamptz | NOT NULL, default `now()` |

**Hapus akun:** hard delete baris `users`. `lesson_progress`, `snippets`, `user_identities`, dan `password_reset_tokens` ikut terhapus (`ON DELETE CASCADE`). `audit_logs.actor_id` diset NULL (`ON DELETE SET NULL`), lalu email di metadata audit dihapus oleh job pembersih.

### 3.2 `user_identities` (disiapkan untuk OAuth v1.1)

UNIQUE (`provider`, `provider_subject`); FK `user_id` → `users.id` ON DELETE CASCADE.

### 3.3 `password_reset_tokens`

- Yang disimpan hanya **SHA-256 dari token**, bukan token aslinya. Token asli (32 byte acak, base64url) hanya dikirim lewat email.
- `expires_at = created_at + 30 menit`. `used_at` diisi saat dipakai. Token yang sudah dipakai atau kedaluwarsa ditolak.
- Saat token baru dibuat, token lama milik pengguna yang sama ditandai kedaluwarsa.
- Job harian menghapus token berumur > 24 jam.

### 3.4 `categories`

`slug` UNIQUE dengan CHECK `slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'` dan panjang ≤ 80. `order_index` ≥ 0.

### 3.5 `series`

- `slug` UNIQUE global (URL `/series/{slug}`), CHECK pola slug yang sama.
- FK `category_id` → `categories.id` **ON DELETE RESTRICT** (category yang masih punya series tidak bisa dihapus).
- `version` dipakai untuk optimistic locking: setiap UPDATE menyertakan `WHERE id = $1 AND version = $2` dan `version = version + 1`. Jika 0 baris berubah → 409.
- `published_at` diisi saat pertama kali dipublikasikan.
- `created_by`/`updated_by` → `users.id` ON DELETE SET NULL.

### 3.6 `lessons`

- UNIQUE (`series_id`, `slug`).
- UNIQUE (`series_id`, `order_index`) **DEFERRABLE INITIALLY DEFERRED** agar penukaran urutan dalam satu transaksi tidak melanggar constraint. Prisma belum mendukung constraint deferrable, jadi dibuat dengan raw SQL di file migrasi. Di `schema.prisma` constraint ini tetap ditulis sebagai `@@unique([seriesId, orderIndex])` (nama sama) agar `prisma migrate diff` tidak melihat selisih.
- FK `series_id` → `series.id` ON DELETE RESTRICT.
- `content_md` maks. 100.000 karakter (CHECK).
- `estimated_minutes` 1–240.
- `search_vector` adalah **generated column**:

  ```sql
  search_vector tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce(title,'')), 'A') ||
    setweight(to_tsvector('simple', coalesce(summary,'')), 'B') ||
    setweight(to_tsvector('simple', coalesce(content_md,'')), 'C')
  ) STORED
  ```

  Konfigurasi `simple` dipakai karena PostgreSQL tidak menyediakan stemmer bahasa Indonesia. Pencarian awalan memakai `to_tsquery('simple', 'eros:*')`.

### 3.7 `visualizations`

- FK `lesson_id` → `lessons.id` ON DELETE CASCADE.
- `visualizer_type` harus ada di registry engine. Ini divalidasi di aplikasi, bukan di DB, karena registry adalah kode.
- `config` (JSONB) **wajib lolos** `configSchema` plugin di API sebelum disimpan. Ukuran maks. 32 KB (CHECK `pg_column_size(config) <= 32768`).
- `visualizer_version` menyimpan versi skema plugin saat config disimpan, sehingga config lama bisa dimigrasi bila skema plugin berubah.
- UNIQUE (`lesson_id`, `order_index`).

### 3.8 `lesson_progress`

- PK komposit (`user_id`, `lesson_id`). Upsert dengan `ON CONFLICT`.
- Status hanya boleh naik `in_progress` → `completed` lewat API biasa. Reset ke awal hanya lewat endpoint khusus.
- FK ke `users` dan `lessons` ON DELETE CASCADE.

### 3.9 `snippets`

- `title` 1–100 karakter; `code` maks. 20.000 karakter (CHECK `char_length(code) <= 20000`).
- Kuota 200 snippet per pengguna ditegakkan di service dalam satu transaksi (READ COMMITTED): `SELECT … FROM users … FOR UPDATE` mengunci baris user, lalu `count(*)` dan insert. Request paralel milik pengguna yang sama mengantre di lock itu, jadi `count` selalu melihat insert yang sudah commit.
- FK `lesson_id` ON DELETE SET NULL.

### 3.10 `audit_logs`

- `id` bigint identity, **append-only**. Role DB aplikasi hanya punya hak `INSERT, SELECT` pada tabel ini (tanpa `UPDATE/DELETE`). Pembersihan retensi dijalankan oleh role maintenance terpisah.
- `action` memakai format `domain.verb`, misalnya `lesson.publish`, `user.role_change`, `auth.login_failed`, `auth.password_reset`.
- `metadata` berisi data sebelum/sesudah yang relevan, **tanpa** password, token, atau isi kode.
- Retensi 365 hari.

---

## 4. Index

| Tabel | Index | Untuk query |
|---|---|---|
| `users` | UNIQUE `email` | Login |
| `series` | (`status`, `category_id`, `order_index`) | Katalog publik |
| `lessons` | (`series_id`, `status`, `order_index`) | Daftar lesson di series |
| `lessons` | GIN (`search_vector`) WHERE `status='published'` | Pencarian |
| `visualizations` | (`lesson_id`, `order_index`) | Render lesson |
| `lesson_progress` | (`user_id`, `updated_at` DESC) | Dashboard "lanjutkan belajar" |
| `snippets` | (`user_id`, `updated_at` DESC, `id`) | Daftar snippet (cursor) |
| `password_reset_tokens` | UNIQUE `token_hash`; (`user_id`) | Verifikasi token |
| `audit_logs` | (`created_at` DESC, `id`); (`actor_id`, `created_at` DESC); (`entity_type`, `entity_id`) | Filter audit |

Aturan: setiap query baru di repository wajib dicek dengan `EXPLAIN ANALYZE` pada data seed besar (Task T12.2) dan tidak boleh melakukan *seq scan* pada tabel yang berpotensi > 10.000 baris.

---

## 5. Data di Redis (bukan PostgreSQL)

| Key | Isi | TTL |
|---|---|---|
| `sess:{sha256(sid)}` | JSON `{userId, role, createdAt, lastSeenAt, ip, uaHash}` | Idle 7 hari (diperpanjang setiap request, maks. sekali per 5 menit); absolut 30 hari dicek dari `createdAt` |
| `user_sess:{userId}` | SET berisi hash sid milik pengguna | Mengikuti sesi; dipakai untuk "logout semua perangkat" dan pencabutan saat reset password atau ganti role |
| `rl:{scope}:{key}` | Sorted set sliding window | Sesuai jendela |
| `cache:*` | Cache katalog/lesson | 10 menit |
| `bull:*` | Antrean BullMQ | Dikelola BullMQ |

Perubahan role atau status pengguna → semua sesinya dicabut, sehingga hak akses baru berlaku saat login berikutnya.

---

## 6. Migrasi

- Semua perubahan skema lewat `prisma migrate dev` (lokal), yang menghasilkan file SQL di `apps/api/prisma/migrations/`. File migrasi **di-commit dan tidak pernah diedit** setelah di-merge.
- Fitur yang tidak didukung Prisma (constraint deferrable, generated column, CHECK, partial index, citext) ditambahkan sebagai SQL manual di file migrasi yang sama, lalu didokumentasikan di komentar `schema.prisma`.
- **Deploy:** `prisma migrate deploy` dijalankan sebagai **job terpisah sebelum** container baru menerima traffic, memakai **role DB migrasi** (punya DDL). Container aplikasi memakai **role aplikasi** (hanya DML).
- **Expand–contract** untuk perubahan yang tidak kompatibel: (1) tambah kolom/tabel baru, (2) deploy kode yang menulis ke keduanya, (3) backfill, (4) deploy kode yang hanya membaca yang baru, (5) hapus yang lama di rilis berikutnya. Kolom tidak pernah di-rename atau di-drop dalam rilis yang sama dengan perubahan kode.

---

## 7. Seed

`apps/api/prisma/seed.ts` bersifat **idempoten** (upsert berdasarkan slug) dan berisi:

- 2 category, 4 series, 16 lesson, serta visualization dengan config default sesuai PRD §5.2. Isi Markdown lesson berupa teks singkat yang layak tampil.
- Pengguna dev: `admin@whipl.local`, `author@whipl.local`, `learner@whipl.local`. Password dibaca dari env `SEED_DEFAULT_PASSWORD`. Pengguna dev **hanya dibuat jika `NODE_ENV !== 'production'`**.
- Script terpisah `seed:large` untuk uji performa: 50 series, 2.000 lesson, 10.000 pengguna, dan 200.000 baris progress.

---

## 8. Keamanan Database

- Koneksi wajib TLS (`sslmode=verify-full` dengan CA dari provider).
- Database managed hanya menerima koneksi dari IP/VPC Droplet aplikasi (trusted sources).
- Tiga role: `whipl_migrator` (DDL, hanya dipakai CI/CD saat migrasi), `whipl_app` (DML, tanpa DDL, tanpa UPDATE/DELETE pada `audit_logs`), dan `whipl_readonly` (untuk analitik/debug).
- Semua query lewat Prisma atau `$queryRaw` tagged template (otomatis terparameterisasi). `$queryRawUnsafe` **dilarang** (dicek dengan ESLint rule).
