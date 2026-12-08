import { describe, expect, it } from 'vitest';

import { ERROR_CODES } from './error-codes.js';

describe('ERROR_CODES', () => {
  it('maps every code of API_SPECIFICATION.md §2 and §4.2 to its HTTP status', () => {
    const byStatus = Object.entries(ERROR_CODES).map(([code, { status }]) => `${status} ${code}`);
    expect(byStatus).toEqual([
      '400 bad_request',
      '401 unauthenticated',
      '401 invalid_credentials',
      '403 forbidden',
      '403 csrf_invalid',
      '403 account_disabled',
      '404 not_found',
      '409 conflict',
      '409 slug_taken',
      '409 version_conflict',
      '409 last_admin',
      '413 payload_too_large',
      '422 validation_failed',
      '422 quota_exceeded',
      '422 token_invalid',
      '422 unknown_visualizer',
      '429 rate_limited',
      '500 internal_error',
      '503 unavailable',
    ]);
  });
});
