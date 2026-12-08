import { describe, expect, it } from 'vitest';

import { frameSchema, traceSchema } from './protocol.js';
import { DuplicatePluginError, PluginRegistry, registry, UnknownPluginError } from './registry.js';
import { runPlugin } from './run.js';
import { counterPlugin } from './test-plugin.fixture.js';

function withCounter(): PluginRegistry {
  const reg = new PluginRegistry();
  reg.register(counterPlugin);
  return reg;
}

describe('PluginRegistry', () => {
  it('registers, gets and lists plugins', () => {
    const reg = withCounter();
    reg.register({ ...counterPlugin, type: 'a.first' });
    expect(reg.has('test.counter')).toBe(true);
    expect(reg.get('test.counter').pseudocode).toEqual(counterPlugin.pseudocode);
    expect(reg.list().map((p) => p.type)).toEqual(['a.first', 'test.counter']);
  });

  it('rejects a duplicate type', () => {
    const reg = withCounter();
    expect(() => reg.register(counterPlugin)).toThrow(DuplicatePluginError);
  });

  it('throws for an unknown type', () => {
    expect(() => new PluginRegistry().get('nope')).toThrow(UnknownPluginError);
  });

  it("exports a type's config as JSON Schema for the CMS", () => {
    expect(withCounter().toJsonSchema('test.counter')).toMatchObject({
      type: 'object',
      properties: { n: { type: 'integer', minimum: 1, maximum: 100 } },
      required: ['n'],
      additionalProperties: false,
    });
  });

  it('the built-in registry holds the Series S1–S4 plugins', () => {
    expect(registry.list().map((p) => p.type)).toEqual([
      'array.indexing',
      'array.padding',
      'array.slicing',
      'conv.convolution',
      'conv.correlation',
      'conv.sliding_window',
      'filter.rank',
      'loop.pointwise',
      'loop.traversal',
      'morph.boundary',
      'morph.closing',
      'morph.dilation',
      'morph.erosion',
      'morph.hole_filling',
      'morph.opening',
      'morph.structuring_element',
      'seg.connected_components',
      'seg.otsu',
      'seg.region_growing',
    ]);
  });

  it('every built-in plugin has its own title for the CMS', () => {
    const titles = registry.list().map((p) => p.title);
    expect(titles.every((t) => t.trim().length > 0)).toBe(true);
    expect(new Set(titles).size).toBe(titles.length);
  });
});

describe('runPlugin', () => {
  it('produces a valid trace with every frame', () => {
    const trace = runPlugin('test.counter', { n: 4 }, undefined, withCounter());
    expect(traceSchema.parse(trace)).toEqual(trace);
    expect(trace).toMatchObject({
      source: 'builtin',
      status: 'ok',
      code: counterPlugin.pseudocode,
    });
    expect(trace.frames).toHaveLength(4);
    expect(trace.frames.at(-1)?.grids[0]?.data).toEqual(counterPlugin.reference({ n: 4 }));
  });

  it('stops at maxFrames with status step_limit', () => {
    const trace = runPlugin('test.counter', { n: 10 }, 3, withCounter());
    expect(trace.status).toBe('step_limit');
    expect(trace.frames.map((f) => f.index)).toEqual([0, 1, 2]);
  });

  it('is ok when the plugin produces exactly maxFrames', () => {
    expect(runPlugin('test.counter', { n: 3 }, 3, withCounter()).status).toBe('ok');
  });

  it('reports an invalid config as status error without running the plugin', () => {
    const trace = runPlugin('test.counter', { n: 0 }, undefined, withCounter());
    expect(trace.status).toBe('error');
    expect(trace.frames).toEqual([]);
    expect(trace.error).toMatchObject({ line: null, type: 'ConfigError' });
    expect(trace.error?.message).toMatch(/^n: /);
  });

  it('turns an exception into status error, keeping the frames so far', () => {
    const trace = runPlugin('test.counter', { n: 5, failAt: 2 }, undefined, withCounter());
    expect(trace.status).toBe('error');
    expect(trace.frames).toHaveLength(2);
    expect(trace.error).toEqual({ line: 2, type: 'RangeError', message: 'failed at 2' });
  });

  it('handles a non-Error throw and a failure before the first frame', () => {
    const reg = new PluginRegistry();
    reg.register({
      ...counterPlugin,
      type: 'test.throws',
      // eslint-disable-next-line require-yield -- throws before yielding on purpose
      *run() {
        throw 'boom';
      },
    });
    expect(runPlugin('test.throws', { n: 1 }, undefined, reg).error).toEqual({
      line: null,
      type: 'Error',
      message: 'boom',
    });
  });

  it('uses MAX_FRAMES and the built-in registry by default', () => {
    expect(() => runPlugin('test.counter', {})).toThrow(UnknownPluginError);
  });
});

describe('frameSchema', () => {
  it('rejects line 0 (lines are 1-based) and unknown cell states', () => {
    const frame = { index: 0, line: 1, vars: {}, grids: [] };
    expect(frameSchema.safeParse(frame).success).toBe(true);
    expect(frameSchema.safeParse({ ...frame, line: 0 }).success).toBe(false);
    expect(
      frameSchema.safeParse({
        ...frame,
        grids: [{ id: 'g', data: [[1]], cells: [{ r: 0, c: 0, state: 'hot' }] }],
      }).success,
    ).toBe(false);
  });
});
