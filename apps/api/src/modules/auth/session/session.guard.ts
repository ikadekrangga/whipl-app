import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { ENV } from '../../../infra/config/config.module.js';
import type { Env } from '../../../infra/config/env.schema.js';
import { clearSessionCookie, readSessionCookie } from './cookie.js';
import { ANONYMOUS } from './request-session.js';
import { SessionService } from './session.service.js';

/**
 * Global guard (registered first): loads the session named by the cookie into
 * `request.session`, or leaves the request anonymous. It never rejects a request;
 * access rules are enforced by the guards after it (@Public / @Roles, CSRF).
 */
@Injectable()
export class SessionGuard implements CanActivate {
  private readonly logger = new Logger(SessionGuard.name);

  constructor(
    private readonly sessions: SessionService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const request = http.getRequest<FastifyRequest>();
    request.session = ANONYMOUS;

    const sid = readSessionCookie(request.headers.cookie, this.env);
    if (sid === null) return true;

    try {
      const data = await this.sessions.get(sid);
      if (data === null) {
        // Expired or revoked: tell the browser to drop the cookie.
        void http.getResponse<FastifyReply>().header('set-cookie', clearSessionCookie(this.env));
        return true;
      }
      const touched = await this.sessions.touch(sid, data);
      request.session = { sid, userId: touched.userId, role: touched.role };
    } catch (error) {
      // Redis unavailable: continue as anonymous (fails closed for protected routes).
      this.logger.warn(
        `session lookup failed (${error instanceof Error ? error.name : 'unknown'})`,
      );
    }
    return true;
  }
}
