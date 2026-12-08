import { Injectable } from '@nestjs/common';
import type { AdminUser, PublicUser } from '@whipl/shared';

import { AppError } from '../../common/errors/app-error.js';

import type { User } from '../../generated/prisma/client.js';
import type { Tx } from '../../infra/prisma/transaction.js';
import { UsersRepository } from './users.repository.js';

/** The API shape of a user (publicUserSchema): never the password hash or status. */
export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}

/** The admin view of a user (adminUserSchema): status and last login, no password hash. */
export function toAdminUser(user: User): AdminUser {
  return {
    ...toPublicUser(user),
    status: user.status,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
  };
}

/** Whether `user` counts as one of the admins the last_admin rule protects. */
const isActiveAdmin = (user: Pick<User, 'role' | 'status'>): boolean =>
  user.role === 'admin' && user.status === 'active';

@Injectable()
export class UsersService {
  constructor(private readonly users: UsersRepository) {}

  /** An active user by id, or null if deleted or disabled. */
  async findActive(id: string): Promise<User | null> {
    const user = await this.users.findById(id);
    return user?.status === 'active' ? user : null;
  }

  /**
   * 409 last_admin when `before` → `after` would leave no active admin (demotion, disabling
   * or deletion, `after` null). Call inside the transaction that makes the change: it locks
   * the admin rows.
   */
  async assertKeepsAnAdmin(
    before: User,
    after: Pick<User, 'role' | 'status'> | null,
    tx: Tx,
  ): Promise<void> {
    if (!isActiveAdmin(before) || (after !== null && isActiveAdmin(after))) return;
    const admins = await this.users.lockActiveAdmins(tx);
    if (!admins.some((id) => id !== before.id)) {
      throw new AppError('last_admin', {
        detail:
          'Harus ada setidaknya satu admin aktif. Jadikan pengguna lain admin terlebih dahulu.',
      });
    }
  }
}
