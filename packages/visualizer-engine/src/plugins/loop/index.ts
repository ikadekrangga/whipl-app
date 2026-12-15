import { asRegistered, type RegisteredPlugin } from '../../plugin-registry.js';
import { loopPointwise } from './pointwise.js';
import { loopTraversal } from './traversal.js';

/** Group "loop", in registration order; the web loads one group at a time. */
export const plugins: RegisteredPlugin[] = [
  asRegistered(loopTraversal),
  asRegistered(loopPointwise),
];
