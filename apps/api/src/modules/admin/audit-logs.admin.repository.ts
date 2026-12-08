import { Injectable } from '@nestjs/common';

import type { AuditLog } from '../../generated/prisma/client.js';
import { BaseRepository } from '../../infra/prisma/base.repository.js';
import type { Tx } from '../../infra/prisma/transaction.js';

export interface AuditLogFilter {
  actorId?: string | undefined;
  action?: string | undefined;
  from?: Date | undefined;
  to?: Date | undefined;
  /** Entries older than this id. */
  before?: bigint | undefined;
  limit: number;
}

/** Reads the audit log for admins (the app role may only INSERT and SELECT it). */
@Injectable()
export class AuditLogsAdminRepository extends BaseRepository {
  /** Newest first by id (the identity grows with every insert); one extra row for paging. */
  list(filter: AuditLogFilter, tx?: Tx): Promise<AuditLog[]> {
    return this.db(tx).auditLog.findMany({
      where: {
        ...(filter.actorId === undefined ? {} : { actorId: filter.actorId }),
        ...(filter.action === undefined ? {} : { action: filter.action }),
        ...(filter.from === undefined && filter.to === undefined
          ? {}
          : {
              createdAt: {
                ...(filter.from === undefined ? {} : { gte: filter.from }),
                ...(filter.to === undefined ? {} : { lte: filter.to }),
              },
            }),
        ...(filter.before === undefined ? {} : { id: { lt: filter.before } }),
      },
      orderBy: { id: 'desc' },
      take: filter.limit + 1,
    });
  }
}
