import { createApp } from './app.factory.js';
import { EnvValidationError, loadEnv } from './infra/config/env.schema.js';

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
  const app = await createApp(env);
  app.enableShutdownHooks();
  await app.listen(env.PORT, '0.0.0.0');
}

await bootstrap();
