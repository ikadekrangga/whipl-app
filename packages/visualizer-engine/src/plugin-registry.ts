import { z } from 'zod';

import type { VisualizerPlugin } from './plugin.js';

/** A registered plugin; its config is only known as "valid for configSchema". */
export type RegisteredPlugin = VisualizerPlugin<unknown>;

/** A plugin as the registry holds it; sound because configs reach `run` through configSchema. */
export function asRegistered<C>(plugin: VisualizerPlugin<C>): RegisteredPlugin {
  return plugin as unknown as RegisteredPlugin;
}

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
    this.plugins.set(plugin.type, asRegistered(plugin));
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
