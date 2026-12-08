import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { type JobsOptions, Queue } from 'bullmq';

import { RedisService } from '../../infra/redis/redis.service.js';
import type { MailMessage } from './mail.transport.js';

export const MAIL_QUEUE = 'mail';

/**
 * 5 attempts with exponential backoff (2 s, 4 s, 8 s, 16 s). Finished jobs are removed at
 * once and failed ones after a day: job data holds reset links, which must not linger.
 */
export const MAIL_JOB_OPTIONS: JobsOptions = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 2_000 },
  removeOnComplete: true,
  removeOnFail: { age: 24 * 60 * 60 },
};

/** Puts emails on the BullMQ `mail` queue; the worker process sends them. */
@Injectable()
export class MailQueue implements OnApplicationShutdown {
  // The app's Redis connection: fails fast when Redis is down (no unbounded wait).
  private readonly queue: Queue<MailMessage>;

  constructor(redis: RedisService) {
    this.queue = new Queue<MailMessage>(MAIL_QUEUE, { connection: redis });
  }

  async send(message: MailMessage): Promise<void> {
    await this.queue.add('send', message, MAIL_JOB_OPTIONS);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.queue.close().catch(() => undefined);
  }
}
