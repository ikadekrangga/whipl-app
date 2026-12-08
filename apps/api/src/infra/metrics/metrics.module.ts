import { type DynamicModule, Module } from '@nestjs/common';

import { HttpMetrics } from './http-metrics.js';
import { MetricsController } from './metrics.controller.js';

@Module({})
export class MetricsModule {
  static forRoot(metrics: HttpMetrics): DynamicModule {
    return {
      module: MetricsModule,
      controllers: [MetricsController],
      providers: [{ provide: HttpMetrics, useValue: metrics }],
    };
  }
}
