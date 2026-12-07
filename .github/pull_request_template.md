## Task

<!-- Task ID dari docs/TASKS.md, mis. T4.1 -->

Task: T

## Ringkasan

<!-- Apa yang berubah dan kenapa. -->

## Cara uji

<!-- Perintah atau langkah untuk memverifikasi, mis. `pnpm verify`, nama test, langkah manual. -->

- [ ] `pnpm verify` hijau

## Bukti acceptance criteria

- AC1:

## Checklist keamanan (SECURITY_GUIDELINES.md §15)

- [ ] Semua input endpoint baru divalidasi dengan skema zod strict
- [ ] Endpoint baru punya dekorator akses eksplisit (`@Public` / `@Roles`) dan test otorisasi (tanpa sesi → 401, role salah → 403, milik orang lain → 404)
- [ ] Tidak ada `$queryRawUnsafe`, `dangerouslySetInnerHTML` (selain `MarkdownRenderer`), `eval`, atau `new Function`
- [ ] Tidak ada secret, token, atau data pribadi yang ditulis ke log
- [ ] Aksi tulis admin/author menulis audit log
- [ ] Endpoint tulis memerlukan CSRF token
- [ ] Rate limit dipertimbangkan untuk endpoint yang bisa disalahgunakan
- [ ] Migrasi DB tidak memberi hak lebih ke role aplikasi

<!-- Centang yang relevan; tulis "N/A" untuk yang tidak berlaku. -->
