import { Controller, Get, Logger, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';

import { Public } from '../../common/decorators/public.decorator.js';
import { RedisService } from '../../infra/redis/redis.service.js';
import { HealthRepository } from './health.repository.js';

type CheckResult = 'ok' | 'fail';
type ReadyChecks = Record<string, CheckResult>;
export interface ReadyResponse {
  status: 'ok' | 'degraded';
  checks: ReadyChecks;
}

/** A dependency that does not answer within this time counts as down. */
export const READY_CHECK_TIMEOUT_MS = 2_000;

@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(
    private readonly health: HealthRepository,
    private readonly redis: RedisService,
  ) {}

  @Public()
  @Get('live')
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  /** 200 when every dependency answers, otherwise 503 "degraded". */
  @Public()
  @Get('ready')
  async ready(@Res({ passthrough: true }) reply: FastifyReply): Promise<ReadyResponse> {
    const [database, redis] = await Promise.all([
      this.check('database', () => this.health.ping()),
      this.check('redis', async () => {
        await this.redis.ping();
      }),
    ]);
    const checks: ReadyChecks = { database, redis };
    const ok = Object.values(checks).every((result) => result === 'ok');
    if (!ok) void reply.status(503);
    return { status: ok ? 'ok' : 'degraded', checks };
  }

  private async check(name: string, probe: () => Promise<void>): Promise<CheckResult> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), READY_CHECK_TIMEOUT_MS);
    });
    try {
      await Promise.race([probe(), timeout]);
      return 'ok';
    } catch (error) {
      // Error name only: driver messages can echo connection details.
      this.logger.warn(
        `readiness check failed: ${name} (${error instanceof Error ? error.name : 'unknown'})`,
      );
      return 'fail';
    } finally {
      clearTimeout(timer);
    }
  }
}
