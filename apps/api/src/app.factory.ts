import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { API_PREFIX } from '@whipl/shared';

import { AppModule } from './app.module.js';
import type { Env } from './infra/config/env.schema.js';

/** Builds the application with the same setup in production and tests. */
export async function createApp(env: Env): Promise<NestFastifyApplication> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule.register(env),
    new FastifyAdapter(),
    { logger: ['error', 'warn'] },
  );
  app.setGlobalPrefix(API_PREFIX);
  return app;
}
