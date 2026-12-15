import {
  PLUGIN_GROUPS,
  type PluginGroup,
  PluginRegistry,
  type RegisteredPlugin,
} from '@whipl/visualizer-engine/core';

// The web's plugin registry, filled one group at a time: a lesson downloads only the plugins
// of its own visualizers (e.g. "morph.erosion" → the morph group).

/** Plugins loaded so far; look a type up only after loadPlugin resolved for it. */
export const plugins = new PluginRegistry();

type GroupModule = Promise<{ plugins: RegisteredPlugin[] }>;

// One literal import per group, so the bundler makes one chunk each.
const loaders: Record<PluginGroup, () => GroupModule> = {
  array: () => import('@whipl/visualizer-engine/plugins/array'),
  loop: () => import('@whipl/visualizer-engine/plugins/loop'),
  conv: () => import('@whipl/visualizer-engine/plugins/conv'),
  filter: () => import('@whipl/visualizer-engine/plugins/filter'),
  morph: () => import('@whipl/visualizer-engine/plugins/morph'),
  seg: () => import('@whipl/visualizer-engine/plugins/seg'),
};

const loading = new Map<PluginGroup, Promise<void>>();

function isGroup(value: string): value is PluginGroup {
  return (PLUGIN_GROUPS as readonly string[]).includes(value);
}

function loadGroup(group: PluginGroup): Promise<void> {
  let promise = loading.get(group);
  if (promise === undefined) {
    promise = loaders[group]().then((module) => {
      for (const plugin of module.plugins) plugins.register(plugin);
    });
    // A failed download (offline) may be tried again later.
    promise.catch(() => loading.delete(group));
    loading.set(group, promise);
  }
  return promise;
}

/** The plugin of a type, or null when the frontend does not know it. Rejects when offline. */
export async function loadPlugin(type: string): Promise<RegisteredPlugin | null> {
  const group = type.split('.', 1)[0] ?? '';
  if (!isGroup(group)) return null;
  await loadGroup(group);
  return plugins.has(type) ? plugins.get(type) : null;
}

/** Every group, for tests and fixtures that use several. */
export async function loadAllPlugins(): Promise<void> {
  await Promise.all(PLUGIN_GROUPS.map(loadGroup));
}
