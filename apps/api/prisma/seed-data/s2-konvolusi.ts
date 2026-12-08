// Lesson content for the seed (PRD.md §5.2), with the Series S2 visualizations (T5.3).
import { KERNEL_PRESETS } from '@whipl/visualizer-engine';

import type { SeedSeries } from './types.js';

export const convolutionSeries: SeedSeries = {
  slug: 'konvolusi-filter',
  categorySlug: 'pengolahan-citra-digital',
  title: 'Konvolusi & Filter',
  summary: 'Sliding window, korelasi vs konvolusi, serta filter linear dan non-linear.',
  descriptionMd: `Filter spasial menghitung setiap piksel output dari jendela tetangga di sekitarnya. Series ini membahas mekanisme *sliding window*, beda korelasi dan konvolusi, filter linear (mean, Gaussian, Sobel, Laplacian), dan filter non-linear berbasis urutan (median, min, max).
`,
  difficulty: 'beginner',
  orderIndex: 0,
  lessons: [
    {
      slug: 'sliding-window',
      title: 'Sliding window',
      summary:
        'Jendela k×k yang bergeser ke setiap posisi piksel dan ukuran output yang dihasilkan.',
      estimatedMinutes: 10,
      visualizations: [
        { type: 'conv.sliding_window', title: 'Jendela 3×3 dengan zero padding' },
        {
          type: 'conv.sliding_window',
          title: 'Tanpa padding: output menyusut',
          config: { padding: 'none' },
        },
      ],
      contentMd: `Banyak operasi citra menghitung output di $(y, x)$ dari **jendela** $k \\times k$ di sekitar piksel tersebut. Jendela digeser ke setiap posisi, satu piksel per langkah (*stride* 1), mengikuti urutan *row-major* yang sama dengan loop bersarang.

Pada citra yang sudah di-*padding* dengan $p = \\lfloor k / 2 \\rfloor$, jendela untuk piksel $(y, x)$ adalah \`pad[y:y+k, x:x+k]\`. Pusat jendela berada tepat di atas piksel asli $(y, x)$, karena piksel itu kini ada di posisi $(y + p, x + p)$.

Tanpa *padding*, jendela hanya muat di posisi yang seluruhnya berada di dalam citra, sehingga output menyusut menjadi $(H - k + 1) \\times (W - k + 1)$. Dengan *padding* $p = \\lfloor k / 2 \\rfloor$, ukuran output sama dengan input.

Yang dilakukan di dalam jendela menentukan jenis filternya: jumlah berbobot memberi filter linear, sedangkan mengurutkan nilai lalu memilih salah satunya memberi filter non-linear. Mekanisme geser jendelanya sendiri sama.
`,
    },
    {
      slug: 'korelasi-vs-konvolusi',
      title: 'Korelasi vs konvolusi',
      summary: 'Beda korelasi dan konvolusi: kernel diputar 180° dan kapan hasilnya sama.',
      estimatedMinutes: 15,
      visualizations: [
        { type: 'conv.correlation', title: 'Korelasi dengan Sobel x' },
        { type: 'conv.convolution', title: 'Konvolusi dengan Sobel x (kernel diputar 180°)' },
      ],
      contentMd: `Untuk kernel $w$ berukuran $(2a + 1) \\times (2b + 1)$, **korelasi** menjumlahkan perkalian kernel dengan tetangga pada posisi yang sama:
$$g(y, x) = \\sum_{i=-a}^{a} \\sum_{j=-b}^{b} w(i, j)\\, f(y + i, x + j)$$

**Konvolusi** membalik arah indeks citra:
$$g(y, x) = \\sum_{i=-a}^{a} \\sum_{j=-b}^{b} w(i, j)\\, f(y - i, x - j)$$
Ini setara dengan korelasi memakai kernel yang **diputar 180°** (dibalik secara horizontal dan vertikal).

Jika kernel simetris terhadap putaran 180°, seperti kernel mean atau Gaussian, korelasi dan konvolusi memberi hasil yang identik. Perbedaannya baru terlihat pada kernel tidak simetris, misalnya Sobel: tanda hasilnya terbalik.

Konvolusi punya sifat komutatif dan asosiatif, sehingga dua filter yang diterapkan berurutan bisa digabung menjadi satu kernel. Sifat ini membuatnya disukai dalam teori. Sebagai catatan, lapisan "convolution" di banyak pustaka *deep learning* sebenarnya menghitung korelasi; karena kernelnya dipelajari, bedanya tidak penting di sana.
`,
    },
    {
      slug: 'filter-linear',
      title: 'Filter linear: mean, Gaussian, Sobel, Laplacian',
      summary: 'Kernel smoothing dan kernel turunan, serta arti jumlah koefisien kernel.',
      estimatedMinutes: 20,
      visualizations: [
        { type: 'conv.convolution', title: 'Mean 3×3', config: { kernel: KERNEL_PRESETS.mean } },
        {
          type: 'conv.convolution',
          title: 'Gaussian 3×3',
          config: { kernel: KERNEL_PRESETS.gaussian },
        },
        { type: 'conv.convolution', title: 'Sobel x', config: { kernel: KERNEL_PRESETS.sobel_x } },
        { type: 'conv.convolution', title: 'Sobel y', config: { kernel: KERNEL_PRESETS.sobel_y } },
        {
          type: 'conv.convolution',
          title: 'Laplacian',
          config: { kernel: KERNEL_PRESETS.laplacian },
        },
      ],
      contentMd: `**Mean** $3 \\times 3$ merata-ratakan sembilan tetangga dengan kernel $\\frac{1}{9}\\mathbf{1}_{3 \\times 3}$. Hasilnya menghaluskan *noise*, tetapi juga mengaburkan tepi.

**Gaussian** memberi bobot lebih besar pada piksel yang dekat dengan pusat:
$$G(x, y) = \\frac{1}{2\\pi\\sigma^2} e^{-\\frac{x^2 + y^2}{2\\sigma^2}}$$
Pendekatan $3 \\times 3$ yang umum adalah $\\frac{1}{16}\\begin{bmatrix} 1 & 2 & 1 \\\\ 2 & 4 & 2 \\\\ 1 & 2 & 1 \\end{bmatrix}$. Hasilnya lebih halus dan lebih sedikit artefak daripada mean.

**Sobel** memperkirakan turunan pertama untuk mendeteksi tepi:
$$G_x = \\begin{bmatrix} -1 & 0 & 1 \\\\ -2 & 0 & 2 \\\\ -1 & 0 & 1 \\end{bmatrix}, \\quad G_y = G_x^{\\mathsf{T}}$$
Besar gradiennya $\\sqrt{G_x^2 + G_y^2}$.

**Laplacian** $\\begin{bmatrix} 0 & 1 & 0 \\\\ 1 & -4 & 1 \\\\ 0 & 1 & 0 \\end{bmatrix}$ memperkirakan turunan kedua dan menonjolkan perubahan intensitas yang tajam ke segala arah.

Jumlah koefisien kernel memberi petunjuk perilakunya. Kernel *smoothing* berjumlah 1, sehingga daerah rata tidak berubah. Kernel turunan berjumlah 0, sehingga daerah rata menjadi 0. Hasil kernel turunan bisa negatif atau lebih dari 255, jadi hitung dengan tipe bertanda (\`int16\` atau \`float\`), lalu ambil nilai absolut atau *clip* sesuai kebutuhan.
`,
    },
    {
      slug: 'filter-non-linear',
      title: 'Filter non-linear: median, min, max',
      summary:
        'Filter berbasis urutan nilai di jendela dan keunggulan median untuk noise salt-and-pepper.',
      estimatedMinutes: 15,
      visualizations: [
        { type: 'filter.rank', title: 'Median 3×3 menghapus noise salt-and-pepper' },
      ],
      contentMd: `Filter non-linear berbasis urutan (*order-statistic filter*) tidak menghitung jumlah berbobot. Nilai di jendela diurutkan, lalu salah satunya dipilih sebagai output: **median** mengambil nilai tengah (elemen ke-5 dari 9 untuk jendela $3 \\times 3$), **min** mengambil yang terkecil, dan **max** yang terbesar.

Median sangat efektif untuk *noise salt-and-pepper*, yaitu piksel acak bernilai 0 atau 255. Nilai ekstrem itu berada di ujung urutan sehingga hampir tidak pernah terpilih. Berbeda dengan mean, median juga mempertahankan tepi yang tajam karena outputnya selalu salah satu nilai asli di jendela.

Filter ini tidak linear: secara umum $\\operatorname{median}(f_1 + f_2) \\ne \\operatorname{median}(f_1) + \\operatorname{median}(f_2)$. Akibatnya, filter ini tidak bisa dinyatakan sebagai kernel konvolusi.

Filter min memperluas daerah gelap dan filter max memperluas daerah terang. Pada citra *grayscale*, keduanya identik dengan erosi dan dilasi memakai *structuring element* datar berbentuk jendela itu. Hubungan ini menjadi jembatan ke series morfologi.
`,
    },
  ],
};
