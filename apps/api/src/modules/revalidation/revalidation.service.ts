import { setTimeout as sleep } from 'node:timers/promises';

import { Inject, Injectable, Logger } from '@nestjs/common';
import type { RevalidateRequest } from '@whipl/shared';

import { ENV } from '../../infra/config/config.module.js';
import type { Env } from '../../infra/config/env.schema.js';

/** Next.js cache tags and paths to refresh (API_SPECIFICATION.md §4.6). */
export type RevalidationRequest = RevalidateRequest;

export const REVALIDATE_ATTEMPTS = 3;
const TIMEOUT_MS = 2_000;
const BACKOFF_MS = 250;

/**
 * Asks the web server to revalidate pages after content changes. Called after the
 * transaction committed; failures are logged and never fail the write (the public pages
 * still refresh within s-maxage).
 */
@Injectable()
export class RevalidationService {
  private readonly logger = new Logger(RevalidationService.name);

  constructor(@Inject(ENV) private readonly env: Env) {}

  /** Fire and forget. */
  trigger(request: RevalidationRequest): void {
    void this.send(request);
  }

  /** true when the web server accepted the request within REVALIDATE_ATTEMPTS tries. */
  async send(request: RevalidationRequest): Promise<boolean> {
    const base = this.env.WEB_INTERNAL_URL;
    if (base === undefined) return false;
    for (let attempt = 1; attempt <= REVALIDATE_ATTEMPTS; attempt += 1) {
      try {
        const response = await fetch(new URL('/api/revalidate', base), {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-revalidate-secret': this.env.REVALIDATE_SECRET,
          },
          body: JSON.stringify(request),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (response.ok) return true;
      } catch {
        // Network error or timeout: retry.
      }
      if (attempt < REVALIDATE_ATTEMPTS) await sleep(BACKOFF_MS * attempt);
    }
    // Tags only: they name content, not users or secrets.
    this.logger.warn(
      `revalidation failed after ${REVALIDATE_ATTEMPTS} attempts (${request.tags.join(', ')})`,
    );
    return false;
  }
}
