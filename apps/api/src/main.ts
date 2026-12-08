import { createApp } from './app.factory.js';
import { EnvValidationError, loadEnv } from './infra/config/env.schema.js';
import { installGracefulShutdown } from './infra/shutdown/graceful-shutdown.js';

async function bootstrap(): Promise<void> {
  let env;
  try {
    env = loadEnv();
  } catch (error) {
    if (error instanceof EnvValidationError) {
      // Fail fast with variable names only; values are never printed.
      console.error(error.message);
      process.exitCode = 1;
      return;
    }
    throw error;
  }
  const { app, logger } = await createApp(env);
  installGracefulShutdown(app, logger);
  await app.listen(env.PORT, '0.0.0.0');
  logger.info({ port: env.PORT }, 'api listening');
}

await bootstrap();
