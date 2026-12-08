import type { MailMessage } from './mail.transport.js';

// Plain text + simple HTML templates in Indonesian. Every value is escaped in the HTML.

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

function layout(paragraphs: string[]): string {
  const body = paragraphs.map((p) => `<p>${p}</p>`).join('\n');
  return `<!doctype html>
<html lang="id"><body style="font-family:system-ui,sans-serif;line-height:1.5;color:#111">
${body}
<p style="color:#666;font-size:12px">Email ini dikirim otomatis oleh Whipl. Jangan membalas email ini.</p>
</body></html>`;
}

const formatTime = (date: Date): string =>
  new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(date);

export const RESET_TOKEN_TTL_MINUTES = 30;

export function passwordResetEmail(to: string, displayName: string, link: string): MailMessage {
  return {
    to,
    subject: 'Reset password akun Whipl',
    text: [
      `Halo ${displayName},`,
      '',
      'Kami menerima permintaan untuk mereset password akun Whipl kamu.',
      `Buka tautan ini dalam ${RESET_TOKEN_TTL_MINUTES} menit untuk membuat password baru:`,
      link,
      '',
      'Tautan hanya bisa dipakai sekali. Jika kamu tidak meminta reset, abaikan email ini;',
      'password kamu tidak berubah.',
    ].join('\n'),
    html: layout([
      `Halo ${escapeHtml(displayName)},`,
      'Kami menerima permintaan untuk mereset password akun Whipl kamu.',
      `Buka tautan berikut dalam ${RESET_TOKEN_TTL_MINUTES} menit untuk membuat password baru:<br><a href="${escapeHtml(link)}">Reset password</a>`,
      'Tautan hanya bisa dipakai sekali. Jika kamu tidak meminta reset, abaikan email ini; password kamu tidak berubah.',
    ]),
  };
}

export function accountLockedEmail(to: string, displayName: string, until: Date): MailMessage {
  const time = formatTime(until);
  return {
    to,
    subject: 'Login ke akun Whipl dikunci sementara',
    text: [
      `Halo ${displayName},`,
      '',
      'Ada terlalu banyak percobaan login yang gagal ke akun Whipl kamu, jadi login',
      `dikunci sementara sampai ${time} WIB.`,
      '',
      'Jika itu bukan kamu, sebaiknya reset password lewat halaman "Lupa password".',
    ].join('\n'),
    html: layout([
      `Halo ${escapeHtml(displayName)},`,
      `Ada terlalu banyak percobaan login yang gagal ke akun Whipl kamu, jadi login dikunci sementara sampai ${escapeHtml(time)} WIB.`,
      'Jika itu bukan kamu, sebaiknya reset password lewat halaman "Lupa password".',
    ]),
  };
}
