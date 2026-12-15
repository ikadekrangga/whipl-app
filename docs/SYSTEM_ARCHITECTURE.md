# SYSTEM_ARCHITECTURE — Whipl

> Versi 1.0 · Acuan utama untuk struktur kode, komponen, dan infrastruktur.

---

## 1. Prinsip Arsitektur

1. **Modular monolith, bukan microservices.** Satu API dengan modul domain yang terpisah jelas. Microservices menambah biaya operasional (service discovery, tracing lintas layanan, deploy terpisah) yang belum dibutuhkan pada skala MVP. Batas modul dijaga lewat aturan import (§4.3), sehingga modul bisa dipecah jadi layanan sendiri nanti bila perlu.
2. **Eksekusi kode pengguna hanya di client.** Python berjalan di browser lewat Pyodide (WebAssembly) di dalam Web Worker. Server tidak pernah menjalankan kode pengguna. Akibatnya tidak ada risiko *remote code execution* di server, tidak ada biaya CPU untuk eksekusi, dan Playground otomatis ikut terskala dengan jumlah pengguna.
3. **Stateless application tier.** Container `web` dan `api` tidak menyimpan state lokal. Sesi tersimpan di Redis dan data di PostgreSQL, sehingga instance bisa ditambah atau dibuang kapan saja di belakang load balancer.
4. **Satu bahasa di seluruh stack (TypeScript).** Skema validasi (zod) dan tipe dibagi antara web dan api lewat `packages/shared`, sehingga kontrak API tidak bisa diam-diam berbeda di kedua sisi.
5. **Konten sebagai data, algoritma sebagai plugin.** Category, series, lesson, dan visualization disimpan di DB. Algoritma visualizer adalah plugin kode yang terdaftar di registry.
6. **Mulai sederhana, siap tumbuh.** Saat ini Whipl hanya berjalan di lokal (Docker Compose, production-like). Semua hal yang berbeda antara lokal dan cloud diatur lewat env/konfigurasi, bukan kode. Saat dipindah ke cloud, langkah pertamanya adalah Docker Compose di VM dengan layanan data terkelola (managed). Jalur ke multi-node dan Kubernetes sudah dipetakan (§12), tetapi tidak dibangun sebelum metrik menuntutnya.

---

## 2. Diagram Arsitektur

```mermaid
flowchart TB
  classDef bw fill:#fff,stroke:#000,color:#000
  U([Browser]):::bw --> CF[Cloudflare: DNS, CDN, WAF, DDoS]:::bw
  CF --> LB[Nginx: TLS, reverse proxy, load balancer, rate limit]:::bw
  subgraph APP[Application tier - stateless containers]
    W1[web #1 Next.js]:::bw
    W2[web #2 Next.js]:::bw
    A1[api #1 NestJS]:::bw
    A2[api #2 NestJS]:::bw
  end
  LB -- "/" --> W1 & W2
  LB -- "/api" --> A1 & A2
  W1 & W2 -- "SSR fetch (internal)" --> A1 & A2
  A1 & A2 --> PG[(PostgreSQL managed, primary + standby)]:::bw
  A1 & A2 --> RD[(Redis managed: sesi, cache, rate limit)]:::bw
  A1 & A2 --> MAIL[Email provider]:::bw
  CF -- "/_next/static, /pyodide" --> OBJ[(Object storage + CDN: aset statis, Pyodide)]:::bw
  APP -. logs/metrics .-> OBS[Grafana, Loki, Prometheus]:::bw
  APP -. errors .-> SEN[Sentry]:::bw
```

Di browser, **Python Worker** (Pyodide) berjalan terpisah dari main thread. Worker memuat file Pyodide dari CDN milik Whipl sendiri, bukan dari CDN pihak ketiga.

---

## 3. Technology Stack dan Analisis Trade-off

| Lapisan | Pilihan | Alternatif yang dipertimbangkan | Alasan memilih |
|---|---|---|---|
| Bahasa | TypeScript (strict) | Python full-stack | Satu bahasa untuk web, API, dan engine visualizer. Python tetap dipakai di Playground, tetapi berjalan di client |
| Monorepo | pnpm workspaces + Turborepo | Nx, repo terpisah | Ringan, caching build, berbagi package `shared` dan `visualizer-engine` tanpa publish ke npm |
| Frontend | Next.js (App Router) + React | Remix, SPA Vite | SSG/ISR untuk halaman katalog dan lesson (SEO, LCP cepat), React Server Components untuk mengurangi JS, ekosistem besar |
| Styling/UI | Tailwind CSS 4 + Radix UI (`radix-ui`, pola shadcn/ui dengan `class-variance-authority`, `clsx`, `tailwind-merge`), ikon `lucide-react`, i18n `next-intl` | MUI, Chakra | Primitive aksesibel, tanpa runtime CSS-in-JS, design token mudah dikontrol |
| Editor kode | CodeMirror 6 | Monaco | Ukuran jauh lebih kecil (Monaco ±2 MB+), dukungan mobile lebih baik, cukup untuk satu file Python |
| State client | Zustand (player), TanStack Query (data server) | Redux | Lebih sedikit boilerplate; state player bersifat lokal dan sederhana |
| Backend | NestJS di adapter Fastify | Next.js Route Handlers saja, Express, FastAPI | Struktur modul, DI, guard (RBAC), dan interceptor bawaan cocok untuk aplikasi yang akan tumbuh. API terpisah bisa di-scale terpisah dan siap untuk klien lain (mobile). Fastify lebih cepat dari Express |
| Validasi | zod (di `packages/shared`) + `nestjs-zod` | class-validator | Skema yang sama dipakai di form frontend dan API |
| ORM | Prisma | Drizzle, TypeORM | Migrasi matang, type-safe, tooling bagus. Query berat (full-text search) memakai `$queryRaw` yang terparameterisasi |
| Database | PostgreSQL 17 | MySQL, MongoDB | Data relasional (series → lesson → visualization), JSONB untuk config visualizer, full-text search bawaan, managed service tersedia luas |
| Cache/sesi/rate limit | Redis 7 (atau Valkey) | Memcached, sesi di DB | Satu komponen untuk tiga kebutuhan; mendukung TTL dan operasi atomik |
| Eksekusi Python | Pyodide di Web Worker | Server sandbox (gVisor/Firecracker), Judge0 | Nol biaya server, nol risiko RCE di server; keterbatasannya (ukuran unduhan, hanya pustaka murni + NumPy) bisa diterima |
| Reverse proxy/LB | Nginx | Traefik, HAProxy, cloud LB | Matang, performan, konfigurasi rate limit dan header keamanan sudah umum; bisa digantikan cloud LB saat multi-node (§12) |
| Edge | Cloudflare (DNS, CDN, WAF, DDoS) | CloudFront | Tier gratis memadai, WAF dan proteksi DDoS bawaan |
| Hosting | DigitalOcean region Singapura: Droplet + Managed PostgreSQL + Managed Redis + Spaces | AWS, GCP, Fly.io | Latensi rendah ke Indonesia, layanan managed lengkap dengan biaya yang bisa diprediksi, operasional lebih sederhana dibanding AWS. Arsitektur tidak terkunci ke vendor (semua di container + Postgres/Redis standar) |
| Registry | GitHub Container Registry (GHCR) | Docker Hub | Terintegrasi dengan GitHub Actions |
| CI/CD | GitHub Actions | GitLab CI, CircleCI | Repo di GitHub, gratis untuk skala ini |
| Email | Resend atau Amazon SES (adapter) | SMTP sendiri | Deliverability; di dev memakai Mailpit |
| Observability | pino → Loki, Prometheus (`@prometheus-io/client`, penerus `prom-client`) + Grafana, Sentry (`@sentry/node` di API, `@sentry/browser` di web; aktif hanya bila DSN diisi), uptime monitor eksternal | Datadog | Open source atau tier gratis; Datadog terlalu mahal untuk skala awal |
| Konten Markdown | `react-markdown` + `remark-gfm` + `remark-math` + `rehype-sanitize` + `rehype-katex` (`katex`) | MDX, `marked` + DOMPurify | Dirender di server tanpa HTML mentah; sanitasi allowlist sesuai `SECURITY_GUIDELINES.md` §7 |
| Testing | Vitest (+ Testing Library dan jsdom untuk komponen, MSW untuk mock HTTP), Supertest, Playwright (+ `@axe-core/playwright`), k6, OWASP ZAP | Jest, Cypress | Vitest cepat dan kompatibel ESM; Playwright untuk multi-browser |

**Versi:** gunakan Node.js LTS aktif terbaru, serta versi stabil terbaru Next.js, NestJS, Prisma, dan Pyodide **saat Task T1.1 dikerjakan**. Kunci semua versi persis di `package.json` (tanpa `^`/`~`) dan di tag image Docker (dengan digest).

---

## 4. Struktur Repository

```
whipl/
├── CLAUDE.md
├── docs/                         # dokumen ini + docs/adr/*.md
├── apps/
│   ├── web/                      # Next.js
│   │   ├── src/app/              # route (App Router)
│   │   │   ├── (public)/         # beranda, series, lesson, search
│   │   │   ├── (auth)/           # login, register, reset
│   │   │   ├── me/               # dashboard pengguna
│   │   │   ├── playground/
│   │   │   └── studio/           # CMS
│   │   ├── src/components/       # ui/ (design system), player/, editor/, layout/
│   │   ├── src/features/         # per domain: catalog, lesson, playground, auth, studio
│   │   ├── src/lib/              # api-client, auth, i18n, env
│   │   ├── src/workers/python.worker.ts
│   │   └── public/
│   └── api/                      # NestJS
│       ├── src/modules/
│       │   ├── auth/  users/  catalog/  lessons/  visualizations/
│       │   ├── progress/  snippets/  search/  admin/  audit/  health/  mail/
│       ├── src/common/           # guards, interceptors, filters, pipes, decorators
│       ├── src/infra/            # prisma, redis, config, logger, metrics
│       └── prisma/               # schema.prisma, migrations/, seed.ts
├── packages/
│   ├── shared/                   # zod schema, tipe DTO, konstanta, kode error
│   ├── visualizer-engine/        # frame protocol, registry, plugin algoritma (TS murni)
│   ├── python-tracer/            # tracer.py + wrapper TS untuk worker
│   ├── ui-tokens/                # design token (warna state sel, spacing)
│   └── config/                   # eslint, tsconfig, prettier bersama
├── infra/
│   ├── docker/                   # Dockerfile web, api
│   ├── nginx/                    # nginx.conf, conf.d/*.conf, snippets/security-headers.conf
│   ├── compose/                  # compose.dev.yml, compose.{edge,app,data,ops}.yml (local-prod), compose.ci.yml
│   ├── observability/            # prometheus.yml, grafana dashboards, alert rules, promtail
│   └── scripts/                  # backup verify, smoke test, deploy
├── tests/
│   ├── e2e/                      # Playwright
│   ├── load/                     # k6
│   └── security/                 # konfigurasi ZAP
└── .github/workflows/
```

### 4.3 Aturan dependensi antar package

- `apps/*` boleh import dari `packages/*`. `packages/*` **tidak boleh** import dari `apps/*`.
- `packages/visualizer-engine` tidak boleh bergantung pada React, DOM, maupun Node. Isinya TypeScript murni agar bisa diuji di Node dan dipakai di browser.
- Modul API hanya boleh saling memanggil lewat *service* yang diekspor modul tersebut, tidak boleh mengakses tabel milik modul lain secara langsung.
- Ditegakkan dengan `eslint-plugin-boundaries` dan dicek di CI.

---

## 5. Visualizer Engine (inti produk)

### 5.1 Frame protocol

Visualizer bawaan **dan** Playground sama-sama menghasilkan array `Frame`. Renderer (player) hanya mengenal format ini. Skema ada di `packages/visualizer-engine/src/protocol.ts` (zod):

```ts
type CellState = 'current' | 'window' | 'read' | 'written' | 'match' | 'mismatch';

interface GridSnapshot {
  id: string;                 // nama variabel, mis. "pad"
  label?: string;             // label tampilan, mis. "pad (zero padding)"
  data: (number | null)[][];  // 2D; 1D dibungkus jadi 1 baris
  dtype?: string;             // "uint8", "int64", "bool", "float64", "list"
  cells?: Array<{ r: number; c: number; state: CellState }>;
}

interface Frame {
  index: number;
  line: number | null;               // baris pseudocode/kode yang aktif (1-based)
  phase?: string;                    // mis. "Erosi" / "Dilasi" untuk opening
  narration?: string;                // satu kalimat penjelasan
  vars: Record<string, string>;      // nilai skalar dalam bentuk string
  grids: GridSnapshot[];
  summaries?: Record<string, string>;// array besar: "shape=(64,64) dtype=uint8 min=0 max=255"
  stdout?: string;                   // kumulatif (Playground)
}

interface Trace {
  source: 'builtin' | 'playground';
  code: string[];                    // baris pseudocode / kode pengguna
  frames: Frame[];
  status: 'ok' | 'error' | 'step_limit' | 'timeout';
  error?: { line: number | null; type: string; message: string };
}
```

### 5.2 Plugin visualizer bawaan

Setiap visualizer type adalah satu modul di `packages/visualizer-engine/src/plugins/<group>/<name>.ts`:

```ts
export interface VisualizerPlugin<C> {
  type: string;                        // "morph.erosion"
  title: string;                       // nama tampilan (bahasa Indonesia) untuk CMS
  version: number;                     // naikkan bila skema config berubah
  configSchema: z.ZodType<C>;          // dipakai CMS (→ JSON Schema) dan validasi API
  defaultConfig: C;
  pseudocode: string[];                // baris yang ditampilkan
  reference(config: C): number[][];    // implementasi referensi untuk test
  run(config: C): Generator<Frame>;    // menghasilkan frame satu per satu
}
```

- **Registry** (`registry.ts`) memetakan `type` → plugin. API memakai registry yang sama untuk memvalidasi `config` visualization (via `configSchema`), sehingga config yang tidak valid tidak pernah masuk ke DB.
- **Entry point:** `@whipl/visualizer-engine` berisi semua plugin (API, worker trace). Web memakai `@whipl/visualizer-engine/core` (tanpa plugin) dan memuat satu grup per kebutuhan lewat `@whipl/visualizer-engine/plugins/<group>` (`apps/web/src/lib/visualizer-plugins.ts`); grup = bagian `type` sebelum titik.
- Generator dijalankan **lazy** dan dibatasi `MAX_FRAMES = 5000`.
- **Test wajib per plugin:** (1) output frame terakhir == `reference()` untuk input default dan 200 input acak (fast-check); (2) jumlah frame sesuai rumus; (3) snapshot frame tertentu.

Daftar plugin MVP sama dengan PRD §5.2.

### 5.3 Player (frontend)

- `apps/web/src/components/player/`: prop `layout="stacked"` membuat grid dan kode selalu berbagi satu tab (dipakai di kolom kanan halaman lesson); bawaannya berdampingan mulai breakpoint `lg`. Container query tidak dipakai karena menambah biaya layout di setiap langkah (NFR-03). `Player`, `GridView` (SVG atau CSS grid dengan virtualisasi tidak diperlukan karena ≤ 20×20), `CodePanel`, `VarsPanel`, `Controls`, `ConsolePanel`.
- State di store Zustand: `trace`, `index`, `playing`, `speed`. Komponen grid di-*memoize* per frame.
- Transisi langkah memakai `requestAnimationFrame`; tidak ada re-render seluruh halaman.

### 5.4 Playground: Python worker dan tracer

1. `python.worker.ts` memuat Pyodide dari `${CDN_BASE_URL}/pyodide/<versi>/`. `CDN_BASE_URL` diambil dari env: lokal `https://whipl.localhost` (disajikan Nginx), cloud nanti `https://cdn.whipl.app` (self-hosted, `Cache-Control: public, max-age=31536000, immutable`), lalu memanggil `loadPackage('numpy')`.
2. `packages/python-tracer/tracer.py` dijalankan sekali saat worker siap. Isinya:
   - `sys.settrace` hanya untuk frame dengan `co_filename == '<whipl>'`; event `line` dan `return` direkam.
   - Snapshot variabel lokal (atau global untuk level modul): ndarray/list 2D dengan ≤ 400 elemen → `GridSnapshot`; ndarray 1D dengan ≤ 40 elemen → grid 1 baris; array yang lebih besar → `summaries`; skalar → `repr` (dipotong 80 karakter). Modul, fungsi, kelas, dan nama berawalan `_` diabaikan.
   - **Deteksi jendela (view):** untuk ndarray `v` dengan `v.base is not None`, cari variabel 2D lain `b` dengan `np.shares_memory(v, b)` dan `v.strides == b.strides`; offset = selisih pointer data ÷ stride, lalu sel cakupan `v` diberi state `window` di grid `b`.
   - **Sel berubah:** dibandingkan dengan snapshot sebelumnya untuk id dan shape yang sama → `written`.
   - **Posisi saat ini:** jika ada variabel int bernama `(y, x)`, `(i, j)`, atau `(r, c)`, sel itu diberi state `current` di setiap grid yang memuat indeks tersebut.
   - `stdout` dialihkan ke `io.StringIO`.
   - Batas langkah 2.000 → raise `StepLimit` internal → status `step_limit`.
3. Main thread menyalakan timer 5 detik. Jika worker tidak membalas, worker di-`terminate()` lalu dibuat ulang. Ini satu-satunya cara andal menghentikan infinite loop di WebAssembly.
4. Worker tidak punya akses ke cookie, DOM, maupun storage halaman. Request jaringan dari worker diblok oleh CSP `connect-src` (hanya origin sendiri dan CDN Pyodide). Pyodide memakai filesystem virtual di memori.

---

## 6. Frontend Architecture

| Aspek | Keputusan |
|---|---|
| Rendering | Katalog, series, dan lesson: **SSG + ISR** (`revalidate` 1 jam + on-demand revalidation saat publish). Dashboard, snippet, dan Studio: SSR dinamis dengan cek sesi. Player dan Playground: Client Component |
| Data fetching | Server Component memanggil API internal (`http://api:4000`) memakai `fetch` dengan tag cache. Client memakai TanStack Query ke `/api/v1` (same-origin) |
| Auth di web | `middleware.ts` membaca keberadaan cookie sesi untuk redirect cepat; otorisasi sebenarnya selalu di API |
| Form | react-hook-form + zod schema dari `@whipl/shared` |
| i18n | `next-intl`, satu file `id.json`; seluruh string UI lewat kunci |
| Error | `error.tsx` per segmen, `not-found.tsx`, Sentry browser SDK dengan sampling |
| Aksesibilitas | Semua kontrol player memakai `<button>` dengan `aria-label`; grid memiliki `role="grid"` dan sel ber-`aria-label` "baris 2 kolom 3 nilai 255, sedang diproses" |
| Bundle budget | JS awal halaman lesson ≤ 170 KB gzip (di luar Pyodide); dicek di CI dengan `size-limit` |

---

## 7. Backend Architecture

### 7.1 Lapisan per modul

```
Controller  →  validasi zod (pipe), guard (auth + RBAC), DTO
Service     →  aturan bisnis, transaksi
Repository  →  akses Prisma (satu-satunya tempat query DB)
```

### 7.2 Modul

| Modul | Tanggung jawab |
|---|---|
| `auth` | Register, login, logout, sesi Redis, reset password, CSRF token |
| `users` | Profil, ubah password, hapus akun |
| `catalog` | Category & series (baca publik, tulis admin/author) |
| `lessons` | Lesson CRUD, publish workflow, optimistic locking |
| `visualizations` | CRUD visualization, validasi config via registry engine |
| `progress` | Status lesson per pengguna, agregasi progress series |
| `snippets` | CRUD snippet milik pengguna, kuota |
| `search` | Full-text search |
| `admin` | Manajemen pengguna dan role |
| `audit` | Penulisan dan pembacaan audit log (dipanggil modul lain) |
| `mail` | Adapter email (Resend/SES/Mailpit) dengan antrean sederhana |
| `health` | `/health/live`, `/health/ready` (cek DB + Redis) |

### 7.3 Cross-cutting

- **Global prefix** `/api/v1`, versioning lewat URI.
- **Exception filter** → semua error menjadi `application/problem+json` (lihat `API_SPECIFICATION.md` §2).
- **Interceptor:** request id (`X-Request-Id`, dibuat jika tidak ada dan diteruskan ke log), logging akses, metrik Prometheus (`http_request_duration_seconds` per route template).
- **Config:** semua env divalidasi dengan zod saat boot; aplikasi **gagal start** jika ada env wajib yang hilang.
- **Graceful shutdown:** saat `SIGTERM`, berhenti menerima request, selesaikan request berjalan (timeout 25 s), lalu tutup koneksi Prisma dan Redis.
- **Background job:** pengiriman email dan pembersihan token kedaluwarsa memakai BullMQ (Redis). Ini satu-satunya antrean di MVP.

---

## 8. Caching Strategy

| Lapisan | Apa | TTL / invalidasi |
|---|---|---|
| Browser + Cloudflare | `/_next/static/*`, `/pyodide/*`, font | 1 tahun, `immutable` (nama file ber-hash/berversi) |
| Cloudflare | Halaman HTML publik (katalog, lesson) | `s-maxage=60, stale-while-revalidate=600`; purge per URL saat publish |
| Next.js data cache | Respons API katalog/lesson | 1 jam; tag `catalog`, `series:{slug}`, `lesson:{id}`; `revalidateTag` saat publish |
| Redis (API) | `catalog:series:list`, `catalog:series:{slug}`, `lesson:{id}` | TTL 10 menit + hapus eksplisit saat ada tulisan (*cache-aside*) |
| Tidak di-cache | Semua endpoint `/me/*`, `/admin/*`, `/auth/*` | `Cache-Control: no-store` |

Mencegah *cache stampede*: kunci Redis memakai *single-flight lock* (`SET NX PX 5000`) saat rebuild.

---

## 9. Monitoring, Logging, dan Error Handling

### 9.1 Logging

- Format JSON (pino) ke stdout. Field wajib: `time`, `level`, `msg`, `requestId`, `userId?`, `route`, `status`, `durationMs`, `service`, `env`, `version`.
- **Tidak pernah** mencatat password, token, cookie, header `Authorization`, atau isi snippet (redaction pino dikonfigurasi).
- Promtail mengirim log container ke **Loki**. Retensi 7 hari (lokal); 30 hari untuk production cloud nanti.
- Nginx access log dalam format JSON dengan `request_id` yang sama (`$request_id` diteruskan sebagai `X-Request-Id`).

### 9.2 Metrik (Prometheus, dilihat di Grafana)

- API: RED metrics per route (rate, error, duration), pool DB, latensi Redis, panjang antrean BullMQ.
- Nginx: `stub_status` via exporter (koneksi aktif, request/s, 4xx/5xx).
- Host: node-exporter (CPU, RAM, disk).
- Frontend: Web Vitals dikirim ke endpoint `/api/v1/telemetry/vitals` (sampling 10%) → metrik histogram.

### 9.3 Alert (Grafana Alerting → email/Telegram)

| Alert | Kondisi |
|---|---|
| API error rate tinggi | 5xx > 2% selama 5 menit |
| Latensi tinggi | p95 > 500 ms selama 10 menit |
| Instance down | `up == 0` selama 2 menit |
| DB koneksi hampir habis | > 80% pool selama 5 menit |
| Disk host | > 85% |
| Lonjakan login gagal | > 50/menit (indikasi credential stuffing) |
| Backup gagal | Job backup tidak sukses dalam 26 jam |

### 9.4 Error handling

- **API:** error domain memakai kelas `AppError(code, httpStatus, detail)`. Error tak terduga → 500 dengan `requestId`, detail internal tidak ditampilkan ke klien, dikirim ke Sentry.
- **Web:** error boundary per segmen; pesan ramah beserta `requestId` untuk laporan.
- **Sentry:** release tagging per commit SHA, source map diunggah di CI (tidak disajikan publik).

---

## 10. Reverse Proxy, Load Balancing, dan Traffic Management

### 10.1 Peran Nginx

1. Terminasi TLS (sertifikat Cloudflare Origin CA; mode Cloudflare **Full (strict)**).
2. Routing: `/api/` → upstream `api`; `/` → upstream `web`.
3. Load balancing: `least_conn` ke ≥ 2 replika per upstream, `max_fails=3 fail_timeout=30s`, `keepalive 32` ke upstream.
4. Rate limiting dan pembatasan koneksi (§10.2).
5. Header keamanan (lihat `SECURITY_GUIDELINES.md` §8).
6. Batas ukuran body `client_max_body_size 256k` (snippet maks. 20.000 karakter).
7. Timeout: `proxy_read_timeout 30s`, `client_body_timeout 10s`, `keepalive_timeout 30s`.
8. Kompresi gzip untuk teks di origin; brotli ke browser dilakukan Cloudflare di edge (image nginx resmi tidak membawa modul brotli, keputusan pemilik 2026-12-08).
9. Hanya menerima koneksi dari IP Cloudflare (allowlist + `real_ip_from` + `real_ip_header CF-Connecting-IP`).

### 10.2 Rate limiting berlapis

| Lapisan | Aturan |
|---|---|
| Cloudflare | WAF managed rules; rate limit `/api/v1/auth/*` 20 req/menit per IP; Bot Fight Mode |
| Nginx | `limit_req_zone $binary_remote_addr zone=api:10m rate=20r/s` burst 40 nodelay; zona `auth` 5r/m burst 5; `limit_conn` 50 per IP |
| Aplikasi (Redis, sliding window) | Login: 5 gagal/15 menit per (email + IP) → 429; register: 5/jam per IP; reset password: 3/jam per email; tulis snippet: 60/menit per pengguna |

Semua respons 429 menyertakan `Retry-After`.

### 10.3 Menghadapi lonjakan traffic

- Halaman publik disajikan dari cache CDN, sehingga lonjakan pengunjung hampir tidak menyentuh origin.
- Playground dieksekusi di client, sehingga lonjakan pemakaian Playground tidak membebani server.
- Beban yang tersisa di origin: auth, progress, dan snippet. Semuanya ringan dan bisa di-scale horizontal.

---

## 11. Environment Management

> **Saat ini hanya lokal.** Environment yang aktif adalah `development`, `test` (CI), dan `local-prod` (stack production-like di `https://whipl.localhost`, lihat `DEPLOYMENT_GUIDE.md` §0). Baris `staging` dan `production` di tabel ini adalah rencana cloud yang ditunda. Diagram di §2 menggambarkan topologi cloud; versi lokalnya sama tanpa Cloudflare, dengan PostgreSQL/Redis sebagai container.

| Environment | Tujuan | Infrastruktur | Data |
|---|---|---|---|
| `development` | Laptop developer | `compose.dev.yml`: web, api (hot reload), postgres, redis, nginx, mailpit | Seed lokal |
| `test` (CI) | Pipeline otomatis | Service container GitHub Actions (postgres, redis) | Dibuat ulang tiap run |
| `staging` | Uji sebelum rilis, load test, DAST | 1 Droplet (Compose), DB dan Redis managed paket kecil | Seed + data sintetis, **tidak pernah** data produksi |
| `production` | Pengguna nyata | ≥ 1 Droplet (Compose, 2 replika web + 2 api), PostgreSQL managed dengan standby, Redis managed | Data nyata |

- Konfigurasi hanya lewat environment variable (prinsip 12-factor). `.env.example` didokumentasikan; file `.env*` asli **tidak pernah** di-commit.
- Secret staging dan production disimpan di GitHub Environments (encrypted secrets), lalu ditulis ke server saat deploy ke file `/opt/whipl/.env` dengan permission `600`, dimiliki user `deploy`.
- Feature flag sederhana lewat env (`FEATURE_HIBP_CHECK`, `FEATURE_TELEMETRY`).

---

## 12. Scalability

### 12.1 Vertical scaling

Tahap awal: naikkan ukuran Droplet dan paket DB. Batasnya terlihat dari metrik CPU > 70% berkelanjutan atau DB connection pool jenuh.

### 12.2 Horizontal scaling (jalur pertumbuhan)

| Tahap | Pemicu | Perubahan |
|---|---|---|
| **T0 (MVP)** | — | 1 Droplet prod: Nginx + 2×web + 2×api (Compose). DB dan Redis managed |
| **T1** | CPU droplet > 70% atau ingin redundansi host | 2+ Droplet app di belakang **DigitalOcean Load Balancer** (atau Nginx di Droplet khusus); setiap droplet tetap menjalankan Nginx lokal sebagai reverse proxy |
| **T2** | DB baca jadi bottleneck | Read replica PostgreSQL untuk query katalog/search; PgBouncer (connection pooling) |
| **T3** | > 5 droplet atau butuh autoscaling | Pindah ke Kubernetes managed (DOKS); manifest dibuat dari image yang sama tanpa ubah kode |

Aplikasi sudah siap untuk T1–T3 sejak MVP karena stateless, konfigurasi lewat env, memiliki health check, dan graceful shutdown.

### 12.3 Database

- Index sesuai pola query (lihat `DATABASE_DESIGN.md` §4).
- Pagination berbasis cursor untuk daftar yang bisa panjang (audit log, snippet).
- Prisma connection limit per instance = `floor(max_connections_db × 0.8 / jumlah_instance)`.

---

## 13. Backup dan Disaster Recovery

| Komponen | Strategi | Target |
|---|---|---|
| PostgreSQL | Backup otomatis harian dari managed service + PITR (WAL) 7 hari; tambahan `pg_dump` terenkripsi harian ke object storage di region lain, retensi 30 hari | RPO ≤ 15 menit (PITR), RTO ≤ 1 jam |
| Redis | Data bersifat sementara (sesi, cache). Kehilangan data hanya membuat pengguna perlu login ulang. Tanpa backup | — |
| Object storage | Versioning aktif untuk bucket aset | — |
| Konfigurasi | Semua infra sebagai kode di repo; secret di GitHub Environments | Server bisa dibangun ulang < 30 menit |

**Restore drill** (saat ini: ke database `whipl_restore` di lokal; nanti: ke staging), dengan hasil yang dicatat di `docs/runbooks/restore-log.md`. Prosedur lengkap ada di `DEPLOYMENT_GUIDE.md` §7.

---

## 14. Architecture Decision Records

Setiap keputusan besar ditulis di `docs/adr/NNNN-judul.md` (format: Konteks, Keputusan, Konsekuensi, Alternatif). ADR awal yang wajib dibuat di Task T1.2:

1. ADR-0001 Modular monolith + monorepo
2. ADR-0002 Eksekusi Python di client (Pyodide), bukan di server
3. ADR-0003 Sesi server-side di Redis, bukan JWT
4. ADR-0004 Frame protocol sebagai kontrak tunggal visualizer dan Playground
5. ADR-0005 Docker Compose + managed DB untuk T0, jalur ke Kubernetes untuk T3
