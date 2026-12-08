import { type DynamicModule, Module, type Type } from '@nestjs/common';

import { CacheModule } from './infra/cache/cache.module.js';
import { RateLimitModule } from './common/rate-limit/rate-limit.module.js';
import { ConfigModule } from './infra/config/config.module.js';
import type { Env } from './infra/config/env.schema.js';
import type { HttpMetrics } from './infra/metrics/http-metrics.js';
import { MetricsModule } from './infra/metrics/metrics.module.js';
import { OpenApiModule } from './infra/openapi/openapi.controller.js';
import { PrismaModule } from './infra/prisma/prisma.module.js';
import { RedisModule } from './infra/redis/redis.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { MailModule } from './modules/mail/mail.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { SessionModule } from './modules/auth/session/session.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { LessonsModule } from './modules/lessons/lessons.module.js';
import { ProgressModule } from './modules/progress/progress.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { RevalidationModule } from './modules/revalidation/revalidation.module.js';
import { AccountModule } from './modules/users/account/account.module.js';
import { SearchModule } from './modules/search/search.module.js';
import { SnippetsModule } from './modules/snippets/snippets.module.js';
import { VisualizationsModule } from './modules/visualizations/visualizations.module.js';

@Module({})
export class AppModule {
  static register(
    env: Env,
    metrics: HttpMetrics,
    extraModules: (Type | DynamicModule)[] = [],
  ): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot(env),
        MetricsModule.forRoot(metrics),
        PrismaModule,
        RedisModule,
        CacheModule,
        RevalidationModule,
        RateLimitModule,
        SessionModule,
        AuditModule,
        MailModule,
        HealthModule,
        AuthModule,
        CatalogModule,
        LessonsModule,
        VisualizationsModule,
        ProgressModule,
        SnippetsModule,
        SearchModule,
        AccountModule,
        AdminModule,
        // OpenAPI document only in development (API_SPECIFICATION.md).
        ...(env.NODE_ENV === 'development' ? [OpenApiModule] : []),
        ...extraModules,
      ],
    };
  }
}
