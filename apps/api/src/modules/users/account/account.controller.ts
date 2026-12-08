import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Inject,
  Patch,
  Post,
  Req,
  Res,
  UseInterceptors,
} from '@nestjs/common';
import {
  type AccountDelete,
  accountDeleteSchema,
  type PasswordChange,
  passwordChangeSchema,
  type ProfileUpdate,
  profileUpdateSchema,
  type UserResponse,
  userResponseSchema,
} from '@whipl/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { Roles } from '../../../common/decorators/roles.decorator.js';
import { actorOf } from '../../../common/http/audit-context.js';
import { NoStoreInterceptor } from '../../../common/http/no-store.interceptor.js';
import { ApiDoc } from '../../../common/openapi/api-doc.decorator.js';
import { RateLimit } from '../../../common/rate-limit/rate-limit.decorator.js';
import { byUser } from '../../../common/rate-limit/rate-limit.keys.js';
import { ZodPipe } from '../../../common/validation/zod.pipe.js';
import { ENV } from '../../../infra/config/config.module.js';
import type { Env } from '../../../infra/config/env.schema.js';
import { clearSessionCookie, serializeSessionCookie } from '../../auth/session/cookie.js';
import { AccountService } from './account.service.js';

/** Guessing the password through a stolen session: 5 tries per 15 minutes per user. */
const CONFIRM_LIMIT = ['password_confirm', 5, 15 * 60_000, byUser] as const;

/** API_SPECIFICATION.md §4.4: the signed-in user's own account. */
@Controller('me')
@Roles('learner')
@UseInterceptors(NoStoreInterceptor)
export class AccountController {
  constructor(
    private readonly account: AccountService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Patch('profile')
  @ApiDoc({
    summary: 'Mengubah nama tampilan',
    body: profileUpdateSchema,
    status: 200,
    response: userResponseSchema,
    session: true,
    csrf: true,
    errors: ['validation_failed'],
  })
  async updateProfile(
    @Req() request: FastifyRequest,
    @Body(new ZodPipe(profileUpdateSchema)) body: ProfileUpdate,
  ): Promise<UserResponse> {
    return { user: await this.account.updateProfile(actorOf(request), body.displayName) };
  }

  @Post('password')
  @HttpCode(204)
  @RateLimit(...CONFIRM_LIMIT)
  @ApiDoc({
    summary: 'Mengganti password; sesi lain dicabut, sesi ini mendapat id baru',
    body: passwordChangeSchema,
    status: 204,
    response: null,
    session: true,
    csrf: true,
    errors: ['validation_failed', 'rate_limited'],
  })
  async changePassword(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body(new ZodPipe(passwordChangeSchema)) body: PasswordChange,
  ): Promise<void> {
    const actor = actorOf(request);
    await this.account.changePassword(actor, body);
    const { sid } = await this.account.renewSession(actor);
    void reply.header('set-cookie', serializeSessionCookie(sid, this.env));
  }

  @Delete()
  @HttpCode(204)
  @RateLimit(...CONFIRM_LIMIT)
  @ApiDoc({
    summary: 'Menghapus akun beserta semua sesinya',
    body: accountDeleteSchema,
    status: 204,
    response: null,
    session: true,
    csrf: true,
    errors: ['validation_failed', 'last_admin', 'rate_limited'],
  })
  async delete(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body(new ZodPipe(accountDeleteSchema)) body: AccountDelete,
  ): Promise<void> {
    await this.account.deleteAccount(actorOf(request), body.password);
    void reply.header('set-cookie', clearSessionCookie(this.env));
  }
}
