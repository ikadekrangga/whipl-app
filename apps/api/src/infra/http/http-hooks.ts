import type { FastifyInstance } from 'fastify';

import { REQUEST_ID_HEADER } from '../../common/http/request-id.js';
import type { Logger } from '../logger/logger.js';
import type { HttpMetrics } from '../metrics/http-metrics.js';

/**
 * Request id header, access log and request metrics as Fastify hooks, so they also cover
 * requests that never reach a Nest handler (unknown routes, guard and body parser errors).
 */
export function registerHttpHooks(
  fastify: FastifyInstance,
  { logger, metrics }: { logger: Logger; metrics: HttpMetrics },
): void {
  fastify.addHook('onRequest', async (request, reply) => {
    reply.header(REQUEST_ID_HEADER, request.id);
  });

  fastify.addHook('onResponse', async (request, reply) => {
    const route = request.routeOptions.url ?? 'unmatched';
    const status = reply.statusCode;
    const durationMs = Math.round(reply.elapsedTime * 100) / 100;
    metrics.observe(request.method, route, status, reply.elapsedTime / 1000);
    const level = status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info';
    logger[level](
      { requestId: request.id, method: request.method, route, status, durationMs },
      'request completed',
    );
  });
}
