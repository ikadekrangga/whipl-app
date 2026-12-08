import type { Server } from 'node:http';

import type { INestApplication } from '@nestjs/common';

import type { Logger } from '../logger/logger.js';

export const SHUTDOWN_TIMEOUT_MS = 25_000;
/** How often keep-alive connections that became idle during shutdown are closed. */
const IDLE_SWEEP_MS = 100;

interface SignalSource {
  once(signal: NodeJS.Signals, listener: (signal: NodeJS.Signals) => void): unknown;
}

export interface GracefulShutdownOptions {
  timeoutMs?: number;
  signals?: NodeJS.Signals[];
  /** Injected in tests; defaults to the process. */
  source?: SignalSource;
  exit?: (code: number) => void;
}

/**
 * On SIGTERM/SIGINT: stop accepting connections, let in-flight requests finish, then exit
 * (SYSTEM_ARCHITECTURE.md §9.3). app.close() closes Fastify, which waits for running
 * requests, and then runs onApplicationShutdown hooks: close Prisma/Redis there, not in
 * onModuleDestroy (that runs before the HTTP server stops).
 * If closing takes longer than timeoutMs the process exits with code 1.
 */
export function installGracefulShutdown(
  app: INestApplication,
  logger: Logger,
  {
    timeoutMs = SHUTDOWN_TIMEOUT_MS,
    signals = ['SIGTERM', 'SIGINT'],
    source = process,
    exit = (code) => process.exit(code),
  }: GracefulShutdownOptions = {},
): void {
  let closing = false;
  const shutdown = (signal: NodeJS.Signals): void => {
    if (closing) return;
    closing = true;
    logger.info({ signal }, 'shutting down');
    const timer = setTimeout(() => {
      logger.error({ timeoutMs }, 'graceful shutdown timed out');
      exit(1);
    }, timeoutMs);
    timer.unref();
    // server.close() only drops connections that are idle at that moment. A keep-alive
    // connection whose request finishes later would keep the server open, so sweep.
    const server = app.getHttpServer() as Server;
    const sweep = setInterval(() => server.closeIdleConnections(), IDLE_SWEEP_MS);
    sweep.unref();
    const done = () => {
      clearTimeout(timer);
      clearInterval(sweep);
    };
    app.close().then(
      () => {
        done();
        logger.info('shutdown complete');
        exit(0);
      },
      (error: unknown) => {
        done();
        logger.error({ err: error }, 'shutdown failed');
        exit(1);
      },
    );
  };
  for (const signal of signals) source.once(signal, shutdown);
}
