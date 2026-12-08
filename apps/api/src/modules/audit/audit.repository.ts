import { Injectable } from '@nestjs/common';

import type { Prisma } from '../../generated/prisma/client.js';
import { BaseRepository } from '../../infra/prisma/base.repository.js';
import type { Tx } from '../../infra/prisma/transaction.js';

/** Who did it and from where; taken from the request. */
export interface AuditContext {
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
}

export interface AuditEvent extends AuditContext {
  actorId: string | null;
  /** `domain.verb`, e.g. `auth.login_success` (DATABASE_DESIGN.md §3.10). */
  action: string;
  entityType: string;
  entityId: string | null;
  /** Never passwords, tokens or code (SECURITY_GUIDELINES.md §12). */
  metadata?: Prisma.InputJsonObject;
}

/**
 * Append-only audit log (whipl_app may only INSERT and SELECT). Pass `tx` so the entry
 * commits with the change it describes. Minimal for T4.2; AuditService arrives in T4.5.
 */
@Injectable()
export class AuditRepository extends BaseRepository {
  async record(event: AuditEvent, tx?: Tx): Promise<void> {
    await this.db(tx).auditLog.createMany({
      data: [{ ...event, metadata: event.metadata ?? {} }],
    });
  }
}
