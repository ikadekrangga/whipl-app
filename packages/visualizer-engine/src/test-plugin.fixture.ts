import { z } from 'zod';

import { cellsOf } from './helpers/grid.js';
import { definePlugin } from './plugin.js';

/** Test-only plugin: counts 0..n-1 in a 1×n grid, optionally throwing at step `failAt`. */
export const counterPlugin = definePlugin({
  type: 'test.counter',
  title: 'Penghitung (test)',
  version: 1,
  configSchema: z.strictObject({
    n: z.number().int().min(1).max(100),
    failAt: z.number().int().min(0).optional(),
  }),
  defaultConfig: { n: 3 },
  pseudocode: ['for i in range(n):', '    a[i] = i'],
  reference: ({ n }) => [Array.from({ length: n }, (_, i) => i)],
  *run({ n, failAt }) {
    const row = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i += 1) {
      if (i === failAt) throw new RangeError(`failed at ${i}`);
      row[i] = i;
      yield {
        index: i,
        line: 2,
        narration: `a[${i}] diisi ${i}.`,
        vars: { i: String(i) },
        grids: [{ id: 'a', data: [[...row]], dtype: 'int64', cells: cellsOf('written', 0, i) }],
      };
    }
  },
});
