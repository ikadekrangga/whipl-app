# ADR-0001: Modular monolith + monorepo

- **Status:** Diterima
- **Tanggal:** 2026-12-07

## Konteks

Whipl terdiri dari frontend (Next.js), API (NestJS), engine visualizer, tracer Python, dan skema bersama. Tim kecil, skala MVP, dan semua bagian berbagi tipe serta skema validasi. Microservices menambah biaya operasional (service discovery, tracing lintas layanan, deploy terpisah) yang belum dibutuhkan.

## Keputusan

- Satu API **modular monolith**: modul domain di `apps/api` dipisah tegas, dan batasnya dijaga dengan aturan import (`SYSTEM_ARCHITECTURE.md` §4.3, ditegakkan oleh `eslint-plugin-boundaries`).
- Satu **monorepo** pnpm workspaces + Turborepo: `apps/{web,api}` dan `packages/{shared,visualizer-engine,python-tracer,ui-tokens,config}`. Package tidak boleh meng-import dari `apps/*`.

## Konsekuensi

- (+) Kontrak web ↔ api memakai skema zod yang sama dari `packages/shared`, tanpa publish ke npm.
- (+) Satu PR bisa mengubah kontrak dan semua pemakainya sekaligus; Turborepo menyimpan cache build/test.
- (+) Modul bisa dipecah menjadi layanan sendiri nanti karena batasnya sudah dijaga.
- (−) Satu deploy unit untuk seluruh API; modul tidak bisa di-scale terpisah.
- (−) Disiplin batas modul bergantung pada lint dan review.

## Alternatif

- **Microservices:** ditolak karena biaya operasional terlalu tinggi untuk MVP.
- **Repo terpisah per aplikasi:** ditolak karena berbagi tipe memerlukan publish package dan versi bisa tidak sinkron.
- **Nx:** lebih berat dan lebih banyak konvensi; Turborepo cukup.
