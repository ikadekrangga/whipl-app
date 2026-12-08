import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';

import { RateLimitGuard } from '../../../common/rate-limit/rate-limit.guard.js';
import { CsrfGuard } from '../../../common/guards/csrf.guard.js';
import { SessionGuard } from './session.guard.js';
import { SessionService } from './session.service.js';

@Global()
@Module({
  // Global guards run in this order: the session is loaded before CSRF is checked against it,
  // and only requests that pass CSRF count towards rate limits.
  providers: [
    SessionService,
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },
  ],
  exports: [SessionService],
})
export class SessionModule {}
