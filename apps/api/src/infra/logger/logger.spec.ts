import { describe, expect, it } from 'vitest';

import { testEnv } from '../../test/env.fixture.js';
import { createLogger, REDACT_PATHS } from './logger.js';

describe('createLogger', () => {
  it('redacts sensitive keys at any depth up to four levels', () => {
    expect(REDACT_PATHS).toEqual(
      expect.arrayContaining([
        'password',
        '*.password',
        '*.*.*.*.password',
        '*.authorization',
        '["x-csrf-token"]',
        '*.*["x-csrf-token"]',
      ]),
    );

    const lines: string[] = [];
    const logger = createLogger(testEnv, { write: (line: string) => void lines.push(line) });
    logger.info(
      {
        headers: { authorization: 'Bearer abc', 'x-csrf-token': 'csrf-value' },
        a: { b: { c: { currentPassword: 'deep' } } },
      },
      'hello',
    );
    const entry = JSON.parse(lines[0] ?? '{}') as Record<string, unknown>;
    expect(entry).toMatchObject({
      level: 'info',
      msg: 'hello',
      service: 'api',
      env: 'test',
      version: 'dev',
      headers: { authorization: '[REDACTED]', 'x-csrf-token': '[REDACTED]' },
      a: { b: { c: { currentPassword: '[REDACTED]' } } },
    });
    expect(lines[0]).not.toMatch(/Bearer abc|csrf-value|"deep"/);
  });
});
