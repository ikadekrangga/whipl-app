import { describe, expect, it } from 'vitest';

import { TRACER_MODULE } from './index.js';

describe('TRACER_MODULE', () => {
  it('is a valid Python module name', () => {
    expect(TRACER_MODULE).toMatch(/^[a-z_][a-z0-9_]*$/);
  });
});
