import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';

import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator.js';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  const controller = new HealthController();

  it('live() reports ok', () => {
    expect(controller.live()).toEqual({ status: 'ok' });
  });

  it('live() is marked @Public()', () => {
    const isPublic = new Reflector().get<boolean>(IS_PUBLIC_KEY, controller.live);
    expect(isPublic).toBe(true);
  });
});
