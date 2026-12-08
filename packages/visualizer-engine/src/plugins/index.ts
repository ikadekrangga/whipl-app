import { arrayIndexing } from './array/indexing.js';
import { arrayPadding } from './array/padding.js';
import { arraySlicing } from './array/slicing.js';
import { loopPointwise } from './loop/pointwise.js';
import { loopTraversal } from './loop/traversal.js';

export { arrayIndexing, arrayPadding, arraySlicing, loopPointwise, loopTraversal };

/** Built-in plugins in registration order. */
export const builtinPlugins = [
  arrayIndexing,
  arraySlicing,
  arrayPadding,
  loopTraversal,
  loopPointwise,
];
