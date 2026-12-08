import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { Redis } from 'ioredis';

import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.schema.js';

/** Log a connection problem at most this often; ioredis reports every retry. */
const ERROR_LOG_INTERVAL_MS = 30_000;

/**
 * The application's Redis client (sessions, rate limits, cache). `rediss://` URLs use TLS.
 * Connects in the background: the app starts even when Redis is down, and
 * /health/ready reports it until it is back. Commands fail fast instead of queueing.
 */
@Injectable()
export class RedisService extends Redis implements OnApplicationShutdown {
  private readonly logger = new Logger(RedisService.name);
  private lastErrorLog = 0;

  constructor(@Inject(ENV) env: Env) {
    super(env.REDIS_URL, {
      connectionName: 'whipl-api',
      connectTimeout: 5_000,
      // One retry per command, then the caller gets an error (no unbounded queue).
      maxRetriesPerRequest: 1,
      retryStrategy: (attempt) => Math.min(attempt * 200, 2_000),
    });
    this.on('error', (error: Error) => {
      const now = Date.now();
      if (now - this.lastErrorLog < ERROR_LOG_INTERVAL_MS) return;
      this.lastErrorLog = now;
      // Error name/code only: messages can contain the host.
      const code = (error as Error & { code?: string }).code ?? error.name;
      this.logger.warn(`redis connection error (${code})`);
    });
  }

  /** Runs after the HTTP server stopped accepting requests (see graceful-shutdown.ts). */
  async onApplicationShutdown(): Promise<void> {
    if (this.status === 'ready') {
      await this.quit();
    } else {
      this.disconnect();
    }
  }
}
