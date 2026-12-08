import { Injectable } from '@nestjs/common';

import { PrismaService } from './prisma.service.js';
import type { Tx } from './transaction.js';

/**
 * Base class for `*.repository.ts`. Every method takes an optional `tx` and runs its
 * queries through `this.db(tx)`, so it works inside and outside a transaction.
 * Subclasses inherit the constructor (and its DI metadata): add `@Injectable()` only.
 */
@Injectable()
export abstract class BaseRepository {
  constructor(protected readonly prisma: PrismaService) {}

  protected db(tx?: Tx): Tx {
    return tx ?? this.prisma;
  }
}
