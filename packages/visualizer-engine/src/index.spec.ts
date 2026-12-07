import { describe, expect, it } from 'vitest';

import { CELL_STATES } from './index.js';

describe('CELL_STATES', () => {
  it('lists every protocol cell state exactly once', () => {
    expect(CELL_STATES).toEqual(['current', 'window', 'read', 'written', 'match', 'mismatch']);
    expect(new Set(CELL_STATES).size).toBe(CELL_STATES.length);
  });
});
