import { PluginRegistry } from './plugin-registry.js';
import { builtinPlugins } from './plugins/index.js';

export * from './plugin-registry.js';

/** The registry of the built-in plugins (src/plugins). */
export const registry = new PluginRegistry();
for (const plugin of builtinPlugins) registry.register(plugin);
