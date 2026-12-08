import { createHash, randomBytes } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';

import { AppError } from '../../../common/errors/app-error.js';
import { ENV } from '../../../infra/config/config.module.js';
import type { Env } from '../../../infra/config/env.schema.js';
import { TransactionRunner } from '../../../infra/prisma/transaction.js';
import { type AuditContext, AuditRepository } from '../../audit/audit.repository.js';
import { MailQueue } from '../../mail/mail.queue.js';
import { passwordResetEmail, RESET_TOKEN_TTL_MINUTES } from '../../mail/templates.js';
import { UsersRepository } from '../../users/users.repository.js';
import { PasswordService } from '../password.service.js';
import { SessionService } from '../session/session.service.js';
import { PasswordResetRepository } from './password-reset.repository.js';

const TOKEN_TTL_MS = RESET_TOKEN_TTL_MINUTES * 60_000;
export const RESET_TOKEN_RETENTION_MS = 24 * 60 * 60_000;

const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');

/** Forgot/reset password (SECURITY_GUIDELINES.md §3, API_SPECIFICATION.md §4.2). */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly tokens: PasswordResetRepository,
    private readonly users: UsersRepository,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly audit: AuditRepository,
    private readonly transactions: TransactionRunner,
    private readonly mail: MailQueue,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /**
   * Emails a reset link if the address belongs to an active account. The caller answers
   * 202 in every case, so the response does not reveal whether the account exists.
   */
  async requestReset(email: string, ctx: AuditContext): Promise<void> {
    const user = await this.users.findByEmail(email);
    if (user?.status !== 'active') return;

    const token = randomBytes(32).toString('base64url');
    const now = new Date();
    await this.transactions.run(async (tx) => {
      await this.tokens.create(
        {
          userId: user.id,
          tokenHash: sha256(token),
          expiresAt: new Date(now.getTime() + TOKEN_TTL_MS),
          requestIp: ctx.ip,
        },
        now,
        tx,
      );
      await this.audit.record(
        {
          ...ctx,
          actorId: user.id,
          action: 'auth.password_reset_requested',
          entityType: 'user',
          entityId: user.id,
        },
        tx,
      );
    });
    const link = `${this.env.APP_ORIGIN}/reset-password?token=${token}`;
    try {
      await this.mail.send(passwordResetEmail(user.email, user.displayName, link));
    } catch (error) {
      // Still 202: the user can ask again. The token is never logged.
      this.logger.warn(
        `reset email not queued (${error instanceof Error ? error.name : 'unknown'})`,
      );
    }
  }

  /** Sets a new password with a valid token, then signs the user out everywhere. */
  async reset(token: string, newPassword: string, ctx: AuditContext): Promise<void> {
    const weakness = await this.passwords.weakness(newPassword);
    if (weakness !== null) {
      throw new AppError('validation_failed', {
        detail: 'Beberapa field tidak valid.',
        errors: [{ path: 'newPassword', message: weakness }],
      });
    }
    const passwordHash = await this.passwords.hash(newPassword);
    const userId = await this.transactions.run(async (tx) => {
      const owner = await this.tokens.consume(sha256(token), new Date(), tx);
      if (owner === null) {
        throw new AppError('token_invalid', {
          detail: 'Tautan reset tidak valid, sudah dipakai, atau kedaluwarsa. Minta tautan baru.',
        });
      }
      await this.users.updatePassword(owner, passwordHash, tx);
      await this.audit.record(
        {
          ...ctx,
          actorId: owner,
          action: 'auth.password_reset',
          entityType: 'user',
          entityId: owner,
        },
        tx,
      );
      return owner;
    });
    await this.sessions.revokeAllForUser(userId);
  }
}
