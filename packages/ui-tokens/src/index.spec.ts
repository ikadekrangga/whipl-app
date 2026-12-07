import { describe, expect, it } from 'vitest';

import { cellStateMarkers } from './index.js';

describe('cellStateMarkers', () => {
  it('gives every cell state a non-colour marker', () => {
    expect(Object.keys(cellStateMarkers)).toHaveLength(6);
    for (const marker of Object.values(cellStateMarkers)) {
      expect(marker).not.toBe('');
    }
  });
});
