import { asRegistered, type RegisteredPlugin } from '../../plugin-registry.js';
import { arrayIndexing } from './indexing.js';
import { arrayPadding } from './padding.js';
import { arraySlicing } from './slicing.js';

/** Group "array", in registration order; the web loads one group at a time. */
export const plugins: RegisteredPlugin[] = [
  asRegistered(arrayIndexing),
  asRegistered(arraySlicing),
  asRegistered(arrayPadding),
];
