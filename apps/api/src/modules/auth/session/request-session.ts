import type { UserRole } from '../../../generated/prisma/client.js';

/** `request.session`, set by SessionGuard on every request. */
export interface RequestSession {
  /** Raw session id from the cookie, if it named a live session (for logout, rotate, CSRF). */
  sid: string | null;
  userId: string | null;
  role: UserRole | null;
}

export const ANONYMOUS: RequestSession = Object.freeze({ sid: null, userId: null, role: null });

declare module 'fastify' {
  interface FastifyRequest {
    session: RequestSession;
  }
}
