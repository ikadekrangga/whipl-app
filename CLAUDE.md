# CLAUDE.md — Instruksi untuk Claude Code

Kamu sedang membangun **Whipl**: platform belajar yang memvisualisasikan algoritma array, loop, konvolusi, morfologi citra, dan segmentasi langkah demi langkah (gaya VisuAlgo), dengan Playground tempat pengguna menulis Python + NumPy sendiri lalu melihat eksekusinya sebagai grid.

## 1. Wajib dibaca sebelum mengerjakan task apa pun

Baca dokumen ini di awal setiap sesi, lalu baca bagian yang relevan dengan task:

| Dokumen | Isi |
|---|---|
| `docs/PRD.md` | Fitur, user story, acceptance criteria (sumber kebenaran untuk "apa") |
| `docs/SYSTEM_ARCHITECTURE.md` | Stack, struktur repo, frame protocol, caching, infra (sumber kebenaran untuk "bagaimana") |
| `docs/DATABASE_DESIGN.md` | Skema, constraint, index, migrasi |
| `docs/API_SPECIFICATION.md` | Kontrak endpoint dan format error |
| `docs/SECURITY_GUIDELINES.md` | Aturan keamanan dan checklist per PR |
| `docs/DEVELOPMENT_GUIDELINES.md` | Konvensi kode, Git, test, Definition of Done |
| `docs/IMPLEMENTATION_ROADMAP.md` | Urutan phase dan aturan eksekusi |
| `docs/TASKS.md` | Daftar task dan statusnya |
| `docs/DEPLOYMENT_GUIDE.md` | Docker, Nginx, CI/CD, deploy, backup |

Jika dokumen saling bertentangan, urutan prioritasnya: `SECURITY_GUIDELINES.md` > `PRD.md` > `SYSTEM_ARCHITECTURE.md` > dokumen lain. Laporkan pertentangan itu ke pemilik proyek dan jangan memilih sendiri secara diam-diam.

## 2. Aturan kerja: One Task at a Time

1. Buka `docs/TASKS.md` dan ambil task `[ ]` pertama yang semua **Depends on**-nya sudah `[x]`. Kerjakan **hanya** task itu.
2. Ubah statusnya menjadi `[~]`, lalu sebutkan ke pemilik: ID task, rencana singkat (3–6 poin), dan file yang akan dibuat atau diubah.
3. Implementasikan sesuai *Scope*, *Technical Requirements*, dan *Implementation Instructions*. Jangan menambah fitur di luar scope.
4. Tulis test sesuai *Testing Requirements*. Test ditulis bersama kode, bukan setelah semuanya selesai.
5. Jalankan `pnpm verify` serta perintah validasi khusus task. Semua harus hijau.
6. Cek setiap *Acceptance Criteria* satu per satu dan sebutkan bukti untuk masing-masing (nama test atau output perintah).
7. Jika semua lolos: ubah status ke `[x] YYYY-MM-DD — <ringkasan validasi satu baris>`, commit dengan Conventional Commit + Task ID (mis. `feat(api): add session store [T4.1]`), lalu **berhenti** dan laporkan hasilnya.
8. Jika ada yang gagal: perbaiki di task yang sama. Jangan pindah ke task berikutnya, dan jangan menandai `[x]` dengan catatan "nanti diperbaiki".
9. Di akhir setiap phase (*phase gate*), tunggu persetujuan pemilik sebelum melanjutkan.

Jika task terlalu besar untuk satu sesi, pecah menjadi sub-langkah di dalam task yang sama (commit kecil). Jangan mengubah ID atau urutan task tanpa persetujuan pemilik.

## 3. Kapan harus bertanya ke pemilik proyek

- Requirement ambigu atau dokumen bertentangan.
- Butuh dependency baru yang tidak disebut di `SYSTEM_ARCHITECTURE.md` §3.
- Butuh mengubah kontrak API, skema DB, atau frame protocol di luar yang tertulis.
- Langkah yang memerlukan akun cloud, DNS, billing, secret production, atau tindakan yang tidak bisa dibatalkan.
- Menemukan kebutuhan di luar scope: catat di tabel "Temuan" di `TASKS.md`.

## 4. Batasan teknis (tidak boleh dilanggar)

- **Kode pengguna (Python Playground) tidak pernah dijalankan di server.** Hanya di Web Worker browser via Pyodide.
- TypeScript strict, tanpa `any`. Validasi semua input dengan skema zod dari `packages/shared`.
- Akses DB hanya lewat `*.repository.ts`. Dilarang memakai `$queryRawUnsafe` / `$executeRawUnsafe`.
- Dilarang memakai `dangerouslySetInnerHTML` (kecuali di `MarkdownRenderer`), `eval`, dan `new Function` di kode aplikasi.
- Setiap endpoint harus punya `@Public()` atau `@Roles(...)`. Kepemilikan data dicek di query, dan data milik orang lain → 404.
- Semua endpoint tulis memerlukan CSRF token. Aksi admin/author menulis audit log dalam transaksi yang sama.
- Dilarang membaca `process.env` di luar modul config. Setiap env baru ditambahkan ke skema dan `.env.example`.
- Dilarang mencatat password, token, cookie, atau isi snippet di log.
- Dilarang commit secret. Dilarang menonaktifkan hook atau check CI untuk meloloskan task.
- `packages/visualizer-engine` adalah TypeScript murni (tanpa DOM, React, atau Node API).
- Versi dependency dikunci persis. GitHub Actions di-pin ke SHA. Image Docker di-pin dengan digest.
- Migrasi mengikuti expand–contract. File migrasi yang sudah di-merge tidak boleh diedit.
- Teks UI dalam bahasa Indonesia lewat file i18n. Komentar kode dan nama identifier dalam bahasa Inggris.
- **Target deployment saat ini hanya lokal** (`https://whipl.localhost` via Docker Compose). Jangan membuat konfigurasi atau melakukan langkah domain/cloud (Cloudflare, DigitalOcean, SSH deploy, managed DB). `TASKS.md` Lampiran C hanya dikerjakan atas permintaan eksplisit pemilik.
- Jangan hard-code `localhost` di kode aplikasi; semua alamat lewat env agar pindah ke cloud cukup dengan mengubah konfigurasi.

## 5. Skills yang dipakai

| Skill | Kapan dipakai | Batasan di proyek ini |
|---|---|---|
| `ponytail` (level `full`) | Semua task yang menulis kode | Hanya mengatur **cara** menulis kode di dalam scope task: perubahan terkecil yang lengkap, tanpa abstraksi atau dependency yang tidak diminta. **Tidak boleh** mengurangi isi task: *Testing Requirements*, coverage minimum, validasi, keamanan, aksesibilitas, update dokumentasi, dan format laporan §8 tetap wajib. Jangan pakai level `ultra` untuk menolak requirement yang tertulis; jika requirement terasa berlebihan, catat di tabel "Temuan" dan tanyakan ke pemilik |
| `design-taste-frontend` | Task UI: Phase 7, 8, dan 10 (terutama T7.1) | Arah visual wajib mengikuti `PRD.md` §11: warna state sel beserta penanda non-warna, WCAG 2.2 AA, teks UI bahasa Indonesia, token di `packages/ui-tokens`, dan komponen Radix/shadcn. Langkah "konfirmasi ke klien" di skill ini = ajukan arah desain ke pemilik proyek sebelum T7.1 diimplementasikan |

Urutan prioritas jika skill bertentangan dengan dokumen: `SECURITY_GUIDELINES.md` > `PRD.md` > `CLAUDE.md` > dokumen lain > skill.

## 6. Ringkasan arsitektur

- Monorepo pnpm + Turborepo: `apps/web` (Next.js App Router), `apps/api` (NestJS + Fastify), `packages/{shared,visualizer-engine,python-tracer,ui-tokens,config}`.
- PostgreSQL (Prisma) + Redis (sesi, cache, rate limit, BullMQ).
- Nginx sebagai reverse proxy + load balancer di depan ≥ 2 replika web dan api. Cloudflare di depan Nginx.
- Satu kontrak visualisasi, yaitu `Trace`/`Frame` (`SYSTEM_ARCHITECTURE.md` §5.1), dipakai oleh plugin bawaan maupun tracer Playground.
- Environment aktif: development (`pnpm dev`), test (CI), dan local-prod (`pnpm local:up`, stack production-like dengan blue-green). Staging/production cloud ditunda.

## 7. Perintah penting

```bash
pnpm dev:infra      # postgres, redis, mailpit, nginx
pnpm dev            # web + api (akses lewat http://localhost:8080)
pnpm verify         # lint + typecheck + test + build — wajib hijau
pnpm test:e2e       # Playwright
pnpm db:migrate | db:seed | db:reset
pnpm local:up       # stack production-like di https://whipl.localhost (tersedia setelah T13.2)
```

## 8. Format laporan akhir per task

```
Task: T<id> — <nama>
Status: selesai | gagal (alasan)
Perubahan: <daftar file utama>
Bukti AC:
  - AC1: <nama test / output>
  - AC2: ...
pnpm verify: hijau
Catatan/temuan: <jika ada>
Task berikutnya: T<id> — <nama> (menunggu konfirmasi)
```
