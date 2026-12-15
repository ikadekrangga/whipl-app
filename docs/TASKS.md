# TASKS — Whipl

> Daftar task untuk Claude Code. **One Task at a Time.** Baca `CLAUDE.md` dan `IMPLEMENTATION_ROADMAP.md` §1 sebelum mulai.
>
> Status: `[ ]` belum · `[~]` sedang dikerjakan · `[x]` selesai (tambahkan tanggal + ringkasan validasi satu baris).
> Setiap task memiliki: ID, Nama, Depends on, Objective, Scope, Technical Requirements, Expected Files, Implementation Instructions, Testing Requirements, Acceptance Criteria, dan Definition of Done.
> **DoD global** (`DEVELOPMENT_GUIDELINES.md` §6) berlaku untuk **semua** task, ditambah DoD spesifik di masing-masing task.

---

## Phase 1 — Project Foundation & Repository Setup

### T1.1 — Inisialisasi monorepo
- **Status:** [x] 2026-12-07 — pnpm verify hijau; install --frozen-lockfile bersih sukses; tanpa ^/~; .env* diabaikan kecuali .env.example
- **Depends on:** —
- **Objective:** Membuat kerangka monorepo pnpm + Turborepo dengan konfigurasi TypeScript bersama.
- **Scope:** Termasuk: root `package.json`, workspace, Turborepo, `packages/config` (tsconfig/eslint/prettier bersama), `.nvmrc`, `.editorconfig`, `.gitignore`. Tidak termasuk: kode aplikasi.
- **Technical Requirements:** Node LTS aktif terbaru; pnpm via `packageManager` (dipasang global dengan npm, karena corepack tidak dibundel sejak Node 25); versi dependency dikunci persis (tanpa `^`/`~`, set `save-exact=true` di `.npmrc`); TS strict (`DEVELOPMENT_GUIDELINES.md` §3.1).
- **Expected Files:** `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `.npmrc`, `.nvmrc`, `.editorconfig`, `.gitignore`, `packages/config/{tsconfig.base.json,eslint.config.js,prettier.config.js,package.json}`.
- **Implementation Instructions:** 1) Inisialisasi workspace `apps/*` dan `packages/*`. 2) Definisikan pipeline turbo `build`, `lint`, `typecheck`, `test`, `dev` beserta dependensi dan output cache. 3) Buat script root sesuai `DEVELOPMENT_GUIDELINES.md` §2, termasuk `verify`. 4) ESLint flat config dengan `typescript-eslint` strict, `eslint-plugin-boundaries` (aturan di `SYSTEM_ARCHITECTURE.md` §4.3), dan `no-restricted-properties` untuk `$queryRawUnsafe`/`$executeRawUnsafe`.
- **Testing Requirements:** `pnpm install --frozen-lockfile` sukses di direktori bersih; `pnpm lint` dan `pnpm typecheck` berjalan (boleh tanpa target).
- **Acceptance Criteria:** (1) `pnpm verify` keluar dengan kode 0; (2) tidak ada versi dependency dengan `^`/`~`; (3) `.gitignore` mengabaikan `.env*` kecuali `.env.example`.
- **Definition of Done:** DoD global + versi Node/pnpm terpilih dicatat di `README.md`.

### T1.2 — Tooling kualitas kode, Git hooks, dan dokumen proyek
- **Status:** [x] 2026-12-07 — commit `asal` ditolak commitlint; AWS key palsu ditolak gitleaks; 5 ADR ada; pnpm verify hijau
- **Depends on:** T1.1
- **Objective:** Menegakkan konvensi commit, format, dan pencegahan bocornya secret sejak commit pertama.
- **Scope:** lefthook, commitlint, gitleaks, template PR/issue, `README.md`, ADR awal. Tidak termasuk CI (T1.4).
- **Technical Requirements:** Conventional Commits; hook pre-commit menjalankan prettier dan eslint pada file staged serta `gitleaks protect --staged`; hook commit-msg menjalankan commitlint.
- **Expected Files:** `lefthook.yml`, `commitlint.config.js`, `.gitleaks.toml`, `.github/pull_request_template.md`, `.github/ISSUE_TEMPLATE/{bug,task}.md`, `README.md`, `docs/adr/0001..0005-*.md` (`SYSTEM_ARCHITECTURE.md` §14), `CODEOWNERS`.
- **Implementation Instructions:** 1) Pasang dan konfigurasi tool. 2) Template PR memuat Task ID, ringkasan, cara uji, dan checklist keamanan (`SECURITY_GUIDELINES.md` §15). 3) Tulis 5 ADR singkat (Konteks, Keputusan, Konsekuensi, Alternatif) berdasarkan dokumen arsitektur.
- **Testing Requirements:** Commit dengan pesan `asal` ditolak; commit file berisi string seperti AWS key palsu ditolak gitleaks.
- **Acceptance Criteria:** (1) Kedua percobaan di atas gagal dengan pesan yang jelas; (2) commit `chore: setup tooling [T1.2]` berhasil; (3) 5 file ADR ada.
- **Definition of Done:** DoD global.

### T1.3 — Skeleton aplikasi dan package
- **Status:** [x] 2026-12-07 — pnpm build 7/7 (web standalone); pnpm test hijau (unit + e2e health/live 200); lint gagal saat shared import apps/web
- **Depends on:** T1.2
- **Objective:** Membuat kerangka `apps/web`, `apps/api`, dan semua `packages/*` yang bisa di-build dan diuji.
- **Scope:** Next.js App Router minimal (halaman `/` statis), NestJS + Fastify dengan `GET /api/v1/health/live`, package `shared`, `visualizer-engine`, `python-tracer`, dan `ui-tokens` dengan satu export + satu test. Tidak termasuk DB, auth, maupun Docker.
- **Technical Requirements:** Global prefix `api/v1`; Vitest di semua workspace; `packages/visualizer-engine` tanpa dependency DOM/Node (atur `lib` tsconfig ke `ES2022` saja); Next.js `output: 'standalone'`.
- **Expected Files:** `apps/web/{package.json,next.config.ts,src/app/layout.tsx,src/app/page.tsx}`, `apps/api/{package.json,src/main.ts,src/app.module.ts,src/modules/health/*}`, `packages/*/{package.json,src/index.ts,src/index.spec.ts,tsconfig.json}`.
- **Implementation Instructions:** Ikuti struktur `SYSTEM_ARCHITECTURE.md` §4. API listen di `PORT` (default 4000), web di 3000. Health controller ditandai `@Public()` (buat dekorator placeholder di `common/decorators`).
- **Testing Requirements:** Test unit health controller; test e2e ringan Supertest untuk `GET /api/v1/health/live` → 200.
- **Acceptance Criteria:** (1) `pnpm build` sukses untuk semua workspace; (2) `pnpm test` hijau; (3) import dari `apps/web` di dalam `packages/shared` membuat lint gagal (uji aturan boundaries, lalu kembalikan).
- **Definition of Done:** DoD global.

### T1.4 — CI dasar
- **Status:** [x] 2026-12-07 — PR uji: lint error → `quality` merah (run 47860812722), revert → hijau (main ee2b7f8, 35 s); CI 36 s, CodeQL 65 s; semua Action di-pin SHA
- **Depends on:** T1.3
- **Objective:** Setiap PR otomatis diverifikasi.
- **Scope:** `ci.yml` (install, lint, typecheck, test, build, `pnpm audit`, gitleaks), `codeql.yml`, Dependabot. Integration test dengan DB menyusul di T3.2.
- **Technical Requirements:** Actions di-pin ke commit SHA; cache pnpm store dan Turborepo; `permissions: contents: read` secara default; concurrency membatalkan run lama di branch yang sama.
- **Expected Files:** `.github/workflows/{ci.yml,codeql.yml}`, `.github/dependabot.yml`.
- **Implementation Instructions:** Job dipecah: `quality` (lint+typecheck), `test`, `build`, `security` (audit+gitleaks). Branch protection didokumentasikan di `README.md` untuk diaktifkan manual oleh pemilik repo.
- **Testing Requirements:** Buka PR uji yang sengaja punya error lint → CI merah; setelah diperbaiki → hijau.
- **Acceptance Criteria:** (1) Workflow berjalan di PR; (2) waktu CI < 8 menit dengan cache; (3) tidak ada Action yang di-pin ke tag mutable.
- **Definition of Done:** DoD global.

---

## Phase 2 — Infrastructure & Environment Configuration

### T2.1 — Validasi environment dan konfigurasi
- **Status:** [x] 2026-12-07 — API tanpa DATABASE_URL exit 1 + nama variabel; web exit 1 pada env invalid; test .env.example ⊇ skema api & web; pnpm verify hijau
- **Depends on:** T1.4
- **Objective:** Aplikasi gagal start dengan pesan jelas jika konfigurasi salah.
- **Scope:** Skema env zod untuk api dan web, `.env.example` lengkap (`DEPLOYMENT_GUIDE.md` §3), dan modul `config` di API.
- **Technical Requirements:** Secret wajib ≥ 32 karakter di production; URL divalidasi; nilai default hanya untuk development.
- **Expected Files:** `apps/api/src/infra/config/{env.schema.ts,config.module.ts}`, `apps/web/src/lib/env.ts`, `.env.example`.
- **Implementation Instructions:** Ekspor tipe `Env` dari skema; inject lewat provider; dilarang membaca `process.env` di luar modul config (tegakkan dengan ESLint `no-restricted-properties`).
- **Testing Requirements:** Unit test skema: env lengkap → lolos; `SESSION_SECRET` pendek di production → error yang menyebut nama variabel.
- **Acceptance Criteria:** (1) API tanpa `DATABASE_URL` keluar dengan kode ≠ 0 dan pesan menyebut variabel; (2) `.env.example` memuat semua variabel di skema (dicek oleh test yang mem-parse kedua file).
- **Definition of Done:** DoD global.

### T2.2 — Dockerfile produksi
- **Status:** [x] 2026-12-07 — api 194,6 MB / web 189,4 MB (rootfs; 61/68 MB terkompresi); uid 1000 tanpa --user; Trivy 0 critical/high; container healthy
- **Depends on:** T2.1
- **Objective:** Image web dan api yang kecil, aman, dan reproducible.
- **Scope:** `infra/docker/web.Dockerfile`, `api.Dockerfile`, `.dockerignore`.
- **Technical Requirements:** Multi-stage, base image dipin dengan digest, `USER node`, hanya dependency production, `HEALTHCHECK`, tanpa secret di layer, dan label OCI (`org.opencontainers.image.revision`).
- **Expected Files:** File di atas.
- **Implementation Instructions:** Gunakan `turbo prune --docker` untuk konteks build minimal. Web memakai output standalone Next.js.
- **Testing Requirements:** Build kedua image secara lokal; `docker run` api dengan env dummy lalu cek health; scan Trivy lokal.
- **Acceptance Criteria:** (1) Image api < 250 MB dan web < 300 MB; (2) `docker run --user` tidak diperlukan (sudah non-root, cek `id`); (3) Trivy: 0 critical.
- **Definition of Done:** DoD global + ukuran image dicatat di PR.

### T2.3 — Stack Compose development dan Nginx dev
- **Status:** [x] 2026-12-08 — 4 service healthy; curl :8080 api 200 + X-Content-Type-Options, web HTML; HMR lewat Nginx; setup §1 lolos di clone bersih (image ditarik ulang)
- **Depends on:** T2.2
- **Objective:** Satu perintah untuk menjalankan semua dependensi lokal di balik Nginx, meniru topologi production.
- **Scope:** `compose.dev.yml` (postgres 17, redis 7, mailpit, nginx), konfigurasi Nginx dev (routing `/api` → api host, `/` → web host), serta script `pnpm dev:infra` dan `dev:infra:down`.
- **Technical Requirements:** Volume bernama untuk data postgres; healthcheck setiap service; port Nginx 8080; Nginx dev memakai snippet header keamanan yang sama dengan production (tanpa HSTS).
- **Expected Files:** `infra/compose/compose.dev.yml`, `infra/nginx/dev.conf`, `infra/nginx/snippets/{security-headers.conf,proxy.conf}`.
- **Implementation Instructions:** Web dan api berjalan di host (`pnpm dev`) agar hot reload cepat; Nginx meneruskan ke `host.docker.internal`.
- **Testing Requirements:** Jalankan stack; `curl -i localhost:8080/api/v1/health/live` → 200 dengan header `X-Content-Type-Options`; `curl localhost:8080/` → HTML web.
- **Acceptance Criteria:** (1) Kedua curl berhasil; (2) `docker compose ps` menunjukkan semua service `healthy`; (3) langkah setup di `DEVELOPMENT_GUIDELINES.md` §1 bekerja persis di mesin bersih.
- **Definition of Done:** DoD global.

### T2.4 — Konfigurasi Nginx produksi
- **Status:** [x] 2026-12-08 — run.sh (a)–(f) + gzip + log JSON lolos 3× beruntun; nginx -t mode local & cloud; shellcheck bersih; job CI `nginx-test`
- **Depends on:** T2.3
- **Objective:** Reverse proxy dan load balancer production yang aman dan teruji.
- **Scope:** Konfigurasi sesuai `DEPLOYMENT_GUIDE.md` §5: upstream dengan file include, rate limit zona `api`/`auth`, `limit_conn`, real IP Cloudflare, allowlist Cloudflare, header keamanan, blokir `/api/v1/metrics` dan `/api/revalidate`, gzip/brotli, log JSON dengan `$request_id`.
- **Technical Requirements:** File daftar IP Cloudflare dibuat oleh script `infra/scripts/update-cloudflare-ips.sh`; konfigurasi lolos `nginx -t`.
- **Expected Files:** `infra/nginx/nginx.conf`, `infra/nginx/conf.d/whipl.conf`, `infra/nginx/snippets/*.conf`, `infra/nginx/upstreams/{web,api}-{blue,green}.conf`, `infra/scripts/update-cloudflare-ips.sh`, `infra/nginx/test/`.
- **Implementation Instructions:** Buat test berbasis Compose (`infra/nginx/test/compose.test.yml`) dengan dua container `whoami` sebagai upstream untuk membuktikan load balancing dan rate limiting. Untuk test, mode allowlist Cloudflare diganti ke jaringan lokal lewat variabel template.
- **Testing Requirements:** Script `infra/nginx/test/run.sh`: (a) `nginx -t`; (b) 20 request → terbagi ke 2 upstream; (c) 10 request cepat ke `/api/v1/auth/login` → ada 429; (d) `/api/v1/metrics` → 404; (e) header keamanan ada; (f) satu upstream dimatikan → request tetap sukses.
- **Acceptance Criteria:** Semua poin (a)–(f) lolos dan dijalankan di CI (job `nginx-test`).
- **Definition of Done:** DoD global.

### T2.5 — Logging, request id, error handling, metrics, dan graceful shutdown (API)
- **Status:** [x] 2026-12-08 — 32 test api (409/500 problem+json, redaction, request id, metrics per route template, SIGTERM 2 s → 200 lalu exit 0, juga diverifikasi dengan SIGTERM nyata di image Docker)
- **Depends on:** T2.4
- **Objective:** Fondasi observability dan error yang konsisten untuk semua modul API selanjutnya.
- **Scope:** Logger pino dengan redaction, interceptor request id, exception filter problem+json (`API_SPECIFICATION.md` §2), `AppError` + `error-codes.ts` di `shared`, endpoint `/metrics` (prom-client, histogram per route template), `/health/ready` (kerangka; cek DB/Redis ditambahkan di T3.2/T4.1), graceful shutdown, dan Sentry API.
- **Technical Requirements:** Field log sesuai `SYSTEM_ARCHITECTURE.md` §9.1; redaction sesuai `SECURITY_GUIDELINES.md` §12; label metrik memakai route template (bukan URL mentah) untuk mencegah kardinalitas tinggi.
- **Expected Files:** `apps/api/src/infra/logger/*`, `apps/api/src/common/{filters/problem.filter.ts,interceptors/request-id.interceptor.ts,errors/app-error.ts}`, `apps/api/src/infra/metrics/*`, `packages/shared/src/error-codes.ts`.
- **Implementation Instructions:** Respons error 500 tidak boleh berisi stack trace. `X-Request-Id` dari Nginx dipakai jika ada; jika tidak, dibuat (UUID v7).
- **Testing Requirements:** Integration: route uji yang melempar `AppError('conflict')` → 409 problem+json; error tak terduga → 500 tanpa stack; log hasil tangkapan tidak berisi field `password` (kirim body berisi password ke route uji); `/metrics` memuat `http_request_duration_seconds`.
- **Acceptance Criteria:** Semua test di atas lolos; `SIGTERM` saat ada request lambat (route uji 2 s) → request selesai 200 sebelum proses keluar.
- **Definition of Done:** DoD global.

---

## Phase 3 — Database Architecture & Migration

### T3.1 — Skema Prisma dan migrasi awal
- **Status:** [x] 2026-12-08 — migrate deploy di DB kosong + diff kosong + 4 test skema lolos (`test:int`, Testcontainers); verify hijau
- **Depends on:** T2.5
- **Objective:** Semua tabel, enum, constraint, dan index sesuai `DATABASE_DESIGN.md`.
- **Scope:** `schema.prisma` + migrasi pertama + SQL tambahan (citext, CHECK, generated `search_vector`, constraint deferrable, partial GIN index, grant role).
- **Technical Requirements:** UUID v7 dibuat di aplikasi (helper di `shared`); nama tabel/kolom `snake_case` lewat `@@map`/`@map`; extension `citext`.
- **Expected Files:** `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/<ts>_init/migration.sql`, `apps/api/prisma/sql/roles.sql` (untuk provisioning), `apps/api/src/infra/prisma/prisma.service.ts`.
- **Implementation Instructions:** Buat migrasi dengan `prisma migrate dev --create-only`, tambahkan SQL manual, lalu terapkan. Dokumentasikan setiap SQL manual dengan komentar `-- see DATABASE_DESIGN.md §x`.
- **Testing Requirements:** Test integrasi skema: insert lesson dengan slug duplikat di series yang sama → gagal; `display_name` 1 karakter → gagal CHECK; tukar `order_index` dua lesson dalam satu transaksi → sukses; `search_vector` terisi otomatis.
- **Acceptance Criteria:** (1) `prisma migrate deploy` di DB kosong sukses; (2) `prisma migrate diff` antara schema dan DB tidak menunjukkan selisih; (3) semua test di atas lolos.
- **Definition of Done:** DoD global + ERD di `DATABASE_DESIGN.md` diperbarui jika ada penyesuaian.

### T3.2 — Infrastruktur repository dan harness test integrasi
- **Status:** [x] 2026-12-08 — `pnpm test` = unit + integration (47 test, 5× berturut-turut hijau), jalur service container CI disimulasikan lokal; verify hijau
- **Depends on:** T3.1
- **Objective:** Pola akses data yang seragam dan test integrasi yang andal.
- **Scope:** Base repository dengan dukungan `tx`; helper transaksi; harness test (Testcontainers lokal, service container di CI, truncate per file); cek DB di `/health/ready`; job integration di `ci.yml`.
- **Technical Requirements:** Pool connection dari env `DATABASE_POOL_SIZE`; tidak ada akses Prisma di luar `*.repository.ts` (aturan lint).
- **Expected Files:** `apps/api/src/infra/prisma/{base.repository.ts,transaction.ts}`, `apps/api/test/setup/{db.ts,app.ts}`, `apps/api/vitest.int.config.ts`, update `.github/workflows/ci.yml`.
- **Implementation Instructions:** `createTestApp()` mem-bootstrap Nest app lengkap dengan DB asli untuk Supertest.
- **Testing Requirements:** Test contoh repository (insert/find category) dan test `/health/ready` → 503 ketika DB dimatikan (mock koneksi gagal).
- **Acceptance Criteria:** (1) `pnpm test` menjalankan unit + integration; (2) CI job integration hijau; (3) test berjalan stabil 5 kali berturut-turut tanpa flake.
- **Definition of Done:** DoD global.

### T3.3 — Seed data
- **Status:** [x] 2026-12-08 — seed: 2/4/16 published, idempoten, tanpa user dev di production (`test/seed/seed.int-spec.ts`); `seed:large` 81 s; verify hijau
- **Depends on:** T3.2
- **Objective:** Data awal sesuai `DATABASE_DESIGN.md` §7 dan PRD §5.2.
- **Scope:** `seed.ts` idempoten (category, series, lesson, pengguna dev); `seed-large.ts`. Config visualization diisi setelah plugin tersedia (T5.x memperbarui seed); di task ini visualization belum dibuat.
- **Technical Requirements:** Upsert berdasarkan slug/email; pengguna dev tidak dibuat di production; password dari `SEED_DEFAULT_PASSWORD`.
- **Expected Files:** `apps/api/prisma/{seed.ts,seed-large.ts}`, `apps/api/prisma/seed-data/*.ts` (konten lesson Markdown).
- **Implementation Instructions:** Konten Markdown lesson ditulis singkat (3–6 paragraf) dan akurat secara teknis, dengan rumus KaTeX bila relevan.
- **Testing Requirements:** Test integrasi: seed dua kali → jumlah baris sama; `NODE_ENV=production` → tidak ada user dev.
- **Acceptance Criteria:** (1) Setelah seed: 2 category, 4 series, 16 lesson berstatus published; (2) idempoten; (3) `seed:large` selesai < 5 menit.
- **Definition of Done:** DoD global.

---

## Phase 4 — Authentication & Authorization

### T4.1 — Redis dan session store
- **Status:** [x] 2026-12-08 — `test/auth/session*.int-spec.ts` (Redis asli: rotate, revokeAll, idle/absolut dengan fake time, SCAN tanpa sid mentah) + `/health/ready` cek Redis; verify hijau
- **Depends on:** T3.3
- **Objective:** Penyimpanan sesi server-side yang bisa dicabut.
- **Scope:** Modul Redis (ioredis, TLS di prod), `SessionService` (create, get, touch, rotate, revoke, revokeAllForUser), cookie helper, dan cek Redis di `/health/ready`.
- **Technical Requirements:** Sesuai `DATABASE_DESIGN.md` §5 dan `SECURITY_GUIDELINES.md` §4 (sid 32 byte, key = hash, idle 7 hari, absolut 30 hari, cookie `__Host-` di production).
- **Expected Files:** `apps/api/src/infra/redis/*`, `apps/api/src/modules/auth/session/{session.service.ts,session.guard.ts,cookie.ts}`.
- **Implementation Instructions:** Guard global membaca cookie → memuat sesi → menaruh `request.session` (`{userId, role}`) atau anonim. `touch` dibatasi maksimal sekali per 5 menit.
- **Testing Requirements:** Unit dengan Redis asli (testcontainer): rotate mengubah sid dan menghapus yang lama; revokeAll menghapus semua sid user; sesi melewati batas absolut ditolak (fake time).
- **Acceptance Criteria:** Semua test lolos; key Redis tidak berisi sid mentah (cek dengan `SCAN`).
- **Definition of Done:** DoD global.

### T4.2 — Register, login, logout, me, dan CSRF
- **Status:** [x] 2026-12-08 — `test/auth/auth.int-spec.ts` (US-09 AC1/AC3, CSRF/Origin 403, password umum 422, selisih waktu < 50 ms) + OpenAPI dev di `/api/v1/docs`; verify hijau
- **Depends on:** T4.1
- **Objective:** Alur autentikasi dasar sesuai `API_SPECIFICATION.md` §4.2.
- **Scope:** Endpoint `csrf`, `register`, `login`, `logout`, `logout-all`, `me`; `PasswordService` (Argon2id, daftar password umum, opsi HIBP); `CsrfGuard`; cek header `Origin`; audit untuk event auth (audit module minimal, dilengkapi di T4.5).
- **Technical Requirements:** `SECURITY_GUIDELINES.md` §2–4, §9. Skema zod request/response di `packages/shared/src/schemas/auth.ts`.
- **Expected Files:** `apps/api/src/modules/auth/*`, `apps/api/src/modules/users/{users.repository.ts,users.service.ts}`, `apps/api/src/common/guards/csrf.guard.ts`, `packages/shared/src/schemas/auth.ts`, `packages/shared/src/data/common-passwords.txt`.
- **Implementation Instructions:** Login untuk email tidak terdaftar tetap memverifikasi terhadap hash dummy. Email dinormalisasi. Sesi dirotasi saat login/register.
- **Testing Requirements:** Integration test untuk US-09 AC1–AC3 (AC2 bersama T4.3), tanpa CSRF → 403, Origin asing → 403, password umum → 422, dan perbedaan waktu respons email terdaftar vs tidak < 50 ms (rata-rata 20 percobaan).
- **Acceptance Criteria:** US-09 AC1 dan AC3 lolos; semua test di atas lolos.
- **Definition of Done:** DoD global + dokumentasi OpenAPI untuk endpoint auth muncul di `/api/v1/docs` (dev).

### T4.3 — Rate limiting dan lockout
- **Status:** [x] 2026-12-08 — `test/auth/rate-limit.int-spec.ts` (US-09 AC2, register ke-6 → 429, XFF palsu diabaikan, lockout 20 gagal/jam + notifikasi sekali, Lua atomik 20 paralel → 5); verify hijau
- **Depends on:** T4.2
- **Objective:** Mencegah brute force dan penyalahgunaan endpoint.
- **Scope:** `RateLimitService` (sliding window Redis, skrip Lua atomik), dekorator `@RateLimit(scope, limit, window, keyFn)`, aturan di `API_SPECIFICATION.md` §5, lockout email + notifikasi (notifikasi dikirim setelah T4.4, sediakan hook-nya).
- **Technical Requirements:** Respons 429 problem+json dengan `Retry-After`; kunci per (email+IP), per IP, dan per user.
- **Expected Files:** `apps/api/src/common/rate-limit/*`.
- **Implementation Instructions:** IP diambil dari `request.ip` dengan `trustProxy` dibatasi ke `TRUSTED_PROXY_CIDRS`.
- **Testing Requirements:** US-09 AC2; register ke-6 dalam satu jam dari IP sama → 429; header `X-Forwarded-For` palsu dari luar proxy tepercaya tidak mengubah kunci.
- **Acceptance Criteria:** Semua test lolos.
- **Definition of Done:** DoD global.

### T4.4 — Mail, antrean, dan reset password
- **Status:** [x] 2026-12-08 — `test/auth/password-reset.int-spec.ts` (US-10 AC1–AC3 via API Mailpit, token tidak ada di log api/worker, cleanup harian, email lockout); CI + Mailpit service; verify hijau
- **Depends on:** T4.3
- **Objective:** Reset password yang aman dan pengiriman email yang andal.
- **Scope:** `MailModule` dengan adapter (Mailpit/SMTP untuk dev, Resend/SES untuk prod), BullMQ queue `mail` + entrypoint `worker`, template email teks + HTML sederhana, endpoint `forgot` dan `reset`, job harian pembersihan token, serta notifikasi lockout dari T4.3.
- **Technical Requirements:** `SECURITY_GUIDELINES.md` §3; token disimpan sebagai hash SHA-256; respons `forgot` selalu 202.
- **Expected Files:** `apps/api/src/modules/mail/*`, `apps/api/src/worker.ts`, `apps/api/src/modules/auth/password-reset/*`.
- **Implementation Instructions:** Link reset: `${APP_ORIGIN}/reset-password?token=...`. Retry job email: 5 kali dengan backoff eksponensial.
- **Testing Requirements:** US-10 AC1–AC3 (integration, mengambil email dari Mailpit API di test lokal atau adapter in-memory di CI).
- **Acceptance Criteria:** US-10 lolos; token tidak muncul di log (dicek di test dengan log capture).
- **Definition of Done:** DoD global.

### T4.5 — RBAC, default-deny, dan audit log
- **Status:** [x] 2026-12-08 — `test/security/route-access.int-spec.ts` (pemindaian semua route + kontrol negatif, `@Roles('admin')`: tanpa sesi 401 / learner 403, UPDATE/DELETE/TRUNCATE `audit_logs` sebagai whipl_app ditolak) + `roles.guard.spec.ts`; verify hijau
- **Depends on:** T4.4
- **Objective:** Otorisasi yang tidak bisa terlupa dan jejak audit yang lengkap.
- **Scope:** Dekorator `@Public()`, `@Roles(...)`, `RolesGuard`; test yang memindai semua route dan gagal jika ada route tanpa dekorator akses; `AuditService.record(tx, event)`; event auth dipindahkan ke service ini.
- **Technical Requirements:** `SECURITY_GUIDELINES.md` §5, §12; role DB aplikasi tidak bisa UPDATE/DELETE `audit_logs`.
- **Expected Files:** `apps/api/src/common/{decorators/{public,roles}.decorator.ts,guards/roles.guard.ts}`, `apps/api/src/modules/audit/*`, `apps/api/test/security/route-access.int-spec.ts`.
- **Implementation Instructions:** Pemindaian route memakai `DiscoveryService` Nest untuk membaca metadata semua handler.
- **Testing Requirements:** Test pemindaian; route uji `@Roles('admin')` dipanggil dengan sesi learner → 403 dan tanpa sesi → 401; mencoba `UPDATE audit_logs` dengan koneksi `whipl_app` → error permission.
- **Acceptance Criteria:** Semua test lolos; US-13 AC1 (bagian API) lolos untuk route uji.
- **Definition of Done:** DoD global.

---

## Phase 5 — Visualizer Engine Core

### T5.1 — Frame protocol dan registry
- **Status:** [x] 2026-12-08 — engine 29 test (registry duplikat ditolak, `runPlugin` → `step_limit`, helper grid, CLI demo), coverage engine 100/94/100/100 dan shared 100% (threshold 90% di `pnpm test`); verify hijau
- **Depends on:** T4.5
- **Objective:** Kontrak tunggal untuk semua visualisasi.
- **Scope:** Skema zod `Frame`, `GridSnapshot`, `Trace`, `CellState` (`SYSTEM_ARCHITECTURE.md` §5.1); interface `VisualizerPlugin`; `registry` (register, get, list, `toJsonSchema` lewat `zod-to-json-schema`); helper `runPlugin(type, config, maxFrames)`; konstanta di `shared/limits.ts`; CLI demo.
- **Technical Requirements:** TypeScript murni; coverage ≥ 90%.
- **Expected Files:** `packages/visualizer-engine/src/{protocol.ts,plugin.ts,registry.ts,run.ts,helpers/grid.ts,cli/demo.ts}`.
- **Implementation Instructions:** Helper grid: `pad(img, size, mode)`, `window(img, y, x, h, w)`, `rotate180(k)`, dan `cellsOf(...)` untuk membangun state sel.
- **Testing Requirements:** Unit test helper; registry menolak type duplikat; `runPlugin` berhenti di `maxFrames` dengan status `step_limit`.
- **Acceptance Criteria:** Semua test lolos; `pnpm --filter visualizer-engine demo <type>` tersedia (dipakai setelah plugin ada).
- **Definition of Done:** DoD global.

### T5.2 — Plugin Series S1: Array & Loop
- **Status:** [x] 2026-12-08 — 5 plugin S1 terdaftar; engine 76 test (reference + 200 fast-check, rumus frame, snapshot), coverage branch 92%; contoh threshold T=128 cocok; seed 5 visualization dijalankan ulang; verify hijau
- **Depends on:** T5.1
- **Objective:** Visualizer `array.indexing`, `array.slicing`, `array.padding`, `loop.traversal`, dan `loop.pointwise` (negatif, threshold, invers biner).
- **Scope:** Plugin + test + update seed visualization untuk lesson S1.
- **Technical Requirements:** Config dibatasi ukuran matriks 2–10; nilai 0–255 (biner 0/1); pseudocode dan narasi berbahasa Indonesia; `loop.pointwise` menghasilkan 3 frame per piksel (posisi, baca, tulis) + frame awal/akhir.
- **Expected Files:** `packages/visualizer-engine/src/plugins/{array,loop}/*.ts` + `*.spec.ts`.
- **Implementation Instructions:** Ikuti prosedur `DEVELOPMENT_GUIDELINES.md` §8. Contoh verifikasi manual: input `[[12,200,45],[130,90,255],[0,127,128]]`, threshold T=128 dengan aturan `r >= T` → `[[0,1,0],[1,0,1],[0,0,1]]`.
- **Testing Requirements:** Kesetaraan dengan `reference()` untuk default + 200 input acak (fast-check); jumlah frame = rumus; snapshot frame ke-0, tengah, dan terakhir.
- **Acceptance Criteria:** Semua plugin S1 lolos test; contoh verifikasi manual di atas cocok.
- **Definition of Done:** DoD global + seed diperbarui dan dijalankan ulang tanpa error.

### T5.3 — Plugin Series S2: Konvolusi & Filter
- **Status:** [x] 2026-12-08 — 4 plugin S2 terdaftar; engine 118 test (reference + fast-check, kernel asimetris ≠ / simetris =, frame rotasi 180° US-06 AC1/AC2); seed 15 visualization dijalankan ulang; verify hijau
- **Depends on:** T5.2
- **Objective:** `conv.sliding_window`, `conv.correlation`, `conv.convolution` (dengan frame rotasi kernel 180°), dan `filter.rank` (median/min/max).
- **Scope:** Plugin + test + seed lesson S2 (preset kernel mean, Gaussian 3×3, Sobel x/y, Laplacian).
- **Technical Requirements:** Padding `zero`/`replicate`; kernel 3×3 atau 5×5; output tidak di-clip secara default, dengan opsi `clip: boolean`; frame perhitungan menyertakan grid produk elemen (`jendela × kernel`) dan jumlahnya di `vars`.
- **Expected Files:** `packages/visualizer-engine/src/plugins/{conv,filter}/*`.
- **Implementation Instructions:** Narasi menjelaskan kenapa korelasi = konvolusi untuk kernel simetris (US-06 AC2).
- **Testing Requirements:** Kesetaraan referensi (property-based); test khusus kernel asimetris → hasil korelasi ≠ konvolusi; kernel simetris → hasil sama.
- **Acceptance Criteria:** Test lolos; US-06 AC1 dan AC2 terpenuhi pada tingkat frame.
- **Definition of Done:** DoD global + seed diperbarui.

### T5.4 — Plugin Series S3: Morfologi
- **Status:** [x] 2026-12-08 — 7 plugin S3 terdaftar; engine 176 test (referensi himpunan terpisah + fast-check, erosi ⊆ A ⊆ dilasi, opening/closing idempoten, phase Erosi/Dilasi); seed 23 visualization dijalankan ulang; verify hijau
- **Depends on:** T5.3
- **Objective:** `morph.structuring_element`, `morph.erosion`, `morph.dilation`, `morph.opening`, `morph.closing`, `morph.boundary`, dan `morph.hole_filling`.
- **Scope:** Plugin + test + seed lesson S3.
- **Technical Requirements:** Citra biner 0/1, ukuran 3–10; SE 3×3 atau 5×5 dengan origin di tengah, preset `square`/`cross` atau custom; padding 0; frame cek memberi state `match`/`mismatch` pada setiap posisi SE; opening/closing memakai `phase` "Erosi"/"Dilasi"; hole filling memakai dilasi kondisional iteratif dengan batas iterasi.
- **Expected Files:** `packages/visualizer-engine/src/plugins/morph/*`.
- **Implementation Instructions:** Konvensi objek = 1 (putih) dicantumkan di narasi frame awal.
- **Testing Requirements:** Kesetaraan dengan referensi independen (implementasi referensi ditulis terpisah dari generator); properti: erosi ⊆ input ⊆ dilasi untuk SE yang memuat origin; opening idempoten.
- **Acceptance Criteria:** Test dan properti lolos.
- **Definition of Done:** DoD global + seed diperbarui.

### T5.5 — Plugin Series S4: Segmentasi
- **Status:** [x] 2026-12-08 — 3 plugin S4 terdaftar; engine 204 test (Otsu vs referensi varians dalam kelas 200 acak, tie-break T terkecil, komponen vs union-find 200 acak); `demo seg.otsu` mencetak T optimal = 2; seed 27 visualization untuk 16 lesson; verify hijau
- **Depends on:** T5.4
- **Objective:** `seg.otsu` (histogram, varians antar-kelas per T, T optimal), `seg.connected_components` (BFS, konektivitas 4/8), dan `seg.region_growing` (seed + toleransi).
- **Scope:** Plugin + test + seed lesson S4.
- **Technical Requirements:** Untuk Otsu, frame menampilkan histogram sebagai grid 1 baris dan nilai varians di `vars`; BFS menampilkan isi antrean di `vars`; label komponen ditampilkan sebagai angka di grid output.
- **Expected Files:** `packages/visualizer-engine/src/plugins/seg/*`.
- **Implementation Instructions:** T Otsu memakai aturan tie-break T terkecil; didokumentasikan di narasi.
- **Testing Requirements:** Otsu dibandingkan dengan referensi pada 200 histogram acak; jumlah komponen dibandingkan dengan referensi union-find independen.
- **Acceptance Criteria:** Test lolos; `pnpm --filter visualizer-engine demo seg.otsu` mencetak T optimal.
- **Definition of Done:** DoD global + seed lengkap untuk 16 lesson.

---

## Phase 6 — Core Backend API

### T6.1 — Katalog publik (category & series)
- **Status:** [x] 2026-12-08 — catalog.int-spec 10 test (US-01 AC1, draft → 404, cache dipakai ulang + single-flight, If-None-Match → 304, GET /series ≤ 2 query via Prisma query event); integrasi 81/81; verify hijau
- **Depends on:** T5.5
- **Objective:** `GET /categories`, `GET /series`, `GET /series/{slug}` (`API_SPECIFICATION.md` §4.3).
- **Scope:** Modul `catalog` (controller, service, repository), skema di `shared`, cache Redis cache-aside dengan single-flight, ETag.
- **Technical Requirements:** Hanya data `published`; `lessonCount` dihitung tanpa N+1 (`_count`); header cache publik.
- **Expected Files:** `apps/api/src/modules/catalog/*`, `apps/api/src/infra/cache/*`, `packages/shared/src/schemas/catalog.ts`.
- **Implementation Instructions:** Kunci cache sesuai `SYSTEM_ARCHITECTURE.md` §8. Field `progress` tidak dimasukkan ke respons publik (diambil dari `/me/progress`).
- **Testing Requirements:** US-01 AC1 (tingkat API); series draft → 404; request kedua memakai cache (spy repository dipanggil sekali); `If-None-Match` → 304.
- **Acceptance Criteria:** Test lolos; jumlah query untuk `GET /series` ≤ 2 (dicek dengan Prisma query event di test).
- **Definition of Done:** DoD global.

### T6.2 — Lesson publik
- **Status:** [x] 2026-12-08 — lessons.int-spec 7 test (US-02 AC1/AC3, draft → 404, prev/next lewati draft, urutan visualization, cache + 304, tanpa N+1); autocannon seed:large p95 ≈ 11 ms (cache) / 34 ms (cold); verify hijau
- **Depends on:** T6.1
- **Objective:** `GET /series/{s}/lessons/{l}` dengan visualization, prev/next.
- **Scope:** Modul `lessons` (bagian publik), cache, skema.
- **Technical Requirements:** Visualization diurutkan berdasarkan `orderIndex`; prev/next hanya untuk lesson published.
- **Expected Files:** `apps/api/src/modules/lessons/{lessons.public.controller.ts,lessons.service.ts,lessons.repository.ts}`, `apps/api/src/modules/visualizations/visualizations.repository.ts`.
- **Implementation Instructions:** Satu query dengan `include` untuk lesson + visualization; prev/next dalam query kedua.
- **Testing Requirements:** US-02 AC1 dan AC3 (API); lesson draft → 404.
- **Acceptance Criteria:** Test lolos; p95 lokal < 50 ms pada data `seed:large` (diukur dengan autocannon singkat, dicatat di PR).
- **Definition of Done:** DoD global.

### T6.3 — API CMS: category, series, lesson
- **Status:** [x] 2026-12-08 — 16 test int CMS (US-12 AC1/AC3, 409 version, 422 publish, reorder, audit, RBAC/CSRF) + unit revalidation; int 104/104, pnpm verify hijau
- **Depends on:** T6.2
- **Objective:** Endpoint `/admin/categories|series|lessons` beserta publish/archive/reorder (`API_SPECIFICATION.md` §4.5).
- **Scope:** CRUD, optimistic locking `version`, aturan publish, reorder transaksional, audit log, invalidasi cache Redis, dan panggilan revalidation ke web (klien HTTP dengan secret, retry 3 kali, kegagalan dicatat tanpa menggagalkan publish).
- **Technical Requirements:** Role `author`/`admin` sesuai tabel; hapus category hanya untuk admin.
- **Expected Files:** `apps/api/src/modules/{catalog,lessons}/admin/*`, `apps/api/src/modules/revalidation/*`.
- **Implementation Instructions:** Semua tulis + audit dalam satu transaksi; invalidasi cache dan revalidation dilakukan **setelah** commit.
- **Testing Requirements:** US-12 AC1 dan AC3 (API); version lama → 409; publish lesson dengan `contentMd` kosong → 422; publish series tanpa lesson published → 422; reorder menghasilkan urutan baru tanpa melanggar constraint; audit log tercatat.
- **Acceptance Criteria:** Semua test lolos.
- **Definition of Done:** DoD global.

### T6.4 — API visualization dan visualizer types
- **Status:** [x] 2026-12-08 — 9 test int visualization (US-12 AC2, unknown_visualizer, semua defaultConfig registry, 32 KB, audit, invalidasi) + test schema/registry; int 113/113, pnpm verify hijau
- **Depends on:** T6.3
- **Objective:** CRUD visualization dengan validasi config dari registry engine.
- **Scope:** `GET /admin/visualizer-types`, `POST /admin/lessons/{id}/visualizations`, `PATCH`/`DELETE /admin/visualizations/{id}`.
- **Technical Requirements:** Validasi dengan `plugin.configSchema`; error 422 menyertakan path field; `visualizerVersion` diisi dari plugin; config ≤ 32 KB.
- **Expected Files:** `apps/api/src/modules/visualizations/*`.
- **Implementation Instructions:** API mengimpor registry dari `@whipl/visualizer-engine` (tanpa menjalankan generator).
- **Testing Requirements:** US-12 AC2; type tidak dikenal → 422 `unknown_visualizer`; setiap config default plugin lolos validasi (test iterasi seluruh registry).
- **Acceptance Criteria:** Test lolos.
- **Definition of Done:** DoD global.

### T6.5 — API progress
- **Status:** [x] 2026-12-08 — 6 test int progress (US-11 AC1, status naik-saja, draft/series draft → 404, 401, 403 CSRF, isolasi pengguna, reset); int 119/119, pnpm verify hijau
- **Depends on:** T6.4
- **Objective:** `GET /me/progress`, `PUT`/`DELETE /me/progress/{lessonId}`.
- **Scope:** Modul `progress` dengan aturan status naik-saja.
- **Technical Requirements:** Upsert `ON CONFLICT`; agregasi per series dalam satu query.
- **Expected Files:** `apps/api/src/modules/progress/*`.
- **Implementation Instructions:** `completed` → `in_progress` diabaikan (respons 200 dengan status tetap `completed`).
- **Testing Requirements:** US-11 AC1; lesson draft → 404; tanpa sesi → 401; tanpa CSRF → 403.
- **Acceptance Criteria:** Test lolos.
- **Definition of Done:** DoD global.

### T6.6 — API snippet
- **Status:** [x] 2026-12-08 — 9 test int snippet (US-08 AC1/AC2, kuota 201 → 422, 20 POST paralel → tepat 5, Idempotency-Key, cursor, rate limit 60/menit) + unit cursor/idempotency; int 128/128, pnpm verify hijau
- **Depends on:** T6.5
- **Objective:** CRUD `/me/snippets` dengan kuota dan isolasi kepemilikan.
- **Scope:** Modul `snippets`, cursor pagination, `Idempotency-Key`, dan rate limit tulis.
- **Technical Requirements:** Batas dari `shared/limits.ts`; kepemilikan dicek di query.
- **Expected Files:** `apps/api/src/modules/snippets/*`, `apps/api/src/common/pagination/*`, `apps/api/src/common/idempotency/*`.
- **Implementation Instructions:** Kuota dicek dalam transaksi dengan lock baris user.
- **Testing Requirements:** US-08 AC1 dan AC2; snippet ke-201 → 422 `quota_exceeded`; 20 POST paralel saat sisa kuota 5 → tepat 5 sukses; POST ganda dengan `Idempotency-Key` sama → satu snippet.
- **Acceptance Criteria:** Test lolos.
- **Definition of Done:** DoD global.

### T6.7 — API pencarian
- **Status:** [x] 2026-12-09 — search.int-spec 18 test (US-03 AC1, 12 input karakter spesial tanpa 500, filter published, EXPLAIN memakai GIN parsial) + unit tsquery/headline; autocannon seed:large p97.5 ≤ 22 ms; int 146/146, pnpm verify hijau
- **Depends on:** T6.6
- **Objective:** `GET /search` dengan full-text search.
- **Scope:** Modul `search` dengan query `$queryRaw` terparameterisasi, `ts_rank`, `ts_headline` → offset highlight.
- **Technical Requirements:** Hanya lesson dan series yang published; `q` 2–100 karakter; prefix match untuk kata terakhir.
- **Expected Files:** `apps/api/src/modules/search/*`.
- **Implementation Instructions:** Bersihkan `q` lalu bentuk `tsquery` dari token alfanumerik saja.
- **Testing Requirements:** US-03 AC1; `q` berisi karakter spesial SQL/tsquery (`'`, `&`, `:*`, `!`) tidak menyebabkan error 500; p95 < 300 ms pada `seed:large`.
- **Acceptance Criteria:** Test lolos; `EXPLAIN` menunjukkan pemakaian index GIN.
- **Definition of Done:** DoD global.

### T6.8 — API admin pengguna dan audit log
- **Status:** [x] 2026-12-09 — 19 test int (US-14 AC1/AC2, race dua admin, audit log filter/cursor, hapus akun → cascade + actor_id NULL, ganti password → sesi lain dicabut + rotasi, create-admin); semua endpoint §4 ada kecuali /telemetry/* (T11.2, T12.1); int 165/165, pnpm verify hijau
- **Depends on:** T6.7
- **Objective:** `/admin/users` dan `/admin/audit-logs`.
- **Scope:** Daftar dan pencarian pengguna, ubah role/status (dengan pencabutan sesi), aturan `last_admin`, daftar audit log dengan filter, serta endpoint `/me/profile`, `/me/password`, dan `DELETE /me`.
- **Technical Requirements:** Hanya admin untuk `/admin/users` dan audit; hapus akun memerlukan password.
- **Expected Files:** `apps/api/src/modules/{admin,users}/*`, `infra/scripts/create-admin.ts` (`pnpm --filter api create-admin`).
- **Implementation Instructions:** Perubahan role/status dan audit dalam satu transaksi, lalu `revokeAllForUser` setelah commit.
- **Testing Requirements:** US-14 AC1 dan AC2; hapus akun → progress dan snippet hilang, `audit_logs.actor_id` menjadi NULL; ubah password → sesi lain dicabut.
- **Acceptance Criteria:** Test lolos; checklist endpoint `API_SPECIFICATION.md` §4 dicentang lengkap di PR.
- **Definition of Done:** DoD global.

---

## Phase 7 — Frontend Foundation & Design System

### T7.1 — Design token, komponen UI, layout, i18n, dan tema
- **Status:** [x] 2026-12-09 — ui-tokens 25 test (kontras AA terang/gelap), web 32 test komponen (coverage 91%), Playwright 29 lolos + 1 skip di Chromium/Firefox/WebKit (axe `/` dan 404 terang/gelap 0 serious/critical, navigasi keyboard, dark mode); verify setara CI di Linux hijau
- **Depends on:** T6.8
- **Objective:** Fondasi visual yang konsisten dan aksesibel.
- **Scope:** `packages/ui-tokens` (warna, termasuk state sel `PRD.md` §11, spacing, radius, font), Tailwind config, komponen shadcn/ui yang diperlukan (Button, Input, Dialog, Toast, Tabs, DropdownMenu, Tooltip, Skeleton), header/footer/nav, halaman 404/500, `next-intl` (`id.json`), dark mode mengikuti sistem, serta halaman `/about`, `/privacy`, `/terms` (placeholder isi final di T14.3).
- **Technical Requirements:** WCAG 2.2 AA (kontras dicek); font self-host lewat `next/font`; tanpa string UI hard-coded (rule ESLint `i18next/no-literal-string` atau sejenisnya untuk JSX).
- **Expected Files:** `packages/ui-tokens/src/*`, `apps/web/tailwind.config.ts`, `apps/web/src/components/{ui,layout}/*`, `apps/web/messages/id.json`, `apps/web/src/app/{not-found.tsx,error.tsx}`.
- **Implementation Instructions:** Token state sel diekspor sebagai CSS variable dan dipakai oleh player di T8.1. Setiap state juga punya penanda non-warna.
- **Testing Requirements:** Test komponen dasar; Playwright + axe untuk `/` dan 404 → 0 pelanggaran serious/critical.
- **Acceptance Criteria:** Test lolos; navigasi lengkap bisa dilakukan dengan keyboard; mode gelap mengikuti `prefers-color-scheme`.
- **Definition of Done:** DoD global.

### T7.2 — API client, data fetching, dan error handling web
- **Status:** [x] 2026-12-09 — web 79 test (MSW: retry CSRF sekali, 422 → error field form, 401 di /me|/studio → redirect login, toast global, Sentry nonaktif tanpa DSN), coverage 94%; rule lint larangan `fetch` langsung terbukti menangkap pelanggaran; Playwright Firefox/WebKit 19 lolos + 1 skip; pnpm verify hijau (termasuk build)
- **Depends on:** T7.1
- **Objective:** Satu jalur aman untuk semua komunikasi web ↔ API.
- **Scope:** `api-client.ts` (fetch wrapper: CSRF token otomatis, parsing problem+json menjadi `ApiError`, `credentials: 'include'`), helper server-side (`serverFetch` ke `API_INTERNAL_URL` dengan tag cache), TanStack Query provider + query key factory, Sentry browser, dan toast error global.
- **Technical Requirements:** Validasi respons dengan skema zod dari `shared` di mode dev/test; token CSRF di-cache di memori dan di-refresh saat 403 `csrf_invalid` (sekali retry).
- **Expected Files:** `apps/web/src/lib/{api-client.ts,server-fetch.ts,query-client.ts,sentry.ts}`.
- **Implementation Instructions:** Tidak ada komponen yang memanggil `fetch` langsung (aturan lint).
- **Testing Requirements:** Unit dengan MSW: retry CSRF; mapping 422 ke error field form; 401 memicu redirect ke login di halaman privat.
- **Acceptance Criteria:** Test lolos.
- **Definition of Done:** DoD global.

### T7.3 — Halaman auth dan UX sesi
- **Status:** [x] 2026-12-09 — E2E register → logout → login → lupa password (link dari Mailpit) → reset → login password baru + `?next=https://evil.com` diabaikan lolos di Chromium, Firefox, WebKit (lokal dan simulasi job CI di Linux: 35 lolos + 1 skip); web 112 test (form, safeNextPath, menu akun, proxy); pnpm verify hijau
- **Depends on:** T7.2
- **Objective:** Register, login, lupa dan reset password lewat UI.
- **Scope:** Halaman `(auth)/*`, form react-hook-form + zod dari `shared`, menu akun di header, `middleware.ts` (redirect `/me`, `/studio` jika tidak ada cookie; set nonce CSP, diselesaikan di T11.2).
- **Technical Requirements:** Pesan error generik sesuai spesifikasi; tombol submit terkunci saat request berjalan; tanpa autofill yang tidak aman (atribut `autocomplete` yang benar).
- **Expected Files:** `apps/web/src/app/(auth)/*`, `apps/web/src/features/auth/*`, `apps/web/src/middleware.ts`.
- **Implementation Instructions:** Setelah login, arahkan ke `?next=` hanya jika berupa path relatif internal (cegah open redirect).
- **Testing Requirements:** Playwright: register → logout → login → lupa password (ambil link dari Mailpit) → reset → login dengan password baru; `?next=https://evil.com` diabaikan.
- **Acceptance Criteria:** Alur E2E lolos di Chromium, Firefox, dan WebKit.
- **Definition of Done:** DoD global.

---

## Phase 8 — Player & Learning Content

### T8.1 — Komponen player
- **Status:** [x] 2026-12-14 — US-04 AC1/AC2/AC4, axe (terang + gelap), 360 px, dan kontrol + grid dalam satu layar 1280×900 lolos di Edge, Firefox, WebKit; 2.000 frame tanpa long task > 50 ms (Edge); E2E total 57 lolos + 1 skip; web 124 test, coverage 94%; pnpm verify hijau
- **Depends on:** T7.3
- **Objective:** Player yang memutar `Trace` apa pun (`PRD.md` FR-03).
- **Scope:** `Player`, `GridView`, `CodePanel`, `VarsPanel`, `NarrationPanel`, `ConsolePanel`, `Controls` (step, play/pause, speed, scrubber, shortcut), store Zustand, dan halaman dev `/dev/player` (hanya di non-production) yang memuat fixture trace.
- **Technical Requirements:** NFR-03 (2.000 frame, 60 fps); aksesibilitas grid (`SYSTEM_ARCHITECTURE.md` §6); `prefers-reduced-motion`; responsif hingga 360 px.
- **Expected Files:** `apps/web/src/components/player/*`, `apps/web/src/stores/player.ts`, `apps/web/src/app/dev/player/page.tsx`.
- **Implementation Instructions:** Komponen hanya bergantung pada `Trace` dari `@whipl/visualizer-engine`. Grid di-*memoize* per `GridSnapshot`.
- **Testing Requirements:** Test komponen (step, play sampai akhir, shortcut); Playwright performance: memutar 2.000 frame tanpa long task > 50 ms; axe di `/dev/player`.
- **Acceptance Criteria:** US-04 AC1, AC2, dan AC4 lolos di `/dev/player` dengan trace `morph.erosion`.
- **Definition of Done:** DoD global.

### T8.2 — Panel input dan parameter
- **Status:** [x] 2026-12-15 — US-05 AC1 dan AC2 lolos (komponen + Playwright di Edge, Firefox, WebKit); form untuk semua plugin diuji (label, config default, Acak selalu valid); trace panjang lewat Web Worker terbukti di browser; E2E total 81 lolos + 1 skip (dua putaran); web 202 test, coverage 95%; lint, typecheck, test, dan build web hijau di container Linux (build lokal terhalang symlink Windows, lihat Temuan)
- **Depends on:** T8.1
- **Objective:** Pengguna bisa mengedit input dan parameter visualizer bawaan.
- **Scope:** `MatrixEditor` (edit angka/toggle biner, acak, reset, ubah ukuran), `KernelEditor`, `SEEditor`, dan form parameter otomatis dari JSON Schema (`@rjsf/core` atau generator ringan buatan sendiri); validasi dengan `configSchema` plugin; menjalankan plugin di client (`runPlugin`) setiap kali input valid berubah.
- **Technical Requirements:** Validasi sesuai `PRD.md` FR-03; generator plugin dijalankan di Web Worker kecil jika jumlah frame > 1.000 agar UI tidak tersendat.
- **Expected Files:** `apps/web/src/components/player/params/*`, `apps/web/src/features/visualizer/useBuiltinTrace.ts`.
- **Implementation Instructions:** Ubah input → reset ke langkah 0.
- **Testing Requirements:** US-05 AC1 dan AC2 (komponen + Playwright).
- **Acceptance Criteria:** Test lolos.
- **Definition of Done:** DoD global.

### T8.3 — Halaman katalog dan series
- **Status:** [x] 2026-12-15 — `pnpm verify` hijau; E2E 112 lolos (Edge/Firefox/WebKit) termasuk US-01 AC1 & AC2; Lighthouse performance desktop 98–100 (mobile 63–73, lihat Temuan), CLS 0
- **Depends on:** T8.2
- **Objective:** `/`, `/series`, `/series/[slug]` (`PRD.md` FR-01).
- **Scope:** Server Component dengan ISR dan tag cache, progress pengguna diambil di client lewat `/me/progress` (tidak membuat halaman menjadi dinamis), skeleton, metadata SEO (title, description, Open Graph), dan `sitemap.xml` + `robots.txt`.
- **Technical Requirements:** NFR-01; tanpa CLS dari progress (ruang progress dicadangkan sejak awal).
- **Expected Files:** `apps/web/src/app/(public)/{page.tsx,series/page.tsx,series/[seriesSlug]/page.tsx}`, `apps/web/src/features/catalog/*`, `apps/web/src/app/{sitemap.ts,robots.ts}`.
- **Implementation Instructions:** `generateStaticParams` untuk series yang published.
- **Testing Requirements:** US-01 AC1 dan AC2 (E2E); Lighthouse lokal performance ≥ 90.
- **Acceptance Criteria:** Test lolos.
- **Definition of Done:** DoD global.

### T8.4 — Halaman lesson, MarkdownRenderer, dan revalidation
- **Status:** [x] 2026-12-15 — `pnpm verify` hijau (build akhir di Linux); E2E 146 lolos (Edge/Firefox/WebKit) termasuk US-02 AC1–AC3, US-11 AC1, publish → halaman berubah ≤ 60 s; 18 test XSS MarkdownRenderer; revalidate tanpa secret → 401
- **Depends on:** T8.3
- **Objective:** `/series/[s]/[l]` lengkap dengan konten, visualizer, prev/next, dan tombol "Tandai selesai" (`PRD.md` FR-02, FR-06).
- **Scope:** `MarkdownRenderer` aman (`SECURITY_GUIDELINES.md` §7), KaTeX, mount visualizer berdasarkan `visualizerType` (lazy import per group plugin), fallback visualizer tidak dikenal, status `in_progress` otomatis, route `POST /api/revalidate` (secret, tag/path), dan tombol "Coba tulis sendiri" (menuju Playground; template diisi di T9.4).
- **Technical Requirements:** Konten tetap terbaca tanpa JavaScript; layout desktop/mobile sesuai `PRD.md` §11.
- **Expected Files:** `apps/web/src/app/(public)/series/[seriesSlug]/[lessonSlug]/page.tsx`, `apps/web/src/components/markdown/MarkdownRenderer.tsx`, `apps/web/src/features/lesson/*`, `apps/web/src/app/api/revalidate/route.ts`.
- **Implementation Instructions:** Bandingkan secret revalidate dengan perbandingan constant-time.
- **Testing Requirements:** US-02 AC1–AC3 (E2E; AC2 memakai lesson uji berisi `<script>`); test unit MarkdownRenderer dengan payload XSS umum (`javascript:` link, `onerror`, `<iframe>`); revalidate tanpa secret → 401; publish lesson di API → halaman berubah ≤ 60 detik (E2E di stack Compose).
- **Acceptance Criteria:** Test lolos; US-11 AC1 lolos lewat UI.
- **Definition of Done:** DoD global.

### T8.5 — Halaman pencarian
- **Status:** [ ]
- **Depends on:** T8.4
- **Objective:** `/search?q=` (`PRD.md` FR-10).
- **Scope:** Input pencarian di header (debounce 300 ms), halaman hasil dengan highlight dari offset (tanpa HTML dari server), dan empty state.
- **Technical Requirements:** Hasil dirender sebagai teks; navigasi hasil dengan keyboard.
- **Expected Files:** `apps/web/src/app/(public)/search/page.tsx`, `apps/web/src/features/search/*`.
- **Implementation Instructions:** Query string sinkron dengan URL.
- **Testing Requirements:** US-03 AC1 (E2E); `q` berisi `<img src=x onerror=alert(1)>` tidak dieksekusi.
- **Acceptance Criteria:** Test lolos; **phase gate**: US-01 sampai US-06 lolos E2E.
- **Definition of Done:** DoD global.

---

## Phase 9 — Playground

### T9.1 — Python worker dan pemuatan Pyodide
- **Status:** [ ]
- **Depends on:** T8.5
- **Objective:** Pyodide + NumPy berjalan di Web Worker dari aset self-hosted, sesuai CSP.
- **Scope:** `python.worker.ts` (init, protokol pesan `init`/`run`/`result`/`progress`), script `upload-pyodide.sh` + `pyodide-manifest.json` (versi + hash), penyajian lokal di dev (`public/pyodide/` diabaikan Git, diunduh oleh script `pnpm pyodide:fetch`), progress unduhan (byte), dan **verifikasi CSP**: tentukan apakah cukup `'wasm-unsafe-eval'` atau perlu `'unsafe-eval'` khusus worker.
- **Technical Requirements:** Versi Pyodide dikunci; `loadPackage('numpy')` dari path sendiri; worker dibuat ulang setelah `terminate()`.
- **Expected Files:** `apps/web/src/workers/python.worker.ts`, `packages/python-tracer/{pyodide-manifest.json,src/protocol.ts}`, `infra/scripts/{upload-pyodide.sh,fetch-pyodide.mjs}`.
- **Implementation Instructions:** Hasil verifikasi CSP dicatat di ADR baru `0006-pyodide-csp.md`.
- **Testing Requirements:** Playwright: worker siap, `import numpy; numpy.__version__` mengembalikan string; tidak ada pelanggaran CSP di console; request jaringan hanya ke origin sendiri.
- **Acceptance Criteria:** Test lolos di Chromium, Firefox, dan WebKit; ADR-0006 ada.
- **Definition of Done:** DoD global.

### T9.2 — Tracer Python
- **Status:** [ ]
- **Depends on:** T9.1
- **Objective:** Merekam eksekusi kode pengguna menjadi `Trace` sesuai protokol (`SYSTEM_ARCHITECTURE.md` §5.4).
- **Scope:** `tracer.py` (settrace, snapshot, deteksi view/window, `written`, `current`, stdout, batas langkah, error mapping ke baris pengguna), adaptor TS yang memvalidasi output dengan skema `Trace`, dan benchmark.
- **Technical Requirements:** Hanya frame `<whipl>`; snapshot grid untuk ≤ 400 elemen; nilai bool → 0/1 dengan `dtype: 'bool'`; float dibulatkan 3 desimal untuk tampilan; traceback dipotong ke baris pengguna.
- **Expected Files:** `packages/python-tracer/tracer.py`, `packages/python-tracer/tests/test_tracer.py` (pytest + CPython + NumPy di CI), `packages/python-tracer/src/adapter.ts`.
- **Implementation Instructions:** Logika tracer harus berjalan identik di CPython (untuk test cepat) dan di Pyodide (untuk E2E). Tambahkan job `python-test` di CI (setup Python + pip install numpy pytest).
- **Testing Requirements:** pytest untuk US-07 AC1–AC3 dan AC6 (setara level data), batas langkah, view dengan stride berbeda (tidak ditandai window), array 30×30 → summary, dan exception di dalam fungsi; benchmark konvolusi manual 5×5 → < 2 s di Pyodide (Playwright, dicatat).
- **Acceptance Criteria:** Semua test lolos; benchmark sesuai target FR-04.
- **Definition of Done:** DoD global.

### T9.3 — UI Playground
- **Status:** [ ]
- **Depends on:** T9.2
- **Objective:** Halaman `/playground` sesuai `PRD.md` FR-04.
- **Scope:** Editor CodeMirror 6 (Python, tab = 4 spasi, penanda error per baris), tombol Run & Visualize, timer 5 detik + terminate + recreate worker, status loading Pyodide, player (reuse T8.1) + panel konsol, pesan error/limit/timeout, info batasan, dan contoh kode bawaan yang netral (bukan solusi lesson, mis. menjumlahkan tiap baris matriks).
- **Technical Requirements:** Code-splitting: Pyodide dan CodeMirror hanya dimuat di route ini; draft editor disimpan di `localStorage` (try/catch).
- **Expected Files:** `apps/web/src/app/playground/page.tsx`, `apps/web/src/features/playground/*`, `apps/web/src/components/editor/*`.
- **Implementation Instructions:** Kirim kode ke worker sebagai string; jangan pernah mengevaluasi kode di main thread.
- **Testing Requirements:** US-07 AC1–AC6 (E2E, termasuk AC4 `while True: pass` → pesan timeout ≤ 6 s lalu Run berikutnya berhasil tanpa reload).
- **Acceptance Criteria:** Test lolos di tiga browser.
- **Definition of Done:** DoD global.

### T9.4 — Snippet di Playground dan integrasi lesson
- **Status:** [ ]
- **Depends on:** T9.3
- **Objective:** Menyimpan, membuka, dan mengelola snippet; Playground dibuka dari lesson dengan template.
- **Scope:** Dialog Save (judul), `/playground?snippet=id`, halaman `/me/snippets` (daftar cursor, ganti nama, hapus dengan konfirmasi), dan template dari lesson (`?lesson=<id>`: berisi deklarasi matriks input lesson + komentar tujuan, **tanpa solusi**).
- **Technical Requirements:** Pengguna anonim yang menekan Save diarahkan ke login dengan draft tetap tersimpan lokal.
- **Expected Files:** `apps/web/src/features/snippets/*`, `apps/web/src/app/me/snippets/page.tsx`.
- **Implementation Instructions:** Template dibentuk dari `config` visualization pertama lesson (fungsi `toPythonTemplate` per plugin, opsional; fallback template generik).
- **Testing Requirements:** US-08 AC1 (E2E); snippet dibuka kembali identik byte-per-byte; kuota penuh menampilkan pesan.
- **Acceptance Criteria:** Test lolos; **phase gate**: US-07 dan US-08 lolos.
- **Definition of Done:** DoD global.

---

## Phase 10 — User Features & Studio (CMS)

### T10.1 — Dashboard dan progress
- **Status:** [ ]
- **Depends on:** T9.4
- **Objective:** `/me` menampilkan progress per series dan tombol "Lanjutkan" ke lesson terakhir.
- **Scope:** Halaman dashboard, komponen progress bar (aksesibel, `role="progressbar"`), optimistic update tombol "Tandai selesai" dengan rollback.
- **Technical Requirements:** SSR dinamis dengan cek sesi; `no-store`.
- **Expected Files:** `apps/web/src/app/me/page.tsx`, `apps/web/src/features/progress/*`.
- **Implementation Instructions:** Gagal menyimpan → toast + retry (`PRD.md` FR-06).
- **Testing Requirements:** US-11 (E2E); simulasi API 500 → status di-rollback.
- **Acceptance Criteria:** Test lolos.
- **Definition of Done:** DoD global.

### T10.2 — Pengaturan akun
- **Status:** [ ]
- **Depends on:** T10.1
- **Objective:** `/me/settings`: ubah nama, ubah password, logout semua perangkat, dan hapus akun.
- **Scope:** Form + dialog konfirmasi hapus akun (ketik ulang email + password).
- **Technical Requirements:** Setelah hapus akun → sesi hilang dan diarahkan ke beranda.
- **Expected Files:** `apps/web/src/app/me/settings/page.tsx`, `apps/web/src/features/account/*`.
- **Implementation Instructions:** Gunakan endpoint `/me/profile`, `/me/password`, `/auth/logout-all`, dan `DELETE /me`.
- **Testing Requirements:** E2E: ubah password → sesi di context browser kedua ter-logout; hapus akun → login gagal.
- **Acceptance Criteria:** Test lolos.
- **Definition of Done:** DoD global.

### T10.3 — Studio: series dan lesson
- **Status:** [ ]
- **Depends on:** T10.2
- **Objective:** Author mengelola category, series, dan lesson lewat UI (`PRD.md` FR-08).
- **Scope:** Layout `/studio` (hanya author/admin, cek di server via `/auth/me`), tabel series/lesson dengan filter status, form create/edit, editor Markdown + preview (MarkdownRenderer yang sama), drag-and-drop reorder (`@dnd-kit`), publish/archive, dan penanganan 409 `version_conflict` (tampilkan dialog muat ulang).
- **Technical Requirements:** Studio tidak di-cache dan tidak diindeks (`noindex`).
- **Expected Files:** `apps/web/src/app/studio/{layout.tsx,page.tsx,categories/*,series/*,lessons/[id]/*}`, `apps/web/src/features/studio/*`.
- **Implementation Instructions:** Peringatan "perubahan belum disimpan" saat meninggalkan editor.
- **Testing Requirements:** US-12 AC1 dan AC3 (E2E); US-13 AC1 (learner membuka `/studio` → dialihkan); konflik dua tab → dialog muncul.
- **Acceptance Criteria:** Test lolos.
- **Definition of Done:** DoD global.

### T10.4 — Studio: konfigurasi visualization
- **Status:** [ ]
- **Depends on:** T10.3
- **Objective:** Author menambah dan mengonfigurasi visualization dengan pratinjau langsung.
- **Scope:** Pemilih visualizer type dari `/admin/visualizer-types`, form otomatis dari JSON Schema + editor matriks dari T8.2, pratinjau player langsung, serta penampilan error 422 per field.
- **Technical Requirements:** Validasi client dengan skema yang sama sebelum dikirim.
- **Expected Files:** `apps/web/src/features/studio/visualizations/*`.
- **Implementation Instructions:** Reuse komponen params dan player; tidak ada duplikasi logika validasi.
- **Testing Requirements:** US-12 AC2 (E2E); visualization baru tampil di lesson publik setelah publish.
- **Acceptance Criteria:** Test lolos; objektif O3 dibuktikan dengan E2E "buat series baru → lesson → visualization → publish → tampil publik" tanpa deploy.
- **Definition of Done:** DoD global.

### T10.5 — Studio: pengguna dan audit log (admin)
- **Status:** [ ]
- **Depends on:** T10.4
- **Objective:** `/studio/users` dan `/studio/audit-logs` (`PRD.md` FR-09).
- **Scope:** Tabel pengguna (cari, filter role, ubah role/status dengan konfirmasi) dan tabel audit log (filter, cursor pagination, detail metadata JSON dirender sebagai teks).
- **Technical Requirements:** Hanya admin; author yang membuka diarahkan ke `/studio`.
- **Expected Files:** `apps/web/src/app/studio/{users,audit-logs}/*`.
- **Implementation Instructions:** Tampilkan pesan `last_admin` dengan jelas.
- **Testing Requirements:** US-14 (E2E).
- **Acceptance Criteria:** Test lolos; **phase gate**: US-11, US-12, US-14 lolos.
- **Definition of Done:** DoD global.

---

## Phase 11 — Hardening & Security Testing

### T11.1 — Matriks otorisasi otomatis
- **Status:** [ ]
- **Depends on:** T10.5
- **Objective:** Membuktikan setiap endpoint menegakkan akses dengan benar.
- **Scope:** Test integrasi yang dibangkitkan dari daftar route: untuk setiap endpoint × {anonim, learner, author, admin, pemilik lain} → status yang diharapkan dari tabel di `apps/api/test/security/access-matrix.ts`; CSRF wajib untuk semua method tulis.
- **Technical Requirements:** Test gagal jika ada route baru yang belum masuk matriks.
- **Expected Files:** `apps/api/test/security/{access-matrix.ts,access-matrix.int-spec.ts}`.
- **Implementation Instructions:** Matriks ditulis manual (bukan diturunkan dari dekorator) agar benar-benar menjadi pemeriksaan independen.
- **Testing Requirements:** Matriks itu sendiri.
- **Acceptance Criteria:** 100% route tercakup dan lolos.
- **Definition of Done:** DoD global.

### T11.2 — CSP dan header keamanan
- **Status:** [ ]
- **Depends on:** T11.1
- **Objective:** CSP ketat (`SECURITY_GUIDELINES.md` §7) berjalan tanpa merusak fitur.
- **Scope:** Nonce di `middleware.ts`, CSP khusus worker (hasil ADR-0006), endpoint `report-to`/`report-uri` (`/api/v1/telemetry/csp`, dengan rate limit), mode Report-Only lewat flag `CSP_REPORT_ONLY=true` selama pengujian awal, dan test header.
- **Technical Requirements:** Halaman ISR tetap bekerja (lihat risiko di `IMPLEMENTATION_ROADMAP.md` §5).
- **Expected Files:** `apps/web/src/middleware.ts`, `apps/web/next.config.ts` (headers), `apps/api/src/modules/telemetry/*`.
- **Implementation Instructions:** Ikuti panduan CSP Next.js versi yang dipakai; catat pendekatan akhirnya di ADR-0007.
- **Testing Requirements:** Playwright: tidak ada pelanggaran CSP di semua halaman utama (listener `securitypolicyviolation`); inline `<script>` yang disuntikkan lewat konten tidak dieksekusi; securityheaders-style check script → semua header ada.
- **Acceptance Criteria:** Test lolos di tiga browser.
- **Definition of Done:** DoD global.

### T11.3 — Suite E2E lengkap dan aksesibilitas
- **Status:** [ ]
- **Depends on:** T11.2
- **Objective:** Setiap acceptance criteria di `PRD.md` §8 dipetakan ke test.
- **Scope:** Lengkapi test yang belum ada; file `tests/e2e/TRACEABILITY.md` (US/AC → file test); axe di semua halaman; uji viewport 360 px.
- **Technical Requirements:** Test paralel dan stabil (retry 0 di lokal, maks. 1 di CI).
- **Expected Files:** `tests/e2e/**`, `tests/e2e/TRACEABILITY.md`.
- **Implementation Instructions:** Gunakan fixture login lewat API (bukan UI) untuk kecepatan, kecuali test alur login itu sendiri.
- **Testing Requirements:** Seluruh suite.
- **Acceptance Criteria:** 100% AC punya test; 0 pelanggaran axe serious/critical; suite stabil 3 run berturut-turut.
- **Definition of Done:** DoD global.

### T11.4 — DAST dan gerbang keamanan CI
- **Status:** [ ]
- **Depends on:** T11.3
- **Objective:** Pemeriksaan keamanan otomatis yang memblokir rilis bermasalah.
- **Scope:** ZAP baseline terhadap stack Compose di CI, aturan ZAP yang di-*tune* (`tests/security/zap-rules.tsv`), Trivy filesystem, dan dokumentasi proses triage.
- **Technical Requirements:** Gagal pada temuan High; Medium harus di-*triage* dengan alasan tertulis.
- **Expected Files:** `.github/workflows/security.yml`, `tests/security/*`, `docs/runbooks/security-triage.md`.
- **Implementation Instructions:** Di T13.4, ZAP dipindahkan ke workflow release (stack production-like di CI).
- **Testing Requirements:** Workflow dijalankan.
- **Acceptance Criteria:** 0 temuan High; laporan tersimpan sebagai artifact CI.
- **Definition of Done:** DoD global; **phase gate**.

---

## Phase 12 — Performance Optimization

### T12.1 — Budget performa frontend
- **Status:** [ ]
- **Depends on:** T11.4
- **Objective:** Memenuhi NFR-01 dan budget bundle.
- **Scope:** `size-limit` (JS awal halaman lesson ≤ 170 KB gzip), Lighthouse CI (beranda, series, lesson, playground sebelum Run), optimasi (dynamic import plugin per group, preload font, gambar), dan pelaporan Web Vitals (`/telemetry/vitals`).
- **Technical Requirements:** Lighthouse performance ≥ 90 dan accessibility ≥ 95 (mobile preset).
- **Expected Files:** `.size-limit.json`, `lighthouserc.json`, update `ci.yml`.
- **Implementation Instructions:** Gunakan `@next/bundle-analyzer` untuk menemukan dependency besar; laporan sebelum/sesudah dicatat di PR.
- **Testing Requirements:** CI menjalankan size-limit dan Lighthouse CI.
- **Acceptance Criteria:** Semua budget terpenuhi.
- **Definition of Done:** DoD global.

### T12.2 — Performa database dan cache
- **Status:** [ ]
- **Depends on:** T12.1
- **Objective:** Query efisien pada data besar.
- **Scope:** Jalankan `seed:large`, `EXPLAIN ANALYZE` untuk semua query repository (daftar di `docs/reports/query-plan-<tanggal>.md`), tambah atau ubah index bila perlu (lewat migrasi), dan verifikasi hit rate cache Redis.
- **Technical Requirements:** Aturan `DATABASE_DESIGN.md` §4 (tanpa seq scan di tabel besar).
- **Expected Files:** `docs/reports/query-plan-*.md`, migrasi baru bila ada.
- **Implementation Instructions:** Aktifkan `pg_stat_statements` di dev untuk menemukan query terlambat.
- **Testing Requirements:** Benchmark autocannon endpoint baca utama.
- **Acceptance Criteria:** p95 lokal < 50 ms untuk endpoint baca; laporan tersimpan.
- **Definition of Done:** DoD global.

### T12.3 — Load test
- **Status:** [ ]
- **Depends on:** T12.2
- **Objective:** Membuktikan NFR-02 dan NFR-04.
- **Scope:** Skenario k6: (a) browsing anonim (katalog → lesson), (b) pengguna login (progress + snippet), (c) spike 5× selama 1 menit, (d) soak 30 menit; threshold k6 sesuai NFR. Dijalankan terhadap stack production-like lokal (Compose dengan 2 replika api/web di balik Nginx).
- **Technical Requirements:** Akun uji dibuat dengan script, bukan lewat endpoint register (agar tidak terkena rate limit); rate limit IP diberi pengecualian khusus untuk IP load generator **hanya bila `LOADTEST_ALLOW_IP` di-set** (tidak pernah di build rilis).
- **Expected Files:** `tests/load/{browse.js,auth-user.js,spike.js,soak.js,README.md}`, `docs/reports/load-test-<tanggal>.md`.
- **Implementation Instructions:** Catat bottleneck dan tindakan tuning (ukuran pool, jumlah replika).
- **Testing Requirements:** Skenario di atas.
- **Acceptance Criteria:** 200 RPS dengan error < 0,1%, p95 baca < 200 ms, p95 tulis < 400 ms; tidak ada memory leak pada soak (RSS stabil ±10%).
- **Definition of Done:** DoD global; **phase gate**.

---

## Phase 13 — CI/CD & Deployment Lokal (production-like)

> **Target saat ini: lokal saja, tanpa domain dan tanpa cloud.** "Production" berarti stack production-like yang berjalan di laptop lewat Docker Compose, diakses di `https://whipl.localhost`. Task cloud ada di **Lampiran C** dan **tidak dikerjakan** tanpa izin pemilik.

### T13.1 — Build dan scan image di CI
- **Status:** [ ]
- **Depends on:** T12.3
- **Objective:** Image rilis yang terverifikasi dan bisa ditelusuri, dibangun di CI.
- **Scope:** Workflow reusable: build image web dan api (amd64), Trivy (gagal pada high/critical), SBOM CycloneDX sebagai artifact CI. Push ke GHCR **opsional** dan dikendalikan input workflow `push: false` (default).
- **Technical Requirements:** Cache layer Buildx (GHA cache); tag `whipl-<app>:<git-sha>`; `permissions: packages: write` hanya bila `push: true`.
- **Expected Files:** `.github/workflows/build-images.yml`.
- **Implementation Instructions:** Workflow dipanggil oleh `release.yml` (T13.4).
- **Testing Requirements:** Jalankan workflow di branch uji.
- **Acceptance Criteria:** Build sukses; laporan Trivy dan SBOM tersedia sebagai artifact.
- **Definition of Done:** DoD global.

### T13.2 — Stack production-like lokal
- **Status:** [ ]
- **Depends on:** T13.1
- **Objective:** Menjalankan Whipl di laptop dengan topologi yang sama seperti production: Nginx + TLS + 2 replika web + 2 replika api + worker + PostgreSQL + Redis.
- **Scope:** `compose.edge.yml` (nginx), `compose.app.yml` (blue/green project), `compose.data.yml` (postgres 17, redis 7, mailpit), sertifikat lokal dengan **mkcert** untuk `whipl.localhost`, Nginx mode lokal (blok allowlist/real-IP Cloudflare dimatikan lewat variabel template, HSTS dimatikan), penyajian Pyodide dari Nginx di path `/pyodide/`, role DB (`roles.sql`), dan script `pnpm local:up`, `local:down`, `local:logs`.
- **Technical Requirements:** Data PostgreSQL di volume bernama; container dengan hardening yang sama seperti production (`DEPLOYMENT_GUIDE.md` §4); `.env.local-prod` dibuat dari `.env.example` oleh script `infra/scripts/init-local-env.sh` (membuat secret acak, tidak di-commit).
- **Expected Files:** `infra/compose/{compose.edge.yml,compose.app.yml,compose.data.yml}`, `infra/scripts/{init-local-env.sh,local-certs.sh}`, `infra/nginx/conf.d/whipl.local.conf`, `docs/runbooks/local-setup.md`.
- **Implementation Instructions:** `whipl.localhost` otomatis mengarah ke 127.0.0.1 di browser modern; tetap dokumentasikan entri `/etc/hosts` sebagai cadangan. Cookie `__Host-` bekerja karena koneksinya HTTPS.
- **Testing Requirements:** `pnpm local:up` dari kondisi bersih; buka `https://whipl.localhost` tanpa peringatan sertifikat; jalankan smoke test (T13.3) dan suite E2E terhadap stack ini.
- **Acceptance Criteria:** (1) Semua container `healthy`; (2) E2E lolos terhadap `https://whipl.localhost`; (3) mematikan satu replika api tidak menyebabkan request gagal; (4) `shellcheck` bersih untuk semua script.
- **Definition of Done:** DoD global.

### T13.3 — Script deploy blue-green dan rollback (lokal)
- **Status:** [ ]
- **Depends on:** T13.2
- **Objective:** Mekanisme deploy tanpa downtime dan rollback cepat, dibuktikan di stack lokal (`DEPLOYMENT_GUIDE.md` §7–8). Script yang sama nanti dipakai di cloud.
- **Scope:** `deploy.sh <tag>`, `switch.sh <warna>`, `smoke.sh <base-url>`, `migrate.sh`.
- **Technical Requirements:** `set -euo pipefail`; log setiap langkah; gagal di langkah mana pun → warna aktif tidak berubah; target host dan base URL diambil dari argumen/env (tidak hard-code `localhost`).
- **Expected Files:** `infra/scripts/{deploy.sh,switch.sh,smoke.sh,migrate.sh}`.
- **Implementation Instructions:** Image dibangun lokal dengan tag SHA (`pnpm local:build`).
- **Testing Requirements:** Deploy versi A → deploy versi B sambil k6 mengirim traffic konstan → 0 request gagal; deploy versi yang health-nya sengaja gagal → dibatalkan dan A tetap aktif; `switch.sh` mengembalikan dalam < 10 detik.
- **Acceptance Criteria:** Ketiga skenario lolos dan hasilnya dicatat di `docs/reports/deploy-test-<tanggal>.md`.
- **Definition of Done:** DoD global.

### T13.4 — Workflow release (CI)
- **Status:** [ ]
- **Depends on:** T13.3
- **Objective:** Setiap tag rilis terverifikasi otomatis di lingkungan production-like.
- **Scope:** `release.yml` dipicu tag `v*`: build image (T13.1) → menjalankan stack production-like di runner CI (Compose, sertifikat self-signed, `smoke.sh` dengan `--insecure`) → migrasi → E2E → ZAP baseline (memindahkan target ZAP dari T11.4) → membuat GitHub Release berisi changelog, laporan Trivy, dan SBOM.
- **Technical Requirements:** Tidak ada SSH maupun deploy ke server; tidak ada secret production.
- **Expected Files:** `.github/workflows/release.yml`.
- **Implementation Instructions:** Gunakan ulang file Compose dari T13.2 dengan override khusus CI (`compose.ci.yml`).
- **Testing Requirements:** Push tag `v0.1.0`.
- **Acceptance Criteria:** Workflow sukses end-to-end dan GitHub Release terbentuk.
- **Definition of Done:** DoD global.

### T13.5 — Backup dan restore drill (lokal)
- **Status:** [ ]
- **Depends on:** T13.4
- **Objective:** Membuktikan data bisa dipulihkan (NFR-06 versi lokal).
- **Scope:** `backup.sh` (`pg_dump -Fc` dari container postgres → enkripsi `age` → folder `./backups/` yang diabaikan Git, rotasi 14 file), `restore.sh` (ke database baru `whipl_restore` lalu verifikasi), `verify-backup.sh`, runbook, dan drill pertama.
- **Technical Requirements:** Private key `age` disimpan di luar repo (mis. `~/.config/whipl/age.key`); script menolak jalan bila key publik tidak ada.
- **Expected Files:** `infra/scripts/{backup.sh,restore.sh,verify-backup.sh}`, `docs/runbooks/{restore.md,restore-log.md}`.
- **Implementation Instructions:** Sediakan `pnpm local:backup` dan `pnpm local:restore <file>`.
- **Testing Requirements:** Backup → hapus data uji → restore → jumlah baris users/series/lessons sama dengan sebelum dihapus → E2E lolos.
- **Acceptance Criteria:** Drill sukses dan tercatat di `restore-log.md` beserta durasinya.
- **Definition of Done:** DoD global; **phase gate**.

---

## Phase 14 — Monitoring & Readiness (lokal)

### T14.1 — Stack observability lokal
- **Status:** [ ]
- **Depends on:** T13.5
- **Objective:** Metrik, log, dan dashboard yang bisa dipakai untuk debugging dan latihan menangani insiden.
- **Scope:** `compose.ops.yml`: Prometheus (scrape api, nginx-exporter, node-exporter/cAdvisor), Loki + promtail, Grafana (port 3001, login admin dari env), dan dashboard sebagai JSON di repo (Overview RED, API per route, Nginx, container, DB, Web Vitals).
- **Technical Requirements:** Grafana hanya listen di `127.0.0.1`; retensi Prometheus 7 hari dan Loki 7 hari (lokal).
- **Expected Files:** `infra/compose/compose.ops.yml`, `infra/observability/{prometheus.yml,promtail.yml,loki.yml,dashboards/*.json,provisioning/*}`.
- **Implementation Instructions:** Dashboard dan datasource di-*provision* otomatis saat container start (tanpa klik manual).
- **Testing Requirements:** Request uji dengan `X-Request-Id` tertentu dapat ditemukan di Loki; panel RED menampilkan data saat k6 berjalan.
- **Acceptance Criteria:** Semua dashboard menampilkan data dari stack lokal.
- **Definition of Done:** DoD global.

### T14.2 — Alert dan pelacakan error
- **Status:** [ ]
- **Depends on:** T14.1
- **Objective:** Masalah terdeteksi otomatis.
- **Scope:** Alert rules Grafana (`SYSTEM_ARCHITECTURE.md` §9.3, tanpa alert backup offsite) dengan notifikasi ke email lewat Mailpit (dan Telegram opsional), Prometheus **blackbox exporter** sebagai pengganti uptime monitor eksternal, serta Sentry **opsional** (DSN kosong = nonaktif tanpa error).
- **Technical Requirements:** Setiap alert punya link runbook di anotasinya.
- **Expected Files:** `infra/observability/alerts/*.yml`, `docs/runbooks/alerts/*.md`.
- **Implementation Instructions:** Picu 5xx buatan lewat route uji yang hanya aktif bila `ENABLE_FAULT_INJECTION=true` (tidak pernah di build rilis).
- **Testing Requirements:** Setiap alert diuji minimal sekali.
- **Acceptance Criteria:** Notifikasi semua alert uji muncul di Mailpit.
- **Definition of Done:** DoD global.

### T14.3 — Runbook dan readiness lokal
- **Status:** [ ]
- **Depends on:** T14.2
- **Objective:** Sistem lokal lengkap, terdokumentasi, dan siap dipindah ke cloud kapan pun.
- **Scope:** Runbook (setup lokal, deploy, rollback, restore, insiden, rotasi secret), halaman Privacy & Terms versi draft, akun admin awal lewat `create-admin`, dan checklist readiness lokal (`DEPLOYMENT_GUIDE.md` §11).
- **Technical Requirements:** Tidak ada nilai yang hard-code ke `localhost` di kode aplikasi (semua lewat env), sehingga pindah ke cloud hanya mengubah konfigurasi.
- **Expected Files:** `docs/runbooks/*.md`, `apps/web/src/app/(public)/{privacy,terms}/page.tsx`.
- **Implementation Instructions:** Jalankan `grep -rn "localhost" apps packages` untuk memastikan hanya ada di file test/config dev.
- **Testing Requirements:** Walkthrough runbook dari mesin bersih: clone → `pnpm local:up` → aplikasi jalan dalam < 30 menit.
- **Acceptance Criteria:** Semua item checklist readiness lokal dicentang dengan bukti.
- **Definition of Done:** DoD global; rilis `v1.0.0` (lokal).

---

## Lampiran C — Migrasi ke Cloud (DITUNDA)

> **Jangan dikerjakan** sampai pemilik proyek secara eksplisit meminta. Bagian ini mencatat pekerjaan yang dibutuhkan saat Whipl dipindah ke domain dan cloud. Detail teknis tetap mengacu ke `DEPLOYMENT_GUIDE.md` §12.

| ID | Task | Ringkasan |
|---|---|---|
| C1 | Domain & Cloudflare | Daftar domain, nameserver ke Cloudflare, SSL Full (strict), Origin CA, WAF dan rate limit rules, aktifkan kembali snippet allowlist/real-IP Cloudflare dan HSTS di Nginx |
| C2 | Provisioning cloud | VPC, Droplet, Managed PostgreSQL + standby, Managed Redis, Spaces + CDN untuk Pyodide; `bootstrap-host.sh` (hardening SSH, UFW, fail2ban) |
| C3 | Pipeline deploy | GitHub Environments `staging`/`production`, push image ke GHCR, `release-staging.yml` dan `release-prod.yml` dengan approval manual, memanfaatkan `deploy.sh` dari T13.3 lewat SSH |
| C4 | Backup offsite & uptime | `pg_dump` terenkripsi ke bucket region lain, PITR managed, uptime monitor eksternal, Sentry aktif, alert backup offsite |
| C5 | Go-live publik | Halaman legal final, load test ulang di staging, checklist go-live cloud |

---

## Temuan (diisi selama implementasi)

| Tanggal | Task | Temuan | Keputusan pemilik |
|---|---|---|---|
| 2026-12-07 | — | Skill `frontend-design` tidak tersedia | Ganti ke `design-taste-frontend` (CLAUDE.md §5) |
| 2026-12-07 | — | DEVELOPMENT_GUIDELINES §4: tag memicu deploy production, bertentangan dengan target lokal | Deploy lokal dulu; tag hanya memicu release CI (T13.4) |
| 2026-12-07 | T9.1 | URL Pyodide/CSP hard-code `cdn.whipl.app` | Diambil dari env `CDN_BASE_URL` |
| 2026-12-07 | T1.1 | Node 26 tidak membundel corepack | pnpm dipasang global via npm, versi tetap dikunci di `packageManager` |
| 2026-12-07 | — | Penomoran ganda §6 di CLAUDE.md | Dirapikan (§6–§8) |
| 2026-12-07 | T1.2 | gitleaks adalah binary Go, bukan paket npm, sehingga versinya tidak terkunci di lockfile | Dipasang via winget (8.30.1) dan dicatat di README; di CI (T1.4) dipin lewat action ber-SHA. Menunggu konfirmasi pemilik |
| 2026-12-07 | T1.2 | Sejak gitleaks 8.19, `protect` sudah deprecated (pengganti: `gitleaks git --staged`) tetapi masih berfungsi | Tetap `protect --staged` sesuai task; bisa diganti nanti. Menunggu konfirmasi pemilik |
| 2026-12-07 | T1.2 | commitlint hanya menegakkan format Conventional Commits; Task ID `[Tx.y]` belum diwajibkan secara otomatis | Belum diwajibkan agar commit otomatis (Dependabot, merge) tidak ditolak. Menunggu konfirmasi pemilik |
| 2026-12-07 | T1.3 | pnpm 12 menolak paket yang dirilis < 24 jam (`minimumReleaseAge`); `next@16.5.1` rilis hari ini | Dipakai `next@16.5.0`; policy tidak dilonggarkan. Menunggu konfirmasi pemilik |
| 2026-12-07 | T1.3 | Di Windows, `pnpm install` dan `next build` (standalone) gagal/macet karena Windows Defender memindai symlink | Folder proyek dan store pnpm dikecualikan di Windows Security oleh pemilik |
| 2026-12-07 | T1.4 | Dependabot membuka PR TypeScript 7.0.2; lint gagal karena typescript-eslint hanya mendukung `<6.1` | PR ditutup; update major `typescript` diabaikan di `dependabot.yml` sampai typescript-eslint mendukung 7.x |
| 2026-12-07 | T2.1 | Default env: secret hanya punya default di `development`; `PORT`, `LOG_LEVEL`, dan feature flag punya default non-sensitif di semua environment; `DATABASE_URL`/`REDIS_URL`/`APP_ORIGIN` selalu wajib | Interpretasi "default hanya untuk development". Menunggu konfirmasi pemilik |
| 2026-12-07 | T2.1 | `MAIL_PROVIDER=smtp` (Mailpit) belum punya variabel host/port SMTP di `DEPLOYMENT_GUIDE.md` §3 | Ditambahkan saat modul `mail` dibuat. Menunggu konfirmasi pemilik |
| 2026-12-07 | T2.1 | `next start` memberi peringatan untuk `output: 'standalone'` (seharusnya `node .next/standalone/apps/web/server.js`) | Skrip `start` tetap `next start` untuk lokal; image Docker (T2.2) memakai `server.js` |
| 2026-12-07 | T2.2 | Runtime image memakai `alpine:3.25` + binary `node` dan library C++ yang disalin dari `node:26.14.0-alpine3.25` (keduanya dipin digest), tanpa npm/yarn | Agar < 250 MB dengan margin dan mengurangi permukaan CVE |
| 2026-12-07 | T2.2 | Docker Desktop (image store containerd) menampilkan ukuran = blob terkompresi + layer ter-unpack (api 265 MB); ukuran rootfs sebenarnya 194,6 MB | AC diukur dengan rootfs (`du -sx /`) dan ukuran terkompresi |
| 2026-12-07 | T2.2 | Di Windows, `next build` standalone masih sesekali EPERM saat membuat symlink (±1 dari 2 percobaan); build Docker/CI (Linux) tidak terdampak | Developer Mode Windows menghilangkan masalah ini. Menunggu keputusan pemilik |
| 2026-12-08 | T2.3 | `apps/api` belum punya script `dev`, dan `dev` web gagal karena Next.js meneruskan `--env-file-if-exists` ke `NODE_OPTIONS` proses anaknya | Ditambahkan runner kecil tanpa dependency baru: `apps/api/scripts/dev.mjs` (`tsc --watch` + `node --watch`) dan `apps/web/scripts/dev.mjs` (`process.loadEnvFile`) |
| 2026-12-08 | T2.3 | Port host PostgreSQL dan Nginx bisa bentrok dengan instalasi lain (di mesin pemilik 5432, 5433, dan 8080 dipakai container proyek lain) | Port host dibuat bisa diatur lewat `POSTGRES_PORT` dan `NGINX_PORT` (default 5432 dan 8080, ditambahkan ke `.env.example`); script `dev:infra` memakai `--env-file .env`, sehingga `.env` harus disalin dulu |
| 2026-12-08 | T2.3 | Role `whipl_app`/`whipl_migrator` di `DATABASE_URL*` belum ada di container dev; `pnpm db:migrate`/`db:seed` di `DEVELOPMENT_GUIDELINES.md` §1 belum tersedia | Dibuat di T3.1 (`roles.sql`) dan T3.x; AC3 diverifikasi untuk langkah yang sudah ada |
| 2026-12-08 | T2.3 | `next dev` (16.5) menulis `apps/web/AGENTS.md` berisi instruksi untuk agen AI dan menulisnya ulang jika dihapus; bisa dimatikan dengan `agentRules: false` + `experimental.agentUpgrade: false` di `next.config.ts` | Belum di-commit. Menunggu keputusan pemilik: commit file itu atau matikan lewat config |
| 2026-12-08 | T2.4 | Image nginx resmi (1.30.8-alpine) tidak punya modul brotli; menambahkannya berarti membangun image nginx sendiri | Pemilik (2026-12-08): gzip saja di origin; brotli di edge Cloudflare. `SYSTEM_ARCHITECTURE.md` §10.1 diperbarui |
| 2026-12-08 | T2.4 | Upstream dengan `resolve` (re-resolve DNS runtime) membuat ±1 dari 10 request gagal 504 tanpa retry saat satu replika dimatikan | Upstream di-resolve statis saat start/reload. Konsekuensi untuk T13.2: Nginx harus start setelah container app aktif, dan `deploy.sh` selalu reload |
| 2026-12-08 | T2.4 | Nama file sertifikat dibuat netral `certs/tls.{crt,key}` (dokumen semula `origin.pem/key`, khusus Cloudflare) agar sama untuk mkcert lokal dan Origin CA | `DEPLOYMENT_GUIDE.md` §5 diperbarui |
| 2026-12-08 | T2.4 | Access log memakai `$uri` (tanpa query string) karena query bisa membawa token; `type` problem+json dari Nginx = `about:blank` agar tidak hard-code domain | Sesuai `SECURITY_GUIDELINES.md` §12 |
| 2026-12-08 | T2.5 | `prom-client` deprecated di npm (diganti `@prometheus-io/client`, paket resmi organisasi Prometheus) | Pemilik (2026-12-08): pakai `@prometheus-io/client` 0.16.1. `SYSTEM_ARCHITECTURE.md` §3 diperbarui |
| 2026-12-08 | T2.5 | Request id, access log, dan metrik dipasang sebagai hook Fastify (`common/http/request-id.ts`, `infra/http/http-hooks.ts`), bukan interceptor Nest, karena interceptor tidak berjalan untuk route tak dikenal, error guard, dan error body parser | Menyimpang dari *Expected Files* (`request-id.interceptor.ts`) |
| 2026-12-08 | T2.5 | `fastify` 5.12.8 ditambahkan sebagai dependency langsung api (versi sama dengan milik `@nestjs/platform-fastify`) untuk tipe `FastifyRequest/Reply` | Bagian stack yang sudah ada; tidak ada salinan ganda di lockfile |
| 2026-12-08 | T2.5 | `app.close()` Nest menjalankan `onModuleDestroy` **sebelum** server HTTP berhenti | Untuk T3.2/T4.1: tutup Prisma/Redis di `onApplicationShutdown`, bukan `onModuleDestroy` (dicatat di `graceful-shutdown.ts`) |
| 2026-12-08 | T2.5 | Sentry v11 mengumpulkan header, cookie, body, dan variabel lokal secara default | Semua `dataCollection` dimatikan; Sentry hanya dimuat jika `SENTRY_DSN_API` diisi. Env baru `APP_VERSION` (release di log dan Sentry; image Docker mengisinya dengan git SHA) |
| 2026-12-08 | T2.5 | `type` problem+json dibentuk dari `APP_ORIGIN` (`<APP_ORIGIN>/errors/<code>`) agar tidak hard-code domain `whipl.app` seperti contoh di `API_SPECIFICATION.md` §2 | Di production hasilnya sama dengan contoh dokumen |
| 2026-12-08 | T3.1 | Prisma 7.10.1 (stabil terbaru; tag `latest` npm menunjuk 8.0.0-rc): wajib `prisma.config.ts`, generator `prisma-client` (output `src/generated/prisma`, tidak di-commit, dibuat oleh `build`/`typecheck`), dan driver adapter `@prisma/adapter-pg`. Build script `prisma`/`@prisma/engines` diizinkan di `allowBuilds`; `ssh2`/`cpu-features`/`protobufjs` (dari Testcontainers) tidak | Bagian dari Prisma dan Testcontainers yang sudah ada di `SYSTEM_ARCHITECTURE.md` §3 |
| 2026-12-08 | T3.1 | Agar `prisma migrate diff` kosong: unique deferrable `lessons(series_id, order_index)` juga ditulis sebagai `@@unique` di schema, dan `search_vector` diberi `@default(dbgenerated())`. CHECK dan partial GIN index tidak terbaca oleh diff, jadi tidak perlu penanda | Diuji oleh `schema.int-spec.ts` (AC2) |
| 2026-12-08 | T3.1 | `audit_logs.id` diubah manual dari `BIGSERIAL` (keluaran Prisma) ke `BIGINT GENERATED BY DEFAULT AS IDENTITY` sesuai §3.10; diff tetap kosong | — |
| 2026-12-08 | T3.1 | Test integrasi skema memakai `vitest.int.config.ts` + `pnpm --filter @whipl/api test:int` (belum masuk `pnpm test`/CI) | Dimasukkan ke `pnpm test` dan job CI di T3.2 |
| 2026-12-08 | T3.1 | Role dev dibuat oleh init script compose saat volume kosong; volume dev lama perlu `down -v`. `prisma migrate reset` ditolak Prisma bila dijalankan AI tanpa persetujuan eksplisit pemilik | DB dev lokal pemilik perlu `pnpm db:reset` sekali (migrasi init diubah setelah sempat diterapkan di DB dev saya) |
| 2026-12-08 | T3.1 | `pnpm audit` high: `@prisma/config` 7.10.1 mengunci `effect` 3.20.0 (GHSA-7589-6fvf-x4pw, ReDoS); belum ada rilis Prisma stabil yang memperbaikinya | Override `effect: 3.22.6` (major sama, versi patch) di `pnpm-workspace.yaml`; hapus saat Prisma memperbarui dependensinya |
| 2026-12-08 | T3.2 | Selain *Expected Files*: `test/setup/reset.ts` (truncate per file, dipisah dari `db.ts` karena `db.ts` adalah globalSetup Vitest) dan `modules/catalog/category.repository.ts` sebagai repository contoh (dipakai lagi di T6.1). `vitest.int.config.ts` dari T3.1 diganti `vitest.config.ts` dengan dua project (`unit`, `integration`); `schema.int-spec.ts` dipindah ke `apps/api/test/schema/` sesuai `DEVELOPMENT_GUIDELINES.md` §7 | — |
| 2026-12-08 | T3.2 | CI: job `test` menjalankan unit test saja untuk api; integration API di job `integration` (service container Postgres, `roles.sql` via `docker exec`). `pnpm test` lokal tetap menjalankan keduanya (butuh Docker) | — |
| 2026-12-08 | T3.2 | `DATABASE_URL` di env fixture unit test diarahkan ke `127.0.0.1:1` (koneksi langsung ditolak) agar `/health/ready` → 503 teruji tanpa DB | — |
| 2026-12-08 | T3.3 | `@node-rs/argon2` 2.2.2 ditambahkan sekarang (disebut di `SECURITY_GUIDELINES.md` §3, belum di `SYSTEM_ARCHITECTURE.md` §3) karena pengguna dev butuh hash Argon2id. Helper `src/common/security/password-hash.ts` (parameter OWASP) dipakai ulang di T4.2 | Prioritas dokumen: SECURITY_GUIDELINES > SYSTEM_ARCHITECTURE |
| 2026-12-08 | T3.3 | Script seed memakai Prisma client langsung (bukan `*.repository.ts`) karena berada di luar aplikasi (`apps/api/prisma/`, tooling), dan dikompilasi lewat `tsconfig.seed.json` ke `dist/seed` (tanpa dependency `tsx`). Env baru `SEED_DEFAULT_PASSWORD` divalidasi di `src/infra/config/seed-env.ts` | — |
| 2026-12-08 | T3.3 | Seed: password pengguna dev hanya diisi saat dibuat (seed ulang tidak me-reset password yang sudah diganti). `seed:large` memakai satu hash untuk 10.000 pengguna, dan memasukkan lesson hanya yang belum ada karena constraint deferrable `(series_id, order_index)` tidak bisa menjadi arbiter `ON CONFLICT` | — |
| 2026-12-08 | T3.3 | Test graceful shutdown (T2.5) flaky di bawah beban (`pnpm verify` dengan integration test): urutan "response diterima klien" vs "exit" di proses yang sama tidak deterministik | Asersi diganti ke maksud test: exit 0 tidak lebih awal dari selesainya request 2 s, dan respons tetap 200 |
| 2026-12-08 | T4.1 | Dependency: `ioredis` 6.1.1 (disebut di scope T4.1) dan `@testcontainers/redis` 12.2.2 (dev). Harness integrasi kini juga menyediakan Redis (Testcontainers lokal, service container `redis` di job CI `integration`), di-*flush* per file | — |
| 2026-12-08 | T4.1 | Sesi bisa anonim (`userId`/`role` null) agar T4.2 bisa mengikat token CSRF ke sesi sebelum login (`API_SPECIFICATION.md` §4.2 `GET /auth/csrf`). `rotate` membuat sesi baru (`createdAt` baru) dan menghapus yang lama. Hash sid memakai SHA-256 biasa sesuai `DATABASE_DESIGN.md` §5; `SESSION_SECRET` belum dipakai | — |
| 2026-12-08 | T4.1 | Bila Redis tidak tersedia: api tetap start (koneksi di latar, `/health/ready` → 503 `redis: fail`), `SessionGuard` memperlakukan request sebagai anonim (gagal tertutup untuk route terlindungi), dan cookie tidak dihapus. Cookie sesi yang tidak dikenal/kedaluwarsa dihapus lewat `Set-Cookie` Max-Age=0 | — |
| 2026-12-08 | T4.2 | `nestjs-zod` (disebut di `SYSTEM_ARCHITECTURE.md` §3) belum mendukung NestJS 12 (peer `@nestjs/common` ^10 \|\| ^11), dan `@nestjs/swagger` tidak disebut di §3. Karena itu **tanpa dependency baru**: `ZodPipe` kecil (`common/validation/zod.pipe.ts`) dan dokumen OpenAPI 3.1 dibuat dari skema zod (`z.toJSONSchema`) lewat dekorator `@ApiDoc`. `/api/v1/docs` menyajikan **JSON** (tanpa Swagger UI), hanya saat `NODE_ENV=development`. Jika butuh UI, perlu keputusan dependency | Pemilik: perlu Swagger UI? |
| 2026-12-08 | T4.2 | `zod` 4.6.7 ditambahkan ke `packages/shared` (sudah disebut di §3). Daftar password umum: SecLists `10k-most-common.txt` (MIT) @ `3c739ce`, disalin ke `dist/data` saat build shared dan dibandingkan tanpa membedakan huruf besar/kecil | — |
| 2026-12-08 | T4.2 | Token CSRF = HMAC-SHA256(`CSRF_SECRET`, sid), tanpa penyimpanan; berubah saat sid dirotasi (login/register), jadi web mengambil ulang `GET /auth/csrf` setelahnya (dicatat di `API_SPECIFICATION.md` §4.2). `Origin` wajib sama persis dengan `APP_ORIGIN`; request tulis tanpa `Origin` juga ditolak | Perhatikan di T7.x (klien web) |
| 2026-12-08 | T4.2 | Kode error baru `invalid_credentials` (401) dan `account_disabled` (403) dari §4.2 ditambahkan ke `ERROR_CODES` dan tabel §2. `account_disabled` hanya muncul bila password benar (tidak membocorkan status akun). Endpoint `logout`, `logout-all`, `me` sementara memakai cek sesi di controller (401); `@Roles(...)` menggantikannya di T4.5. `AuditRepository` minimal (`modules/audit`) akan dibungkus `AuditService` di T4.5 | T4.5 |
| 2026-12-08 | T4.2 | CodeQL `js/insufficient-password-hash` (high) menandai SHA-1 di `isPwnedPassword` (`password.service.ts`). Ini **false positive**: SHA-1 diwajibkan protokol range API HIBP (k-anonymity, hanya 5 karakter awal yang dikirim) dan tidak pernah disimpan; penyimpanan memakai Argon2id. Query tidak dimatikan dan kode tidak disamarkan. Alert di test diatasi dengan nilai SHA-1 fixture | Pemilik: dismiss alert di GitHub ("False positive") |
| 2026-12-08 | T4.3 | Login dibatasi lewat `LoginThrottle` (bukan dekorator) karena **hanya percobaan gagal** yang dihitung: dicek sebelum verifikasi password (percobaan ke-6 → 429 meski password benar), login sukses me-reset hitungan email+IP. Email yang dikunci (20 gagal/jam dari IP mana pun) dijawab **429 `rate_limited` + `Retry-After`** sisa kunci, sama dengan throttle biasa (tidak membocorkan status akun). Email di key Redis berupa hash SHA-256. Notifikasi lockout: hook `LOCKOUT_NOTIFIER` (sementara log tanpa email), dikirim lewat email di T4.4 | T4.4 |
| 2026-12-08 | T4.3 | `trustProxy` Fastify = `TRUSTED_PROXY_CIDRS` (kosong → `X-Forwarded-For` diabaikan). `.env.example` berisi `127.0.0.1/32`; saat dev, Nginx berjalan di container sehingga alamat asalnya di api (host) mungkin bukan 127.0.0.1 → semua klien dev bisa berbagi satu kunci IP. Tidak memengaruhi test/CI; perlu dicek saat stack `local:up` (T13.x) | T13.x |
| 2026-12-08 | T4.3 | Aturan `/me/snippets` (60/menit per pengguna) dan `forgot` (3/jam per email, 10/jam per IP) dipasang di task endpoint-nya (T4.4, T9.x) memakai `@RateLimit` + `byUser`/`byIp`/`byEmailAndIp` yang sudah tersedia | T4.4, T9.x |
| 2026-12-08 | T4.4 | Keputusan pemilik: dependency `bullmq` 6.7.13 dan `nodemailer` 10.6.4 (+ `@types/nodemailer` 8.0.2) ditambahkan; build native opsional `msgpackr-extract` ditolak (`allowBuilds`, msgpackr memakai JS). Env baru `SMTP_URL` (wajib bila `MAIL_PROVIDER=smtp`). **SES ditunda**: `MAIL_PROVIDER=ses` ditolak saat boot dan dikerjakan bersama Lampiran C; Resend memakai `fetch` tanpa SDK | Lampiran C (SES) |
| 2026-12-08 | T4.4 | Data job email (berisi tautan reset) tersimpan di Redis selama antre: job sukses langsung dihapus, job gagal dihapus setelah 24 jam; isi job tidak pernah di-log. `forgot` mencari pengguna dan membuat token di dalam request (bukan di worker), jadi waktu respons email terdaftar vs tidak bisa berbeda beberapa ms; respons dan isi tetap identik (US-10 AC1). Jika antrean gagal (Redis mati), `forgot` tetap 202 dan pengguna bisa meminta ulang | — |
| 2026-12-08 | T4.4 | Worker: entrypoint `dist/worker.js` (`pnpm --filter @whipl/api start:worker`, ikut jalan di `pnpm dev`); service `worker` di compose local-prod dibuat di T13.x. Job harian `cleanup-reset-tokens` (03:00 UTC, BullMQ job scheduler, queue `maintenance`). Test integration email membutuhkan Mailpit (`pnpm dev:infra` di lokal; service container di CI) | T13.x |
| 2026-12-08 | T4.5 | Semantik RBAC: role bertingkat learner < author < admin (`@Roles('author')` = author atau admin; `@Roles('learner')` = pengguna mana pun yang login). Aturan di handler menggantikan aturan di controller secara utuh (`@Roles('admin')` pada method di controller `@Public()` tetap admin-only). Urutan guard global: Session → Roles (401/403) → CSRF → RateLimit, sehingga request tanpa sesi ke route terlindungi mendapat 401 sebelum cek CSRF. Route tanpa dekorator ditolak 403 saat runtime (dan log error) selain gagal di test pemindaian | — |
| 2026-12-08 | T5.1 | Keputusan pemilik: `toJsonSchema` memakai `z.toJSONSchema` bawaan zod 4 (bukan `zod-to-json-schema`, yang tidak mendukung zod 4), dan `@vitest/coverage-v8` 5.1.2 (dev) ditambahkan. Threshold 90% (lines/functions/branches/statements) kini ditegakkan oleh `pnpm test` di `visualizer-engine` dan `shared` (`vitest.config.ts`); threshold api (80%) dan web (60%) belum dipasang | Pasang saat modul domain api/web bertambah (T6.x/T7.x) |
| 2026-12-08 | T5.1 | CLI demo: logika di `src/cli/demo.ts` (teruji), entry `src/cli/bin.ts` mendeklarasikan `process` secara lokal karena engine tidak memakai typing Node; keduanya tidak diekspor dari paket. `pnpm --filter visualizer-engine demo <type> [configJson] [maxFrames]`. `uuidv7` (shared) ditulis ulang dengan `DataView` tanpa perubahan perilaku agar tidak ada cabang mati (coverage branch) | — |
| 2026-12-08 | T6.2 | Kunci cache lesson publik memakai slug, `lesson:{seriesSlug}:{lessonSlug}`, bukan `lesson:{id}` seperti di `SYSTEM_ARCHITECTURE.md` §8, karena route hanya mengenal slug (id baru diketahui setelah query). CMS (T6.3+) harus menghapus kunci lesson yang berubah beserta tetangga prev/next-nya (pola `lesson:{seriesSlug}:*`) dan `catalog:series:{slug}`. `relationLoadStrategy: 'join'` butuh preview feature `relationJoins`, jadi lesson + visualization dimuat dengan satu panggilan Prisma (3 statement SQL tetap, tanpa N+1) | Disetujui pemilik (2026-12-08, lanjut ke T6.3) |
| 2026-12-08 | T6.3 | Env opsional baru `WEB_INTERNAL_URL` (alamat internal web untuk `POST /api/revalidate`, header `x-revalidate-secret` = `REVALIDATE_SECRET`); bila kosong, revalidation dilewati. Endpoint `/api/revalidate` di sisi web **belum ada**, dikerjakan di task web (Phase 7/8); sampai saat itu halaman publik tetap segar lewat `s-maxage=60` + invalidasi Redis. Revalidation bersifat *fire-and-forget* setelah commit (3 percobaan, backoff 250/500 ms, gagal → log warn berisi tag saja). Respons `/admin/*` memakai `Cache-Control: no-store`. Daftar series admin memakai cursor `id` (UUID v7, terbaru dulu) | Task web revalidate (Phase 7/8) |
| 2026-12-08 | T6.4 | Pertentangan dokumen: `API_SPECIFICATION.md` §4.5 meminta `title` di `GET /admin/visualizer-types`, tetapi `VisualizerPlugin` (`SYSTEM_ARCHITECTURE.md` §5.2) tidak punya `title`. Diselesaikan dengan menambah `title: string` (nama tampilan bahasa Indonesia) ke interface plugin dan ke 19 plugin; §5.2 diperbarui. Error code baru `unknown_visualizer` (422) ditambahkan ke `ERROR_CODES` dan tabel §2. Respons `visualizer-types` memakai envelope `{ items }` seperti list lain. Visualization tidak punya `version` (tidak ada optimistic locking); `visualizerType` tidak bisa diubah lewat PATCH (hapus lalu buat baru); `orderIndex` yang bentrok → 409 `conflict` | Disetujui pemilik (2026-12-08) |
| 2026-12-08 | T6.5 | `PUT /me/progress/{id}` memakai satu statement `INSERT … SELECT … ON CONFLICT` (`$queryRaw` tagged): lesson harus published **dan** series-nya published (sama dengan halaman publik), selain itu 404; `completed` tidak pernah turun dan `completedAt` tetap. `GET /me/progress` hanya memuat lesson yang masih tampil di publik, dan `series` hanya berisi series yang punya progress (series lain = 0%, `total` diambil dari `lessonCount` katalog). `DELETE` idempoten (selalu 204). Progress pengguna tidak dicatat di audit log (bukan aksi admin/author) | — |
| 2026-12-08 | T6.6 | Kuota snippet memakai isolation **READ COMMITTED** + `SELECT … FOR UPDATE` pada baris user (sesuai instruksi T6.6), bukan `SERIALIZABLE` seperti tertulis di `DATABASE_DESIGN.md` §3.9: dengan lock baris, `count` sesudahnya selalu melihat insert yang sudah commit, sedangkan SERIALIZABLE akan membatalkan request paralel dengan serialization failure (500) tanpa retry. Test 20 POST paralel → tepat 5 sukses. `Idempotency-Key`: disimpan di Redis 24 jam per pengguna (key di-hash), request kedua yang datang saat yang pertama masih berjalan menunggu hasilnya; bila Redis mati request tetap diproses tanpa deduplikasi; key tidak mengikat isi body. Rate limit tulis 60/menit dihitung bersama untuk POST/PATCH/DELETE. `lessonId` boleh lesson apa pun yang ada (FK), tidak harus published | Disetujui pemilik (2026-12-09); §3.9 diperbarui di T6.7 |
| 2026-12-09 | T6.7 | Kontrak `/search`: setiap item mendapat field tambahan `highlights: [{ start, end }]` (offset UTF-16 ke `snippet`, end eksklusif), sesuai kalimat "highlight dikirim sebagai offset" di §4.2. `snippet` berupa teks Markdown mentah dari `content_md` (bukan HTML), jadi web harus merendernya sebagai teks biasa. `limit` 1–20 (default 10); parameter tak dikenal atau `q` di luar 2–100 karakter → 400; `q` tanpa huruf/angka → `items: []`; maksimal 8 kata, semuanya di-AND dan kata terakhir prefix. Respons publik di-cache (`s-maxage=60` + ETag). EXPLAIN ANALYZE pada seed:large: `erosi:*` 1,8 ms dan `structuring & element:*` 0,8 ms, keduanya memakai `lessons_search_vector_published_idx`. Catatan: setelah bulk insert, planner baru memilih GIN setelah `VACUUM ANALYZE` (pending list GIN); di operasi normal ini ditangani autovacuum | — |
| 2026-12-09 | T6.8 | (1) `create-admin` ada di `apps/api/prisma/create-admin.ts` (bukan `infra/scripts/`), karena rule ESLint melarang Prisma di `src/` di luar repository; dijalankan dengan `printf '%s' "$PASSWORD" \| pnpm --filter @whipl/api create-admin --email <email> --name <nama>` (password lewat stdin, tidak lewat argv). Email yang sudah terdaftar dipromosikan menjadi admin aktif tanpa mengubah password-nya; audit `user.create_admin` / `user.role_change` dengan `actor_id` NULL. (2) **Tambahan di luar tabel §5:** `POST /me/password` dan `DELETE /me` dibatasi 5 percobaan/15 menit per pengguna (mencegah tebak password lewat sesi curian). (3) Password salah pada kedua endpoint itu → 422 `validation_failed` di field terkait (bukan 401, karena sesinya tetap sah). (4) Ganti password mencabut **semua** sesi lalu memberi perangkat ini sesi baru (rotasi, SECURITY_GUIDELINES §4): web harus mengambil ulang token CSRF setelahnya. (5) Perubahan role/status mencabut semua sesi target, termasuk admin yang mengubah dirinya sendiri; aturan `last_admin` memakai lock baris admin aktif (`FOR UPDATE`), dan juga berlaku untuk `DELETE /me`. (6) Prisma `contains` tidak meng-escape wildcard LIKE, jadi `q` di `/admin/users` di-escape manual (`%`, `_`, `\`). (7) Daftar user diurutkan dari id (UUID v7), daftar audit dari id identity (terbaru dulu). (8) Audit `user.delete` tidak menyimpan email; perubahan `displayName` tidak diaudit (tidak termasuk event wajib §12) | Poin (2) disetujui pemilik 2026-12-09 |
| 2026-12-09 | T7.1 | (1) Arah desain dan dependency baru disetujui pemilik 2026-12-09: palet kobalt (`#eef0f3`/`#0b0c0e`/`#1f2de6`, gelap `#0f1114`/`#e8eaed`/`#7b97ff`), warna state sel + penanda non-warna, font Funnel Sans + DM Mono (`next/font`, diunduh saat build sehingga build butuh internet), `radix-ui`, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`, `next-intl`, `@testing-library/*` + `jsdom`, `@axe-core/playwright`, `eslint-plugin-i18next`; `SYSTEM_ARCHITECTURE.md` §3 diperbarui. (2) Tailwind 4 dikonfigurasi di CSS (`apps/web/src/app/globals.css`, `@theme inline`) + `postcss.config.mjs`, jadi **tidak ada** `tailwind.config.ts` seperti di *Expected Files*. (3) Token jadi CSS variable lewat `@whipl/ui-tokens/tokens.css` (dibangkitkan dari `toCss()` saat build); kontras WCAG AA semua pasangan warna diuji di `packages/ui-tokens/src/index.spec.ts`. (4) Versi dependency dipilih yang sudah ≥ 1 hari dirilis karena `minimumReleaseAge` pnpm; pnpm sempat menambahkan `minimumReleaseAgeExclude` otomatis dan itu **tidak** di-commit. `allowBuilds: false` untuk `@parcel/watcher` dan `@swc/core` (extractor opsional `next-intl`). (5) Navigasi utama baru berisi Beranda dan Tentang (halaman lain menyusul di task masing-masing). (6) Job CI baru `e2e` (build web + Playwright 3 browser) dan `pnpm typecheck` kini juga memeriksa `tests/e2e`. Test urutan Tab di-skip di WebKit (Playwright WebKit di Windows tidak memindahkan fokus dengan Tab; Safari butuh Option+Tab); urutan Tab diuji di Chromium dan Firefox. (7) **Lingkungan lokal Windows:** `pnpm build` web gagal di langkah `output: 'standalone'` (EPERM saat membuat symlink) karena akun tidak punya hak symlink; kompilasi dan prerender berhasil, CI (Linux) tidak terdampak. Solusi lokal: aktifkan Windows *Developer Mode*. Chromium Playwright juga gagal diekstrak di mesin ini (EPERM pada DLL, kemungkinan antivirus), jadi e2e lokal Chromium dijalankan dengan Edge | Mohon aktifkan Developer Mode Windows bila ingin `pnpm build` lokal hijau |
| 2026-12-09 | T7.2 | (1) Dependency baru: `@tanstack/react-query` 5.108.6 dan Sentry browser (keduanya sudah ada di §3), `msw` 3.0.9 (disebut di *Testing Requirements*), plus `@whipl/shared` sebagai workspace dependency web; §3 diperbarui. (2) DSN Sentry web dibaca saat runtime lewat route baru `GET /runtime-config` (di luar `/api/`, karena Nginx production meneruskan semua `/api/` ke API), agar satu build berlaku di semua environment dan halaman tetap statis; Sentry hanya dimuat bila `SENTRY_DSN_WEB` diisi, tanpa breadcrumb, tracing, data pengguna, maupun query string (link reset password membawa token). (3) `api-client` menambah dua kode klien `network_error` dan `invalid_response`; pesan toast untuk semua kode ada di `apiErrors` di `id.json`. (4) `resetCsrfToken()` disediakan untuk dipanggil setelah login/register/logout di T7.3; token basi juga pulih sendiri lewat satu kali retry. (5) Halaman privat untuk redirect 401 = `/me` dan `/studio` (`lib/routes.ts`), dipakai ulang oleh `middleware.ts` di T7.3. (6) `serverFetch` sengaja tidak meneruskan cookie: hanya untuk data publik yang di-cache. (7) Satu property test `visualizer-engine` (otsu, 200 konfigurasi) sempat timeout 5 dtk saat `pnpm verify` paralel di laptop ini; lolos saat diulang dan saat dijalankan sendiri | Pantau bila timeout otsu muncul lagi di CI |
| 2026-12-09 | T7.3 | (1) Next.js 16 mengganti `middleware.ts` menjadi `src/proxy.ts` (`export function proxy`); isinya sesuai scope (redirect `/me`, `/studio` tanpa cookie sesi), nonce CSP tetap di T11.2. (2) E2E lewat HTTPS (keputusan pemilik 2026-12-09, pilihan 1): cookie sesi selalu `Secure` (US-09 AC1) dan WebKit menolak cookie `Secure` dari `http://localhost`, sehingga Playwright memakai Nginx test `infra/nginx/e2e.conf` di `https://127.0.0.1:8443` dengan sertifikat self-signed per run (`pnpm e2e:proxy`, `.e2e-certs/` di-ignore); kode aplikasi dan aturan keamanan tidak berubah. Alamat `127.0.0.1` dipakai karena Firefox mencoba `::1` lebih dulu untuk `localhost`. (3) Job CI `e2e` kini menjalankan stack lengkap: service PostgreSQL/Redis/Mailpit, roles + migrasi, build API dan web, proxy HTTPS; Playwright menyalakan API, worker (email lewat BullMQ), dan web dengan `APP_ORIGIN` = alamat proxy. Secret CI dibuat acak per run (`openssl rand`), tidak ada literal di repo. (4) Dependency `react-hook-form` 7.93.0 dan `@hookform/resolvers` 7.0.12 (sudah di §3). (5) Menu akun sementara hanya berisi "Keluar"; Dashboard, Snippet, Pengaturan, dan Studio ditambahkan bersama halamannya (Phase 9–10) agar tidak ada tautan ke 404. Setelah login, tanpa `?next=` pengguna diarahkan ke `/` karena `/me` belum ada. (6) Form auth memakai `method="post"` agar submit sebelum hidrasi tidak menaruh password di URL; token reset dihapus dari address bar setelah halaman dimuat dan halaman reset memakai `referrer: no-referrer` (konsekuensi: muat ulang halaman reset meminta tautan baru). (7) Batas register 5/jam per IP membuat E2E lokal hanya bisa diulang ±1× per jam; untuk mengulang lebih cepat hapus counter dev: `docker exec whipl-dev-redis-1 redis-cli --scan --pattern 'rl:*'` lalu `DEL` | Pantau CI: retry Playwright + 3 browser = maks. 6 register per run, di atas batas 5/jam hanya bila semua browser gagal sekali |
| 2026-12-14 | T8.1 | (1) Env baru `FEATURE_DEV_PAGES` (default `false`): `/dev/player` selalu ada di development, dan di build production hanya bila flag ini `true` (dipakai E2E, yang menguji build production); selain itu 404. (2) Label sel memakai indeks berbasis 0 ("baris 0 kolom 0") agar sama dengan indeks di kode dan narasi; contoh di `SYSTEM_ARCHITECTURE.md` §6 tidak menyebut basisnya. (3) Uji performa ada di project Playwright terpisah `chromium-perf`, berjalan terakhir dan sendirian, karena Long Tasks API hanya ada di Chromium dan hasilnya terpengaruh test lain. (4) Dengan 8 worker paralel di laptop pemilik, test auth/foundation/player pernah timeout; dengan `--workers=4` semuanya lolos. (5) Dependency web baru: `zustand` 5.1.0 (sudah ada di §3) dan `@whipl/visualizer-engine` (workspace) | Menunggu konfirmasi pemilik untuk butir (1) dan (2) |
| 2026-12-15 | T8.2 | (1) Form parameter memakai generator ringan buatan sendiri dari JSON Schema (opsi kedua di *Scope*), jadi tanpa dependency `@rjsf/core`. (2) Trace terpanjang plugin bawaan pada citra 10×10 acak sekitar 302 frame, jadi ambang Web Worker > 1.000 frame belum pernah tercapai saat ini; jalurnya tetap dibuat sesuai requirement dan diuji dengan ambang 10 (`/dev/player?fixture=worker`). (3) Nama file mengikuti konvensi repo: `features/visualizer/use-builtin-trace.ts`, bukan `useBuiltinTrace.ts`. (4) Timeout E2E acak (juga dicatat di T8.1) ternyata berasal dari proxy uji: Docker Desktop kadang menggagalkan koneksi baru ke host, sehingga satu file JS mendapat 504. `infra/nginx/e2e.conf` kini mencoba ulang, dan batas `expect` Playwright menjadi 10 detik. (5) `next build` lokal gagal di langkah salinan standalone karena Windows menolak pembuatan symlink (EPERM); di Linux/CI tidak terjadi | Butir (5): pemilik perlu mengaktifkan Developer Mode Windows agar `pnpm verify` bisa hijau secara lokal |
| 2026-12-15 | T8.3 | (1) **Lighthouse:** preset desktop 98–100 di `/`, `/series`, dan halaman series; preset mobile baru 63–73 (LCP ±4 s, TBT 0,6–1,2 s, CLS 0) karena JS bersama ±270 KB gzip. *Testing Requirements* T8.3 tidak menyebut preset, sedangkan target mobile ≥ 90 dan budget bundle tertulis di T12.1, jadi dikerjakan di sana. (2) Build tanpa API (CI, image Docker) menghasilkan halaman katalog berupa skeleton yang kedaluwarsa dalam 1 detik; kunjungan pertama membangun ulang halaman dan browser memuat ulang datanya sendiri. Saat runtime, API mati tidak menghapus halaman terakhir yang baik. (3) `serverFetch` kini default `revalidate` 1 jam (§6). Route `POST /api/revalidate` baru ada di T8.4, jadi sampai saat itu hasil publish terlihat paling lambat ±1 jam. (4) Header halaman katalog mengikuti §8 (`s-maxage=60, stale-while-revalidate=600`); bawaan Next.js mengizinkan salinan basi 1 tahun, juga di browser. (5) Tanpa `loading.tsx` di `/series`: halaman statis jadi tersembunyi sampai JS jalan. (6) Link lesson masih 404, dan `descriptionMd` series serta URL lesson di sitemap belum ada, sampai T8.4. Tanpa `og:url`/`og:image` karena satu build dipakai di banyak origin. (7) Job CI `e2e` menjalankan `pnpm db:seed` dengan password acak per run; E2E meninggalkan satu series draft `e2e-draft` di DB. (8) Error symlink `next build` di Windows (T8.2 butir 5) sudah tidak muncul | Disetujui pemilik 2026-12-15: mobile ≥ 90 dikerjakan di T12.1; butir (3) dan (6) di T8.4 |
| 2026-12-15 | T8.4 | (1) **Bug API (di luar scope, belum diperbaiki):** dua lesson yang dibuat bersamaan di series yang sama → 500, bukan 409. Unique `(series_id, order_index)` bersifat `DEFERRABLE INITIALLY DEFERRED`, jadi bentrokan baru muncul saat COMMIT, di luar `writeError`. Usul perbaikan: kunci baris series (`SELECT … FOR UPDATE`) sebelum `nextOrderIndex`. E2E memakai series terpisah per test agar tidak bergantung pada bug ini. (2) **Revalidation dengan ≥ 2 replika web:** data cache Next.js per proses/replika tersimpan di disk, sedangkan tanda revalidate hanya di memori. `POST /api/revalidate` dari API hanya mengenai satu replika, dan replika lain bisa menyajikan data lama sampai 1 jam. Untuk T13 (local-prod, blue-green) perlu cache handler bersama (Redis) atau revalidate ke semua replika; keduanya butuh keputusan pemilik (dependency/infra). (3) "Lazy import per group plugin": `visualizer-engine` kini punya entry `./core` (tanpa plugin) dan `./plugins/<group>`; web memuat grup sesuai `visualizerType`, sedangkan API dan worker trace tetap memakai registry lengkap. (4) Dependency baru (disebut di `SECURITY_GUIDELINES.md` §7, kini juga di `SYSTEM_ARCHITECTURE.md` §3): `react-markdown` 10.1.0, `remark-gfm` 4.0.1, `remark-math` 6.0.0, `rehype-sanitize` 6.0.0, `rehype-katex` 7.0.1, `katex` 0.16.47 (sama dengan yang dipakai `rehype-katex`). (5) Raw HTML di Markdown **dibuang** (tidak ditampilkan sebagai teks); keduanya diizinkan US-02 AC2. Rumus `$$…$$` yang menempati satu baris sendiri dirender sebagai display, sesuai gaya konten seed. (6) Fetch lesson ditandai `series:<slug>` karena id lesson baru diketahui dari jawabannya; API mengirim tag itu untuk setiap perubahan di series. `revalidateTag(tag, { expire: 0 })` dipakai agar kunjungan berikutnya langsung segar. (7) Player mendapat prop `layout="stacked"` untuk kolom kanan lesson; container query dicoba lalu dibatalkan. (8) Uji performa NFR-03 (T8.1) kini sering gagal di laptop ini, **juga pada baseline T8.3** (2/5 gagal, long task 77–98 ms; branch ini 3/6, 51–63 ms), jadi penyebabnya beban mesin, bukan perubahan T8.4. (9) Lighthouse halaman lesson: desktop 98, mobile 76 (mobile → T12.1). (10) Tombol "Coba tulis sendiri" menuju `/playground?lesson=<id>`, yang masih 404 sampai Phase 9. (11) Symlink `next build` di Windows kembali gagal setelah laptop restart; build akhir dibuktikan di container Linux. (12) Test `player.test.tsx` "steps forward and back" diberi batas 15 s karena melewati 5 s saat turbo menjalankan lint/typecheck/build bersamaan di Linux | Butir (1) dan (2) menunggu keputusan pemilik |
