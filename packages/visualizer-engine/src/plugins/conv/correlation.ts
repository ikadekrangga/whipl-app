import { definePlugin } from '../../plugin.js';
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

/** Lesson S2-2: correlation g(y, x) = Σ w(i, j)·f(y + i, x + j). frames = H·W + 2. */
export const convCorrelation = definePlugin<LinearConfig>({
  type: 'conv.correlation',
  title: 'Korelasi',
  version: 1,
  configSchema: linearConfigSchema,
  defaultConfig: LINEAR_DEFAULT,
  pseudocode: [
    'pad = np.pad(img, p, mode)',
    'for y in range(H):',
    '    for x in range(W):',
    '        win = pad[y:y+k, x:x+k]',
    '        out[y, x] = np.sum(win * w)',
    'out = np.clip(out, 0, 255)  # hanya jika clip',
  ],
  reference: (config) => referenceLinear(config, false),
  *run(config) {
    const [height, width] = shapeOf(config.image);
    yield padFrame(
      config,
      0,
      isSymmetric180(config.kernel)
        ? 'Kernel ini simetris terhadap putaran 180°, jadi hasil korelasi akan sama dengan konvolusi.'
        : 'Kernel ini tidak simetris, jadi hasil korelasi akan berbeda dari konvolusi.',
    );
    const sums = yield* slide({
      config,
      weights: config.kernel,
      weightsId: 'w',
      line: 5,
      start: 1,
    });
    yield outputFrame(config, height * width + 1, 6, sums);
  },
});
