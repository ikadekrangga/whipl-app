// Lesson content for the seed (PRD.md §5.2), with the Series S1 visualizations (T5.2).
import type { SeedSeries } from './types.js';

export const arrayLoopSeries: SeedSeries = {
  slug: 'array-loop-fundamentals',
  categorySlug: 'pemrograman-dasar',
  title: 'Array & Loop Fundamentals',
  summary:
    'Dasar array 2D, indexing, slicing, padding, dan loop bersarang untuk menelusuri piksel.',
  descriptionMd: `Citra digital pada dasarnya adalah *array* 2D. Series ini membangun fondasi yang dipakai di semua series lain: membaca \`shape\`, mengakses piksel dengan \`img[y, x]\`, memotong dengan *slicing*, menambah *padding*, dan menelusuri setiap piksel dengan loop bersarang.
`,
  difficulty: 'beginner',
  orderIndex: 0,
  lessons: [
    {
      slug: 'array-2d-dan-indexing',
      title: 'Array 2D, shape, dan indexing img[y, x]',
      summary:
        'Citra grayscale sebagai array 2D: shape, koordinat, dan cara mengakses satu piksel.',
      estimatedMinutes: 10,
      visualizations: [{ type: 'array.indexing', title: 'Membaca img[1, 2]' }],
      contentMd: `Citra *grayscale* disimpan sebagai *array* 2D. Setiap elemen adalah satu piksel berisi intensitas, biasanya bilangan bulat 0–255 (\`uint8\`): 0 hitam, 255 putih. Di NumPy, citra berukuran tinggi $H$ dan lebar $W$ punya \`img.shape == (H, W)\`, sehingga jumlah pikselnya $H \\times W$.

Urutan dimensi selalu **baris dulu, lalu kolom**. Karena itu piksel diakses dengan \`img[y, x]\`: \`y\` adalah nomor baris (sumbu vertikal) dan \`x\` nomor kolom (sumbu horizontal). Titik asal $(0, 0)$ ada di **kiri atas**, dan \`y\` bertambah ke **bawah**, berbeda dengan sumbu kartesius di matematika.

Indeks yang valid memenuhi $0 \\le y < H$ dan $0 \\le x < W$. Indeks negatif dihitung dari ujung, misalnya \`img[-1, -1]\` adalah piksel kanan bawah. Indeks di luar batas, misalnya \`img[H, 0]\`, menghasilkan \`IndexError\`.

Kesalahan yang paling sering adalah menulis \`img[x, y]\`. Pada citra persegi kesalahan ini tidak terlihat, tetapi pada citra $3 \\times 5$ indeks yang tertukar akan keluar batas atau membaca piksel yang salah. Biasakan membaca \`img[y, x]\` sebagai "baris \`y\`, kolom \`x\`".
`,
    },
    {
      slug: 'slicing-dan-padding',
      title: 'Slicing dan padding',
      summary:
        'Mengambil sub-array dengan slicing dan menambah tepi dengan zero atau replicate padding.',
      estimatedMinutes: 15,
      visualizations: [
        { type: 'array.slicing', title: 'Slicing img[0:2, 1:3]' },
        { type: 'array.padding', title: 'Zero padding p = 1' },
      ],
      contentMd: `*Slicing* mengambil bagian persegi dari *array*: \`img[y0:y1, x0:x1]\` berisi baris \`y0\` sampai \`y1 - 1\` dan kolom \`x0\` sampai \`x1 - 1\`. Batas akhir **tidak ikut** (eksklusif), sehingga ukurannya $(y_1 - y_0) \\times (x_1 - x_0)$.

Hasil *slicing* di NumPy adalah *view*, bukan salinan. *View* berbagi memori dengan *array* induknya, jadi \`win = img[0:3, 0:3]; win[0, 0] = 9\` ikut mengubah \`img[0, 0]\`. Gunakan \`.copy()\` bila ingin salinan yang terpisah.

Operasi jendela (konvolusi, morfologi) membutuhkan tetangga di sekitar setiap piksel. Piksel di tepi tidak punya tetangga di luar citra, sehingga citra diberi *padding*, yaitu bingkai tambahan selebar $p$ piksel di setiap sisi. Ukurannya menjadi $(H + 2p) \\times (W + 2p)$. Untuk jendela $k \\times k$ dengan $k$ ganjil, $p = \\lfloor k / 2 \\rfloor$; jendela $3 \\times 3$ butuh $p = 1$.

Isi bingkai menentukan hasil di tepi. *Zero padding* (\`np.pad(img, 1, mode='constant')\`) mengisi 0. *Replicate padding* (\`mode='edge'\`) menyalin piksel tepi terdekat, sehingga tepi tidak tampak lebih gelap setelah *smoothing*. Setelah di-*padding*, piksel asli $(y, x)$ berada di posisi $(y + p, x + p)$.
`,
    },
    {
      slug: 'loop-bersarang',
      title: 'Loop bersarang untuk menelusuri piksel',
      summary: 'Menelusuri setiap piksel dengan dua loop dan memahami urutan row-major.',
      estimatedMinutes: 10,
      visualizations: [{ type: 'loop.traversal', title: 'Urutan kunjungan loop bersarang' }],
      contentMd: `Untuk memproses setiap piksel, kita memakai dua loop bersarang:

\`\`\`python
for y in range(H):
    for x in range(W):
        ...  # proses img[y, x]
\`\`\`

Loop luar memilih baris dan loop dalam berjalan di sepanjang kolom. Urutan kunjungannya disebut *row-major*: seluruh baris 0 dari kiri ke kanan, lalu baris 1, dan seterusnya. Badan loop dijalankan tepat $H \\times W$ kali.

Urutan ini sesuai dengan cara NumPy menyimpan *array* secara bawaan (C order): elemen satu baris bersebelahan di memori. Karena itu loop dalam yang berjalan di \`x\` membaca memori secara berurutan dan lebih ramah *cache* daripada menukar kedua loop.

Di kode produksi, loop Python per piksel lambat. NumPy menyediakan operasi *vectorized* (misalnya \`255 - img\`) yang menjalankan loop di kode C. Di platform ini kita tetap menulis loop secara eksplisit karena tujuannya memahami apa yang terjadi pada setiap piksel, langkah demi langkah.
`,
    },
    {
      slug: 'operasi-per-piksel',
      title: 'Operasi per piksel: negatif, threshold, invers biner',
      summary:
        'Point operation: output setiap piksel hanya bergantung pada piksel input di posisi yang sama.',
      estimatedMinutes: 15,
      visualizations: [{ type: 'loop.pointwise', title: 'Threshold T = 128 (r ≥ T)' }],
      contentMd: `Operasi per piksel (*point operation*) menghasilkan output di $(y, x)$ hanya dari input di posisi yang sama: $g(y, x) = T\\big(f(y, x)\\big)$. Tetangga tidak ikut dihitung, sehingga urutan kunjungan piksel tidak memengaruhi hasil.

**Negatif** membalik intensitas. Untuk citra 8-bit dengan $L = 256$ tingkat keabuan:
$$g(y, x) = (L - 1) - f(y, x) = 255 - f(y, x)$$

**Threshold** mengubah citra *grayscale* menjadi biner dengan ambang $T$:
$$g(y, x) = \\begin{cases} 1 & \\text{jika } f(y, x) \\ge T \\\\ 0 & \\text{lainnya} \\end{cases}$$
Pilihan $\\ge$ atau $>$ adalah konvensi; yang penting konsisten.

**Invers biner** menukar *foreground* dan *background* pada citra biner: $g(y, x) = 1 - f(y, x)$.

Perhatikan tipe data. Pada \`uint8\`, \`img + 50\` untuk piksel 220 menghasilkan 14, bukan 270, karena nilainya membungkus (*overflow*) modulo 256. Hitung dengan tipe yang lebih besar, misalnya \`img.astype(np.int16)\`, lalu batasi dengan \`np.clip(..., 0, 255)\` sebelum dikembalikan ke \`uint8\`.
`,
    },
  ],
};
