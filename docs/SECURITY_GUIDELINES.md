# SECURITY_GUIDELINES — Whipl

> Security by Design. Target kepatuhan: **OWASP ASVS 4.0 Level 1** di MVP, dengan sebagian kontrol Level 2 untuk autentikasi dan sesi. Setiap PR wajib lolos checklist §15.

---

## 1. Threat Model Ringkas (STRIDE)

| Aset | Ancaman | Kontrol utama |
|---|---|---|
| Akun pengguna | Brute force, credential stuffing, session hijacking | Rate limit berlapis, Argon2id, cookie HttpOnly/Secure, rotasi id sesi (§3–4) |
| Konten lesson | Defacement oleh pihak tanpa hak, stored XSS lewat Markdown | RBAC, sanitasi Markdown, CSP (§5–7) |
| Data pengguna (email, snippet) | IDOR, kebocoran lewat log | Cek kepemilikan di setiap query, 404 untuk milik orang lain, redaction log (§5, §12) |
| Server | RCE lewat kode pengguna | **Kode pengguna tidak pernah dijalankan di server** (§13) |
| Ketersediaan | DDoS, abuse API | Cloudflare, rate limit Nginx + aplikasi, cache CDN (§9) |
| Database | SQL injection, akses langsung | ORM terparameterisasi, jaringan privat, role DB terpisah (§6, §11) |
| Supply chain | Dependency berbahaya | Lockfile, pinned version, scan otomatis, Dependabot (§14) |

---

## 2. Password

- Hash dengan **Argon2id** (`@node-rs/argon2`): `memoryCost=19456` KiB, `timeCost=2`, `parallelism=1` (rekomendasi minimum OWASP). Parameter disimpan di string PHC, sehingga parameter bisa dinaikkan nanti dengan *rehash on login*.
- Panjang 10–128 karakter. Tidak ada aturan komposisi (huruf besar/simbol), sesuai NIST SP 800-63B.
- Ditolak jika ada di daftar 10.000 password paling umum (dibundel) dan, bila `FEATURE_HIBP_CHECK=true`, di HIBP Pwned Passwords via k-anonymity (hanya 5 karakter awal hash SHA-1 yang dikirim; jika HIBP tidak bisa dihubungi → fail-open dengan log warning).
- Verifikasi memakai perbandingan constant-time bawaan library.
- Saat login dengan email yang tidak terdaftar, tetap jalankan verifikasi terhadap hash dummy agar waktu respons sama (anti-enumerasi lewat timing).

## 3. Autentikasi dan Lockout

- Pesan gagal login selalu generik.
- **Throttling:** 5 gagal per (email + IP) dalam 15 menit → 429 selama sisa jendela. 20 gagal per email dari IP mana pun dalam 1 jam → email dikunci 1 jam dan pemilik diberi notifikasi email.
- Login, logout, gagal login, reset password, ganti password, dan hapus akun dicatat di audit log.
- Reset password: token 256-bit acak, yang disimpan hanya hash SHA-256-nya, berlaku 30 menit, sekali pakai, dan semua sesi dicabut setelah reset.

## 4. Session Management

- Sesi server-side di Redis (`DATABASE_DESIGN.md` §5). Alasan tidak memakai JWT: sesi bisa dicabut seketika (logout, ganti role, reset password) tanpa denylist.
- Id sesi 256-bit dari `crypto.randomBytes(32)` dalam base64url. Yang disimpan sebagai key Redis adalah **hash-nya**, sehingga dump Redis tidak bisa dipakai untuk membajak sesi.
- Cookie: `whipl_sid=<sid>; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`. Di production dipakai prefix `__Host-` (`__Host-whipl_sid`).
- **Rotasi id sesi** saat login, register, ganti password, dan perubahan role.
- Idle timeout 7 hari, absolute timeout 30 hari.
- Logout menghapus sesi di server, bukan hanya cookie-nya.

## 5. Otorisasi (RBAC)

| Role | Hak |
|---|---|
| `learner` | Baca konten publik; CRUD data miliknya sendiri (`/me/*`) |
| `author` | + kelola category, series, lesson, visualization |
| `admin` | + kelola pengguna dan role, baca audit log, hapus category |

- Diterapkan di API dengan guard NestJS: `@Roles('author')` + `RolesGuard`. **Default deny:** controller tanpa dekorator akses eksplisit (`@Public()` atau `@Roles(...)`) gagal di test (Task T4.5).
- Kepemilikan resource dicek **di query**: `WHERE id = $1 AND user_id = $session.userId`, bukan memuat data dulu lalu dibandingkan. Jika tidak ditemukan → 404.
- Middleware Next.js hanya untuk UX (redirect). Semua keputusan otorisasi tetap di API.

## 6. Input Validation, Sanitization, dan SQL Injection

- Semua input (body, query, params, header yang dipakai) divalidasi dengan skema zod dari `@whipl/shared` dalam mode **strict** (field yang tidak dikenal ditolak).
- String di-*trim*; panjang maksimum didefinisikan untuk setiap field string.
- Slug divalidasi dengan regex `^[a-z0-9]+(-[a-z0-9]+)*$`.
- Config visualization divalidasi dengan `configSchema` plugin (tipe, rentang, ukuran matriks maks.).
- **SQL injection:** hanya Prisma Client atau `$queryRaw` dalam bentuk tagged template. `$queryRawUnsafe` dan `$executeRawUnsafe` dilarang lewat rule ESLint `no-restricted-properties`. Input `q` pencarian diubah ke `tsquery` dengan `websearch_to_tsquery` / `plainto_tsquery`, tidak disambung sebagai string.

## 7. XSS

- React melakukan escape secara default. `dangerouslySetInnerHTML` **dilarang**, kecuali di satu komponen `MarkdownRenderer` yang sudah direview.
- `MarkdownRenderer`: `react-markdown` + `remark-gfm` + `remark-math`/`rehype-katex` + **`rehype-sanitize`** dengan allowlist (tanpa `script`, `iframe`, `style`, atribut `on*`, maupun URL `javascript:`). Link eksternal diberi `rel="noopener noreferrer nofollow"`.
- Isi kode snippet dan output Playground selalu ditampilkan sebagai **teks**.
- **Content Security Policy** (halaman utama, nonce per request dari middleware Next.js):

  ```
  default-src 'self';
  script-src 'self' 'nonce-{NONCE}' 'strict-dynamic' 'wasm-unsafe-eval';
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob:;
  font-src 'self';
  connect-src 'self' {CDN_BASE_URL} https://*.ingest.sentry.io;
  worker-src 'self' blob:;
  frame-ancestors 'none';
  base-uri 'self';
  form-action 'self';
  object-src 'none';
  upgrade-insecure-requests;
  ```

  `{CDN_BASE_URL}` diisi dari env `CDN_BASE_URL` (lokal: origin sendiri, sehingga cukup `'self'`; cloud nanti: `https://cdn.whipl.app`). `'wasm-unsafe-eval'` diperlukan untuk WebAssembly Pyodide. **Jika Pyodide versi terpilih juga membutuhkan `'unsafe-eval'`, izin itu hanya boleh diberikan pada respons script worker** (`/workers/python.worker.js` dengan header CSP sendiri), tidak pada halaman utama. Hal ini diverifikasi di Task T9.1.
- CSP dijalankan dulu dalam mode `Content-Security-Policy-Report-Only` (flag `CSP_REPORT_ONLY=true`) sampai suite E2E berjalan tanpa pelanggaran, lalu diterapkan penuh.

## 8. Secure HTTP Headers (Nginx, `snippets/security-headers.conf`)

```
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-site
X-Frame-Options: DENY
```

Header `Server` dan `X-Powered-By` dihapus (`server_tokens off`, `fastify` tanpa header powered-by). CSP dikirim oleh Next.js karena memerlukan nonce.

## 9. CSRF, CORS, dan Rate Limiting

- **CSRF:** cookie `SameSite=Lax` + token double-submit yang terikat ke sesi (`X-CSRF-Token`) untuk semua method yang mengubah state. Cek tambahan: header `Origin` harus sama dengan `APP_ORIGIN`.
- **CORS:** web dan API berada di origin yang sama (`/api` lewat Nginx), sehingga **CORS tidak diaktifkan** di production. Di dev/staging hanya diizinkan untuk origin yang ada di `CORS_ALLOWLIST`; wildcard `*` dilarang bersama credentials.
- **Rate limiting:** berlapis Cloudflare → Nginx → aplikasi (`SYSTEM_ARCHITECTURE.md` §10.2).

## 10. HTTPS/TLS

**Lokal (saat ini):** HTTPS tetap dipakai di local-prod dengan sertifikat **mkcert** untuk `whipl.localhost`, supaya cookie `Secure`/`__Host-` dan perilaku browser sama seperti production. HSTS dimatikan di lokal. Poin-poin di bawah berlaku saat migrasi ke cloud.

- Cloudflare mode **Full (strict)** dengan sertifikat Origin CA di Nginx. TLS 1.2 minimum (1.3 diutamakan), cipher modern (profil Mozilla "intermediate").
- HSTS dengan `preload` setelah domain stabil.
- Port 80 di origin hanya untuk redirect ke 443. Firewall origin hanya menerima 443 dari rentang IP Cloudflare dan 22 dari IP admin.
- Koneksi internal ke PostgreSQL dan Redis managed memakai TLS.

## 11. Secrets, Environment, dan Database

- Secret **tidak pernah** di-commit. `gitleaks` berjalan di pre-commit hook dan di CI.
- `.env.example` hanya berisi nama variabel dan contoh dummy.
- **Lokal:** secret local-prod dibuat acak oleh `init-local-env.sh` ke `.env.local-prod` (tidak di-commit). **Cloud (ditunda):** secret staging/production disimpan di GitHub Environments, lalu ditulis ke server saat deploy (`/opt/whipl/.env`, mode 600). Rotasi: `SESSION_SECRET`, `CSRF_SECRET`, `REVALIDATE_SECRET`, serta kredensial DB dan Redis setiap 90 hari atau segera saat ada indikasi bocor.
- Database: jaringan privat/trusted sources, TLS wajib, role terpisah (`whipl_migrator`, `whipl_app`, `whipl_readonly`), audit log append-only (`DATABASE_DESIGN.md` §8).
- Server: login SSH hanya dengan key, root login dimatikan, `unattended-upgrades` untuk patch keamanan, fail2ban untuk SSH, UFW default deny.
- Container berjalan sebagai **non-root user**, filesystem `read_only: true` (kecuali tmpfs yang diperlukan), `cap_drop: [ALL]`, `no-new-privileges`.

## 12. Audit Logging dan Privasi Log

- Event yang **wajib** diaudit: `auth.login_success`, `auth.login_failed`, `auth.logout`, `auth.password_reset_requested`, `auth.password_reset`, `user.password_change`, `user.delete`, `user.role_change`, `user.status_change`, `category.*`, `series.*`, `lesson.*`, `visualization.*`.
- Audit log ditulis dalam **transaksi yang sama** dengan perubahan datanya (kecuali event auth gagal yang ditulis secara asinkron).
- Log aplikasi melakukan redaction pada `password`, `newPassword`, `currentPassword`, `token`, `cookie`, `authorization`, `x-csrf-token`, dan `code`.
- IP disimpan di audit log selama 365 hari untuk keperluan investigasi keamanan; hal ini dicantumkan di kebijakan privasi.

## 13. Keamanan Playground

- Kode pengguna dieksekusi **hanya di browser pengguna itu sendiri**, di Web Worker terisolasi. Server tidak menerima kode untuk dijalankan; endpoint snippet hanya menyimpan teks.
- Worker tidak bisa mengakses DOM, cookie, atau localStorage halaman.
- Pyodide memakai filesystem virtual dalam memori. `connect-src` CSP membatasi request jaringan hanya ke origin sendiri dan CDN Pyodide, sehingga kode pengguna tidak bisa mengirim data ke host lain.
- Batas langkah dan timeout dengan `worker.terminate()` mencegah tab membeku.
- File Pyodide disajikan dari CDN milik Whipl dengan versi terkunci. Hash file dicatat di `packages/python-tracer/pyodide-manifest.json` dan dicek oleh script CI saat upgrade.
- **Snippet bersama (v1.1):** kode milik orang lain tidak pernah dijalankan otomatis; pengguna harus menekan Run sendiri.

## 14. Dependency dan Supply Chain

- `pnpm-lock.yaml` di-commit; CI memakai `pnpm install --frozen-lockfile`.
- Dependabot (npm, Docker, GitHub Actions) mingguan; patch keamanan di-merge ≤ 7 hari setelah tersedia.
- CI: `pnpm audit --audit-level=high`, **Trivy** (image + filesystem), **CodeQL** (JS/TS), **gitleaks**. Build gagal jika ada temuan high/critical yang belum di-*triage*.
- GitHub Actions di-pin ke commit SHA. Image dasar di-pin dengan digest.
- SBOM (CycloneDX) dibuat untuk setiap image rilis.

## 15. Security Checklist per PR

- [ ] Semua input endpoint baru divalidasi dengan skema zod strict
- [ ] Endpoint baru punya dekorator akses eksplisit (`@Public` / `@Roles`) dan test otorisasi (tanpa sesi → 401, role salah → 403, milik orang lain → 404)
- [ ] Tidak ada `$queryRawUnsafe`, `dangerouslySetInnerHTML` (selain `MarkdownRenderer`), `eval`, atau `new Function`
- [ ] Tidak ada secret, token, atau data pribadi yang ditulis ke log
- [ ] Aksi tulis admin/author menulis audit log
- [ ] Endpoint tulis memerlukan CSRF token
- [ ] Rate limit dipertimbangkan untuk endpoint yang bisa disalahgunakan
- [ ] Migrasi DB tidak memberi hak lebih ke role aplikasi

## 16. Pengujian Keamanan

| Uji | Kapan | Alat |
|---|---|---|
| SAST | Setiap PR | CodeQL, ESLint security rules |
| Dependency scan | Setiap PR + harian | `pnpm audit`, Trivy, Dependabot |
| Secret scan | Pre-commit + setiap PR | gitleaks |
| DAST | Setiap PR berlabel `security` dan setiap tag rilis (stack production-like di CI) | OWASP ZAP baseline (gagal pada temuan High) |
| Test otorisasi | Setiap PR | Test integrasi matriks role × endpoint (Task T11.1) |
| Review manual | Sebelum rilis mayor | Checklist ASVS L1 |

## 17. Incident Response

1. **Deteksi:** alert Grafana, Sentry, atau laporan pengguna ke `security@whipl.app`.
2. **Containment:** cabut sesi (`logout-all` massal lewat script), rotasi secret, aktifkan Cloudflare "Under Attack mode" bila perlu.
3. **Investigasi:** cari di audit log dan Loki berdasarkan `requestId`/`userId`.
4. **Pemulihan:** rollback ke image sebelumnya atau restore DB (PITR).
5. **Pasca-insiden:** tulis postmortem di `docs/runbooks/postmortems/` dalam 5 hari kerja. Pengguna yang terdampak diberi notifikasi sesuai ketentuan UU PDP.
