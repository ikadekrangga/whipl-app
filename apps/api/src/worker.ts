import { EnvValidationError, loadEnv } from './infra/config/env.schema.js';
import { createLogger } from './infra/logger/logger.js';
import { startWorker } from './worker-runtime.js';

/** Worker entrypoint: `node dist/worker.js` (same image as the API, no HTTP port). */
async function bootstrap(): Promise<void> {
  let env;
  try {
    env = loadEnv();
  } catch (error) {
    if (error instanceof EnvValidationError) {
      console.error(error.message);
      process.exitCode = 1;
      return;
    }
    throw error;
  }
  const logger = createLogger(env);
  const worker = await startWorker(env, logger);

  let closing = false;
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => {
      if (closing) return;
      closing = true;
      logger.info({ signal }, 'worker shutting down');
      // Lets the running jobs finish; BullMQ puts unfinished ones back on the queue.
      worker.close().then(
        () => process.exit(0),
        (error: unknown) => {
          logger.error({ err: error }, 'worker shutdown failed');
          process.exit(1);
        },
      );
    });
  }
}

await bootstrap();
