import { cellsOf, rotate180 } from '../../helpers/grid.js';
import { definePlugin } from '../../plugin.js';
import type { Cell } from '../../protocol.js';
import { shapeOf } from '../config.js';
import { isSymmetric180 } from './kernel.js';
import {
  LINEAR_DEFAULT,
  type LinearConfig,
  linearConfigSchema,
  outputFrame,
  padFrame,
  referenceLinear,
  slide,
} from './linear.js';

/**
 * Lesson S2-2/S2-3: convolution = correlation with the kernel rotated by 180°. A dedicated
 * frame shows w before and after the rotation (US-06 AC1). frames = H·W + 3.
 */
export const convConvolution = definePlugin<LinearConfig>({
  type: 'conv.convolution',
  title: 'Konvolusi',
  version: 1,
  configSchema: linearConfigSchema,
  defaultConfig: LINEAR_DEFAULT,
  pseudocode: [
    'pad = np.pad(img, p, mode)',
    'w_rot = np.rot90(w, 2)  # putar 180°',
    'for y in range(H):',
    '    for x in range(W):',
    '        win = pad[y:y+k, x:x+k]',
    '        out[y, x] = np.sum(win * w_rot)',
    'out = np.clip(out, 0, 255)  # hanya jika clip',
  ],
  reference: (config) => referenceLinear(config, true),
  *run(config) {
    const { kernel } = config;
    const [height, width] = shapeOf(config.image);
    const rotated = rotate180(kernel);
    const symmetric = isSymmetric180(kernel);

    yield padFrame(config, 0, 'Konvolusi memakai kernel yang diputar 180° dulu.');
    // Unchanged cells → match, moved values → mismatch.
    const diff: Cell[] = rotated.flatMap((row, r) =>
      row.flatMap((v, c) => cellsOf(v === kernel[r]?.[c] ? 'match' : 'mismatch', r, c)),
    );
    yield {
      index: 1,
      line: 2,
      phase: 'Putar kernel 180°',
      narration: symmetric
        ? 'Kernel diputar 180° (dibalik horizontal lalu vertikal). Hasilnya sama persis dengan kernel asli karena kernel ini simetris, sehingga output konvolusi sama dengan korelasi.'
        : 'Kernel diputar 180° (dibalik horizontal lalu vertikal). Kernel ini tidak simetris, jadi w_rot berbeda dari w (sel merah) dan output konvolusi berbeda dari korelasi.',
      vars: { simetris: symmetric ? 'ya' : 'tidak' },
      grids: [
        { id: 'w', label: 'w (sebelum)', data: kernel, dtype: 'float64' },
        {
          id: 'w_rot',
          label: 'w_rot (sesudah diputar 180°)',
          data: rotated,
          dtype: 'float64',
          cells: diff,
        },
      ],
    };
    const sums = yield* slide({ config, weights: rotated, weightsId: 'w_rot', line: 6, start: 2 });
    yield outputFrame(config, height * width + 2, 7, sums);
  },
});
