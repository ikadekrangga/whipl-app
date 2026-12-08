import { type Grid } from '../../helpers/grid.js';
import { definePlugin } from '../../plugin.js';
import { ones, scan, seMatrix } from './common.js';
import { CRACKED_IMAGE } from './images.js';
import { introFrame, MORPH_DEFAULT, type MorphConfig, morphConfigSchema } from './basic.js';
import { dilateRef, erodeRef } from './reference.js';

const PHASE = { erosion: 'Erosi', dilation: 'Dilasi' } as const;

/**
 * Opening (erosion → dilation) or closing (dilation → erosion) with the same SE; each half is
 * tagged with its phase. frames = 2·H·W + 2.
 */
function compoundPlugin(kind: 'opening' | 'closing') {
  const opening = kind === 'opening';
  const [first, second] = opening
    ? (['erosion', 'dilation'] as const)
    : (['dilation', 'erosion'] as const);
  return definePlugin<MorphConfig>({
    type: `morph.${kind}`,
    title: opening ? 'Opening' : 'Closing',
    version: 1,
    configSchema: morphConfigSchema,
    defaultConfig: opening ? MORPH_DEFAULT : { ...MORPH_DEFAULT, image: CRACKED_IMAGE },
    pseudocode: opening
      ? ['E = erosi(A, B)', 'out = dilasi(E, B)']
      : ['D = dilasi(A, B)', 'out = erosi(D, B)'],
    reference: ({ image, se }) => {
      const b = seMatrix(se);
      return opening ? dilateRef(erodeRef(image, b), b) : erodeRef(dilateRef(image, b), b);
    },
    *run(config) {
      const se = seMatrix(config.se);
      const [height, width] = [config.image.length, config.image[0]?.length ?? 0];
      const middle = opening ? 'E' : 'D';
      yield introFrame(
        config,
        opening
          ? 'Opening = erosi lalu dilasi dengan SE yang sama: menghapus objek dan tonjolan yang lebih kecil dari SE.'
          : 'Closing = dilasi lalu erosi dengan SE yang sama: menutup lubang dan celah yang lebih kecil dari SE.',
      );
      const halfway: Grid = yield* scan({
        op: first,
        image: config.image,
        se,
        line: 1,
        start: 1,
        phase: PHASE[first],
        source: 'A',
        output: middle,
      });
      const result: Grid = yield* scan({
        op: second,
        image: halfway,
        se,
        line: 2,
        start: height * width + 1,
        phase: PHASE[second],
        source: middle,
        output: 'out',
      });
      yield {
        index: 2 * height * width + 1,
        line: null,
        narration: opening
          ? `Selesai: opening tidak pernah menambah piksel (${ones(config.image)} → ${ones(result)}); bagian yang lebih kecil dari SE hilang.`
          : `Selesai: closing tidak pernah mengurangi piksel (${ones(config.image)} → ${ones(result)}); lubang kecil tertutup.`,
        vars: {},
        grids: [
          { id: 'A', data: config.image, dtype: 'uint8' },
          { id: middle, data: halfway, dtype: 'uint8' },
          { id: 'out', data: result, dtype: 'uint8' },
        ],
      };
    },
  });
}

/** Lesson S3-4: A ∘ B = (A ⊖ B) ⊕ B. */
export const morphOpening = compoundPlugin('opening');
/** Lesson S3-4: A • B = (A ⊕ B) ⊖ B. */
export const morphClosing = compoundPlugin('closing');
