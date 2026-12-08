// Lesson content for the seed (PRD.md §5.2), with the Series S4 visualizations (T5.5).
import type { SeedSeries } from './types.js';

export const segmentationSeries: SeedSeries = {
  slug: 'segmentasi-citra',
  categorySlug: 'pengolahan-citra-digital',
  title: 'Segmentasi Citra',
  summary: 'Thresholding global dan Otsu, connected components labeling, dan region growing.',
  descriptionMd: `Segmentasi membagi citra menjadi daerah yang bermakna. Series ini membahas *thresholding* global dan metode Otsu untuk memisahkan objek dari latar, pelabelan *connected components* dengan BFS, dan *region growing* dari titik *seed*.
`,
  difficulty: 'intermediate',
  orderIndex: 2,
  lessons: [
    {
      slug: 'thresholding-dan-otsu',
      title: 'Thresholding global dan Otsu',
      summary:
        'Memisahkan objek dari latar dengan satu ambang, dan memilih ambang secara otomatis dengan Otsu.',
      estimatedMinutes: 20,
      visualizations: [{ type: 'seg.otsu', title: 'Otsu pada citra bimodal 8 level' }],
      contentMd: `*Thresholding* global memakai satu ambang $T$ untuk seluruh citra: piksel dengan $f(y, x) > T$ menjadi *foreground* (1), sisanya *background* (0). Cara ini bekerja baik jika histogram citra **bimodal**, yaitu punya dua puncak yang terpisah jelas untuk objek dan latar.

Metode **Otsu** memilih $T$ secara otomatis dari histogram. Untuk setiap kandidat $T$, piksel dibagi menjadi dua kelas: kelas 0 ($f \\le T$) dan kelas 1 ($f > T$). Misalkan $\\omega_0, \\omega_1$ adalah proporsi piksel di tiap kelas dan $\\mu_0, \\mu_1$ rata-rata intensitasnya. Varians antarkelasnya adalah:
$$\\sigma_B^2(T) = \\omega_0(T)\\, \\omega_1(T)\\, \\big[\\mu_0(T) - \\mu_1(T)\\big]^2$$

Otsu memilih $T$ yang **memaksimalkan** $\\sigma_B^2$. Ini setara dengan meminimalkan varians di dalam kelas. Untuk citra 8-bit cukup mencoba $T = 0, 1, \\dots, 255$, dan setiap percobaan hanya butuh histogram, bukan seluruh piksel.

Thresholding global gagal jika iluminasi tidak merata, misalnya ada bayangan di satu sisi, karena tidak ada satu ambang yang cocok untuk semua daerah. Kasus seperti ini butuh *adaptive thresholding*, yaitu ambang yang dihitung per daerah.
`,
    },
    {
      slug: 'connected-components-bfs',
      title: 'Connected components labeling (BFS)',
      summary:
        'Memberi label unik pada setiap objek terhubung dengan BFS, dan pengaruh konektivitas 4 vs 8.',
      estimatedMinutes: 20,
      visualizations: [
        { type: 'seg.connected_components', title: 'Labeling BFS dengan tetangga-4' },
        {
          type: 'seg.connected_components',
          title: 'Labeling BFS dengan tetangga-8',
          config: { connectivity: 8 },
        },
      ],
      contentMd: `*Connected components labeling* memberi nomor unik pada setiap kelompok piksel *foreground* yang saling terhubung. Hasilnya adalah citra label: 0 untuk *background*, dan 1, 2, 3, … untuk setiap objek.

Arti "terhubung" ditentukan oleh **konektivitas**. Dengan **tetangga-4**, piksel hanya terhubung ke atas, bawah, kiri, dan kanan. Dengan **tetangga-8**, tetangga diagonal juga dihitung. Dua piksel yang hanya bersentuhan secara diagonal dianggap dua objek pada tetangga-4, tetapi satu objek pada tetangga-8.

Algoritma berbasis BFS:
1. Telusuri citra secara *row-major*.
2. Saat menemukan piksel *foreground* yang belum berlabel, buat label baru dan masukkan piksel itu ke antrian.
3. Selama antrian tidak kosong, ambil satu piksel, lalu beri label yang sama pada setiap tetangganya yang *foreground* dan belum berlabel, kemudian masukkan tetangga itu ke antrian.
4. Lanjutkan penelusuran sampai piksel terakhir.

Setiap piksel masuk antrian paling banyak sekali, sehingga kompleksitasnya $O(H \\times W)$. Label terakhir yang dibuat sama dengan jumlah objek.
`,
    },
    {
      slug: 'region-growing',
      title: 'Region growing',
      summary:
        'Menumbuhkan daerah dari titik seed selama tetangga memenuhi kriteria kemiripan intensitas.',
      estimatedMinutes: 15,
      visualizations: [
        { type: 'seg.region_growing', title: 'Region growing dari seed (0, 0), T = 25' },
      ],
      contentMd: `*Region growing* membangun satu daerah mulai dari titik **seed** yang dipilih pengguna atau algoritma lain. Daerah tumbuh dengan menambahkan tetangga yang mirip, dan berhenti ketika tidak ada lagi tetangga yang memenuhi kriteria.

Kriteria yang paling sederhana membandingkan intensitas tetangga $q$ dengan intensitas *seed*:
$$|f(q) - f(\\text{seed})| \\le T$$
Varian lain membandingkan dengan **rata-rata daerah** saat ini. Varian ini lebih adaptif terhadap gradasi halus, tetapi hasilnya bisa bergantung pada urutan kunjungan piksel.

Implementasinya mirip BFS pada *connected components*. Masukkan *seed* ke antrian, lalu untuk setiap piksel yang diambil, periksa tetangganya (tetangga-4 atau tetangga-8). Tetangga yang belum dikunjungi dan memenuhi kriteria ditandai sebagai bagian daerah, lalu dimasukkan ke antrian.

Hasilnya sangat bergantung pada pilihan *seed* dan $T$. Jika $T$ terlalu kecil, daerah berhenti terlalu cepat karena *noise*. Jika $T$ terlalu besar, daerah "bocor" ke objek di sebelahnya melalui tepi yang lemah.
`,
    },
  ],
};
