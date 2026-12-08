import { Module } from '@nestjs/common';

import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { isPwnedPassword, PasswordService, PWNED_CHECK } from './password.service.js';

@Module({
  imports: [UsersModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordService,
    { provide: PWNED_CHECK, useValue: (password: string) => isPwnedPassword(password) },
  ],
})
export class AuthModule {}
