import type { APIRequestContext } from '@playwright/test';

import { mailpitUrl } from '../../../playwright.config';

interface SearchResult {
  messages: { ID: string }[];
}

/** Waits for the newest email to `to` and returns its plain-text body. */
export async function waitForEmailText(
  request: APIRequestContext,
  to: string,
  timeoutMs = 20_000,
): Promise<string> {
  const query = encodeURIComponent(`to:"${to}"`);
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const search = await request.get(`${mailpitUrl}/api/v1/search?query=${query}`);
    const { messages } = (await search.json()) as SearchResult;
    const newest = messages[0];
    if (newest !== undefined) {
      const message = await request.get(`${mailpitUrl}/api/v1/message/${newest.ID}`);
      return ((await message.json()) as { Text: string }).Text;
    }
    if (Date.now() > deadline) throw new Error(`no email to ${to} within ${timeoutMs} ms`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

/** The reset link of a password-reset email, as a path on this site. */
export function resetPathFrom(text: string): string {
  const match = /\/reset-password\?token=[A-Za-z0-9_-]+/.exec(text);
  if (match === null) throw new Error('the email has no reset link');
  return match[0];
}
