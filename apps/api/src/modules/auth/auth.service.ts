import { Injectable, Logger } from '@nestjs/common';
import type { LoginRequest, PublicUser, RegisterRequest } from '@whipl/shared';

import { AppError } from '../../common/errors/app-error.js';
import { TransactionRunner } from '../../infra/prisma/transaction.js';
import { type AuditContext, AuditRepository } from '../audit/audit.repository.js';
import { UsersRepository } from '../users/users.repository.js';
import { toPublicUser, UsersService } from '../users/users.service.js';
import { LoginThrottle } from './login-throttle.js';
import { PasswordService } from './password.service.js';
import {
  type ClientInfo,
  type CreatedSession,
  type SessionOwner,
  SessionService,
} from './session/session.service.js';

/** The caller of an auth endpoint: current session id plus audit details. */
export interface AuthContext extends AuditContext {
  sid: string | null;
}

export interface SignedIn {
  user: PublicUser;
  session: CreatedSession;
}

const REGISTER_CONFLICT = 'Tidak dapat mendaftar dengan email ini.';

/** Register, login, logout (API_SPECIFICATION.md §4.2, SECURITY_GUIDELINES.md §2–4). */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly users: UsersRepository,
    private readonly usersService: UsersService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly audit: AuditRepository,
    private readonly transactions: TransactionRunner,
    private readonly throttle: LoginThrottle,
  ) {}

  /** The current session's id, creating an anonymous session to bind a CSRF token to. */
  async ensureSession(ctx: AuthContext): Promise<{ sid: string; created: boolean }> {
    if (ctx.sid !== null) return { sid: ctx.sid, created: false };
    const { sid } = await this.sessions.create(null, this.client(ctx));
    return { sid, created: true };
  }

  async register(input: RegisterRequest, ctx: AuthContext): Promise<SignedIn> {
    const weakness = await this.passwords.weakness(input.password);
    if (weakness !== null) {
      throw new AppError('validation_failed', {
        detail: 'Beberapa field tidak valid.',
        errors: [{ path: 'password', message: weakness }],
      });
    }
    if ((await this.users.findByEmail(input.email)) !== null) {
      throw new AppError('conflict', { detail: REGISTER_CONFLICT });
    }
    const passwordHash = await this.passwords.hash(input.password);
    const user = await this.transactions.run(async (tx) => {
      const created = await this.users.create(
        { email: input.email, displayName: input.displayName, passwordHash },
        tx,
      );
      // A concurrent registration with the same email won the race.
      if (created === null) throw new AppError('conflict', { detail: REGISTER_CONFLICT });
      await this.audit.record(
        {
          ...this.auditFields(ctx),
          actorId: created.id,
          action: 'auth.register',
          entityId: created.id,
        },
        tx,
      );
      return created;
    });
    return { user: toPublicUser(user), session: await this.startSession(user, ctx) };
  }

  async login(input: LoginRequest, ctx: AuthContext): Promise<SignedIn> {
    const ip = ctx.ip ?? 'unknown';
    await this.throttle.assertAllowed(input.email, ip);
    const user = await this.users.findByEmail(input.email);
    // Always one Argon2 verification, also for unknown emails (dummy hash).
    const valid = await this.passwords.verify(user?.passwordHash ?? null, input.password);
    if (user === null || !valid) {
      this.recordFailedLogin(
        ctx,
        input.email,
        user?.id ?? null,
        user === null ? 'unknown_email' : 'wrong_password',
      );
      await this.throttle.recordFailure(input.email, ip);
      throw new AppError('invalid_credentials', { detail: 'Email atau password salah.' });
    }
    if (user.status !== 'active') {
      this.recordFailedLogin(ctx, input.email, user.id, 'account_disabled');
      throw new AppError('account_disabled', { detail: 'Akun ini dinonaktifkan.' });
    }
    await this.throttle.recordSuccess(input.email, ip);
    await this.transactions.run(async (tx) => {
      await this.users.recordLogin(user.id, new Date(), tx);
      await this.audit.record(
        {
          ...this.auditFields(ctx),
          actorId: user.id,
          action: 'auth.login_success',
          entityId: user.id,
        },
        tx,
      );
    });
    return { user: toPublicUser(user), session: await this.startSession(user, ctx) };
  }

  /** The signed-in, still active user; otherwise the session is dropped and 401 follows. */
  async me(userId: string, ctx: AuthContext): Promise<PublicUser> {
    const user = await this.usersService.findActive(userId);
    if (user === null) {
      if (ctx.sid !== null) await this.sessions.revoke(ctx.sid);
      throw new AppError('unauthenticated');
    }
    return toPublicUser(user);
  }

  async logout(userId: string, ctx: AuthContext): Promise<void> {
    if (ctx.sid !== null) await this.sessions.revoke(ctx.sid);
    await this.audit.record({
      ...this.auditFields(ctx),
      actorId: userId,
      action: 'auth.logout',
      entityId: userId,
    });
  }

  async logoutAll(userId: string, ctx: AuthContext): Promise<void> {
    const revoked = await this.sessions.revokeAllForUser(userId);
    await this.audit.record({
      ...this.auditFields(ctx),
      actorId: userId,
      action: 'auth.logout_all',
      entityId: userId,
      metadata: { sessions: revoked },
    });
  }

  /** New session id on every sign-in (no session fixation); the old one stops working. */
  private async startSession(
    user: { id: string; role: NonNullable<SessionOwner>['role'] },
    ctx: AuthContext,
  ): Promise<CreatedSession> {
    const owner = { userId: user.id, role: user.role };
    const client = this.client(ctx);
    const rotated = ctx.sid === null ? null : await this.sessions.rotate(ctx.sid, owner, client);
    return rotated ?? (await this.sessions.create(owner, client));
  }

  /** Failed logins are audited outside the request's critical path (§12: asynchronous). */
  private recordFailedLogin(
    ctx: AuthContext,
    email: string,
    userId: string | null,
    reason: string,
  ): void {
    this.audit
      .record({
        ...this.auditFields(ctx),
        actorId: userId,
        action: 'auth.login_failed',
        entityId: userId,
        metadata: { email, reason },
      })
      .catch((error: unknown) => {
        this.logger.warn(
          `audit auth.login_failed not written (${error instanceof Error ? error.name : 'unknown'})`,
        );
      });
  }

  private auditFields(ctx: AuthContext): AuditContext & { entityType: 'user' } {
    return { ip: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId, entityType: 'user' };
  }

  private client(ctx: AuthContext): ClientInfo {
    return { ip: ctx.ip ?? undefined, userAgent: ctx.userAgent ?? undefined };
  }
}
