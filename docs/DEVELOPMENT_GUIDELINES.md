# DEVELOPMENT_GUIDELINES — Whipl

> Aturan coding, Git, testing, dan review. Berlaku untuk developer manusia dan Claude Code.

---

## 1. Setup Lokal

Prasyarat: Node.js LTS (versi tercantum di `.nvmrc`), pnpm (versi di `packageManager` pada `package.json` root, dipasang dengan `npm install -g pnpm@<versi>` karena corepack tidak lagi dibundel sejak Node 25), Docker Desktop / Docker Engine + Compose v2.

```bash
cp .env.example .env              # isi nilai dev
pnpm install --frozen-lockfile
pnpm dev:infra                    # postgres, redis, mailpit, nginx (compose.dev.yml)
pnpm db:migrate && pnpm db:seed
pnpm dev                          # web :3000, api :4000, lewat nginx: http://localhost:8080
```

`pnpm dev:infra` menjalankan `infra/compose/compose.dev.yml` dan menunggu semua service `healthy`. Port hanya dibuka di `127.0.0.1`: PostgreSQL 5432, Redis 6379, Mailpit 1025 (SMTP) dan 8025 (UI), Nginx 8080. Jika port 5432 atau 8080 sudah dipakai, ubah `POSTGRES_PORT` (beserta port di `DATABASE_URL*`) atau `NGINX_PORT` (beserta `APP_ORIGIN` dan `CDN_BASE_URL`) di `.env`. Hentikan dengan `pnpm dev:infra:down` (data PostgreSQL tetap tersimpan di volume `whipl-dev_postgres-data`). Saat volume kosong pertama kali dibuat, `infra/compose/postgres-init/10-roles.sh` menjalankan `apps/api/prisma/sql/roles.sql` untuk membuat role `whipl_migrator`, `whipl_app`, dan `whipl_readonly` (password dev `whipl_dev`). Volume lama yang dibuat sebelum T3.1 tidak punya role ini; buat ulang dengan `docker compose -f infra/compose/compose.dev.yml down -v` (menghapus data dev).

## 2. Script Standar (root `package.json`, dijalankan via Turborepo)

| Script | Fungsi |
|---|---|
| `pnpm dev` | Semua app dalam mode watch |
| `pnpm build` | Build semua package/app |
| `pnpm lint` | ESLint + Prettier check |
| `pnpm typecheck` | `tsc --noEmit` di semua workspace |
| `pnpm test` | Unit + integration test (Vitest; integration API butuh Docker) |
| `pnpm test:e2e` | Playwright (Chromium, Firefox, WebKit) lewat proxy HTTPS `https://127.0.0.1:8443`. Urutan lokal: `pnpm dev:infra`, `pnpm db:migrate`, `pnpm db:seed`, `pnpm build`, `pnpm e2e:proxy`, lalu `pnpm test:e2e` (API, worker, dan web build dijalankan otomatis). `E2E_BASE_URL` menargetkan stack lain yang sudah berjalan |
| `pnpm e2e:proxy` | Nginx HTTPS khusus E2E (`infra/nginx/e2e.conf`, sertifikat self-signed di `.e2e-certs/`). HTTPS diperlukan karena cookie sesi selalu `Secure` dan WebKit menolaknya di `http://localhost` |
| `pnpm test:load` | k6 (butuh env `K6_BASE_URL`) |
| `pnpm db:migrate` / `db:seed` / `db:reset` | Prisma. `db:seed` idempoten: 2 category, 4 series, 16 lesson published (PRD §5.2) + pengguna dev `admin@`/`author@`/`learner@whipl.local` dengan password `SEED_DEFAULT_PASSWORD` (tidak dibuat di production). Konten lesson ada di `apps/api/prisma/seed-data/` |
| `pnpm db:seed:large` | Data uji performa (50 series, 2.000 lesson, 10.000 pengguna, 200.000 progress) di category `uji-performa`; ±1,5 menit, menolak berjalan di production |
| `pnpm turbo run test:unit` / `test:int --filter=@whipl/api` | Hanya unit test / hanya integration test API (`apps/api/test/**/*.int-spec.ts`; Testcontainers, butuh Docker) |
| `pnpm verify` | **lint + typecheck + test + build**. Wajib hijau sebelum task dinyatakan selesai |

## 3. Konvensi Kode

### 3.1 Umum

- TypeScript `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`.
- Tidak ada `any` (`@typescript-eslint/no-explicit-any: error`). Gunakan `unknown` lalu persempit tipenya.
- ESM di semua package.
- Prettier: lebar 100, single quote, trailing comma `all`.
- Nama: file `kebab-case.ts`, komponen React `PascalCase.tsx`, variabel/fungsi `camelCase`, konstanta `SCREAMING_SNAKE_CASE`, tabel DB `snake_case` plural (dipetakan dengan `@@map` di Prisma).
- Komentar kode dalam bahasa Inggris. Teks UI dalam bahasa Indonesia lewat file i18n.
- Fungsi murni diutamakan; efek samping dikumpulkan di service/repository.
- Tidak ada angka ajaib: batas seperti `MAX_STEPS`, `SNIPPET_MAX_CHARS`, dan `SNIPPET_QUOTA` didefinisikan di `packages/shared/src/limits.ts` dan dipakai bersama oleh web dan api.

### 3.2 Backend (NestJS)

- Satu folder per modul: `*.module.ts`, `*.controller.ts`, `*.service.ts`, `*.repository.ts`, `dto/`, `*.spec.ts`.
- Controller tipis: hanya validasi, panggil service, dan bentuk respons.
- Error lewat `AppError` dengan `code` dari `packages/shared/src/error-codes.ts`. Jangan melempar `Error` biasa ke klien.
- Akses DB hanya di `*.repository.ts` yang meng-extend `BaseRepository` (`apps/api/src/infra/prisma/base.repository.ts`); setiap method menerima `tx` opsional. Service tidak mengimpor `PrismaService`/client Prisma (aturan ESLint; tipe model boleh diimpor dengan `import type`). Transaksi lewat `TransactionRunner.run(async (tx) => ...)` di service: commit jika selesai, rollback jika melempar error.
- Setiap endpoint punya dekorator akses eksplisit (`@Public()` atau `@Roles(...)`).

### 3.3 Frontend (Next.js)

- Default Server Component. Tambahkan `'use client'` hanya untuk interaksi.
- Struktur `src/features/<domain>/{components,hooks,api,schemas}`.
- Komponen UI generik ada di `src/components/ui` dan tidak boleh mengandung logika domain.
- Data client lewat TanStack Query dengan *query key factory* per domain.
- Tidak ada `fetch` langsung ke API di komponen; semua lewat `src/lib/api-client.ts` (yang menambahkan CSRF token dan menangani problem+json).

### 3.4 Visualizer engine

- `packages/visualizer-engine` adalah TypeScript murni: tanpa DOM, React, maupun Node API.
- Setiap plugin wajib punya `reference()` dan test kesetaraan berbasis properti (fast-check).
- Narasi frame ditulis dalam bahasa Indonesia, maksimal satu kalimat.

## 4. Git Workflow

- **Trunk-based:** `main` selalu bisa di-deploy. Branch fitur berumur pendek: `feat/<task-id>-<deskripsi>`, `fix/...`, `chore/...`, `docs/...`.
- **Conventional Commits:** `feat(api): add lesson publish endpoint [T7.4]`. Sertakan Task ID dari `TASKS.md` di akhir pesan commit.
- Satu task = satu PR (atau beberapa commit kecil di satu branch). PR wajib lolos CI dan memakai template PR (deskripsi, Task ID, cara uji, checklist keamanan).
- `main` dilindungi: wajib PR, wajib CI hijau, tanpa force push. Merge memakai *squash*.
- Tag rilis: SemVer `vMAJOR.MINOR.PATCH`. Tag memicu workflow release yang memverifikasi stack production-like di CI (T13.4), **tanpa deploy** ke server mana pun. Deploy cloud ditunda (`TASKS.md` Lampiran C).
- Hook pre-commit (lefthook): Prettier dan ESLint pada file yang di-stage, gitleaks, dan validasi commitlint.

## 5. Struktur Test

| Jenis | Lokasi | Alat | Isi |
|---|---|---|---|
| Unit | `*.spec.ts` di samping kode | Vitest | Fungsi murni, plugin engine, service dengan repository di-mock |
| Integration (API) | `apps/api/test/**/*.int-spec.ts` | Vitest + Supertest + Postgres/Redis asli (Testcontainers lokal, service container di CI) | Endpoint lengkap termasuk DB, auth, RBAC |
| Component | `apps/web/**/*.test.tsx` | Vitest + Testing Library | Player, form |
| E2E | `tests/e2e` | Playwright (Chromium, Firefox, WebKit) | Alur user story utama, aksesibilitas (axe) |
| Load | `tests/load` | k6 | Skenario NFR-04 |
| Security | `tests/security` | ZAP baseline | DAST terhadap stack production-like di CI |

**Coverage minimum:** `packages/visualizer-engine` dan `packages/shared` ≥ 90%; modul domain API ≥ 80%; web ≥ 60%. Ditegakkan di CI.

**Aturan test:**
- Test tidak bergantung pada urutan eksekusi; DB integration di-reset per file test (truncate, `apps/api/test/setup/reset.ts`). File integration berjalan satu per satu di satu database. App lengkap dengan DB asli: `createTestApp()` dari `apps/api/test/setup/app.ts`. Redis juga di-*flush* per file. Di CI, PostgreSQL, Redis, dan Mailpit berasal dari service container (`TEST_DATABASE_URL`, `TEST_DATABASE_MIGRATION_URL`, `TEST_REDIS_URL`, `TEST_SMTP_URL`, `TEST_MAILPIT_URL`). Test email (reset password, lockout) membaca email dari API Mailpit; di lokal memakai Mailpit dari `pnpm dev:infra` (`smtp://127.0.0.1:1025`, `http://127.0.0.1:8025`), jadi jalankan `pnpm dev:infra` sebelum `pnpm test`. Worker (antrean email, pembersihan token) ikut berjalan di `pnpm dev`; di luar itu: `pnpm --filter @whipl/api start:worker`.
- Tanpa `sleep` di test; gunakan polling atau fake timer.
- Setiap bug yang diperbaiki wajib disertai test regresi.
- Setiap acceptance criteria di `PRD.md` dipetakan ke minimal satu test, dengan ID US di nama test, mis. `it('US-07 AC4: timeout infinite loop', ...)`.

## 6. Definition of Done (global, berlaku untuk setiap task)

1. Semua acceptance criteria task terpenuhi dan dibuktikan oleh test otomatis.
2. `pnpm verify` hijau secara lokal dan CI hijau.
3. Tidak ada `TODO` tanpa nomor issue/task.
4. Dokumentasi diperbarui bila kontrak berubah (API spec, skema DB, env baru di `.env.example`, ADR bila ada keputusan arsitektur).
5. Checklist keamanan (`SECURITY_GUIDELINES.md` §15) terpenuhi untuk perubahan yang relevan.
6. Status task di `TASKS.md` diubah menjadi `[x]` beserta catatan singkat hasil validasi.

## 7. Code Review Checklist

- Apakah perubahan sesuai scope task (tidak lebih, tidak kurang)?
- Apakah nama dan struktur sesuai konvensi?
- Apakah error ditangani dan dipetakan ke kode error yang benar?
- Apakah ada query N+1? Apakah index sudah ada?
- Apakah test menguji perilaku, bukan detail implementasi?
- Apakah ada string UI yang ditulis langsung tanpa i18n?

## 8. Penambahan Visualizer Type Baru (prosedur)

1. Buat `packages/visualizer-engine/src/plugins/<group>/<name>.ts` yang mengimplementasikan `VisualizerPlugin`.
2. Daftarkan di `registry.ts`.
3. Tulis test: kesetaraan dengan `reference()` (fast-check), jumlah frame, dan snapshot.
4. Bila butuh kontrol parameter khusus di UI, tambahkan komponen di `apps/web/src/components/player/params/`. Bila tidak, form dibuat otomatis dari JSON Schema.
5. Tambahkan contoh di seed bila memang menjadi bagian konten awal.
6. Tidak perlu migrasi DB.
