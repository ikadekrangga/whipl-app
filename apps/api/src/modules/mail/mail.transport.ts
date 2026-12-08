import { createTransport as createSmtpTransport } from 'nodemailer';

import type { Env } from '../../infra/config/env.schema.js';

/** A rendered email. The body may contain secrets (reset links): never log it. */
export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Delivers one message or throws (the queue retries). */
export interface MailTransport {
  send(message: MailMessage): Promise<void>;
  close(): void;
}

const RESEND_URL = 'https://api.resend.com/emails';
const RESEND_TIMEOUT_MS = 10_000;

/** SMTP (development and local-prod: Mailpit). */
function smtpTransport(smtpUrl: string, from: string): MailTransport {
  const transporter = createSmtpTransport(smtpUrl);
  return {
    async send(message) {
      await transporter.sendMail({ from, ...message });
    },
    close: () => transporter.close(),
  };
}

/** Resend HTTP API, without an SDK. */
function resendTransport(apiKey: string, from: string, fetchImpl: typeof fetch): MailTransport {
  return {
    async send(message) {
      const response = await fetchImpl(RESEND_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, ...message, to: [message.to] }),
        signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
      });
      // Status only: the response may echo the message.
      if (!response.ok) throw new Error(`Resend responded ${response.status}`);
    },
    close: () => undefined,
  };
}

/** The transport for MAIL_PROVIDER (ses is refused by the env schema until implemented). */
export function createMailTransport(
  env: Pick<Env, 'MAIL_PROVIDER' | 'MAIL_FROM' | 'MAIL_API_KEY' | 'SMTP_URL'>,
  fetchImpl: typeof fetch = fetch,
): MailTransport {
  if (env.MAIL_PROVIDER === 'smtp' && env.SMTP_URL !== undefined) {
    return smtpTransport(env.SMTP_URL, env.MAIL_FROM);
  }
  if (env.MAIL_PROVIDER === 'resend' && env.MAIL_API_KEY !== undefined) {
    return resendTransport(env.MAIL_API_KEY, env.MAIL_FROM, fetchImpl);
  }
  throw new Error(`mail provider ${env.MAIL_PROVIDER} is not configured`);
}
