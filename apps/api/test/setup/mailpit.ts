// Mailpit for integration tests: the dev stack's instance locally (compose.dev.yml), a
// service container in CI. Override with TEST_SMTP_URL / TEST_MAILPIT_URL.
export const SMTP_URL = process.env.TEST_SMTP_URL ?? 'smtp://127.0.0.1:1025';
const API_URL = process.env.TEST_MAILPIT_URL ?? 'http://127.0.0.1:8025';

export interface ReceivedEmail {
  ID: string;
  Subject: string;
  Text: string;
  HTML: string;
}

interface SearchResult {
  messages: { ID: string; Subject: string }[];
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`);
  if (!res.ok) throw new Error(`Mailpit ${path} responded ${res.status}`);
  return (await res.json()) as T;
}

/** Summaries of every email sent to `to`, newest first. */
export async function emailsTo(to: string): Promise<SearchResult['messages']> {
  const query = encodeURIComponent(`to:"${to}"`);
  return (await getJson<SearchResult>(`/api/v1/search?query=${query}`)).messages;
}

/** Waits until `count` emails to `to` arrived and returns the newest one in full. */
export async function waitForEmail(
  to: string,
  count = 1,
  timeoutMs = 15_000,
): Promise<ReceivedEmail> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const messages = await emailsTo(to);
    const newest = messages[0];
    if (messages.length >= count && newest !== undefined) {
      return getJson<ReceivedEmail>(`/api/v1/message/${newest.ID}`);
    }
    if (Date.now() > deadline)
      throw new Error(`no email #${count} to ${to} within ${timeoutMs} ms`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}
