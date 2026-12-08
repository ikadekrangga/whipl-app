import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';

import { rawTestEnv, testEnv } from '../../test/env.fixture.js';
import { createTestApp, type TestApp } from '../../test/test-app.js';
import { parseEnv } from '../config/env.schema.js';

interface OpenApiDocument {
  openapi: string;
  paths: Record<string, Record<string, Record<string, unknown>>>;
}

describe('GET /api/v1/docs (OpenAPI)', () => {
  let t: TestApp | undefined;

  afterEach(async () => {
    await t?.app.close();
    t = undefined;
  });

  it('serves an OpenAPI 3.1 document of the auth endpoints in development', async () => {
    t = await createTestApp(parseEnv({ ...rawTestEnv, NODE_ENV: 'development' }));
    const res = await request(t.app.getHttpServer()).get('/api/v1/docs');

    expect(res.status).toBe(200);
    const doc = res.body as OpenApiDocument;
    expect(doc.openapi).toBe('3.1.0');
    const operations = Object.entries(doc.paths).flatMap(([path, methods]) =>
      Object.keys(methods).map((method) => `${method.toUpperCase()} ${path}`),
    );
    expect(operations).toEqual(
      expect.arrayContaining([
        'GET /api/v1/auth/csrf',
        'POST /api/v1/auth/register',
        'POST /api/v1/auth/login',
        'POST /api/v1/auth/logout',
        'POST /api/v1/auth/logout-all',
        'GET /api/v1/auth/me',
      ]),
    );
    const register = doc.paths['/api/v1/auth/register']?.post;
    expect(register).toMatchObject({
      requestBody: {
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['email', 'password', 'displayName'],
              properties: { password: { minLength: 10, maxLength: 128 } },
            },
          },
        },
      },
      responses: { 201: {}, 409: {}, 422: {}, 403: {} },
    });
  });

  it('is not mounted outside development', async () => {
    t = await createTestApp(testEnv);
    expect((await request(t.app.getHttpServer()).get('/api/v1/docs')).status).toBe(404);
  });
});
