import { asRegistered, type RegisteredPlugin } from '../../plugin-registry.js';
import { convConvolution } from './convolution.js';
import { convCorrelation } from './correlation.js';
import { convSlidingWindow } from './sliding-window.js';

/** Group "conv", in registration order; the web loads one group at a time. */
export const plugins: RegisteredPlugin[] = [
  asRegistered(convSlidingWindow),
  asRegistered(convCorrelation),
  asRegistered(convConvolution),
];
