import { z } from 'zod';

import { type Grid, pad } from '../../helpers/grid.js';
import { definePlugin } from '../../plugin.js';
import type { Frame } from '../../protocol.js';
import {
  CONVENTION,
  type MorphOp,
  morphImageSchema,
  ones,
  scan,
  SE_LABEL,
  seMatrix,
  seSchema,
  SQUARE_3,
} from './common.js';
import { BLOCK_IMAGE } from './images.js';
import { dilateRef, erodeRef } from './reference.js';

export const morphConfigSchema = z.strictObject({ image: morphImageSchema, se: seSchema });
export type MorphConfig = z.infer<typeof morphConfigSchema>;

export const MORPH_DEFAULT: MorphConfig = { image: BLOCK_IMAGE, se: SQUARE_3 };

/** Opening frame shared by the S3 plugins: convention, SE and padding. */
export function introFrame(config: MorphConfig, text: string, extra: Frame['grids'] = []): Frame {
  const se = seMatrix(config.se);
  const p = Math.floor(se.length / 2);
  return {
    index: 0,
    line: 1,
    narration: `${CONVENTION} ${text} SE ${SE_LABEL[config.se.shape]} ${se.length}×${se.length}, origin di tengah; padding 0 berarti di luar citra dianggap latar.`,
    vars: { SE: `${SE_LABEL[config.se.shape]} ${se.length}×${se.length}`, p: String(p) },
    grids: [
      { id: 'A', data: config.image, dtype: 'uint8' },
      { id: 'B', data: se, dtype: 'uint8' },
      ...extra,
    ],
  };
}

const TEXT: Record<MorphOp, { intro: string; done: (before: number, after: number) => string }> = {
  erosion: {
    intro: 'Erosi: output 1 hanya jika semua sel SE bernilai 1 menimpa objek.',
    done: (a, b) => `Selesai: objek menyusut dari ${a} menjadi ${b} piksel.`,
  },
  dilation: {
    intro: 'Dilasi: output 1 jika minimal satu sel SE refleksi menimpa objek.',
    done: (a, b) => `Selesai: objek menebal dari ${a} menjadi ${b} piksel.`,
  },
};

function basicPlugin(op: MorphOp) {
  const erosion = op === 'erosion';
  return definePlugin<MorphConfig>({
    type: erosion ? 'morph.erosion' : 'morph.dilation',
    title: erosion ? 'Erosi' : 'Dilasi',
    version: 1,
    configSchema: morphConfigSchema,
    defaultConfig: MORPH_DEFAULT,
    pseudocode: erosion
      ? [
          'pad = np.pad(A, p)  # padding 0',
          'for y in range(H):',
          '    for x in range(W):',
          '        win = pad[y:y+k, x:x+k]',
          '        out[y, x] = 1 jika semua win[B == 1] == 1, selain itu 0',
        ]
      : [
          'pad = np.pad(A, p)  # padding 0',
          'B_ref = np.rot90(B, 2)  # refleksi',
          'for y in range(H):',
          '    for x in range(W):',
          '        win = pad[y:y+k, x:x+k]',
          '        out[y, x] = 1 jika ada win[B_ref == 1] == 1, selain itu 0',
        ],
    reference: ({ image, se }) => (erosion ? erodeRef : dilateRef)(image, seMatrix(se)),
    *run(config) {
      const se = seMatrix(config.se);
      const p = Math.floor(se.length / 2);
      yield introFrame(config, TEXT[op].intro, [
        { id: 'pad', label: 'A (padding 0)', data: pad(config.image, p, 'zero'), dtype: 'uint8' },
      ]);
      const result: Grid = yield* scan({
        op,
        image: config.image,
        se,
        line: erosion ? 5 : 6,
        start: 1,
        source: 'A',
        output: 'out',
      });
      const [height, width] = [config.image.length, config.image[0]?.length ?? 0];
      yield {
        index: height * width + 1,
        line: null,
        narration: TEXT[op].done(ones(config.image), ones(result)),
        vars: {},
        grids: [
          { id: 'A', data: config.image, dtype: 'uint8' },
          { id: 'out', data: result, dtype: 'uint8' },
        ],
      };
    },
  });
}

/** Lesson S3-2: erosion A ⊖ B. frames = H·W + 2. */
export const morphErosion = basicPlugin('erosion');
/** Lesson S3-3: dilation A ⊕ B (reflected SE). frames = H·W + 2. */
export const morphDilation = basicPlugin('dilation');
