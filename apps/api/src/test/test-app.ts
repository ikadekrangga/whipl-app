import {
  Body,
  Controller,
  type DynamicModule,
  Get,
  HttpCode,
  Inject,
  Module,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { FastifyRequest } from 'fastify';

import { createApp } from '../app.factory.js';
import { Public } from '../common/decorators/public.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { SkipCsrf } from '../common/decorators/skip-csrf.decorator.js';
import { AppError } from '../common/errors/app-error.js';
import type { Env } from '../infra/config/env.schema.js';
import { createLogger, type Logger } from '../infra/logger/logger.js';
import { testEnv } from './env.fixture.js';

const TEST_LOGGER = Symbol('TEST_LOGGER');
export const SLOW_ROUTE_MS = 2_000;

/** Test-only routes (src/test is excluded from the build, so these never ship). */
@Controller('__test')
@Public()
class TestRoutesController {
  constructor(@Inject(TEST_LOGGER) private readonly logger: Logger) {}

  @Get('conflict')
  conflict(): never {
    throw new AppError('conflict', { detail: 'Slug sudah dipakai di series ini.' });
  }

  @Get('crash')
  crash(): never {
    throw new Error('database password=hunter2 at /srv/internal/path.ts');
  }

  @Get('items/:id')
  item(@Param('id') id: string): { id: string } {
    return { id };
  }

  @Post('echo')
  @SkipCsrf()
  @HttpCode(200)
  echo(@Body() body: unknown): { ok: true } {
    this.logger.info({ body }, 'test body received');
    return { ok: true };
  }

  /** What SessionGuard put on the request. */
  @Get('session')
  session(@Req() request: FastifyRequest): FastifyRequest['session'] {
    return request.session;
  }

  /** Admin-only route for the RBAC tests (US-13 AC1, API part). */
  @Get('admin')
  @Roles('admin')
  admin(): { ok: true } {
    return { ok: true };
  }

  /** Author-or-admin route: shows the role hierarchy. */
  @Get('author')
  @Roles('author')
  author(): { ok: true } {
    return { ok: true };
  }

  @Get('slow')
  async slow(): Promise<{ ok: true }> {
    await new Promise((resolve) => setTimeout(resolve, SLOW_ROUTE_MS));
    return { ok: true };
  }
}

@Module({})
class TestRoutesModule {
  static forRoot(logger: Logger): DynamicModule {
    return {
      module: TestRoutesModule,
      controllers: [TestRoutesController],
      providers: [{ provide: TEST_LOGGER, useValue: logger }],
    };
  }
}

export interface TestApp {
  app: NestFastifyApplication;
  logger: Logger;
  /** Every log line written so far, parsed. */
  logs: () => Record<string, unknown>[];
  /** Raw log output, for "never contains" assertions. */
  rawLogs: () => string;
}

/** The real app (same factory as production) plus test routes, with logs captured. */
export async function createTestApp(env: Env = testEnv): Promise<TestApp> {
  const lines: string[] = [];
  const logger = createLogger(env, { write: (line: string) => void lines.push(line) });
  const { app } = await createApp(env, {
    logger,
    extraModules: [TestRoutesModule.forRoot(logger)],
  });
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return {
    app,
    logger,
    logs: () => lines.map((line) => JSON.parse(line) as Record<string, unknown>),
    rawLogs: () => lines.join(''),
  };
}
