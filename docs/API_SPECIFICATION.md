# API_SPECIFICATION — Whipl

> REST · JSON · Base URL: `https://whipl.localhost/api/v1` (saat ini, lokal; nanti `https://whipl.app/api/v1`) (same-origin dengan web) · Kontrak skema ada di `packages/shared/src/schemas/*` (zod). Dokumen ini dan skema zod harus selalu sinkron. OpenAPI 3.1 dihasilkan otomatis dari skema ke `/api/v1/docs` (hanya di development; dimatikan di local-prod dan production).

---

## 1. Konvensi

| Aspek | Aturan |
|---|---|
| Format | `Content-Type: application/json; charset=utf-8`. Field memakai `camelCase` |
| Waktu | ISO 8601 UTC, mis. `2026-12-07T13:00:00.000Z` |
| ID | UUID string |
| Versioning | Prefix `/v1`. Perubahan yang tidak kompatibel → `/v2`; `/v1` tetap hidup minimal 6 bulan |
| Autentikasi | Cookie sesi `whipl_sid` (HttpOnly). Tidak ada bearer token untuk klien web |
| CSRF | Semua method selain GET/HEAD/OPTIONS wajib mengirim header `X-CSRF-Token` yang nilainya didapat dari `GET /auth/csrf` (double-submit, terikat ke sesi). Jika tidak cocok → 403 `csrf_invalid`. Pengecualian: `/telemetry/*` (laporan CSP dikirim browser tanpa header kustom; endpoint ini tidak mengubah data pengguna dan dibatasi rate limit) |
| Pagination | Cursor: `?limit=20&cursor=<opaque>`. Respons: `{ "items": [...], "nextCursor": "..." \| null }`. `limit` maks. 100 |
| Request ID | Setiap respons menyertakan `X-Request-Id` |
| Idempotensi | PUT dan DELETE bersifat idempoten. POST pembuatan snippet menerima header opsional `Idempotency-Key` (disimpan 24 jam di Redis) |
| Caching | Endpoint publik: `Cache-Control: public, max-age=0, s-maxage=60` + `ETag`. Endpoint privat: `no-store` |

## 2. Format Error (RFC 9457 `application/problem+json`)

```json
{
  "type": "https://whipl.app/errors/validation_failed",
  "title": "Validasi gagal",
  "status": 422,
  "code": "validation_failed",
  "detail": "Beberapa field tidak valid.",
  "errors": [{ "path": "config.threshold", "message": "Harus antara 0 dan 255" }],
  "requestId": "01JF..."
}
```

| HTTP | `code` | Kapan |
|---|---|---|
| 400 | `bad_request` | JSON rusak, parameter query tidak dikenal |
| 401 | `unauthenticated`, `invalid_credentials` | Tidak ada sesi atau sesi kedaluwarsa; email/password salah saat login |
| 403 | `forbidden`, `csrf_invalid`, `account_disabled` | Role tidak cukup, CSRF atau `Origin` salah, akun dinonaktifkan |
| 404 | `not_found` | Resource tidak ada **atau bukan milik pengguna** |
| 409 | `conflict`, `slug_taken`, `version_conflict`, `last_admin` | Konflik keadaan |
| 413 | `payload_too_large` | Body > 256 KB |
| 422 | `validation_failed`, `quota_exceeded`, `token_invalid`, `unknown_visualizer` | Gagal validasi zod atau aturan bisnis; token reset tidak valid; visualizer type tidak terdaftar |
| 429 | `rate_limited` | Disertai header `Retry-After` |
| 500 | `internal_error` | Tidak menampilkan detail internal |
| 503 | `unavailable` | Readiness gagal atau sedang maintenance |

## 3. Role dan Akses

| Role | Akses |
|---|---|
| Publik (tanpa sesi) | Endpoint katalog, lesson, pencarian, auth |
| `learner` | + `/me/*` |
| `author` | + `/admin/categories`, `/admin/series`, `/admin/lessons`, `/admin/visualizations` |
| `admin` | + `/admin/users`, `/admin/audit-logs` |

---

## 4. Endpoint

Notasi: 🔓 publik · 🔐 perlu sesi · ✍️ author+ · 🛡️ admin · *CSRF* = wajib header CSRF.

### 4.1 Health & telemetry

| Method | Path | Akses | Keterangan |
|---|---|---|---|
| GET | `/health/live` | 🔓 | `200 {"status":"ok"}` jika proses hidup |
| GET | `/health/ready` | 🔓 | Cek DB dan Redis. `200` atau `503 {"status":"degraded","checks":{...}}` |
| GET | `/metrics` | internal | Format Prometheus. **Diblok di Nginx** untuk traffic publik; hanya dari jaringan internal |
| POST | `/telemetry/vitals` | 🔓 | `{name, value, page}`, sampling di client, rate limit 30/menit per IP. `204` |
| POST | `/telemetry/csp` | 🔓 | Laporan pelanggaran CSP (`application/csp-report` / `application/reports+json`), rate limit 30/menit per IP, disimpan ke log. `204` |

### 4.2 Auth

**GET `/auth/csrf`** 🔓 → `200 {"csrfToken":"..."}`. Membuat sesi anonim jika belum ada, untuk mengikat token. Token = HMAC(`CSRF_SECRET`, sid), sehingga **berubah setiap kali id sesi dirotasi**: setelah register/login, klien memanggil endpoint ini lagi sebelum request tulis berikutnya.

**POST `/auth/register`** 🔓 *CSRF*

```json
// request
{ "email": "kadek@example.com", "password": "minimal10karakter", "displayName": "Kadek" }
// 201
{ "user": { "id": "...", "email": "kadek@example.com", "displayName": "Kadek", "role": "learner", "createdAt": "..." } }
```

Error: `409 conflict` (email sudah terdaftar; pesan netral "Tidak dapat mendaftar dengan email ini"), `422`, `429` (5/jam per IP). Sesi baru dibuat dengan **id sesi baru** (mencegah *session fixation*).

**POST `/auth/login`** 🔓 *CSRF* · `{ "email", "password" }` → `200 { "user": {...} }`
Error: `401 invalid_credentials` (pesan generik), `403 account_disabled`, `429`. Sesi lama dibuang dan id sesi dibuat ulang.

**POST `/auth/logout`** 🔐 *CSRF* → `204`. Menghapus sesi di Redis dan mengosongkan cookie.

**POST `/auth/logout-all`** 🔐 *CSRF* → `204`. Mencabut semua sesi pengguna.

**GET `/auth/me`** 🔐 → `200 { "user": {...} }` atau `401`.

**POST `/auth/password/forgot`** 🔓 *CSRF* · `{ "email" }` → selalu `202 {"message":"Jika email tersebut terdaftar, tautan reset password sudah dikirim."}`. Rate limit 3/jam per email dan 10/jam per IP.

**POST `/auth/password/reset`** 🔓 *CSRF* · `{ "token", "newPassword" }` → `204`. Error `422 token_invalid` (kedaluwarsa, sudah dipakai, atau tidak dikenal). Saat berhasil, semua sesi pengguna dicabut.

### 4.3 Katalog (publik)

**GET `/categories`** 🔓 → `200 { "items": [{ "id", "slug", "name", "description", "orderIndex" }] }`

**GET `/series?category={slug}`** 🔓

```json
{ "items": [{
  "id": "...", "slug": "morphological-image-processing", "title": "Morphological Image Processing",
  "summary": "...", "difficulty": "intermediate", "lessonCount": 5,
  "category": { "slug": "pengolahan-citra-digital", "name": "Pengolahan Citra Digital" },
  "progress": { "completed": 2, "total": 5 }
}]}
```

`progress` hanya ada bila ada sesi. Respons dengan `progress` tidak boleh di-cache publik: Next.js mengambil versi tanpa sesi untuk ISR, lalu client mengambil progress terpisah lewat `/me/progress`.

**GET `/series/{seriesSlug}`** 🔓 → detail series + `lessons: [{ id, slug, title, summary, orderIndex, estimatedMinutes }]`. 404 jika bukan `published`.

**GET `/series/{seriesSlug}/lessons/{lessonSlug}`** 🔓

```json
{
  "id": "...", "slug": "erosi", "title": "Erosi", "summary": "...",
  "contentMd": "## Apa itu erosi ...",
  "estimatedMinutes": 20,
  "series": { "slug": "...", "title": "..." },
  "visualizations": [{
    "id": "...", "visualizerType": "morph.erosion", "visualizerVersion": 1,
    "title": "Erosi dengan SE kotak 3×3",
    "config": { "image": [[0,0,1]], "se": [[1,1,1],[1,1,1],[1,1,1]], "padding": "zero" }
  }],
  "prev": { "slug": "...", "title": "..." }, "next": null
}
```

**GET `/search?q={kata}&limit=10`** 🔓 · `q` 2–100 karakter → `{ "items": [{ "lessonSlug", "seriesSlug", "title", "snippet" }] }`. `snippet` berasal dari `ts_headline` dan di-escape sebagai teks, highlight dikirim sebagai offset (bukan HTML).

### 4.4 Data pengguna (`/me`)

| Method | Path | Akses | Body / Respons |
|---|---|---|---|
| GET | `/me/progress` | 🔐 | `{ "lessons": [{ "lessonId", "status", "completedAt" }], "series": [{ "seriesId", "completed", "total" }] }` |
| PUT | `/me/progress/{lessonId}` | 🔐 *CSRF* | `{ "status": "in_progress" \| "completed" }` → `200`. Turun dari `completed` ke `in_progress` diabaikan (tetap 200). Lesson tidak published → 404 |
| DELETE | `/me/progress/{lessonId}` | 🔐 *CSRF* | Reset progress → `204` |
| GET | `/me/snippets?limit&cursor` | 🔐 | List `{ id, title, lessonId, updatedAt }` (tanpa `code`) |
| POST | `/me/snippets` | 🔐 *CSRF* | `{ "title", "code", "lessonId"? }` → `201 {snippet}`. `422 quota_exceeded` bila > 200. Rate limit 60/menit |
| GET | `/me/snippets/{id}` | 🔐 | `{ id, title, code, lessonId, createdAt, updatedAt }`. Milik orang lain → 404 |
| PATCH | `/me/snippets/{id}` | 🔐 *CSRF* | `{ "title"?, "code"? }` → `200` |
| DELETE | `/me/snippets/{id}` | 🔐 *CSRF* | `204` |
| PATCH | `/me/profile` | 🔐 *CSRF* | `{ "displayName" }` → `200` |
| POST | `/me/password` | 🔐 *CSRF* | `{ "currentPassword", "newPassword" }` → `204`; mencabut sesi lain |
| DELETE | `/me` | 🔐 *CSRF* | `{ "password" }` → `204`; hapus akun dan semua sesi |

### 4.5 Admin & author (`/admin`)

Semua endpoint tulis di bawah `/admin` menulis audit log.

| Method | Path | Akses | Keterangan |
|---|---|---|---|
| GET | `/admin/categories` | ✍️ | Termasuk yang kosong |
| POST | `/admin/categories` | ✍️ *CSRF* | `{ slug, name, description?, orderIndex }` → 201 / 409 `slug_taken` |
| PATCH | `/admin/categories/{id}` | ✍️ *CSRF* | Partial update |
| DELETE | `/admin/categories/{id}` | 🛡️ *CSRF* | 409 jika masih punya series |
| GET | `/admin/series?status=&categoryId=&cursor=` | ✍️ | Semua status |
| POST | `/admin/series` | ✍️ *CSRF* | `{ categoryId, slug, title, summary, descriptionMd, difficulty, orderIndex }` → status `draft` |
| GET | `/admin/series/{id}` | ✍️ | Termasuk daftar lesson semua status |
| PATCH | `/admin/series/{id}` | ✍️ *CSRF* | Wajib `version` → 409 `version_conflict` jika berbeda |
| POST | `/admin/series/{id}/publish` | ✍️ *CSRF* | `{ version }`. Syarat: ≥ 1 lesson published |
| POST | `/admin/series/{id}/archive` | ✍️ *CSRF* | `{ version }` |
| POST | `/admin/series/{id}/lessons/reorder` | ✍️ *CSRF* | `{ "lessonIds": [...] }` urutan baru, dalam satu transaksi |
| POST | `/admin/lessons` | ✍️ *CSRF* | `{ seriesId, slug, title, summary, contentMd, estimatedMinutes }` |
| GET | `/admin/lessons/{id}` | ✍️ | Termasuk visualization |
| PATCH | `/admin/lessons/{id}` | ✍️ *CSRF* | Wajib `version` |
| POST | `/admin/lessons/{id}/publish` | ✍️ *CSRF* | `{ version }`. Syarat: `contentMd` tidak kosong dan semua config visualization valid. Memicu invalidasi cache dan revalidation web |
| POST | `/admin/lessons/{id}/archive` | ✍️ *CSRF* | `{ version }` |
| GET | `/admin/visualizer-types` | ✍️ | `[{ type, version, title, configJsonSchema, defaultConfig }]` dari registry engine, dipakai form CMS |
| POST | `/admin/lessons/{id}/visualizations` | ✍️ *CSRF* | `{ visualizerType, title, config, orderIndex }`. Error `422` dengan path field jika config tidak lolos `configSchema`; `422 unknown_visualizer` |
| PATCH | `/admin/visualizations/{id}` | ✍️ *CSRF* | Config divalidasi ulang |
| DELETE | `/admin/visualizations/{id}` | ✍️ *CSRF* | `204` |
| GET | `/admin/users?q=&role=&cursor=` | 🛡️ | `{ id, email, displayName, role, status, createdAt, lastLoginAt }` |
| PATCH | `/admin/users/{id}` | 🛡️ *CSRF* | `{ role?, status? }`. Error `409 last_admin`. Mencabut semua sesi target |
| GET | `/admin/audit-logs?actorId=&action=&from=&to=&cursor=` | 🛡️ | Cursor pagination, urutan terbaru dulu |

### 4.6 Revalidation (internal, di web)

**POST `https://web/api/revalidate`** dipanggil oleh API dengan header `X-Revalidate-Secret` dan body `{ "tags": ["lesson:<id>", "series:<slug>"], "paths": ["/series/<slug>"] }`. Route ini **diblok untuk publik di Nginx**; hanya dapat diakses lewat jaringan internal Docker.

---

## 5. Batasan Ukuran dan Rate Limit

| Endpoint | Batas |
|---|---|
| Semua body | ≤ 256 KB (Nginx + Fastify `bodyLimit`) |
| `POST /auth/login` | 5 gagal/15 menit per email+IP; 20/menit per IP di Cloudflare |
| `POST /auth/register` | 5/jam per IP |
| `POST /auth/password/forgot` | 3/jam per email, 10/jam per IP |
| `/me/snippets` tulis | 60/menit per pengguna |
| Lainnya di `/api` | 20 req/s per IP (burst 40) di Nginx |
