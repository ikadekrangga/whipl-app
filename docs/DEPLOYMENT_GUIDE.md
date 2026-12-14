# DEPLOYMENT_GUIDE — Whipl

> Infrastruktur, CI/CD, deploy, rollback, backup, dan restore. Semua konfigurasi berada di `infra/`.

---

## 0. Mode Saat Ini: Lokal (tanpa domain, tanpa cloud)

Whipl saat ini **hanya dijalankan di lokal**. Bagian yang bertanda **[DITUNDA — cloud]** adalah rencana untuk nanti dan **tidak diimplementasikan** sampai pemilik proyek memintanya (lihat `TASKS.md` Lampiran C).

| Environment | Cara jalan | URL |
|---|---|---|
| development | `pnpm dev:infra` + `pnpm dev` (hot reload) | `http://localhost:8080` |
| test (CI) | Service container + Compose di runner GitHub Actions | — |
| local-prod (production-like) | `pnpm local:up`: Nginx + TLS mkcert + 2×web + 2×api + worker + postgres + redis + mailpit (+ `compose.ops.yml` untuk observability) | `https://whipl.localhost` |

Perbedaan local-prod dengan production cloud:

| Aspek | Local-prod | Cloud (ditunda) |
|---|---|---|
| TLS | Sertifikat mkcert untuk `whipl.localhost` | Cloudflare Origin CA, mode Full (strict) |
| Edge/WAF/CDN | Tidak ada; Nginx langsung | Cloudflare |
| Allowlist IP Cloudflare & real-IP | Dimatikan (variabel template `NGINX_MODE=local`) | Aktif |
| HSTS | Dimatikan (mencegah browser mengunci `localhost` ke HTTPS) | Aktif + preload |
| PostgreSQL/Redis | Container dengan volume bernama | Managed service |
| Pyodide | Disajikan Nginx dari `/pyodide/` | `cdn.whipl.app` |
| Email | Mailpit (`http://localhost:8025`) | Resend/SES |
| Backup | `pg_dump` terenkripsi ke `./backups/` | PITR managed + dump offsite |
| Observability | Prometheus, Loki, Grafana di container lokal; Sentry opsional | Sama, atau Grafana Cloud |

Semua perbedaan ini hanya diatur lewat konfigurasi/env, bukan lewat kode aplikasi, sehingga pindah ke cloud tidak memerlukan perubahan kode.

---

---

## 1. Topologi Production Cloud (T0) [DITUNDA — cloud]

```
Internet → Cloudflare (DNS, CDN, WAF, TLS edge)
        → Droplet "whipl-prod-1" (Ubuntu LTS, Docker)
            ├── edge:   nginx (443) — TLS origin, LB, rate limit, header
            ├── blue:   web×2, api×2, worker×1   ← salah satu aktif
            ├── green:  web×2, api×2, worker×1   ← standby saat deploy
            └── ops:    promtail, node-exporter, nginx-exporter
        → Managed PostgreSQL (primary + standby node, private network)
        → Managed Redis
        → Spaces (object storage) + CDN: cdn.whipl.app (aset statis & Pyodide)
Grafana Cloud (free tier) atau Droplet "whipl-ops": Grafana, Prometheus, Loki
Sentry (SaaS), uptime monitor eksternal (mis. UptimeRobot/Better Stack)
```

`worker` adalah proses API yang sama dengan entrypoint BullMQ (email dan pembersihan), tanpa port HTTP.

## 2. Environment dan Domain [DITUNDA — cloud]

| Env | Domain | Deploy | Persetujuan |
|---|---|---|---|
| staging | `staging.whipl.app` (dilindungi Cloudflare Access) | Otomatis setiap merge ke `main` | — |
| production | `whipl.app`, `cdn.whipl.app` | Push tag `v*` | Manual approval di GitHub Environment `production` |

## 3. Environment Variables

Daftar lengkap ada di `.env.example`. Semua divalidasi zod saat boot (`apps/api/src/infra/config`, `apps/web/src/lib/env.ts`).

| Variabel | Dipakai | Contoh / catatan |
|---|---|---|
| `NODE_ENV` | semua | `production` |
| `APP_ORIGIN` | api, web | lokal: `https://whipl.localhost` · cloud: `https://whipl.app` |
| `DATABASE_URL` | api | role `whipl_app`, `sslmode=verify-full` |
| `DATABASE_POOL_SIZE` | api | koneksi pool per proses api (default 10); total = replika × nilai ini, harus < `max_connections` |
| `DATABASE_MIGRATION_URL` | CI job migrasi | role `whipl_migrator` |
| `REDIS_URL` | api | `rediss://...` (TLS) |
| `SESSION_SECRET`, `CSRF_SECRET` | api | 32+ byte acak |
| `REVALIDATE_SECRET` | api, web | 32+ byte acak |
| `API_INTERNAL_URL` | web | `http://api:4000` |
| `CDN_BASE_URL` | web | lokal: `https://whipl.localhost` · cloud: `https://cdn.whipl.app` |
| `PYODIDE_VERSION` | web | dikunci, mis. sama dengan manifest |
| `MAIL_PROVIDER`, `MAIL_API_KEY`, `MAIL_FROM` | api, worker | `resend` / `smtp` (dev: Mailpit). `ses` belum didukung (ditolak saat boot; dikerjakan bersama Lampiran C) |
| `SMTP_URL` | api, worker | wajib untuk `smtp`, mis. `smtp://mailpit:1025` |
| `SENTRY_DSN_WEB`, `SENTRY_DSN_API` | web, api | — |
| `LOG_LEVEL` | api | `info` |
| `FEATURE_HIBP_CHECK`, `FEATURE_TELEMETRY` | api/web | `true`/`false` |
| `TRUSTED_PROXY_CIDRS` | api | jaringan Docker internal |
| `NGINX_MODE` | nginx | `local` atau `cloud` |
| `CSP_REPORT_ONLY` | web | `true` selama pengujian awal CSP |
| `FEATURE_DEV_PAGES` | web | `false`; `true` hanya untuk E2E (membuka `/dev/*` di build production) |

## 4. Container

- **Dockerfile multi-stage** (`infra/docker/web.Dockerfile`, `api.Dockerfile`): stage `deps` (pnpm fetch) → `build` (turbo build dengan `--filter`) → `runtime`.
  - Image runtime: `node:<lts>-alpine` dipin dengan digest, `USER node`, hanya membawa artefak build dan dependency production. Web memakai Next.js `output: 'standalone'`.
  - `HEALTHCHECK` memanggil `/health/live` (api) atau `/api/health` (web).
- Tag image: `ghcr.io/<org>/whipl-api:<git-sha>` dan `:<semver>` untuk rilis. **Tag `latest` tidak pernah dipakai saat deploy.**
- Pengaturan Compose production per service: `restart: unless-stopped`, `read_only: true`, `tmpfs: [/tmp]`, `cap_drop: [ALL]`, `security_opt: [no-new-privileges:true]`, `mem_limit`, `cpus`, dan `logging: driver json-file, max-size 10m, max-file 5`.

## 5. Konfigurasi Nginx (ringkas, versi cloud; versi lokal di `whipl.local.conf` tanpa blok Cloudflare dan HSTS)

```nginx
# infra/nginx/conf.d/whipl.conf
upstream web { least_conn; include /etc/nginx/upstreams/web-active.conf; keepalive 32; }
upstream api { least_conn; include /etc/nginx/upstreams/api-active.conf; keepalive 32; }
# web-active.conf berisi: server blue-web-1:3000 max_fails=3 fail_timeout=30s; server blue-web-2:3000 ...;

limit_req_zone  $binary_remote_addr zone=api:10m  rate=20r/s;
limit_req_zone  $binary_remote_addr zone=auth:10m rate=5r/m;
limit_conn_zone $binary_remote_addr zone=perip:10m;

server {
  listen 443 ssl; http2 on;
  server_name whipl.app;
  ssl_certificate     /etc/nginx/certs/tls.crt;   # cloud: Origin CA, local-prod: mkcert
  ssl_certificate_key /etc/nginx/certs/tls.key;
  ssl_protocols TLSv1.2 TLSv1.3;
  include /etc/nginx/snippets/cloudflare-realip.conf;   # set_real_ip_from ... ; real_ip_header CF-Connecting-IP;
  include /etc/nginx/snippets/cloudflare-allow.conf;    # allow <CF ranges>; deny all;
  include /etc/nginx/snippets/security-headers.conf;
  server_tokens off;
  client_max_body_size 256k;
  limit_conn perip 50;

  location = /api/v1/metrics      { return 404; }
  location = /api/revalidate      { return 404; }
  location = /api/v1/auth/me      { limit_req zone=api burst=40 nodelay; proxy_pass http://api; include /etc/nginx/snippets/proxy.conf; }
  location = /api/v1/auth/csrf    { limit_req zone=api burst=40 nodelay; proxy_pass http://api; include /etc/nginx/snippets/proxy.conf; }
  location ^~ /api/v1/auth/       { limit_req zone=auth burst=5 nodelay; proxy_pass http://api; include /etc/nginx/snippets/proxy.conf; }
  location ^~ /api/               { limit_req zone=api burst=40 nodelay; proxy_pass http://api; include /etc/nginx/snippets/proxy.conf; }
  location /_next/static/         { proxy_pass http://web; add_header Cache-Control "public, max-age=31536000, immutable"; }
  location /                      { proxy_pass http://web; include /etc/nginx/snippets/proxy.conf; }
  location = /nginx_status        { stub_status; allow 172.16.0.0/12; deny all; }
}
server { listen 80; return 301 https://$host$request_uri; }
```

Implementasinya ada di `infra/nginx/` (T2.4). `conf.d/whipl.conf` adalah template yang dirender entrypoint image nginx (`NGINX_ENVSUBST_FILTER=^NGINX_`): `NGINX_MODE=cloud` meng-include `snippets/edge-cloud.conf` (real IP + allowlist Cloudflare + HSTS), sedangkan `NGINX_MODE=local` meng-include `snippets/edge-local.conf` (hanya jaringan privat, tanpa HSTS). Daftar IP Cloudflare dibuat ulang dengan `infra/scripts/update-cloudflare-ips.sh`. Kompresi di origin hanya gzip (brotli dilakukan Cloudflare di edge). Respons 429 dari Nginx berformat `application/problem+json` dan selalu membawa `Retry-After`. Host upstream di-resolve saat Nginx start/reload, sehingga `deploy.sh` wajib menjalankan `nginx -s reload` setelah mengganti `*-active.conf`. Test: `infra/nginx/test/run.sh` (job CI `nginx-test`).

`proxy.conf` meneruskan `Host`, `X-Request-Id $request_id`, `X-Forwarded-For`, dan `X-Forwarded-Proto`, serta mengatur `proxy_http_version 1.1`, `Connection ""`, dan timeout.

`GET /auth/me` dan `GET /auth/csrf` sengaja dipisahkan ke zona `api` karena dipanggil di setiap kunjungan halaman. Zona `auth` (5r/m) hanya untuk login, register, dan reset.

## 6. CI/CD Pipeline (GitHub Actions)

**Saat ini (lokal):** `ci.yml`, `codeql.yml`, `e2e.yml`, `security.yml`, dan `release.yml` (tag `v*` → build + scan → stack production-like di runner CI → migrasi → E2E → ZAP → GitHub Release). Tidak ada deploy ke server. Diagram dan tabel di bawah adalah rencana **[DITUNDA — cloud]**.

```mermaid
flowchart LR
  classDef bw fill:#fff,stroke:#000,color:#000
  S([START]):::bw --> PR[PR: lint, typecheck, unit, integration, build, audit, gitleaks, CodeQL]:::bw
  PR --> M[Merge ke main]:::bw --> B[Build image + Trivy + SBOM, push GHCR]:::bw
  B --> MS[Migrasi staging]:::bw --> DS[Deploy staging blue-green]:::bw --> T[Smoke + E2E + ZAP]:::bw
  T --> TAG[Tag vX.Y.Z]:::bw --> AP[Approval manual]:::bw --> MP[Migrasi prod]:::bw --> DP[Deploy prod blue-green]:::bw --> SM[Smoke prod]:::bw --> E([END]):::bw
```

| Workflow | Pemicu | Job |
|---|---|---|
| `ci.yml` | PR, push `main` | `pnpm install --frozen-lockfile` → lint → typecheck → unit → integration (service postgres + redis) → build → coverage gate → `pnpm audit` → gitleaks → `size-limit` |
| `codeql.yml` | PR, mingguan | CodeQL JS/TS |
| `e2e.yml` | PR (label `e2e`), push `main` | Compose stack + Playwright + axe |
| `release-staging.yml` | Push `main` | Build & push image → Trivy (gagal pada high/critical) → `prisma migrate deploy` (staging) → deploy blue-green → smoke test → ZAP baseline |
| `release-prod.yml` | Tag `v*` | Retag image yang **sama** dengan yang sudah lolos staging (tanpa build ulang) → approval → backup on-demand → migrasi → deploy blue-green → smoke → buat GitHub Release + upload source map ke Sentry |
| `nightly.yml` | Cron harian | Dependency scan, verifikasi backup terbaru, k6 smoke ringan ke staging |

Deploy dari Actions ke Droplet lewat SSH dengan user `deploy` (key khusus, `command=` dibatasi ke `infra/scripts/deploy.sh`).

## 7. Prosedur Deploy Blue-Green (dipakai di local-prod sekarang, dan di cloud nanti)

`infra/scripts/deploy.sh <env> <image-tag>`:

1. Tentukan warna aktif (`/opt/whipl/active` berisi `blue` atau `green`). Warna target adalah kebalikannya.
2. `docker compose -p whipl-<target> pull` lalu `up -d` dengan tag baru.
3. Tunggu sampai semua container target `healthy` (maks. 120 s), kemudian cek `GET /health/ready` di setiap replika api target. Jika gagal → hentikan target, deploy dibatalkan, warna aktif tidak berubah.
4. Tulis ulang `web-active.conf` dan `api-active.conf` agar menunjuk ke container target, jalankan `nginx -t`, lalu `nginx -s reload` (koneksi berjalan tidak terputus).
5. Smoke test lewat domain publik: `/`, `/series`, `/api/v1/health/ready`, dan login akun smoke khusus.
6. Jika smoke gagal → kembalikan upstream ke warna lama dan reload (rollback < 10 s).
7. Jika sukses → tulis warna baru ke `/opt/whipl/active`. Warna lama dibiarkan hidup 15 menit untuk rollback cepat, lalu dihentikan.

**Migrasi** berjalan **sebelum** langkah 2 sebagai container one-off dengan `DATABASE_MIGRATION_URL`. Karena aturan expand–contract (`DATABASE_DESIGN.md` §6), kode lama tetap kompatibel dengan skema baru, sehingga rollback aplikasi tidak memerlukan rollback DB.

## 8. Rollback

| Situasi | Tindakan |
|---|---|
| Bug setelah deploy (≤ 15 menit) | `infra/scripts/switch.sh <warna-lama>` (hanya mengubah upstream dan reload) |
| Bug setelah > 15 menit | `deploy.sh prod <tag-sebelumnya>` |
| Migrasi bermasalah | Tidak di-rollback; buat migrasi perbaikan (*forward fix*). Kerusakan data → restore PITR ke DB baru lalu ganti `DATABASE_URL` (§9.2) |

## 9. Backup dan Restore

**Saat ini (lokal):** `pnpm local:backup` → `pg_dump -Fc` → enkripsi `age` → `./backups/` (rotasi 14 file); `pnpm local:restore <file>` → database `whipl_restore` → verifikasi → drill dicatat di `docs/runbooks/restore-log.md`. Subbagian di bawah adalah rencana **[DITUNDA — cloud]**.

### 9.1 Backup

- **Managed PostgreSQL:** backup harian otomatis + PITR 7 hari (fitur provider).
- **Logical backup tambahan:** job `nightly.yml` → container `pg_dump -Fc` → enkripsi `age` (public key di repo, private key disimpan offline oleh pemilik) → upload ke bucket Spaces di region berbeda (AMS3/FRA1) dengan lifecycle 30 hari.
- Verifikasi otomatis: job memastikan file terbaru berumur < 26 jam dan ukurannya > 0. Jika gagal, alert dikirim.

### 9.2 Restore (runbook `docs/runbooks/restore.md`)

1. Buat cluster PostgreSQL baru dari PITR pada waktu sebelum insiden (lewat console/CLI provider).
2. Jalankan `prisma migrate status` untuk memastikan skema cocok.
3. Jalankan smoke query (jumlah users, series, lessons).
4. Ubah `DATABASE_URL` di GitHub Environment, lalu jalankan `deploy.sh` dengan tag yang sama.
5. Catat waktu mulai dan selesai (target RTO ≤ 1 jam).

**Drill bulanan:** restore dump terbaru ke staging, jalankan E2E, dan catat hasilnya di `docs/runbooks/restore-log.md`.

## 10. Provisioning Awal Cloud [DITUNDA — cloud] (sekali, `docs/runbooks/provisioning.md`)

1. Daftarkan domain dan arahkan nameserver ke Cloudflare. Aktifkan proxy (awan oranye), SSL **Full (strict)**, buat sertifikat Origin CA, aktifkan WAF managed rules, dan atur rate limit rules (`SYSTEM_ARCHITECTURE.md` §10.2).
2. DigitalOcean: buat VPC, Droplet Ubuntu LTS (prod: 4 vCPU/8 GB; staging: 2 vCPU/4 GB), Managed PostgreSQL 17 (prod dengan standby node), Managed Redis/Valkey, dan Spaces + CDN. Untuk DB dan Redis, set trusted sources hanya ke Droplet.
3. Hardening Droplet dengan `infra/scripts/bootstrap-host.sh`: user `deploy`, SSH key-only, disable root/password login, UFW (443 dari IP Cloudflare, 22 dari IP admin), fail2ban, unattended-upgrades, Docker Engine + Compose, serta log rotation.
4. Buat role DB `whipl_migrator`, `whipl_app`, dan `whipl_readonly` dengan grant sesuai `DATABASE_DESIGN.md` §8.
5. Isi secret di GitHub Environments `staging` dan `production`.
6. Unggah file Pyodide versi terkunci ke `cdn.whipl.app/pyodide/<versi>/` (`infra/scripts/upload-pyodide.sh`, memverifikasi hash dari manifest).
7. Pasang observability: Grafana, Prometheus scrape, Loki + promtail, import dashboard dari `infra/observability/`, atur alert rules, dan uji notifikasi.
8. Uptime monitor eksternal untuk `https://whipl.app/` dan `/api/v1/health/ready` setiap 1 menit.

## 11. Checklist Readiness Lokal (v1.0.0)

- [ ] Semua task Phase 1–14 di `TASKS.md` berstatus `[x]` (Lampiran C tidak termasuk)
- [ ] `pnpm local:up` dari clone bersih berjalan < 30 menit mengikuti `docs/runbooks/local-setup.md`
- [ ] Load test NFR-04 lolos di local-prod, laporan di `docs/reports/load-test-<tanggal>.md`
- [ ] ZAP baseline tanpa temuan High (workflow `release.yml`)
- [ ] Deploy blue-green tanpa request gagal dan rollback < 10 detik teruji (T13.3)
- [ ] Restore drill lokal sukses (T13.5)
- [ ] Semua alert teruji, notifikasi muncul di Mailpit (T14.2)
- [ ] CSP diterapkan penuh (`CSP_REPORT_ONLY=false`) tanpa pelanggaran di suite E2E
- [ ] Akun admin awal dibuat lewat `pnpm --filter api create-admin`, bukan lewat seed

## 12. Rencana Migrasi ke Cloud [DITUNDA — cloud]

Ikuti `TASKS.md` Lampiran C (C1–C5) dengan acuan §1, §2, §5, §6, §9, dan §10 dokumen ini. Checklist go-live cloud tambahan:

- [ ] Domain, Cloudflare (Full strict, WAF, rate limit) aktif; `NGINX_MODE=cloud`; HSTS aktif
- [ ] Staging dan production terpisah; deploy production lewat tag + approval manual
- [ ] Backup offsite + PITR teruji (RTO ≤ 1 jam)
- [ ] Uptime monitor eksternal dan Sentry aktif
- [ ] Halaman Privacy dan Terms final
