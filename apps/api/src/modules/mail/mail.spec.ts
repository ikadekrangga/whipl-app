import { describe, expect, it, vi } from 'vitest';

import { MAIL_JOB_OPTIONS } from './mail.queue.js';
import { createMailTransport } from './mail.transport.js';
import { accountLockedEmail, escapeHtml, passwordResetEmail } from './templates.js';

describe('mail templates', () => {
  it('reset email: text and HTML carry the link; names are escaped in HTML', () => {
    const link = 'https://whipl.test/reset-password?token=abc_DEF-123';
    const mail = passwordResetEmail('a@b.co', '<b>Kadek</b>', link);
    expect(mail.to).toBe('a@b.co');
    expect(mail.text).toContain(link);
    expect(mail.text).toContain('30 menit');
    expect(mail.html).toContain(`href="${link}"`);
    expect(mail.html).toContain('&lt;b&gt;Kadek&lt;/b&gt;');
    expect(mail.html).not.toContain('<b>Kadek</b>');
  });

  it('lockout email states until when (WIB)', () => {
    const mail = accountLockedEmail('a@b.co', 'Kadek', new Date('2026-12-08T05:00:00Z'));
    expect(mail.text).toMatch(/12\.00 WIB|12:00 WIB/);
  });

  it('escapeHtml covers the five HTML metacharacters', () => {
    expect(escapeHtml(`&<>"'`)).toBe('&amp;&lt;&gt;&quot;&#39;');
  });
});

describe('MAIL_JOB_OPTIONS', () => {
  it('retries 5 times with exponential backoff and does not keep finished jobs', () => {
    expect(MAIL_JOB_OPTIONS).toMatchObject({
      attempts: 5,
      backoff: { type: 'exponential' },
      removeOnComplete: true,
    });
  });
});

describe('createMailTransport', () => {
  const message = { to: 'a@b.co', subject: 'S', text: 'T', html: '<p>H</p>' };
  const resendEnv = {
    MAIL_PROVIDER: 'resend' as const,
    MAIL_FROM: 'Whipl <noreply@whipl.test>',
    MAIL_API_KEY: 're_test_key',
    SMTP_URL: undefined,
  };

  it('resend: posts the message with the API key', async () => {
    const fetchImpl = vi.fn<typeof fetch>(() => Promise.resolve(new Response('{}')));
    await createMailTransport(resendEnv, fetchImpl).send(message);
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe('https://api.resend.com/emails');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer re_test_key');
    expect(JSON.parse(String(init?.body))).toEqual({
      from: 'Whipl <noreply@whipl.test>',
      to: ['a@b.co'],
      subject: 'S',
      text: 'T',
      html: '<p>H</p>',
    });
  });

  it('resend: throws on an error status (the queue retries), without the response body', async () => {
    const fetchImpl = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response('secret details', { status: 503 })),
    );
    const sending = createMailTransport(resendEnv, fetchImpl).send(message);
    await expect(sending).rejects.toThrow('Resend responded 503');
    await expect(sending).rejects.not.toThrow('secret');
  });

  it('refuses an unconfigured provider', () => {
    expect(() =>
      createMailTransport({ ...resendEnv, MAIL_PROVIDER: 'ses', MAIL_API_KEY: undefined }),
    ).toThrow('mail provider ses is not configured');
  });
});
