import { Body, Controller, Get, Header, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import {
  type CsrfResponse,
  csrfResponseSchema,
  type LoginRequest,
  loginRequestSchema,
  type RegisterRequest,
  registerRequestSchema,
  type UserResponse,
  userResponseSchema,
} from '@whipl/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { Public } from '../../common/decorators/public.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator.js';
import { byIp } from '../../common/rate-limit/rate-limit.keys.js';
import { AppError } from '../../common/errors/app-error.js';
import { ApiDoc } from '../../common/openapi/api-doc.decorator.js';
import { csrfTokenFor } from '../../common/security/csrf-token.js';
import { ZodPipe } from '../../common/validation/zod.pipe.js';
import { ENV } from '../../infra/config/config.module.js';
import type { Env } from '../../infra/config/env.schema.js';
import { type AuthContext, AuthService } from './auth.service.js';
import { clearSessionCookie, serializeSessionCookie } from './session/cookie.js';

function contextOf(request: FastifyRequest): AuthContext {
  return {
    sid: request.session.sid,
    ip: request.ip,
    userAgent: request.headers['user-agent'] ?? null,
    requestId: request.id,
  };
}

/** The signed-in user's id; routes using it are @Roles(...), so null means a bug → 401. */
function requireUserId(request: FastifyRequest): string {
  const { userId } = request.session;
  if (userId === null) throw new AppError('unauthenticated');
  return userId;
}

/** API_SPECIFICATION.md §4.2. Responses carry session data: never cached. */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Get('csrf')
  @Public()
  @Header('Cache-Control', 'no-store')
  @ApiDoc({
    summary: 'Token CSRF untuk sesi ini (membuat sesi anonim bila belum ada)',
    status: 200,
    response: csrfResponseSchema,
  })
  async csrf(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<CsrfResponse> {
    const { sid, created } = await this.auth.ensureSession(contextOf(request));
    if (created) void reply.header('set-cookie', serializeSessionCookie(sid, this.env));
    return { csrfToken: csrfTokenFor(sid, this.env.CSRF_SECRET) };
  }

  @Post('register')
  @Public()
  // API_SPECIFICATION.md §5: 5 registrations per hour per IP.
  @RateLimit('register', 5, 60 * 60_000, byIp)
  @HttpCode(201)
  @Header('Cache-Control', 'no-store')
  @ApiDoc({
    summary: 'Mendaftar akun learner dan langsung masuk',
    body: registerRequestSchema,
    status: 201,
    response: userResponseSchema,
    csrf: true,
    errors: ['conflict', 'validation_failed', 'csrf_invalid', 'rate_limited'],
  })
  async register(
    @Body(new ZodPipe(registerRequestSchema)) body: RegisterRequest,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<UserResponse> {
    const { user, session } = await this.auth.register(body, contextOf(request));
    void reply.header('set-cookie', serializeSessionCookie(session.sid, this.env));
    return { user };
  }

  @Post('login')
  @Public()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiDoc({
    summary: 'Masuk dengan email dan password',
    body: loginRequestSchema,
    status: 200,
    response: userResponseSchema,
    csrf: true,
    errors: [
      'invalid_credentials',
      'account_disabled',
      'validation_failed',
      'csrf_invalid',
      'rate_limited',
    ],
  })
  async login(
    @Body(new ZodPipe(loginRequestSchema)) body: LoginRequest,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<UserResponse> {
    const { user, session } = await this.auth.login(body, contextOf(request));
    void reply.header('set-cookie', serializeSessionCookie(session.sid, this.env));
    return { user };
  }

  @Post('logout')
  @Roles('learner')
  @HttpCode(204)
  @ApiDoc({
    summary: 'Keluar: menghapus sesi ini di server',
    status: 204,
    response: null,
    session: true,
    csrf: true,
    errors: ['unauthenticated', 'csrf_invalid'],
  })
  async logout(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    await this.auth.logout(requireUserId(request), contextOf(request));
    void reply.header('set-cookie', clearSessionCookie(this.env));
  }

  @Post('logout-all')
  @Roles('learner')
  @HttpCode(204)
  @ApiDoc({
    summary: 'Keluar dari semua perangkat',
    status: 204,
    response: null,
    session: true,
    csrf: true,
    errors: ['unauthenticated', 'csrf_invalid'],
  })
  async logoutAll(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    await this.auth.logoutAll(requireUserId(request), contextOf(request));
    void reply.header('set-cookie', clearSessionCookie(this.env));
  }

  @Get('me')
  @Roles('learner')
  @Header('Cache-Control', 'no-store')
  @ApiDoc({
    summary: 'Pengguna yang sedang masuk',
    status: 200,
    response: userResponseSchema,
    session: true,
    errors: ['unauthenticated'],
  })
  async me(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<UserResponse> {
    try {
      return { user: await this.auth.me(requireUserId(request), contextOf(request)) };
    } catch (error) {
      // Signed out (or account gone): the browser should drop the cookie as well.
      if (request.session.userId !== null)
        void reply.header('set-cookie', clearSessionCookie(this.env));
      throw error;
    }
  }
}
