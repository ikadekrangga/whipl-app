import 'reflect-metadata';

import type { DynamicModule, Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { API_PREFIX } from '@whipl/shared';

import { AppModule } from './app.module.js';
import { ProblemFilter } from './common/filters/problem.filter.js';
import { requestIdFor } from './common/http/request-id.js';
import type { Env } from './infra/config/env.schema.js';
import { registerHttpHooks } from './infra/http/http-hooks.js';
import { createLogger, type Logger } from './infra/logger/logger.js';
import { NestPinoLogger } from './infra/logger/nest-logger.js';
import { HttpMetrics } from './infra/metrics/http-metrics.js';
import { createErrorReporter } from './infra/sentry/sentry.js';

export interface CreateAppOptions {
  /** Logger to use (tests pass one that captures output); defaults to JSON on stdout. */
  logger?: Logger;
  /** Extra modules, used by tests to mount test-only routes. */
  extraModules?: (Type | DynamicModule)[];
}

export interface WhiplApp {
  app: NestFastifyApplication;
  logger: Logger;
}

/** Builds the application with the same setup in production and tests. */
export async function createApp(env: Env, options: CreateAppOptions = {}): Promise<WhiplApp> {
  const logger = options.logger ?? createLogger(env);
  const metrics = new HttpMetrics({ defaultMetrics: env.NODE_ENV !== 'test' });

  const adapter = new FastifyAdapter({
    // Fastify's own logger is off; requests are logged by registerHttpHooks.
    logger: false,
    // X-Request-Id is validated in requestIdFor, never trusted as-is.
    requestIdHeader: false,
    genReqId: requestIdFor,
    // On close: drop idle keep-alive connections at once, let in-flight requests finish.
    forceCloseConnections: 'idle',
    // request.ip honours X-Forwarded-For only when the connection comes from a trusted proxy
    // (Nginx); otherwise a client could pick its own rate-limit key.
    trustProxy: env.TRUSTED_PROXY_CIDRS.length > 0 ? env.TRUSTED_PROXY_CIDRS : false,
  });
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule.register(env, metrics, options.extraModules),
    adapter,
    // Throw instead of process.abort() on bootstrap errors, so the cause is reported.
    { logger: new NestPinoLogger(logger), abortOnError: false },
  );
  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalFilters(
    new ProblemFilter({
      appOrigin: env.APP_ORIGIN,
      logger,
      reportError: await createErrorReporter(env),
    }),
  );
  registerHttpHooks(app.getHttpAdapter().getInstance(), { logger, metrics });
  return { app, logger };
}
