import { Body, Controller, Header, HttpCode, Post, Req } from '@nestjs/common';
import {
  type ForgotPasswordRequest,
  forgotPasswordRequestSchema,
  type ForgotPasswordResponse,
  forgotPasswordResponseSchema,
  type ResetPasswordRequest,
  resetPasswordRequestSchema,
} from '@whipl/shared';
import type { FastifyRequest } from 'fastify';

import { Public } from '../../../common/decorators/public.decorator.js';
import { ApiDoc } from '../../../common/openapi/api-doc.decorator.js';
import { RateLimit } from '../../../common/rate-limit/rate-limit.decorator.js';
import { byEmail, byIp } from '../../../common/rate-limit/rate-limit.keys.js';
import { ZodPipe } from '../../../common/validation/zod.pipe.js';
import type { AuditContext } from '../../audit/audit.repository.js';
import { PasswordResetService } from './password-reset.service.js';

const HOUR_MS = 60 * 60_000;

/** Same answer for every email (US-10 AC1). */
const FORGOT_RESPONSE: ForgotPasswordResponse = {
  message: 'Jika email tersebut terdaftar, tautan reset password sudah dikirim.',
};

function auditContext(request: FastifyRequest): AuditContext {
  return {
    ip: request.ip,
    userAgent: request.headers['user-agent'] ?? null,
    requestId: request.id,
  };
}

/** API_SPECIFICATION.md §4.2: password forgot/reset. */
@Controller('auth/password')
export class PasswordResetController {
  constructor(private readonly resets: PasswordResetService) {}

  @Post('forgot')
  @Public()
  @HttpCode(202)
  @Header('Cache-Control', 'no-store')
  // API_SPECIFICATION.md §5: 3 per hour per email, 10 per hour per IP.
  @RateLimit('forgot_email', 3, HOUR_MS, byEmail)
  @RateLimit('forgot_ip', 10, HOUR_MS, byIp)
  @ApiDoc({
    summary: 'Meminta tautan reset password (selalu 202)',
    body: forgotPasswordRequestSchema,
    status: 202,
    response: forgotPasswordResponseSchema,
    csrf: true,
    errors: ['validation_failed', 'csrf_invalid', 'rate_limited'],
  })
  async forgot(
    @Body(new ZodPipe(forgotPasswordRequestSchema)) body: ForgotPasswordRequest,
    @Req() request: FastifyRequest,
  ): Promise<ForgotPasswordResponse> {
    await this.resets.requestReset(body.email, auditContext(request));
    return FORGOT_RESPONSE;
  }

  @Post('reset')
  @Public()
  @HttpCode(204)
  @ApiDoc({
    summary: 'Mengganti password dengan token reset; semua sesi dicabut',
    body: resetPasswordRequestSchema,
    status: 204,
    response: null,
    csrf: true,
    errors: ['token_invalid', 'validation_failed', 'csrf_invalid'],
  })
  async reset(
    @Body(new ZodPipe(resetPasswordRequestSchema)) body: ResetPasswordRequest,
    @Req() request: FastifyRequest,
  ): Promise<void> {
    await this.resets.reset(body.token, body.newPassword, auditContext(request));
  }
}
