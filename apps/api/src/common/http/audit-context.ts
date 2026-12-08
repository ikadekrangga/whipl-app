import type { FastifyRequest } from 'fastify';

import type { AuditContext } from '../../modules/audit/audit.repository.js';
import { AppError } from '../errors/app-error.js';

/** Who acts, from where: the audit fields of a signed-in request. */
export interface Actor extends AuditContext {
  actorId: string;
}

/** For @Roles(...) routes: a missing user means a guard bug, so it is a 401. */
export function actorOf(request: FastifyRequest): Actor {
  const { userId } = request.session;
  if (userId === null) throw new AppError('unauthenticated');
  return {
    actorId: userId,
    ip: request.ip,
    userAgent: request.headers['user-agent'] ?? null,
    requestId: request.id,
  };
}
