import { describe, expect, it } from 'vitest';

import { PluginRegistry } from '../registry.js';
import { counterPlugin } from '../test-plugin.fixture.js';
import { main } from './demo.js';

function run(args: string[], reg = new PluginRegistry()): { code: number; out: string } {
  let out = '';
  const code = main(args, (text) => (out += text), reg);
  return { code, out };
}

function withCounter(): PluginRegistry {
  const reg = new PluginRegistry();
  reg.register(counterPlugin);
  return reg;
}

describe('demo CLI', () => {
  it('without a type prints usage and the (empty) type list', () => {
    expect(run([])).toEqual({
      code: 1,
      out: 'usage: demo <type> [configJson] [maxFrames]\ntypes: (no plugins registered yet)\n',
    });
  });

  it('names an unknown type and lists the known ones', () => {
    const { code, out } = run(['nope'], withCounter());
    expect(code).toBe(1);
    expect(out).toBe('unknown type "nope"\ntypes: test.counter\n');
  });

  it('prints every frame of the default config with line, vars, grid and cell marks', () => {
    const { code, out } = run(['test.counter'], withCounter());
    expect(code).toBe(0);
    expect(out).toContain('#0  L2:     a[i] = i');
    expect(out).toContain('  a[0] diisi 0.');
    expect(out).toContain('  vars: i=0');
    expect(out).toContain('  a (int64)');
    expect(out).toContain('      0    1    2+'); // last frame: cell 2 written
    expect(out.trim().split('\n').at(-1)).toBe('status: ok, frames: 3');
  });

  it('accepts a JSON config and maxFrames', () => {
    const { code, out } = run(['test.counter', '{"n":10}', '2'], withCounter());
    expect(code).toBe(0);
    expect(out).toContain('status: step_limit, frames: 2');
  });

  it('exits 1 for invalid JSON and for an error trace', () => {
    expect(run(['test.counter', '{n:'], withCounter())).toEqual({
      code: 1,
      out: 'configJson is not valid JSON\n',
    });
    const failing = run(['test.counter', '{"n":0}'], withCounter());
    expect(failing.code).toBe(1);
    expect(failing.out).toContain('error: ConfigError: n: ');
  });

  it('prints phase, labels and null cells, and lines without a code line', () => {
    const reg = new PluginRegistry();
    reg.register({
      ...counterPlugin,
      type: 'test.phases',
      *run() {
        yield {
          index: 0,
          line: null,
          phase: 'Erosi',
          vars: {},
          grids: [{ id: 'g', label: 'g (zero padding)', data: [[null, 1]] }],
        };
      },
    });
    const { out } = run(['test.phases'], reg);
    expect(out).toContain('#0 [Erosi]\n');
    expect(out).toContain('  g (zero padding)\n');
    expect(out).toContain('      ·    1 ');
  });
});
