// Lesson content for the seed (PRD.md §5.2), with the Series S3 visualizations (T5.4).
import type { SeedSeries } from './types.js';

export const morphologySeries: SeedSeries = {
  slug: 'morphological-image-processing',
  categorySlug: 'pengolahan-citra-digital',
  title: 'Morphological Image Processing',
  summary:
    'Erosi, dilasi, opening, closing, boundary extraction, dan hole filling pada citra biner.',
  descriptionMd: `Morfologi matematika memproses bentuk objek pada citra biner memakai *structuring element* (SE). Series ini dimulai dari SE, lalu erosi dan dilasi sebagai operasi dasar, kombinasinya (opening, closing), dan dua algoritma turunan: *boundary extraction* serta *hole filling*.
`,
  difficulty: 'intermediate',
  orderIndex: 1,
  lessons: [
    {
      slug: 'citra-biner-dan-structuring-element',
      title: 'Citra biner dan structuring element',
      summary:
        'Foreground, background, dan structuring element beserta origin, refleksi, dan translasinya.',
      estimatedMinutes: 10,
      visualizations: [
        { type: 'morph.structuring_element', title: 'SE silang 3×3, refleksi, dan translasi' },
      ],
      contentMd: `Citra biner hanya punya dua nilai: 1 untuk *foreground* (objek) dan 0 untuk *background*. Dalam morfologi, citra biner dipandang sebagai **himpunan** $A$, yaitu kumpulan koordinat piksel bernilai 1.

*Structuring element* (SE) $B$ adalah himpunan kecil, biasanya digambar sebagai matriks $3 \\times 3$ atau $5 \\times 5$, dengan satu titik **origin** (umumnya di tengah). Bentuk yang umum adalah **kotak** (semua sel 1, tetangga-8) dan **silang** (hanya atas, bawah, kiri, kanan, dan pusat; tetangga-4).

Dua operasi pada SE sering muncul. **Translasi** $(B)_z$ menggeser SE sehingga origin-nya berada di titik $z$. **Refleksi** $\\hat{B} = \\{-b \\mid b \\in B\\}$ memutar SE 180° terhadap origin. Untuk SE simetris seperti kotak dan silang, $\\hat{B} = B$.

Saat SE diletakkan di atas suatu piksel, sel SE yang bernilai 1 menentukan tetangga mana yang diperiksa. Sel bernilai 0 diabaikan. Pilihan bentuk dan ukuran SE menentukan objek dan detail mana yang dipertahankan atau dihapus.
`,
    },
    {
      slug: 'erosi',
      title: 'Erosi',
      summary: 'Erosi menyusutkan objek: output 1 hanya jika seluruh SE muat di dalam foreground.',
      estimatedMinutes: 15,
      visualizations: [
        { type: 'morph.erosion', title: 'Erosi dengan SE kotak 3×3' },
        {
          type: 'morph.erosion',
          title: 'Erosi dengan SE silang 3×3',
          config: { se: { shape: 'cross', size: 3 } },
        },
      ],
      contentMd: `Erosi $A$ oleh $B$ didefinisikan sebagai himpunan posisi $z$ tempat SE yang digeser **seluruhnya muat** di dalam objek:
$$A \\ominus B = \\{\\, z \\mid (B)_z \\subseteq A \\,\\}$$

Dalam bentuk algoritma: letakkan origin SE di setiap piksel. Output bernilai 1 hanya jika **semua** sel SE yang bernilai 1 menimpa piksel 1. Cukup satu sel yang menimpa 0, output langsung 0.

Efeknya, objek menyusut sekitar setengah ukuran SE di setiap sisi. Objek yang lebih kecil dari SE hilang seluruhnya, dan dua objek yang hanya tersambung oleh jembatan tipis menjadi terpisah.

Di tepi citra, perilaku bergantung pada *padding*. Dengan *zero padding*, posisi di luar citra dianggap *background*, sehingga objek yang menyentuh tepi ikut tererosi dari arah tepi.
`,
    },
    {
      slug: 'dilasi',
      title: 'Dilasi',
      summary: 'Dilasi menebalkan objek: output 1 jika SE yang direfleksikan menyentuh foreground.',
      estimatedMinutes: 15,
      visualizations: [{ type: 'morph.dilation', title: 'Dilasi dengan SE kotak 3×3' }],
      contentMd: `Dilasi $A$ oleh $B$ adalah himpunan posisi $z$ tempat refleksi SE yang digeser **menyentuh** objek setidaknya di satu titik:
$$A \\oplus B = \\{\\, z \\mid (\\hat{B})_z \\cap A \\ne \\varnothing \\,\\}$$

Dalam bentuk algoritma: output di suatu piksel bernilai 1 jika **minimal satu** sel SE (yang direfleksikan) menimpa piksel 1. Untuk SE simetris seperti kotak dan silang, refleksi tidak mengubah apa pun.

Efeknya kebalikan dari erosi: objek menebal, lubang kecil tertutup, dan celah sempit antarobjek tersambung.

Erosi dan dilasi adalah pasangan dual. Mengerosi objek sama dengan mendilasi *background*-nya, lalu mengambil komplemen:
$$(A \\ominus B)^{c} = A^{c} \\oplus \\hat{B}$$
Namun keduanya **bukan** saling invers: dilasi setelah erosi tidak selalu mengembalikan citra asal. Kombinasi inilah yang menjadi opening dan closing.
`,
    },
    {
      slug: 'opening-dan-closing',
      title: 'Opening dan closing',
      summary:
        'Kombinasi erosi dan dilasi untuk menghapus noise kecil dan menutup celah tanpa mengubah ukuran objek.',
      estimatedMinutes: 15,
      visualizations: [
        { type: 'morph.opening', title: 'Opening menghapus noise kecil' },
        { type: 'morph.closing', title: 'Closing menutup lubang kecil' },
      ],
      contentMd: `**Opening** adalah erosi yang diikuti dilasi dengan SE yang sama:
$$A \\circ B = (A \\ominus B) \\oplus B$$
Erosi menghapus objek dan tonjolan yang lebih kecil dari SE, lalu dilasi mengembalikan ukuran objek yang tersisa. Hasilnya, *noise* kecil hilang tanpa membuat objek besar menyusut.

**Closing** adalah dilasi yang diikuti erosi:
$$A \\bullet B = (A \\oplus B) \\ominus B$$
Dilasi menutup lubang kecil dan celah sempit, lalu erosi mengembalikan batas luar objek ke posisi semula.

Keduanya punya sifat yang berguna. Opening tidak pernah menambah piksel, $A \\circ B \\subseteq A$, dan closing tidak pernah mengurangi, $A \\subseteq A \\bullet B$. Keduanya juga idempoten: mengulang opening dengan SE yang sama tidak mengubah hasil lagi, $(A \\circ B) \\circ B = A \\circ B$.

Dalam praktik, opening dipakai untuk membersihkan bintik *foreground* setelah *thresholding*, sedangkan closing dipakai untuk menutup retakan kecil di dalam objek.
`,
    },
    {
      slug: 'boundary-extraction-dan-hole-filling',
      title: 'Boundary extraction dan hole filling',
      summary:
        'Mengambil batas objek dengan erosi dan mengisi lubang dengan dilasi bersyarat yang diulang.',
      estimatedMinutes: 20,
      visualizations: [
        { type: 'morph.boundary', title: 'Batas objek: A − (A ⊖ B)' },
        { type: 'morph.hole_filling', title: 'Hole filling dari titik (3, 3)' },
      ],
      contentMd: `**Boundary extraction** mengambil piksel objek yang hilang setelah erosi:
$$\\beta(A) = A - (A \\ominus B)$$
Dengan $B$ kotak $3 \\times 3$, hasilnya adalah batas objek setebal satu piksel (tetangga-8). Dengan SE silang, batasnya terhubung tetangga-4 dan sedikit lebih tebal di sudut.

**Hole filling** mengisi lubang, yaitu daerah *background* yang dikelilingi *foreground* sepenuhnya. Mulai dari satu titik $X_0$ di dalam lubang, lakukan dilasi bersyarat secara berulang:
$$X_k = (X_{k-1} \\oplus B) \\cap A^{c}, \\qquad k = 1, 2, 3, \\dots$$

$B$ yang dipakai adalah SE silang. Irisan dengan $A^{c}$ mencegah pertumbuhan menembus objek. Iterasi berhenti ketika $X_k = X_{k-1}$, dan hasil akhirnya $X_k \\cup A$, yaitu objek beserta lubang yang sudah terisi.

Algoritma ini membutuhkan titik awal di dalam setiap lubang. Cara lain yang tidak butuh titik awal adalah mengisi *background* dari tepi citra (*flood fill*). Piksel *background* yang tidak terjangkau dari tepi pasti merupakan lubang.
`,
    },
  ],
};
