import { type DynamicModule, Global, Module } from '@nestjs/common';

import type { Env } from './env.schema.js';

/** Injection token for the validated environment: `@Inject(ENV) env: Env`. */
export const ENV = Symbol('ENV');

@Global()
@Module({})
export class ConfigModule {
  static forRoot(env: Env): DynamicModule {
    return { module: ConfigModule, providers: [{ provide: ENV, useValue: env }], exports: [ENV] };
  }
}
