import { arrayIndexing } from './array/indexing.js';
import { arrayPadding } from './array/padding.js';
import { arraySlicing } from './array/slicing.js';
import { convConvolution } from './conv/convolution.js';
import { convCorrelation } from './conv/correlation.js';
import { convSlidingWindow } from './conv/sliding-window.js';
import { filterRank } from './filter/rank.js';
import { segConnectedComponents } from './seg/connected-components.js';
import { segOtsu } from './seg/otsu.js';
import { segRegionGrowing } from './seg/region-growing.js';
import { morphDilation, morphErosion } from './morph/basic.js';
import { morphBoundary } from './morph/boundary.js';
import { morphClosing, morphOpening } from './morph/compound.js';
import { morphHoleFilling } from './morph/hole-filling.js';
import { morphStructuringElement } from './morph/structuring-element.js';
import { loopPointwise } from './loop/pointwise.js';
import { loopTraversal } from './loop/traversal.js';
import { plugins as arrayGroup } from './array/index.js';
import { plugins as convGroup } from './conv/index.js';
import { plugins as filterGroup } from './filter/index.js';
import { plugins as loopGroup } from './loop/index.js';
import { plugins as morphGroup } from './morph/index.js';
import { plugins as segGroup } from './seg/index.js';

export { isSymmetric180, KERNEL_PRESETS } from './conv/kernel.js';
export { seMatrix } from './morph/common.js';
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
  morphBoundary,
  morphClosing,
  morphDilation,
  morphErosion,
  morphHoleFilling,
  morphOpening,
  morphStructuringElement,
  segConnectedComponents,
  segOtsu,
  segRegionGrowing,
};

/** Built-in plugins in registration order, group by group. */
export const builtinPlugins = [
  ...arrayGroup,
  ...loopGroup,
  ...convGroup,
  ...filterGroup,
  ...morphGroup,
  ...segGroup,
];
