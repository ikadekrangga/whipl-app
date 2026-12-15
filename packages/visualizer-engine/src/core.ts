// The engine without its plugins: the web loads plugin groups on demand
// (`@whipl/visualizer-engine/plugins/<group>`). Pure TypeScript.
export * from './helpers/grid.js';
export * from './plugin.js';
export * from './plugin-registry.js';
export * from './protocol.js';
export * from './run-trace.js';
export { isSymmetric180, KERNEL_PRESETS } from './plugins/conv/kernel.js';
export { seMatrix } from './plugins/morph/common.js';

/** Plugin groups, the part of a type before the dot ("morph.erosion" → "morph"). */
export const PLUGIN_GROUPS = ['array', 'loop', 'conv', 'filter', 'morph', 'seg'] as const;
export type PluginGroup = (typeof PLUGIN_GROUPS)[number];
