import { describe, expect, it } from 'vitest';

import { PLUGIN_GROUPS, PluginRegistry, runTrace } from './core.js';
import { registry, runPlugin } from './index.js';
import { plugins as array } from './plugins/array/index.js';
import { plugins as conv } from './plugins/conv/index.js';
import { plugins as filter } from './plugins/filter/index.js';
import { plugins as loop } from './plugins/loop/index.js';
import { plugins as morph } from './plugins/morph/index.js';
import { plugins as seg } from './plugins/seg/index.js';

const groups = Object.entries({ array, loop, conv, filter, morph, seg });

describe('plugin groups', () => {
  it('hold every built-in plugin exactly once, each in the group its type names', () => {
    expect(groups.map(([group]) => group).sort()).toEqual([...PLUGIN_GROUPS].sort());
    const types = groups.flatMap(([group, plugins]) =>
      plugins.map(({ type }) => {
        expect(type.split('.')[0]).toBe(group);
        return type;
      }),
    );
    expect([...types].sort()).toEqual(registry.list().map(({ type }) => type));
  });

  it('fill a registry of their own that runs like the built-in one', () => {
    const own = new PluginRegistry();
    for (const plugin of morph) own.register(plugin);
    expect(own.has('morph.erosion')).toBe(true);
    expect(own.has('conv.convolution')).toBe(false);
    const config = own.get('morph.erosion').defaultConfig;
    expect(runTrace(own.get('morph.erosion'), config)).toEqual(runPlugin('morph.erosion', config));
  });
});
