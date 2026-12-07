# ADR-0002: Eksekusi Python di client (Pyodide), bukan di server

- **Status:** Diterima
- **Tanggal:** 2026-12-07

## Konteks

Playground membiarkan pengguna menulis Python + NumPy dan melihat eksekusinya sebagai grid. Menjalankan kode tak tepercaya di server membuka risiko *remote code execution*, memerlukan sandbox yang rumit (gVisor/Firecracker), dan biaya CPU yang tumbuh seiring jumlah pengguna.

## Keputusan

Kode pengguna **hanya** dijalankan di browser lewat Pyodide (WebAssembly) di dalam Web Worker terisolasi. Server tidak pernah menjalankan kode pengguna; server hanya menyimpan snippet sebagai teks. Pyodide dimuat dari `${CDN_BASE_URL}/pyodide/<versi>/` (`SYSTEM_ARCHITECTURE.md` §5.4).

## Konsekuensi

- (+) Tidak ada risiko RCE di server dan tidak ada biaya CPU eksekusi.
- (+) Playground terskala otomatis dengan jumlah pengguna.
- (+) Worker bisa dihentikan (`terminate`) untuk timeout tanpa memengaruhi halaman.
- (−) Unduhan awal besar (runtime Pyodide + NumPy); perlu cache dan indikator loading.
- (−) Hanya pustaka Python murni + paket yang didukung Pyodide (NumPy); tidak ada OpenCV.
- (−) Performa bergantung pada perangkat pengguna.

## Alternatif

- **Sandbox server (gVisor/Firecracker):** ditolak karena risiko keamanan dan biaya operasional.
- **Layanan pihak ketiga (Judge0):** ditolak karena biaya, latensi, dan ketergantungan eksternal; tracing langkah demi langkah juga sulit.
