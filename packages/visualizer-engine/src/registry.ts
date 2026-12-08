import { z } from 'zod';

import type { VisualizerPlugin } from './plugin.js';
import { builtinPlugins } from './plugins/index.js';

/** A registered plugin; its config is only known as "valid for configSchema". */
export type RegisteredPlugin = VisualizerPlugin<unknown>;

export class DuplicatePluginError extends Error {
  override name = 'DuplicatePluginError';
}

export class UnknownPluginError extends Error {
  override name = 'UnknownPluginError';
}

/** Maps `type` → plugin. The API validates visualization configs through it. */
export class PluginRegistry {
  private readonly plugins = new Map<string, RegisteredPlugin>();

  register<C>(plugin: VisualizerPlugin<C>): void {
    if (this.plugins.has(plugin.type)) {
      throw new DuplicatePluginError(`visualizer type "${plugin.type}" is already registered`);
    }
    // Sound because every config reaches `run` through configSchema.parse (runPlugin).
    this.plugins.set(plugin.type, plugin as unknown as RegisteredPlugin);
  }

  has(type: string): boolean {
    return this.plugins.has(type);
  }

  get(type: string): RegisteredPlugin {
    const plugin = this.plugins.get(type);
    if (plugin === undefined) throw new UnknownPluginError(`unknown visualizer type "${type}"`);
    return plugin;
  }

  /** All plugins, sorted by type. */
  list(): RegisteredPlugin[] {
    return [...this.plugins.values()].sort((a, b) => a.type.localeCompare(b.type));
  }

  /** JSON Schema (draft 2020-12) of a type's config, for the CMS form. */
  toJsonSchema(type: string): Record<string, unknown> {
    return z.toJSONSchema(this.get(type).configSchema, { io: 'input', unrepresentable: 'any' });
  }
}

/** The registry of the built-in plugins (src/plugins). */
export const registry = new PluginRegistry();
for (const plugin of builtinPlugins) registry.register(plugin);
