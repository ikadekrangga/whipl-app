import { cellsOf, type Grid } from '../../helpers/grid.js';
import { definePlugin } from '../../plugin.js';
import { scan, seMatrix } from './common.js';
import { introFrame, MORPH_DEFAULT, type MorphConfig, morphConfigSchema } from './basic.js';
import { boundaryRef } from './reference.js';

/** Lesson S3-5: β(A) = A − (A ⊖ B). frames = H·W + 2. */
export const morphBoundary = definePlugin<MorphConfig>({
  type: 'morph.boundary',
  title: 'Ekstraksi batas (boundary)',
  version: 1,
  configSchema: morphConfigSchema,
  defaultConfig: MORPH_DEFAULT,
  pseudocode: ['E = erosi(A, B)', 'batas = A - E'],
  reference: ({ image, se }) => boundaryRef(image, seMatrix(se)),
  *run(config) {
    const { image } = config;
    const [height, width] = [image.length, image[0]?.length ?? 0];
    yield introFrame(
      config,
      'Boundary extraction: erosi dulu, lalu ambil piksel objek yang hilang karena erosi.',
    );
    const eroded: Grid = yield* scan({
      op: 'erosion',
      image,
      se: seMatrix(config.se),
      line: 1,
      start: 1,
      source: 'A',
      output: 'E',
    });
    const border = image.map((row, y) =>
      row.map((v, x) => (v === 1 && eroded[y]?.[x] !== 1 ? 1 : 0)),
    );
    yield {
      index: height * width + 1,
      line: 2,
      narration: `batas = A − E: piksel yang bernilai 1 di A tetapi 0 di E. Hasilnya batas objek setebal satu lapis (${border.flat().filter((v) => v === 1).length} piksel).`,
      vars: {},
      grids: [
        { id: 'A', data: image, dtype: 'uint8' },
        { id: 'E', data: eroded, dtype: 'uint8' },
        {
          id: 'batas',
          data: border,
          dtype: 'uint8',
          cells: border.flatMap((row, y) =>
            row.flatMap((v, x) => (v === 1 ? cellsOf('written', y, x) : [])),
          ),
        },
      ],
    };
  },
});
