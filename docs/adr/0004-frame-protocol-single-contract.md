# ADR-0004: Frame protocol sebagai kontrak tunggal visualizer dan Playground

- **Status:** Diterima
- **Tanggal:** 2026-12-07

## Konteks

Whipl punya dua sumber visualisasi: plugin algoritma bawaan (TypeScript) dan tracer Playground (Python di Pyodide). Keduanya harus diputar dengan player yang sama: step maju/mundur, highlight baris, panel variabel, dan grid dengan state sel.

## Keputusan

Satu kontrak, `Trace`/`Frame` (`SYSTEM_ARCHITECTURE.md` §5.1), didefinisikan dengan zod di `packages/visualizer-engine/src/protocol.ts`. Plugin bawaan dan tracer Playground sama-sama menghasilkan `Trace`; renderer hanya mengenal format ini. Perubahan protokol memerlukan persetujuan pemilik proyek.

## Konsekuensi

- (+) Satu player dan satu set komponen grid untuk semua sumber.
- (+) Output tracer divalidasi dengan skema yang sama sebelum dirender, sehingga data dari worker tidak dipercaya begitu saja.
- (+) Plugin dapat diuji murni (frame sebagai data) tanpa DOM.
- (−) Protokol harus cukup umum untuk semua algoritma; kebutuhan khusus masuk lewat field opsional.
- (−) Perubahan protokol berdampak ke engine, tracer, dan player sekaligus.

## Alternatif

- **Format terpisah untuk builtin dan Playground:** ditolak karena menggandakan renderer dan perilaku bisa berbeda.
- **Player menjalankan algoritma secara langsung (tanpa frame):** ditolak karena step mundur dan pengujian menjadi sulit.
