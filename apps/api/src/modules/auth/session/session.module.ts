import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';

import { RateLimitGuard } from '../../../common/rate-limit/rate-limit.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import { CsrfGuard } from '../../../common/guards/csrf.guard.js';
import { SessionGuard } from './session.guard.js';
import { SessionService } from './session.service.js';

@Global()
@Module({
  // Global guards run in this order: load the session, check access (@Public/@Roles: 401/403),
  // check CSRF against the session, then count rate limits for requests that got this far.
  providers: [
    SessionService,
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },
  ],
  exports: [SessionService],
})
export class SessionModule {}
