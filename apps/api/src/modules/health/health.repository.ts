import { Injectable } from '@nestjs/common';

import { BaseRepository } from '../../infra/prisma/base.repository.js';

@Injectable()
export class HealthRepository extends BaseRepository {
  /** Resolves when the database answers a trivial query. */
  async ping(): Promise<void> {
    await this.db().$queryRaw`SELECT 1`;
  }
}
