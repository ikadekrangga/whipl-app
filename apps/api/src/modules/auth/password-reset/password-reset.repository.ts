import { Injectable } from '@nestjs/common';
import { uuidv7 } from '@whipl/shared';

import { BaseRepository } from '../../../infra/prisma/base.repository.js';
import type { Tx } from '../../../infra/prisma/transaction.js';

export interface NewResetToken {
  userId: string;
  /** SHA-256 (hex) of the token; the token itself only goes out by email. */
  tokenHash: string;
  expiresAt: Date;
  requestIp: string | null;
}

/** password_reset_tokens (DATABASE_DESIGN.md §3.3). */
@Injectable()
export class PasswordResetRepository extends BaseRepository {
  /** Stores a new token and expires the user's older unused ones. */
  async create(token: NewResetToken, now: Date, tx?: Tx): Promise<void> {
    const db = this.db(tx);
    await db.passwordResetToken.updateMany({
      where: { userId: token.userId, usedAt: null, expiresAt: { gt: now } },
      data: { expiresAt: now },
    });
    await db.passwordResetToken.create({ data: { id: uuidv7(), ...token } });
  }

  /**
   * Marks a valid token (unused, not expired) as used and returns its user, or null.
   * The conditional update makes two concurrent resets with one token succeed only once.
   */
  async consume(tokenHash: string, now: Date, tx?: Tx): Promise<string | null> {
    const db = this.db(tx);
    const token = await db.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true },
    });
    if (token === null) return null;
    const { count } = await db.passwordResetToken.updateMany({
      where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    return count === 1 ? token.userId : null;
  }

  /** Daily cleanup: tokens created more than 24 hours before `now`. */
  async deleteCreatedBefore(cutoff: Date, tx?: Tx): Promise<number> {
    const { count } = await this.db(tx).passwordResetToken.deleteMany({
      where: { createdAt: { lt: cutoff } },
    });
    return count;
  }
}
