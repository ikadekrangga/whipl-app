import { asRegistered, type RegisteredPlugin } from '../../plugin-registry.js';
import { filterRank } from './rank.js';

/** Group "filter", in registration order; the web loads one group at a time. */
export const plugins: RegisteredPlugin[] = [asRegistered(filterRank)];
