import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';

import { ENV } from '../../infra/config/config.module.js';
import type { Env } from '../../infra/config/env.schema.js';
import { SKIP_CSRF_KEY } from '../decorators/skip-csrf.decorator.js';
import { AppError } from '../errors/app-error.js';
import { isValidCsrfToken } from '../security/csrf-token.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Global guard, after SessionGuard. Every state-changing request needs
 * (1) `Origin` equal to APP_ORIGIN and (2) `X-CSRF-Token` matching the session
 * (SECURITY_GUIDELINES.md §9, API_SPECIFICATION.md §1). Otherwise 403 csrf_invalid.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(ENV) private readonly env: Env,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    if (SAFE_METHODS.has(request.method)) return true;
    const skip = this.reflector.getAllAndOverride<boolean | undefined>(SKIP_CSRF_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip === true) return true;

    if (request.headers.origin !== this.env.APP_ORIGIN) {
      throw new AppError('csrf_invalid', { detail: 'Asal permintaan tidak diizinkan.' });
    }
    const token = request.headers['x-csrf-token'];
    const { sid } = request.session;
    if (
      typeof token !== 'string' ||
      sid === null ||
      !isValidCsrfToken(token, sid, this.env.CSRF_SECRET)
    ) {
      throw new AppError('csrf_invalid', { detail: 'Muat ulang halaman lalu coba lagi.' });
    }
    return true;
  }
}
