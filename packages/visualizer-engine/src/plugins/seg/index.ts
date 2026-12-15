import { asRegistered, type RegisteredPlugin } from '../../plugin-registry.js';
import { segConnectedComponents } from './connected-components.js';
import { segOtsu } from './otsu.js';
import { segRegionGrowing } from './region-growing.js';

/** Group "seg", in registration order; the web loads one group at a time. */
export const plugins: RegisteredPlugin[] = [
  asRegistered(segOtsu),
  asRegistered(segConnectedComponents),
  asRegistered(segRegionGrowing),
];
