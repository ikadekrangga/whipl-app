import { Injectable } from '@nestjs/common';

import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from './prisma.service.js';

/** A transaction handle, passed from a service to repository methods as `tx`. */
export type Tx = Prisma.TransactionClient;

export interface TransactionOptions {
  isolationLevel?: Prisma.TransactionIsolationLevel;
  /** Max time for the whole transaction, ms (Prisma default 5000). */
  timeout?: number;
}

/**
 * Runs a unit of work in one database transaction. Services use this instead of
 * PrismaService, so they never touch Prisma directly:
 *
 *   await this.transactions.run(async (tx) => {
 *     const lesson = await this.lessons.update(id, data, tx);
 *     await this.audit.record(entry, tx);
 *     return lesson;
 *   });
 *
 * The transaction commits when `work` resolves and rolls back when it throws.
 */
@Injectable()
export class TransactionRunner {
  constructor(private readonly prisma: PrismaService) {}

  run<T>(work: (tx: Tx) => Promise<T>, options?: TransactionOptions): Promise<T> {
    return this.prisma.$transaction(work, options);
  }
}
