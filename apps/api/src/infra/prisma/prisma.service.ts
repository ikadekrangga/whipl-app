import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../../generated/prisma/client.js';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.schema.js';

/** How long a query waits for a free or new connection before failing. */
const CONNECTION_TIMEOUT_MS = 5_000;

/**
 * The application's database client (role whipl_app). Connects lazily on the first query.
 * Only `*.repository.ts` files and infra/prisma may use it (enforced by ESLint).
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnApplicationShutdown {
  constructor(@Inject(ENV) env: Env) {
    super({
      adapter: new PrismaPg({
        connectionString: env.DATABASE_URL,
        max: env.DATABASE_POOL_SIZE,
        connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
      }),
    });
  }

  /** Runs after the HTTP server stopped accepting requests (see graceful-shutdown.ts). */
  async onApplicationShutdown(): Promise<void> {
    await this.$disconnect();
  }
}
