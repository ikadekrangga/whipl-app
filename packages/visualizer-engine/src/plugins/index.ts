import { arrayIndexing } from './array/indexing.js';
import { arrayPadding } from './array/padding.js';
import { arraySlicing } from './array/slicing.js';
import { convConvolution } from './conv/convolution.js';
import { convCorrelation } from './conv/correlation.js';
import { convSlidingWindow } from './conv/sliding-window.js';
import { filterRank } from './filter/rank.js';
import { loopPointwise } from './loop/pointwise.js';
import { loopTraversal } from './loop/traversal.js';

export { isSymmetric180, KERNEL_PRESETS } from './conv/kernel.js';
export {
  arrayIndexing,
  arrayPadding,
  arraySlicing,
  convConvolution,
  convCorrelation,
  convSlidingWindow,
  filterRank,
  loopPointwise,
  loopTraversal,
};

/** Built-in plugins in registration order. */
export const builtinPlugins = [
  arrayIndexing,
  arraySlicing,
  arrayPadding,
  loopTraversal,
  loopPointwise,
  convSlidingWindow,
  convCorrelation,
  convConvolution,
  filterRank,
];
