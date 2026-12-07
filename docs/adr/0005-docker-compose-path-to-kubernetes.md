# ADR-0005: Docker Compose + managed DB untuk T0, jalur ke Kubernetes untuk T3

- **Status:** Diterima
- **Tanggal:** 2026-12-07

## Konteks

MVP butuh deploy yang sederhana, murah, dan bisa direproduksi, tetapi tetap siap tumbuh. Saat ini target deployment **hanya lokal** (`https://whipl.localhost`); deploy cloud ditunda (`TASKS.md` Lampiran C).

## Keputusan

- **Sekarang (lokal):** Docker Compose menjalankan stack production-like: Nginx (TLS lokal, load balancer) + 2 replika web + 2 replika api, dengan PostgreSQL dan Redis sebagai container.
- **T0 cloud (ditunda):** Docker Compose di satu VM, dengan PostgreSQL dan Redis managed.
- **T1–T3:** beberapa VM di belakang load balancer, read replica + PgBouncer, lalu Kubernetes managed hanya saat metrik menuntutnya (`SYSTEM_ARCHITECTURE.md` §12.2).
- Semua perbedaan antar-environment diatur lewat env/konfigurasi, bukan kode.

## Konsekuensi

- (+) Operasional sederhana; satu file Compose menggambarkan seluruh stack.
- (+) Image yang sama dipakai di lokal, cloud, dan Kubernetes nanti tanpa ubah kode.
- (+) Aplikasi stateless dengan health check dan graceful shutdown, sehingga siap di-scale horizontal.
- (−) Compose tidak punya autoscaling dan self-healing lintas host.
- (−) Di lokal, PostgreSQL/Redis berupa container dan bukan managed service, sehingga backup/PITR disimulasikan.

## Alternatif

- **Kubernetes sejak awal:** ditolak karena kompleksitas dan biaya belum sebanding dengan skala.
- **PaaS (Fly.io dan sejenisnya):** ditolak karena lebih sedikit kontrol atas Nginx, rate limit, dan header keamanan; risiko lock-in.
