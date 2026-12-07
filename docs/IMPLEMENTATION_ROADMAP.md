# IMPLEMENTATION_ROADMAP — Whipl

> Roadmap incremental untuk Claude Code. Rincian setiap task ada di `TASKS.md`. Prinsip utama: **One Task at a Time**. Satu task dikerjakan, divalidasi, lalu ditandai selesai sebelum task berikutnya dimulai.

---

## 1. Aturan Eksekusi

1. Kerjakan task **berurutan sesuai ID**, kecuali `TASKS.md` menyatakan task boleh paralel. Claude Code tetap mengerjakan satu task per sesi kerja.
2. Sebelum mulai, cek bahwa semua task di **Depends on** sudah `[x]`.
3. Sebuah task selesai hanya jika: semua *Acceptance Criteria* terbukti lewat test atau perintah yang disebutkan, `pnpm verify` hijau, dan *Definition of Done* terpenuhi.
4. Jika validasi gagal → perbaiki di task yang sama. **Jangan** melanjutkan ke task berikutnya, dan jangan menandai task sebagai selesai dengan catatan "akan diperbaiki nanti".
5. Jika ditemukan kebutuhan di luar scope → catat di bagian "Temuan" di akhir `TASKS.md` dan tanyakan ke pemilik proyek. Jangan mengerjakannya diam-diam.
6. Setiap **phase gate** (di bawah) adalah titik henti: tunjukkan ringkasan hasil ke pemilik proyek sebelum masuk phase berikutnya.

## 2. Ringkasan Phase

| Phase | Nama | Tujuan | Task | Gate keluar |
|---|---|---|---|---|
| 1 | Project Foundation & Repository Setup | Monorepo, tooling, skeleton, CI dasar | T1.1–T1.4 | CI hijau di PR pertama |
| 2 | Infrastructure & Environment Configuration | Env, Docker, Compose dev, Nginx, observability dasar di API | T2.1–T2.5 | `pnpm dev:infra && pnpm dev` jalan; `curl localhost:8080/api/v1/health/ready` → 200 |
| 3 | Database Architecture & Migration | Skema, migrasi, harness test, seed | T3.1–T3.3 | Migrasi + seed idempoten; test integrasi berjalan di CI |
| 4 | Authentication & Authorization | Sesi, auth, rate limit, reset, RBAC, audit | T4.1–T4.5 | US-09, US-10, US-13 lolos test integrasi |
| 5 | Visualizer Engine Core | Frame protocol, registry, seluruh plugin MVP | T5.1–T5.5 | Semua plugin lolos test kesetaraan referensi |
| 6 | Core Backend API | Katalog, lesson, CMS API, progress, snippet, search, admin | T6.1–T6.8 | Seluruh endpoint `API_SPECIFICATION.md` §4 ada dan teruji |
| 7 | Frontend Foundation & Design System | Token, komponen UI, API client, halaman auth | T7.1–T7.3 | Register/login/logout lewat UI berhasil (Playwright) |
| 8 | Player & Learning Content | Player, katalog, lesson, pencarian | T8.1–T8.5 | US-01–US-06 lolos E2E |
| 9 | Playground | Worker Pyodide, tracer, UI, snippet | T9.1–T9.4 | US-07, US-08 lolos E2E |
| 10 | User Features & Studio (CMS) | Dashboard, pengaturan, Studio | T10.1–T10.5 | US-11, US-12, US-14 lolos E2E |
| 11 | Hardening & Security Testing | Matriks otorisasi, CSP, E2E lengkap, DAST | T11.1–T11.4 | Tidak ada temuan High; semua AC di PRD punya test |
| 12 | Performance Optimization | Budget frontend, query, load test | T12.1–T12.3 | NFR-01–NFR-04 terpenuhi di stack production-like lokal |
| 13 | CI/CD & Deployment Lokal | Image + scan, stack production-like lokal, blue-green, release CI, backup | T13.1–T13.5 | `https://whipl.localhost` jalan; blue-green tanpa error; restore drill sukses |
| 14 | Monitoring & Readiness (lokal) | Observability lokal, alert, runbook | T14.1–T14.3 | Checklist readiness lokal (`DEPLOYMENT_GUIDE.md` §11) lengkap |
| — | Lampiran C: Migrasi ke Cloud | Domain, Cloudflare, provisioning, deploy cloud | C1–C5 | **Ditunda**, hanya atas permintaan pemilik |

Phase di brief awal ("Core Backend" sebelum "Frontend") dipertahankan, dengan dua penyesuaian berdasarkan arsitektur final:
- **Phase 5 (Visualizer Engine)** ditambahkan sebelum Core Backend, karena API membutuhkan registry plugin untuk memvalidasi config visualization.
- **Playground** dijadikan phase tersendiri (Phase 9) karena memiliki risiko teknis terbesar (Pyodide, tracer, CSP).

## 3. Grafik Dependensi Antar Phase

```mermaid
flowchart LR
  classDef bw fill:#fff,stroke:#000,color:#000
  S([START]):::bw --> P1[P1 Foundation]:::bw --> P2[P2 Infra & Env]:::bw --> P3[P3 Database]:::bw --> P4[P4 Auth]:::bw
  P1 --> P5[P5 Engine]:::bw
  P4 --> P6[P6 Core API]:::bw
  P5 --> P6
  P4 --> P7[P7 Frontend Foundation]:::bw
  P6 --> P8[P8 Player & Content]:::bw
  P7 --> P8
  P8 --> P9[P9 Playground]:::bw
  P8 --> P10[P10 User & Studio]:::bw
  P9 --> P11[P11 Hardening]:::bw
  P10 --> P11
  P11 --> P12[P12 Performance]:::bw --> P13[P13 CI/CD & Deploy lokal]:::bw --> P14[P14 Readiness lokal]:::bw --> E([END]):::bw
```

Phase 5 hanya bergantung pada Phase 1 (engine adalah TypeScript murni). Meski begitu, Claude Code tetap mengerjakannya **setelah Phase 4** agar urutan kerja linear dan mudah ditinjau, kecuali pemilik proyek meminta lain.

## 4. Milestones

| Milestone | Phase | Demo yang bisa ditunjukkan |
|---|---|---|
| M1 Fondasi | 1–3 | Stack lokal jalan, DB berisi seed, CI hijau |
| M2 Akun | 4 | Register/login/logout/reset lewat API (test + curl) |
| M3 Engine | 5 | Script CLI `pnpm --filter visualizer-engine demo morph.erosion` mencetak frame |
| M4 Konten | 6–8 | Situs lokal: katalog → lesson → visualizer berjalan |
| M5 Playground | 9 | Kode erosi manual divisualisasikan di browser |
| M6 CMS | 10 | Author membuat dan mempublikasikan lesson baru tanpa deploy |
| M7 Hardened | 11–12 | Laporan ZAP, laporan load test, Lighthouse |
| M8 Local production | 13–14 | Stack production-like lokal dengan monitoring, alert, backup, dan blue-green teruji |

## 5. Pengelolaan Risiko Selama Implementasi

| Risiko | Task paling awal untuk membuktikan | Rencana cadangan |
|---|---|---|
| Pyodide butuh `'unsafe-eval'` | T9.1 | Batasi CSP longgar hanya ke script worker (`SECURITY_GUIDELINES.md` §7) |
| Overhead `sys.settrace` terlalu besar | T9.2 (benchmark) | Turunkan batas snapshot, rekam setiap N langkah untuk loop besar, beri peringatan di UI |
| Next.js nonce CSP mengganggu ISR | T11.2 | Halaman ISR memakai CSP berbasis hash atau `strict-dynamic` tanpa nonce, sesuai dokumentasi Next.js terbaru |
| Prisma tidak mendukung fitur SQL tertentu | T3.1 | Raw SQL di migrasi (sudah direncanakan) |
