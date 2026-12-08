import { Inject, Injectable, Logger } from '@nestjs/common';

import { hashEmail } from '../../common/rate-limit/rate-limit.keys.js';
import {
  rateLimited,
  type RateLimitRule,
  RateLimitService,
} from '../../common/rate-limit/rate-limit.service.js';
import { RedisService } from '../../infra/redis/redis.service.js';
import { MailQueue } from '../mail/mail.queue.js';
import { accountLockedEmail } from '../mail/templates.js';
import { UsersRepository } from '../users/users.repository.js';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/** SECURITY_GUIDELINES.md §3: 5 failures per (email + IP) in 15 minutes → 429. */
export const LOGIN_FAILURES_PER_EMAIL_IP: RateLimitRule = {
  scope: 'login_fail',
  limit: 5,
  windowMs: 15 * MINUTE_MS,
};
/** 20 failures per email from any IP in 1 hour → the email is locked for 1 hour. */
export const LOGIN_FAILURES_PER_EMAIL: RateLimitRule = {
  scope: 'login_fail_email',
  limit: 20,
  windowMs: HOUR_MS,
};
export const LOCKOUT_MS = HOUR_MS;

/** Told when an email gets locked, so its owner can be warned. */
export interface LockoutNotifier {
  accountLocked(email: string, until: Date): Promise<void>;
}
export const LOCKOUT_NOTIFIER = Symbol('LOCKOUT_NOTIFIER');

/** Emails the owner of a locked account; unknown emails get nothing (no enumeration). */
@Injectable()
export class MailLockoutNotifier implements LockoutNotifier {
  constructor(
    private readonly users: UsersRepository,
    private readonly mail: MailQueue,
  ) {}

  async accountLocked(email: string, until: Date): Promise<void> {
    const user = await this.users.findByEmail(email);
    if (user === null) return;
    await this.mail.send(accountLockedEmail(user.email, user.displayName, until));
  }
}

const lockKey = (email: string): string => `lock:login:${hashEmail(email)}`;

/** Brute-force protection for POST /auth/login: only failed attempts count. */
@Injectable()
export class LoginThrottle {
  private readonly logger = new Logger(LoginThrottle.name);

  constructor(
    private readonly limits: RateLimitService,
    private readonly redis: RedisService,
    @Inject(LOCKOUT_NOTIFIER) private readonly notifier: LockoutNotifier,
  ) {}

  /** Before checking the password: 429 if the email is locked or this email+IP has 5 failures. */
  async assertAllowed(email: string, ip: string): Promise<void> {
    const [lockTtl, perEmailIp] = await Promise.all([
      this.redis.pttl(lockKey(email)),
      this.limits.peek(LOGIN_FAILURES_PER_EMAIL_IP, `${hashEmail(email)}:${ip}`),
    ]);
    if (lockTtl > 0) throw rateLimited(lockTtl);
    if (!perEmailIp.allowed) throw rateLimited(perEmailIp.retryAfterMs);
  }

  /** After a failed attempt: count it, and lock the email on its 20th failure in an hour. */
  async recordFailure(email: string, ip: string): Promise<void> {
    const [, perEmail] = await Promise.all([
      this.limits.hit(LOGIN_FAILURES_PER_EMAIL_IP, `${hashEmail(email)}:${ip}`),
      this.limits.hit(LOGIN_FAILURES_PER_EMAIL, hashEmail(email)),
    ]);
    if (perEmail.allowed && perEmail.count < LOGIN_FAILURES_PER_EMAIL.limit) return;
    // NX: the lock (and the notification) happens once, not on every later failure.
    const locked = await this.redis.set(lockKey(email), '1', 'PX', LOCKOUT_MS, 'NX');
    if (locked === 'OK') {
      this.logger.warn('login lockout triggered');
      this.notifier.accountLocked(email, new Date(Date.now() + LOCKOUT_MS)).catch(() => {
        this.logger.warn('lockout notification failed');
      });
    }
  }

  /** After a successful login: the email+IP failure count starts over. */
  async recordSuccess(email: string, ip: string): Promise<void> {
    await this.limits.reset(LOGIN_FAILURES_PER_EMAIL_IP, `${hashEmail(email)}:${ip}`);
  }
}
