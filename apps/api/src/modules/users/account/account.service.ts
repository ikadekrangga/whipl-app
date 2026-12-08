import { Injectable } from '@nestjs/common';
import type { PasswordChange, PublicUser } from '@whipl/shared';

import { AppError } from '../../../common/errors/app-error.js';
import type { Actor } from '../../../common/http/audit-context.js';
import type { User } from '../../../generated/prisma/client.js';
import { TransactionRunner } from '../../../infra/prisma/transaction.js';
import { AuditService } from '../../audit/audit.service.js';
import { PasswordService } from '../../auth/password.service.js';
import { type CreatedSession, SessionService } from '../../auth/session/session.service.js';
import { UsersRepository } from '../users.repository.js';
import { toPublicUser, UsersService } from '../users.service.js';

/** The signed-in user's own account (API_SPECIFICATION.md §4.4). */
@Injectable()
export class AccountService {
  constructor(
    private readonly users: UsersRepository,
    private readonly usersService: UsersService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditService,
  ) {}

  async updateProfile(actor: Actor, displayName: string): Promise<PublicUser> {
    await this.activeUser(actor);
    const user = await this.users.update(actor.actorId, { displayName });
    if (user === null) throw new AppError('unauthenticated');
    return toPublicUser(user);
  }

  /**
   * Every session of the user ends (SECURITY_GUIDELINES.md §4). The device that asked then
   * continues through renewSession (a separate step: the new id has nothing to do with the
   * password).
   */
  async changePassword(actor: Actor, body: PasswordChange): Promise<void> {
    const user = await this.activeUser(actor);
    await this.confirmPassword(user, body.currentPassword, 'currentPassword');
    const weakness = await this.passwords.weakness(body.newPassword);
    if (weakness !== null) {
      throw new AppError('validation_failed', {
        detail: 'Password baru tidak dapat dipakai.',
        errors: [{ path: 'newPassword', message: weakness }],
      });
    }
    const passwordHash = await this.passwords.hash(body.newPassword);
    await this.transactions.run(async (tx) => {
      await this.users.updatePassword(user.id, passwordHash, tx);
      await this.audit.record(tx, {
        ...actor,
        action: 'user.password_change',
        entityType: 'user',
        entityId: user.id,
      });
    });
    await this.sessions.revokeAllForUser(user.id);
  }

  /** A fresh session id for the signed-in user (rotation after a password change). */
  async renewSession(actor: Actor): Promise<CreatedSession> {
    const user = await this.activeUser(actor);
    return this.sessions.create(
      { userId: user.id, role: user.role },
      { ip: actor.ip ?? undefined, userAgent: actor.userAgent ?? undefined },
    );
  }

  /**
   * Hard delete (DATABASE_DESIGN.md §3.1): progress and snippets go with it, the audit log
   * keeps its rows with actor_id NULL. The last active admin cannot delete themselves.
   */
  async deleteAccount(actor: Actor, password: string): Promise<void> {
    const user = await this.activeUser(actor);
    await this.confirmPassword(user, password, 'password');
    await this.transactions.run(async (tx) => {
      await this.usersService.assertKeepsAnAdmin(user, null, tx);
      await this.audit.record(tx, {
        ...actor,
        action: 'user.delete',
        entityType: 'user',
        entityId: user.id,
      });
      if (!(await this.users.delete(user.id, tx))) throw new AppError('unauthenticated');
    });
    await this.sessions.revokeAllForUser(user.id);
  }

  private async activeUser(actor: Actor): Promise<User> {
    const user = await this.usersService.findActive(actor.actorId);
    if (user === null) throw new AppError('unauthenticated');
    return user;
  }

  /** 422 at `path` (not 401: the session itself is fine, only the typed password is wrong). */
  private async confirmPassword(user: User, password: string, path: string): Promise<void> {
    if (!(await this.passwords.verify(user.passwordHash, password))) {
      throw new AppError('validation_failed', {
        detail: 'Password salah.',
        errors: [{ path, message: 'Password salah' }],
      });
    }
  }
}
