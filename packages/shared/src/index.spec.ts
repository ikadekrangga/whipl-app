import { describe, expect, it } from 'vitest';

import { API_PREFIX } from './index.js';

describe('API_PREFIX', () => {
  it('is versioned without leading or trailing slashes', () => {
    expect(API_PREFIX).toBe('api/v1');
  });
});
