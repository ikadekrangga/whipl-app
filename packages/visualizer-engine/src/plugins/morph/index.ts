import { asRegistered, type RegisteredPlugin } from '../../plugin-registry.js';
import { morphDilation, morphErosion } from './basic.js';
import { morphBoundary } from './boundary.js';
import { morphClosing, morphOpening } from './compound.js';
import { morphHoleFilling } from './hole-filling.js';
import { morphStructuringElement } from './structuring-element.js';

/** Group "morph", in registration order; the web loads one group at a time. */
export const plugins: RegisteredPlugin[] = [
  asRegistered(morphStructuringElement),
  asRegistered(morphErosion),
  asRegistered(morphDilation),
  asRegistered(morphOpening),
  asRegistered(morphClosing),
  asRegistered(morphBoundary),
  asRegistered(morphHoleFilling),
];
