import { type CanActivate, type ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@whipl/shared';
import type { FastifyRequest } from 'fastify';

import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import { ROLE_RANK, ROLES_KEY } from '../decorators/roles.decorator.js';
import { AppError } from '../errors/app-error.js';

interface AccessRule {
  isPublic: boolean;
  roles: UserRole[] | undefined;
}

/**
 * The access rule of a route. A rule on the handler replaces the controller's as a whole,
 * so `@Roles('admin')` on one method of a `@Public()` controller is admin-only.
 */
export function accessOf(
  reflector: Reflector,
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type -- Nest's own type
  [handler, controller]: [handler: Function, controller: Function],
): AccessRule {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type -- Nest's own type
  const ruleOf = (target: Function): AccessRule => ({
    isPublic: reflector.get<boolean | undefined>(IS_PUBLIC_KEY, target) === true,
    roles: reflector.get<UserRole[] | undefined>(ROLES_KEY, target),
  });
  const own = ruleOf(handler);
  return own.isPublic || own.roles !== undefined ? own : ruleOf(controller);
}

/**
 * Global guard after SessionGuard (SECURITY_GUIDELINES.md §5). Default deny: a route
 * without @Public() or @Roles(...) is refused (and test/security/route-access.int-spec.ts
 * fails before such a route can ship). No session → 401; role too low → 403.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const { isPublic, roles } = accessOf(this.reflector, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    if (roles === undefined || roles.length === 0) {
      this.logger.error(`route without @Public()/@Roles(): ${context.getClass().name}`);
      throw new AppError('forbidden');
    }
    const { role } = context.switchToHttp().getRequest<FastifyRequest>().session;
    if (role === null) throw new AppError('unauthenticated');
    if (!roles.some((needed) => ROLE_RANK[role] >= ROLE_RANK[needed])) {
      throw new AppError('forbidden');
    }
    return true;
  }
}
