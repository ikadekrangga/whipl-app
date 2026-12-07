import { createApp } from './app.factory.js';
import { getPort } from './infra/config/env.js';

const app = await createApp();
app.enableShutdownHooks();
await app.listen(getPort(), '0.0.0.0');
