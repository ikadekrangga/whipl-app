import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';

import { RATE_LIMIT_KEY, type RateLimitOptions } from './rate-limit.decorator.js';
import { RateLimitService } from './rate-limit.service.js';

/** Global guard (after Session and CSRF): applies the route's @RateLimit rules in order. */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly limits: RateLimitService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rules = this.reflector.get<RateLimitOptions[] | undefined>(
      RATE_LIMIT_KEY,
      context.getHandler(),
    );
    if (rules === undefined) return true;
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    for (const rule of rules) {
      const key = rule.keyFn(request);
      if (key !== null) await this.limits.consume(rule, key);
    }
    return true;
  }
}
