import { describe, expect, it } from 'vitest';

import * as limits from './limits.js';

describe('limits', () => {
  it('match SYSTEM_ARCHITECTURE.md §5 and PRD FR-07', () => {
    expect({ ...limits }).toEqual({
      MAX_FRAMES: 5000,
      MAX_STEPS: 2000,
      PLAYGROUND_TIMEOUT_MS: 5000,
      TRACE_GRID_MAX_CELLS: 400,
      TRACE_ROW_MAX_CELLS: 40,
      TRACE_SCALAR_MAX_CHARS: 80,
      SNIPPET_MAX_CHARS: 20_000,
      SNIPPET_TITLE_MAX_CHARS: 100,
      SNIPPET_QUOTA: 200,
    });
  });
});
