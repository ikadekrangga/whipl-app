import { Controller, Get } from '@nestjs/common';

import { Public } from '../../common/decorators/public.decorator.js';

type ReadyChecks = Record<string, 'ok' | 'fail'>;

@Controller('health')
export class HealthController {
  @Public()
  @Get('live')
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  /** Readiness skeleton: database and Redis checks are added in T3.2 and T4.1. */
  @Public()
  @Get('ready')
  ready(): { status: 'ok'; checks: ReadyChecks } {
    return { status: 'ok', checks: {} };
  }
}
