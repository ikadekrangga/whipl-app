import { Injectable } from '@nestjs/common';
import type { AuditLog, AuditLogListQuery, AuditLogPage } from '@whipl/shared';

import type { AuditLog as AuditLogRow } from '../../generated/prisma/client.js';
import { AuditLogsAdminRepository } from './audit-logs.admin.repository.js';

const toAuditLog = (row: AuditLogRow): AuditLog => ({
  id: row.id.toString(),
  actorId: row.actorId,
  action: row.action,
  entityType: row.entityType,
  entityId: row.entityId,
  metadata:
    typeof row.metadata === 'object' && row.metadata !== null && !Array.isArray(row.metadata)
      ? row.metadata
      : {},
  ip: row.ip,
  userAgent: row.userAgent,
  requestId: row.requestId,
  createdAt: row.createdAt.toISOString(),
});

@Injectable()
export class AuditLogsAdminService {
  constructor(private readonly logs: AuditLogsAdminRepository) {}

  async list(query: AuditLogListQuery): Promise<AuditLogPage> {
    const rows = await this.logs.list({
      actorId: query.actorId,
      action: query.action,
      from: query.from === undefined ? undefined : new Date(query.from),
      to: query.to === undefined ? undefined : new Date(query.to),
      before: query.cursor === undefined ? undefined : BigInt(query.cursor),
      limit: query.limit,
    });
    const items = rows.slice(0, query.limit);
    return {
      items: items.map(toAuditLog),
      nextCursor: rows.length > query.limit ? (items.at(-1)?.id.toString() ?? null) : null,
    };
  }
}
