import { Module } from '@nestjs/common';

import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { LOCKOUT_NOTIFIER, LoginThrottle, MailLockoutNotifier } from './login-throttle.js';
import { PasswordResetController } from './password-reset/password-reset.controller.js';
import { PasswordResetRepository } from './password-reset/password-reset.repository.js';
import { PasswordResetService } from './password-reset/password-reset.service.js';
import { isPwnedPassword, PasswordService, PWNED_CHECK } from './password.service.js';

@Module({
  imports: [UsersModule],
  controllers: [AuthController, PasswordResetController],
  providers: [
    AuthService,
    PasswordService,
    LoginThrottle,
    PasswordResetService,
    PasswordResetRepository,
    { provide: LOCKOUT_NOTIFIER, useClass: MailLockoutNotifier },
    { provide: PWNED_CHECK, useValue: (password: string) => isPwnedPassword(password) },
  ],
  exports: [PasswordService],
})
export class AuthModule {}
