import { describe, expect, it } from 'vitest';

import { uuidv7 } from './uuid.js';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('uuidv7', () => {
  it('has the version 7 layout and RFC 9562 variant', () => {
    for (let i = 0; i < 100; i += 1) expect(uuidv7()).toMatch(UUID_V7);
  });

  it('encodes the timestamp in the first 48 bits', () => {
    const timestamp = Date.UTC(2026, 11, 8, 12, 0, 0, 123);
    const id = uuidv7(timestamp);
    expect(Number.parseInt(id.replace(/-/g, '').slice(0, 12), 16)).toBe(timestamp);
  });

  it('sorts by creation time and is unique', () => {
    const earlier = uuidv7(1_000);
    const later = uuidv7(2_000);
    expect(earlier < later).toBe(true);
    expect(new Set(Array.from({ length: 1000 }, () => uuidv7())).size).toBe(1000);
  });
});
