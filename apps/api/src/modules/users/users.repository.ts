import { Injectable } from '@nestjs/common';
import { uuidv7 } from '@whipl/shared';

import { Prisma, type User } from '../../generated/prisma/client.js';
import { BaseRepository } from '../../infra/prisma/base.repository.js';
import type { Tx } from '../../infra/prisma/transaction.js';

export interface NewUser {
  email: string;
  passwordHash: string;
  displayName: string;
}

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
}
