import { registry } from '@whipl/visualizer-engine';
import { describe, expect, it } from 'vitest';

import messages from '../../../../messages/id.json';
import {
  type Draft,
  type DraftMatrix,
  randomizeMatrix,
  resizeCentred,
  resizeMatrix,
  toNumber,
  validateDraft,
} from './draft';
import { type Field, fieldsOf } from './fields';

const plugins = registry.list().map(({ type, defaultConfig }) => ({
  type,
  draft: defaultConfig as Draft,
  fields: fieldsOf(registry.toJsonSchema(type)),
}));

const flatten = (fields: readonly Field[]): Field[] =>
  fields.flatMap((field) => (field.kind === 'group' ? [field, ...flatten(field.fields)] : [field]));

const draftOf = (type: string) => {
  const plugin = plugins.find((candidate) => candidate.type === type);
  if (plugin === undefined) throw new Error(`no plugin ${type}`);
  return plugin;
};

describe.each(plugins)('form of $type', ({ type, draft, fields }) => {
  it('has a field for every config property, with Indonesian labels', () => {
    expect(fields.map((field) => field.name).sort()).toEqual(Object.keys(draft).sort());
    for (const field of flatten(fields)) {
      expect(messages.player.params.fields).toHaveProperty(field.name);
      if (field.kind !== 'choice') continue;
      for (const option of field.options) {
        if (typeof option === 'string') {
          expect(messages.player.params.options).toHaveProperty(option);
        }
      }
    }
  });

  it('accepts the default config unchanged', () => {
    const { config, errors } = validateDraft(type, fields, draft);
    expect(errors.size).toBe(0);
    expect(config).toEqual(draft);
  });

  it('randomizes to a config the plugin accepts (US-05 AC2)', () => {
    const image = fields.find((field) => field.kind === 'matrix');
    if (image?.kind !== 'matrix') throw new Error('no image field');
    for (let i = 0; i < 10; i += 1) {
      const next = randomizeMatrix(type, fields, image, draft);
      expect(validateDraft(type, fields, next).errors.size).toBe(0);
      expect(next[image.name]).not.toBe(draft[image.name]);
    }
  });
});

describe('validateDraft', () => {
  const { type, draft, fields } = draftOf('loop.pointwise');
  const withImage = (value: number | string) =>
    validateDraft(type, fields, {
      ...draft,
      image: [
        [1, value, 3],
        [4, 5, 6],
        [7, 8, 9],
      ],
    });

  it.each([
    ['300', { code: 'range', min: 0, max: 255 }],
    ['-1', { code: 'range', min: 0, max: 255 }],
    ['1.5', { code: 'integer' }],
    ['', { code: 'number' }],
    ['0x10', { code: 'number' }],
    ['1e2', { code: 'number' }],
  ])('marks the cell holding %j', (value, error) => {
    const { config, errors } = withImage(value);
    expect(config).toBeNull();
    expect([...errors]).toEqual([['image.0.1', error]]);
  });

  it('turns typed text into numbers', () => {
    expect(withImage('42').config).toMatchObject({
      image: [
        [1, 42, 3],
        [4, 5, 6],
        [7, 8, 9],
      ],
    });
    expect(toNumber(' -0,5 ')).toBe(-0.5);
  });

  it('reports nested numbers and the rules of the plugin', () => {
    const growing = draftOf('seg.region_growing');
    const seeded = (seed: unknown) =>
      validateDraft(growing.type, growing.fields, { ...growing.draft, seed }).errors;
    expect([...seeded({ y: '12', x: 0 })]).toEqual([['seed.y', { code: 'range', min: 0, max: 9 }]]);
    expect([...seeded({ y: '9', x: 0 })]).toEqual([
      ['seed', { code: 'rule', message: 'Seed di luar citra' }],
    ]);

    const erosion = draftOf('morph.erosion');
    const empty = Array.from({ length: 3 }, () => [0, 0, 0]);
    const { errors } = validateDraft(erosion.type, erosion.fields, {
      ...erosion.draft,
      se: { shape: 'custom', cells: empty },
    });
    expect([...errors.values()]).toEqual([
      { code: 'rule', message: 'SE minimal punya satu sel 1' },
    ]);
  });
});

it('still replaces the image while another field is half-typed', () => {
  const { type, draft, fields } = draftOf('loop.pointwise');
  const image = fields.find((field) => field.kind === 'matrix');
  if (image?.kind !== 'matrix') throw new Error('no image field');
  const next = randomizeMatrix(type, fields, image, { ...draft, threshold: '' });
  expect(next['threshold']).toBe('');
  expect(next['image']).not.toBe(draft['image']);
});

describe('resizing', () => {
  const matrix: DraftMatrix = [
    [1, 2, 3],
    [4, 5, 6],
    [7, 8, 9],
  ];

  it('keeps the top-left cells of an image', () => {
    expect(resizeMatrix(matrix, 2, 4, 0)).toEqual([
      [1, 2, 3, 0],
      [4, 5, 6, 0],
    ]);
  });

  it('keeps the centre of a kernel', () => {
    const larger = resizeCentred(matrix, 5, 0);
    expect(larger[0]).toEqual([0, 0, 0, 0, 0]);
    expect(larger[2]).toEqual([0, 4, 5, 6, 0]);
    expect(resizeCentred(larger, 3, 0)).toEqual(matrix);
  });
});

it('rejects a schema shape the form does not know', () => {
  expect(() => fieldsOf({ properties: { odd: { type: 'null' } } })).toThrow(/"odd"/);
});
