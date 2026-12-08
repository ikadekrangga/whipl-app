import { Injectable } from '@nestjs/common';
import { uuidv7 } from '@whipl/shared';

import type { Cursor } from '../../common/pagination/cursor.js';
import type { Snippet } from '../../generated/prisma/client.js';
import { BaseRepository } from '../../infra/prisma/base.repository.js';
import { defined } from '../../infra/prisma/defined.js';
import type { Tx } from '../../infra/prisma/transaction.js';

export type SnippetSummaryRow = Pick<Snippet, 'id' | 'title' | 'lessonId' | 'updatedAt'>;

/**
 * Snippets of one user. Every query filters by userId, so another user's snippet is simply
 * not found (SECURITY_GUIDELINES.md §5: 404, never 403).
 *
 * updatedAt is set here, with millisecond precision, so the (updatedAt, id) cursor compares
 * exactly against what was handed to the client.
 */
@Injectable()
export class SnippetsRepository extends BaseRepository {
  list(userId: string, limit: number, after?: Cursor, tx?: Tx): Promise<SnippetSummaryRow[]> {
    return this.db(tx).snippet.findMany({
      where: {
        userId,
        ...(after === undefined
          ? {}
          : {
              OR: [{ updatedAt: { lt: after.at } }, { updatedAt: after.at, id: { lt: after.id } }],
            }),
      },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: { id: true, title: true, lessonId: true, updatedAt: true },
    });
  }

  find(userId: string, id: string, tx?: Tx): Promise<Snippet | null> {
    return this.db(tx).snippet.findFirst({ where: { id, userId } });
  }

  /** Serialises snippet creation per user until the transaction ends. */
  async lockUser(userId: string, tx: Tx): Promise<void> {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
  }

  count(userId: string, tx?: Tx): Promise<number> {
    return this.db(tx).snippet.count({ where: { userId } });
  }

  create(
    data: { userId: string; title: string; code: string; lessonId: string | null },
    tx?: Tx,
  ): Promise<Snippet> {
    const now = new Date();
    return this.db(tx).snippet.create({
      data: { id: uuidv7(), ...data, createdAt: now, updatedAt: now },
    });
  }

  /** false when the snippet does not exist or belongs to someone else. */
  async update(
    userId: string,
    id: string,
    data: { title?: string | undefined; code?: string | undefined },
    tx?: Tx,
  ): Promise<boolean> {
    const { count } = await this.db(tx).snippet.updateMany({
      where: { id, userId },
      data: { ...defined(data), updatedAt: new Date() },
    });
    return count === 1;
  }

  async delete(userId: string, id: string, tx?: Tx): Promise<boolean> {
    const { count } = await this.db(tx).snippet.deleteMany({ where: { id, userId } });
    return count === 1;
  }

  async lessonExists(lessonId: string, tx?: Tx): Promise<boolean> {
    return (await this.db(tx).lesson.count({ where: { id: lessonId } })) === 1;
  }
}
