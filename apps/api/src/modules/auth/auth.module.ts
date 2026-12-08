import { Module } from '@nestjs/common';

import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { LOCKOUT_NOTIFIER, LoginThrottle, LogLockoutNotifier } from './login-throttle.js';
import { isPwnedPassword, PasswordService, PWNED_CHECK } from './password.service.js';

@Module({
  imports: [UsersModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordService,
    LoginThrottle,
    // Replaced by the mail-based notifier in T4.4.
    { provide: LOCKOUT_NOTIFIER, useClass: LogLockoutNotifier },
    { provide: PWNED_CHECK, useValue: (password: string) => isPwnedPassword(password) },
  ],
})
export class AuthModule {}
