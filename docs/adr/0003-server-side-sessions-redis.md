# ADR-0003: Sesi server-side di Redis, bukan JWT

- **Status:** Diterima
- **Tanggal:** 2026-12-07

## Konteks

Aplikasi perlu autentikasi berbasis browser dengan kemampuan mencabut akses seketika: logout, logout dari semua perangkat, perubahan role, dan reset password. Tier aplikasi harus stateless agar bisa berjalan ≥ 2 replika di belakang Nginx.

## Keputusan

Sesi disimpan **server-side di Redis** (`SECURITY_GUIDELINES.md` §4, `DATABASE_DESIGN.md` §5):

- Id sesi 256-bit acak dikirim dalam cookie `HttpOnly`, `Secure`, `SameSite=Lax`. Key Redis menyimpan **hash** id sesi.
- Id sesi dirotasi saat login, register, ganti password, dan perubahan role.
- CSRF memakai token double-submit yang terikat ke sesi.

## Konsekuensi

- (+) Sesi bisa dicabut seketika tanpa denylist.
- (+) Token tidak pernah terekspos ke JavaScript; dump Redis tidak bisa dipakai untuk membajak sesi.
- (+) Replika web/api tetap stateless karena sesi ada di Redis bersama.
- (−) Setiap request terautentikasi membaca Redis; Redis menjadi dependency wajib.
- (−) Kehilangan data Redis membuat pengguna perlu login ulang (dapat diterima).

## Alternatif

- **JWT stateless:** ditolak karena pencabutan memerlukan denylist dan token yang bocor tetap valid sampai kedaluwarsa.
- **Sesi di PostgreSQL:** ditolak karena beban baca tinggi; Redis sudah dipakai untuk cache dan rate limit.
