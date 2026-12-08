import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestApp, type TestApp } from '../../test/test-app.js';

const PROBLEM_JSON = /^application\/problem\+json/;

describe('problem+json errors (API_SPECIFICATION.md §2)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.app.close();
  });

  it("AppError('conflict') → 409 problem+json with the request id", async () => {
    const res = await request(t.app.getHttpServer()).get('/api/v1/__test/conflict');
    expect(res.status).toBe(409);
    expect(res.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(res.body).toEqual({
      type: 'https://whipl.test/errors/conflict',
      title: 'Terjadi konflik data',
      status: 409,
      code: 'conflict',
      detail: 'Slug sudah dipakai di series ini.',
      requestId: res.headers['x-request-id'],
    });
  });

  it('unexpected error → 500 without stack trace or internal details', async () => {
    const res = await request(t.app.getHttpServer()).get('/api/v1/__test/crash');
    expect(res.status).toBe(500);
    expect(res.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(res.body).toEqual({
      type: 'https://whipl.test/errors/internal_error',
      title: 'Terjadi kesalahan pada server',
      status: 500,
      code: 'internal_error',
      requestId: res.headers['x-request-id'],
    });
    expect(res.text).not.toMatch(/hunter2|internal\/path|at \w+ \(|stack/i);

    const logged = t.logs().find((line) => line.msg === 'unhandled error');
    expect(logged).toMatchObject({ level: 'error', requestId: res.headers['x-request-id'] });
  });

  it('unknown route → 404 problem+json', async () => {
    const res = await request(t.app.getHttpServer()).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(res.body).toMatchObject({ code: 'not_found', status: 404 });
  });

  it('malformed JSON body → 400 problem+json', async () => {
    const res = await request(t.app.getHttpServer())
      .post('/api/v1/__test/echo')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(res.status).toBe(400);
    expect(res.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(res.body).toMatchObject({ code: 'bad_request', status: 400 });
  });
});
