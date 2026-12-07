// The only place that reads process.env (CLAUDE.md §4). Replaced by the zod env schema in T2.1.
const DEFAULT_PORT = 4000;

export function getPort(): number {
  const port = Number(process.env['PORT'] ?? DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }
  return port;
}
