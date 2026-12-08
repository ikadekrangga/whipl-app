import { Injectable } from '@nestjs/common';
import { uuidv7 } from '@whipl/shared';

import {
  Prisma,
  type User,
  type UserRole,
  type UserStatus,
} from '../../generated/prisma/client.js';
import { BaseRepository } from '../../infra/prisma/base.repository.js';
import { defined } from '../../infra/prisma/defined.js';
import type { Tx } from '../../infra/prisma/transaction.js';

export interface NewUser {
  email: string;
  passwordHash: string;
  displayName: string;
}

/** Prisma's `contains` is a LIKE without escaping: match `%`, `_` and `\` literally. */
const likeLiteral = (text: string): string => text.replace(/[\\%_]/g, '\\$&');

/** Users data access. Emails arrive normalised (emailSchema); the column is citext. */
@Injectable()
export class UsersRepository extends BaseRepository {
  findByEmail(email: string, tx?: Tx): Promise<User | null> {
    return this.db(tx).user.findUnique({ where: { email } });
  }

  findById(id: string, tx?: Tx): Promise<User | null> {
    return this.db(tx).user.findUnique({ where: { id } });
  }

  /** The new user, or null if the email is already taken (unique violation). */
  async create(data: NewUser, tx?: Tx): Promise<User | null> {
    try {
      return await this.db(tx).user.create({ data: { id: uuidv7(), ...data } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return null;
      }
      throw error;
    }
  }

  async updatePassword(id: string, passwordHash: string, tx?: Tx): Promise<void> {
    await this.db(tx).user.update({ where: { id }, data: { passwordHash } });
  }

  async recordLogin(id: string, at: Date, tx?: Tx): Promise<void> {
    await this.db(tx).user.update({ where: { id }, data: { lastLoginAt: at } });
  }

  /** Newest first (UUID v7 ids sort by creation time); one extra row tells if there is more. */
  list(
    filter: {
      q?: string | undefined;
      role?: UserRole | undefined;
      status?: UserStatus | undefined;
      cursor?: string | undefined;
      limit: number;
    },
    tx?: Tx,
  ): Promise<User[]> {
    return this.db(tx).user.findMany({
      where: {
        ...(filter.role === undefined ? {} : { role: filter.role }),
        ...(filter.status === undefined ? {} : { status: filter.status }),
        ...(filter.cursor === undefined ? {} : { id: { lt: filter.cursor } }),
        ...(filter.q === undefined
          ? {}
          : {
              OR: [
                { email: { contains: likeLiteral(filter.q), mode: 'insensitive' } },
                { displayName: { contains: likeLiteral(filter.q), mode: 'insensitive' } },
              ],
            }),
      },
      orderBy: { id: 'desc' },
      take: filter.limit + 1,
    });
  }

  /**
   * Ids of the active admins, their rows locked until the transaction ends, so two requests
   * cannot both remove "the other" admin (the last_admin rule).
   */
  async lockActiveAdmins(tx: Tx): Promise<string[]> {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM users WHERE role = 'admin' AND status = 'active' ORDER BY id FOR UPDATE`;
    return rows.map((r) => r.id);
  }

  /** null when the user does not exist. */
  async update(
    id: string,
    data: {
      role?: UserRole | undefined;
      status?: UserStatus | undefined;
      displayName?: string | undefined;
    },
    tx?: Tx,
  ): Promise<User | null> {
    try {
      return await this.db(tx).user.update({ where: { id }, data: defined(data) });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        return null;
      }
      throw error;
    }
  }

  /** Cascades to progress, snippets and identities; audit_logs.actor_id becomes NULL. */
  async delete(id: string, tx?: Tx): Promise<boolean> {
    const { count } = await this.db(tx).user.deleteMany({ where: { id } });
    return count === 1;
  }
}
