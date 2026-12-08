# Whipl

**Lihat algoritma bekerja, langkah demi langkah.**

Whipl adalah platform belajar interaktif bergaya VisuAlgo untuk algoritma berbasis array 2D yang dipakai di pengolahan citra digital: indexing, loop bersarang, konvolusi, filter, morfologi, dan segmentasi. Setiap langkah algoritma ditampilkan sebagai grid: piksel yang sedang diproses, jendela kernel yang bergeser, nilai yang dibaca dan ditulis, serta baris pseudocode yang sedang dijalankan.

Selain visualizer bawaan, Whipl punya **Playground**. Di sana kamu bisa menulis kode Python + NumPy sendiri, lalu melihat eksekusinya diputar ulang dengan tampilan grid yang sama. Kode dijalankan langsung di browser, tidak di server.

> **Status:** dalam pengembangan. Target saat ini adalah stack lokal (`https://whipl.localhost`). Belum ada versi online.

---

## Kenapa Whipl?

- **Slide kuliah hanya menampilkan hasil akhir.** Erosi, dilasi, dan konvolusi adalah proses yang bergeser posisi demi posisi, dan proses itu jarang terlihat.
- **Alat yang ada belum mencakup topik ini.** VisuAlgo fokus ke struktur data dan graf. Python Tutor tidak mendukung NumPy dan tidak menampilkan array 2D sebagai grid.
- **Ujian sering berbentuk live coding manual.** Mahasiswa perlu paham loop dan indexing-nya, bukan hanya tahu nama fungsi seperti `cv2.erode`.

## Fitur

| Fitur                  | Keterangan                                                                                                             |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Series & lesson**    | Materi dikelompokkan per series, setiap lesson berisi penjelasan teks dan visualizer                                   |
| **Visualizer bawaan**  | Step maju/mundur, Play/Pause, atur kecepatan, pseudocode yang di-_highlight_, panel variabel, dan narasi per langkah   |
| **Input bisa diedit**  | Ubah matriks, kernel, _structuring element_, atau threshold, lalu lihat pengaruhnya                                    |
| **Playground**         | Tulis Python + NumPy sendiri; setiap array 2D tampil sebagai grid, sel yang berubah dan jendela hasil slicing ditandai |
| **Progress & snippet** | Tandai lesson selesai dan simpan kode latihan (perlu akun)                                                             |
| **Studio (CMS)**       | Author menambah series, lesson, dan visualization tanpa mengubah kode                                                  |

## Materi Awal

| Series                             | Isi                                                                                                   |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Array & Loop Fundamentals**      | Array 2D dan indexing `img[y, x]`, slicing, padding, loop bersarang, negatif, threshold, invers biner |
| **Konvolusi & Filter**             | Sliding window, korelasi vs konvolusi, filter mean/Gaussian/Sobel/Laplacian, filter median/min/max    |
| **Morphological Image Processing** | _Structuring element_, erosi, dilasi, opening, closing, boundary extraction, hole filling             |
| **Segmentasi Citra**               | Thresholding dan Otsu, connected components (BFS), region growing                                     |

## Alur Belajar

```mermaid
flowchart LR
  classDef bw fill:#fff,stroke:#000,color:#000
  S([START]):::bw --> A[Pilih series]:::bw --> B[Baca lesson]:::bw --> C[Jalankan visualizer]:::bw
  C --> D[Ubah input]:::bw --> E[Tulis kode di Playground]:::bw --> F[Tandai selesai]:::bw --> Z([END]):::bw
```

## Tech Stack

| Lapisan         | Teknologi                                                                     |
| --------------- | ----------------------------------------------------------------------------- |
| Frontend        | Next.js (App Router), React, TypeScript, Tailwind CSS, Radix UI, CodeMirror 6 |
| Backend         | NestJS (Fastify), TypeScript, zod                                             |
| Data            | PostgreSQL + Prisma, Redis (sesi, cache, rate limit, antrean)                 |
| Eksekusi Python | Pyodide (WebAssembly) di Web Worker, sepenuhnya di browser                    |
| Infrastruktur   | Docker Compose, Nginx (reverse proxy + load balancer, TLS), deploy blue-green |
| Observability   | pino, Prometheus, Loki, Grafana                                               |
| Testing         | Vitest, Supertest, Playwright, k6, OWASP ZAP                                  |

Monorepo dikelola dengan pnpm workspaces + Turborepo:

```
apps/web                    Next.js
apps/api                    NestJS
packages/visualizer-engine  frame protocol + plugin algoritma (TypeScript murni)
packages/python-tracer      tracer Python untuk Playground
packages/shared             skema zod, tipe, kode error
packages/ui-tokens          design token
infra/                      Docker, Nginx, Compose, observability, script
docs/                       dokumentasi proyek
```

## Menjalankan Secara Lokal

> Perintah di bawah tersedia setelah fondasi proyek selesai dibangun (lihat [Roadmap](#roadmap)).

Prasyarat:

| Tool                    | Versi                                                                   |
| ----------------------- | ----------------------------------------------------------------------- |
| Node.js                 | 26.14.0 LTS (`.nvmrc`; minimal 26)                                      |
| pnpm                    | 12.26.0 (`packageManager`), pasang dengan `npm install -g pnpm@12.26.0` |
| Docker + Docker Compose | Docker Desktop terbaru                                                  |
| gitleaks                | 8.30.1 (`winget install Gitleaks.Gitleaks`, dipakai hook pre-commit)    |

Corepack tidak lagi dibundel sejak Node 25, jadi pnpm dipasang lewat npm.

`pnpm install` juga memasang Git hooks (lefthook):

- **pre-commit:** Prettier dan ESLint pada file yang di-stage, serta gitleaks untuk mencegah secret ter-commit.
- **commit-msg:** commitlint memastikan format [Conventional Commits](https://www.conventionalcommits.org/) dengan Task ID, mis. `feat(api): add session store [T4.1]`.

```bash
cp .env.example .env
pnpm install --frozen-lockfile
pnpm dev:infra             # PostgreSQL, Redis, Mailpit, Nginx
pnpm db:migrate && pnpm db:seed
pnpm dev                   # buka http://localhost:8080
```

Stack production-like (Nginx + HTTPS lokal + 2 replika web/api):

```bash
pnpm local:up              # buka https://whipl.localhost
```

## CI dan Branch Protection

Setiap PR dan push ke `main` menjalankan GitHub Actions:

| Workflow     | Job                                                                                                                                    |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`     | `quality` (lint + typecheck), `test`, `build`, `security` (`pnpm audit` + gitleaks), `nginx-test` (shellcheck + uji konfigurasi Nginx) |
| `codeql.yml` | Analisis CodeQL JavaScript/TypeScript (juga mingguan)                                                                                  |

Dependabot membuka PR update dependency npm dan GitHub Actions setiap minggu.

Branch protection untuk `main` diaktifkan manual oleh pemilik repo di **Settings → Branches → Add branch ruleset** (atau _Add rule_):

- Target: branch `main`.
- **Require a pull request before merging**. Selama proyek dikerjakan sendiri, _required approvals_ = 0 (GitHub tidak mengizinkan approve PR milik sendiri); naikkan ke 1 dan aktifkan _Require review from Code Owners_ saat ada kontributor lain.
- **Require status checks to pass**: `quality (lint + typecheck)`, `test`, `build`, `security (audit + gitleaks)`, `nginx-test`, `analyze`. Aktifkan juga _Require branches to be up to date before merging_.
- **Block force pushes** dan **Restrict deletions**.
- Merge memakai **squash** (Settings → General → Pull Requests: hanya _Allow squash merging_).

## Dokumentasi

| Dokumen                                                  | Isi                                                       |
| -------------------------------------------------------- | --------------------------------------------------------- |
| [PRD](docs/PRD.md)                                       | Visi, fitur, user story, dan acceptance criteria          |
| [System Architecture](docs/SYSTEM_ARCHITECTURE.md)       | Arsitektur, stack, visualizer engine, caching, scaling    |
| [Database Design](docs/DATABASE_DESIGN.md)               | ERD, tabel, index, migrasi                                |
| [API Specification](docs/API_SPECIFICATION.md)           | Endpoint REST dan format error                            |
| [Security Guidelines](docs/SECURITY_GUIDELINES.md)       | Autentikasi, sesi, CSP, rate limiting, checklist keamanan |
| [Development Guidelines](docs/DEVELOPMENT_GUIDELINES.md) | Konvensi kode, Git workflow, testing                      |
| [Implementation Roadmap](docs/IMPLEMENTATION_ROADMAP.md) | Phase dan milestone                                       |
| [Tasks](docs/TASKS.md)                                   | Daftar task implementasi                                  |
| [Deployment Guide](docs/DEPLOYMENT_GUIDE.md)             | Docker, Nginx, CI/CD, backup                              |
| [ADR](docs/adr/)                                         | Catatan keputusan arsitektur                              |

## Roadmap

| Milestone           | Isi                                          | Status |
| ------------------- | -------------------------------------------- | ------ |
| M1 Fondasi          | Monorepo, Docker, Nginx, database, CI        | ⏳     |
| M2 Akun             | Register, login, sesi, reset password, RBAC  | ⏳     |
| M3 Engine           | Visualizer engine dan semua algoritma        | ⏳     |
| M4 Konten           | API, katalog, halaman lesson, player         | ⏳     |
| M5 Playground       | Python + NumPy di browser dengan visualisasi | ⏳     |
| M6 CMS              | Studio untuk author                          | ⏳     |
| M7 Hardening        | Security testing, performa, load test        | ⏳     |
| M8 Local production | Stack production-like, monitoring, backup    | ⏳     |

Deploy online (domain dan cloud) direncanakan setelah M8.

## Keamanan

Kode di Playground hanya berjalan di browser pengguna (Web Worker yang terisolasi), tidak pernah di server. Password di-hash dengan Argon2id, sesi disimpan di server, dan semua endpoint dilindungi CSRF, rate limiting, serta RBAC. Detailnya ada di [Security Guidelines](docs/SECURITY_GUIDELINES.md).

## Pengembangan dengan Claude Code

Proyek ini dibangun secara bertahap dengan Claude Code, satu task dalam satu waktu. Instruksi untuk Claude Code ada di [`CLAUDE.md`](CLAUDE.md), dan skill proyeknya ada di `.claude/skills/`.

## Penulis

**I Kadek Rangga Sandi Kusuma Wardana**, Informatika, UPN "Veteran" Jawa Timur
