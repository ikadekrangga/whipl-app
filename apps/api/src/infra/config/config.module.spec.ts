import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';

import { testEnv } from '../../test/env.fixture.js';
import { ConfigModule, ENV } from './config.module.js';

describe('ConfigModule', () => {
  it('provides the validated environment under the ENV token', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot(testEnv)],
    }).compile();
    expect(moduleRef.get(ENV)).toBe(testEnv);
  });
});
