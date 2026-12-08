// Liveness probe for the container HEALTHCHECK (DEPLOYMENT_GUIDE.md §4).
export const dynamic = 'force-dynamic';

export function GET(): Response {
  return Response.json({ status: 'ok' });
}
