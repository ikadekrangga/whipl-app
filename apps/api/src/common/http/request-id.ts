import type { IncomingMessage } from 'node:http';

import { uuidv7 } from '@whipl/shared';

export const REQUEST_ID_HEADER = 'x-request-id';

// Nginx sends $request_id (32 hex chars). Anything else from outside is not trusted as-is:
// it ends up in logs, so only short, plain tokens are accepted.
const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{8,128}$/;

/** Fastify `genReqId`: reuse a safe X-Request-Id from the proxy, otherwise a new UUID v7. */
export function requestIdFor(request: IncomingMessage): string {
  const incoming = request.headers[REQUEST_ID_HEADER];
  return typeof incoming === 'string' && SAFE_REQUEST_ID.test(incoming) ? incoming : uuidv7();
}
