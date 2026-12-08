import { createHash } from 'node:crypto';

import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { map, type Observable } from 'rxjs';

/** API_SPECIFICATION.md §1: public endpoints are cached by the CDN, revalidated by the browser. */
export const PUBLIC_CACHE_CONTROL = 'public, max-age=0, s-maxage=60';

/** Strong ETag: SHA-256 of the JSON body. */
export const etagOf = (body: string): string =>
  `"${createHash('sha256').update(body).digest('base64url')}"`;

/** RFC 9110 If-None-Match: "*" or a list of (weak or strong) tags, compared weakly. */
export function matchesIfNoneMatch(header: string | undefined, etag: string): boolean {
  if (header === undefined) return false;
  if (header.trim() === '*') return true;
  return header.split(',').some((tag) => tag.trim().replace(/^W\//, '') === etag);
}

/**
 * For public GET routes: adds Cache-Control and an ETag to successful responses. The 304 for a
 * matching If-None-Match is sent by the onSend hook (registerHttpHooks), because Nest sets the
 * route's status code after interceptors run.
 */
@Injectable()
export class PublicCacheInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const reply = context.switchToHttp().getResponse<FastifyReply>();
    return next.handle().pipe(
      map((body: unknown) => {
        void reply
          .header('Cache-Control', PUBLIC_CACHE_CONTROL)
          .header('ETag', etagOf(JSON.stringify(body)));
        return body;
      }),
    );
  }
}
