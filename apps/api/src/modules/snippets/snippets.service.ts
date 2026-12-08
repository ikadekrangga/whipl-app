import { Injectable } from '@nestjs/common';
import {
  SNIPPET_QUOTA,
  type Snippet,
  type SnippetCreate,
  type SnippetListQuery,
  type SnippetPage,
  snippetSchema,
  type SnippetUpdate,
} from '@whipl/shared';

import { AppError } from '../../common/errors/app-error.js';
import { IdempotencyService } from '../../common/idempotency/idempotency.service.js';
import { decodeCursor, toPage } from '../../common/pagination/cursor.js';
import type { Snippet as SnippetRow } from '../../generated/prisma/client.js';
import { TransactionRunner } from '../../infra/prisma/transaction.js';
import { SnippetsRepository } from './snippets.repository.js';

const toSnippet = (s: SnippetRow): Snippet => ({
  id: s.id,
  title: s.title,
  code: s.code,
  lessonId: s.lessonId,
  createdAt: s.createdAt.toISOString(),
  updatedAt: s.updatedAt.toISOString(),
});

/** PRD FR-07: a user's own snippets, at most SNIPPET_QUOTA of them. */
@Injectable()
export class SnippetsService {
  constructor(
    private readonly snippets: SnippetsRepository,
    private readonly transactions: TransactionRunner,
    private readonly idempotency: IdempotencyService,
  ) {}

  async list(userId: string, query: SnippetListQuery): Promise<SnippetPage> {
    const after = query.cursor === undefined ? undefined : decodeCursor(query.cursor);
    const rows = await this.snippets.list(userId, query.limit, after);
    return toPage(
      rows,
      query.limit,
      (r) => ({ at: r.updatedAt, id: r.id }),
      (r) => ({
        id: r.id,
        title: r.title,
        lessonId: r.lessonId,
        updatedAt: r.updatedAt.toISOString(),
      }),
    );
  }

  async get(userId: string, id: string): Promise<Snippet> {
    const snippet = await this.snippets.find(userId, id);
    if (snippet === null) throw new AppError('not_found');
    return toSnippet(snippet);
  }

  /**
   * The quota is checked with the user row locked (DATABASE_DESIGN.md §3.9), so parallel
   * requests cannot pass it together. A repeated Idempotency-Key returns the first result.
   */
  create(userId: string, body: SnippetCreate, idempotencyKey?: string): Promise<Snippet> {
    return this.idempotency.run(`snippet:${userId}`, idempotencyKey, snippetSchema, () =>
      this.transactions.run(
        async (tx) => {
          const lessonId = body.lessonId ?? null;
          if (lessonId !== null && !(await this.snippets.lessonExists(lessonId, tx))) {
            throw new AppError('validation_failed', {
              detail: 'Lesson tidak ditemukan.',
              errors: [{ path: 'lessonId', message: 'Lesson tidak ditemukan' }],
            });
          }
          await this.snippets.lockUser(userId, tx);
          if ((await this.snippets.count(userId, tx)) >= SNIPPET_QUOTA) {
            throw new AppError('quota_exceeded', {
              detail: `Maksimal ${SNIPPET_QUOTA} snippet. Hapus snippet lama terlebih dahulu.`,
            });
          }
          const created = await this.snippets.create(
            { userId, title: body.title, code: body.code, lessonId },
            tx,
          );
          return toSnippet(created);
        },
        // Parallel creates of one user queue on the row lock.
        { timeout: 15_000 },
      ),
    );
  }

  async update(userId: string, id: string, body: SnippetUpdate): Promise<Snippet> {
    return this.transactions.run(async (tx) => {
      if (!(await this.snippets.update(userId, id, body, tx))) throw new AppError('not_found');
      const updated = await this.snippets.find(userId, id, tx);
      if (updated === null) throw new AppError('not_found');
      return toSnippet(updated);
    });
  }

  async delete(userId: string, id: string): Promise<void> {
    if (!(await this.snippets.delete(userId, id))) throw new AppError('not_found');
  }
}
