import { Injectable } from '@nestjs/common';
import type { AdminUser, AdminUserListQuery, AdminUserPage, AdminUserUpdate } from '@whipl/shared';

import { AppError } from '../../common/errors/app-error.js';
import type { Actor } from '../../common/http/audit-context.js';
import { TransactionRunner } from '../../infra/prisma/transaction.js';
import { AuditService } from '../audit/audit.service.js';
import { SessionService } from '../auth/session/session.service.js';
import { UsersRepository } from '../users/users.repository.js';
import { toAdminUser, UsersService } from '../users/users.service.js';

/** User management (admin only, API_SPECIFICATION.md §4.5). */
@Injectable()
export class UsersAdminService {
  constructor(
    private readonly users: UsersRepository,
    private readonly usersService: UsersService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditService,
    private readonly sessions: SessionService,
  ) {}

  async list(query: AdminUserListQuery): Promise<AdminUserPage> {
    const rows = await this.users.list(query);
    const items = rows.slice(0, query.limit);
    return {
      items: items.map(toAdminUser),
      nextCursor: rows.length > query.limit ? (items.at(-1)?.id ?? null) : null,
    };
  }

  /**
   * Role and status change with their audit rows in one transaction (user.role_change /
   * user.status_change: old and new value). Afterwards every session of the user ends, so the
   * new role or the block applies at once (SECURITY_GUIDELINES.md §4).
   */
  async update(actor: Actor, id: string, body: AdminUserUpdate): Promise<AdminUser> {
    const { user, changed } = await this.transactions.run(async (tx) => {
      const before = await this.users.findById(id, tx);
      if (before === null) throw new AppError('not_found');
      const after = { role: body.role ?? before.role, status: body.status ?? before.status };
      await this.usersService.assertKeepsAnAdmin(before, after, tx);
      const updated = await this.users.update(id, after, tx);
      if (updated === null) throw new AppError('not_found');
      const events = [
        { action: 'user.role_change', from: before.role, to: after.role },
        { action: 'user.status_change', from: before.status, to: after.status },
      ].filter((e) => e.from !== e.to);
      for (const { action, from, to } of events) {
        await this.audit.record(tx, {
          ...actor,
          action,
          entityType: 'user',
          entityId: id,
          metadata: { from, to },
        });
      }
      return { user: updated, changed: events.length > 0 };
    });
    if (changed) await this.sessions.revokeAllForUser(id);
    return toAdminUser(user);
  }
}
