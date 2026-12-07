import { type DynamicModule, Module } from '@nestjs/common';

import { ConfigModule } from './infra/config/config.module.js';
import type { Env } from './infra/config/env.schema.js';
import { HealthModule } from './modules/health/health.module.js';

@Module({})
export class AppModule {
  static register(env: Env): DynamicModule {
    return { module: AppModule, imports: [ConfigModule.forRoot(env), HealthModule] };
  }
}
