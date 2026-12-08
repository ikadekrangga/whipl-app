import 'reflect-metadata';

import {
  type DynamicModule,
  Inject,
  Injectable,
  Logger,
  Module,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';

import { ConfigModule, ENV } from './infra/config/config.module.js';
import type { Env } from './infra/config/env.schema.js';
import type { Logger as PinoLogger } from './infra/logger/logger.js';
import { NestPinoLogger } from './infra/logger/nest-logger.js';
import { PrismaModule } from './infra/prisma/prisma.module.js';
import { PasswordResetRepository } from './modules/auth/password-reset/password-reset.repository.js';
import { RESET_TOKEN_RETENTION_MS } from './modules/auth/password-reset/password-reset.service.js';
import { MAIL_QUEUE } from './modules/mail/mail.queue.js';
import { createMailTransport, type MailMessage } from './modules/mail/mail.transport.js';

export const MAINTENANCE_QUEUE = 'maintenance';
export const CLEANUP_RESET_TOKENS = 'cleanup-reset-tokens';
/** Daily at 03:00 UTC (DATABASE_DESIGN.md §3.3: tokens older than 24 hours are deleted). */
export const CLEANUP_PATTERN = '0 3 * * *';

/**
 * The background side of the API (DEPLOYMENT_GUIDE.md: same image, no HTTP port):
 * sends queued emails and runs the daily cleanup. Job data is never logged.
 */
@Injectable()
class WorkerRuntime implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Worker');
  private readonly closers: (() => unknown)[] = [];

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly resetTokens: PasswordResetRepository,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    // Workers block on Redis, which BullMQ requires to retry forever (maxRetriesPerRequest null).
    const connection = new Redis(this.env.REDIS_URL, {
      connectionName: 'whipl-worker',
      maxRetriesPerRequest: null,
    });
    const transport = createMailTransport(this.env);

    const mail = new Worker<MailMessage>(
      MAIL_QUEUE,
      async (job) => {
        await transport.send(job.data);
      },
      { connection, concurrency: 5 },
    );
    mail.on('failed', (job, error) => {
      // Ids and error names only: job data contains reset links.
      this.logger.warn(
        `mail job ${job?.id ?? '?'} failed (attempt ${job?.attemptsMade ?? 0}): ${error.name}`,
      );
    });

    const maintenance = new Worker(
      MAINTENANCE_QUEUE,
      async (job) => {
        if (job.name !== CLEANUP_RESET_TOKENS) return;
        const deleted = await this.resetTokens.deleteCreatedBefore(
          new Date(Date.now() - RESET_TOKEN_RETENTION_MS),
        );
        this.logger.log(`deleted ${deleted} password reset tokens`);
      },
      { connection },
    );
    const scheduler = new Queue(MAINTENANCE_QUEUE, { connection });
    await scheduler.upsertJobScheduler(
      CLEANUP_RESET_TOKENS,
      { pattern: CLEANUP_PATTERN, tz: 'UTC' },
      { name: CLEANUP_RESET_TOKENS, opts: { removeOnComplete: 10, removeOnFail: 50 } },
    );

    // Closed in reverse order: workers finish their current job first.
    this.closers.push(
      () => connection.quit(),
      () => transport.close(),
      () => scheduler.close(),
      () => maintenance.close(),
      () => mail.close(),
    );
    this.logger.log('worker started');
  }

  async onApplicationShutdown(): Promise<void> {
    for (const close of this.closers.reverse()) {
      await Promise.resolve(close()).catch(() => undefined);
    }
  }
}

@Module({})
class WorkerModule {
  static register(env: Env): DynamicModule {
    return {
      module: WorkerModule,
      imports: [ConfigModule.forRoot(env), PrismaModule],
      providers: [WorkerRuntime, PasswordResetRepository],
    };
  }
}

export interface RunningWorker {
  close(): Promise<void>;
}

/** Starts the worker (used by src/worker.ts and by integration tests). */
export async function startWorker(env: Env, logger: PinoLogger): Promise<RunningWorker> {
  const app = await NestFactory.createApplicationContext(WorkerModule.register(env), {
    logger: new NestPinoLogger(logger),
    abortOnError: false,
  });
  await app.init();
  return { close: () => app.close() };
}
