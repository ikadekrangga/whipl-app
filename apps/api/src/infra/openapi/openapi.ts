import { ERROR_CODES } from '@whipl/shared';
import { z } from 'zod';

import type { ApiDocOptions } from '../../common/openapi/api-doc.decorator.js';

export interface DocumentedRoute {
  method: string;
  /** Full path, Nest style (`/api/v1/items/:id`). */
  path: string;
  doc: ApiDocOptions;
}

type JsonObject = Record<string, unknown>;

/** RFC 9457 body of every error (API_SPECIFICATION.md §2). */
const PROBLEM_SCHEMA: JsonObject = {
  type: 'object',
  required: ['type', 'title', 'status', 'code', 'requestId'],
  properties: {
    type: { type: 'string', format: 'uri' },
    title: { type: 'string' },
    status: { type: 'integer' },
    code: { type: 'string', enum: Object.keys(ERROR_CODES) },
    detail: { type: 'string' },
    errors: {
      type: 'array',
      items: {
        type: 'object',
        required: ['path', 'message'],
        properties: { path: { type: 'string' }, message: { type: 'string' } },
      },
    },
    requestId: { type: 'string' },
  },
};

function jsonSchema(schema: z.ZodType, io: 'input' | 'output'): JsonObject {
  const { $schema: _dialect, ...rest } = z.toJSONSchema(schema, { io, unrepresentable: 'any' });
  return rest;
}

function operation(doc: ApiDocOptions): JsonObject {
  const responses: JsonObject = {
    [doc.status]:
      doc.response === null
        ? { description: 'Berhasil' }
        : {
            description: 'Berhasil',
            content: { 'application/json': { schema: jsonSchema(doc.response, 'output') } },
          },
  };
  for (const code of doc.errors ?? []) {
    const { status, title } = ERROR_CODES[code];
    const existing = responses[status] as { description: string } | undefined;
    responses[status] = {
      description:
        existing === undefined ? `${code}: ${title}` : `${existing.description}; ${code}`,
      content: { 'application/problem+json': { schema: { $ref: '#/components/schemas/Problem' } } },
    };
  }
  const parameters = doc.csrf
    ? [{ name: 'X-CSRF-Token', in: 'header', required: true, schema: { type: 'string' } }]
    : [];
  return {
    summary: doc.summary,
    ...(parameters.length > 0 ? { parameters } : {}),
    ...(doc.body === undefined
      ? {}
      : {
          requestBody: {
            required: true,
            content: { 'application/json': { schema: jsonSchema(doc.body, 'input') } },
          },
        }),
    security: doc.session ? [{ session: [] }] : [],
    responses,
  };
}

/** OpenAPI 3.1 document of every route marked with @ApiDoc. */
export function buildOpenApiDocument(routes: DocumentedRoute[], serverUrl: string): JsonObject {
  const paths: Record<string, JsonObject> = {};
  for (const route of routes) {
    const path = route.path.replace(/:([A-Za-z0-9_]+)/g, '{$1}');
    paths[path] = { ...paths[path], [route.method.toLowerCase()]: operation(route.doc) };
  }
  return {
    openapi: '3.1.0',
    info: { title: 'Whipl API', version: 'v1' },
    servers: [{ url: serverUrl }],
    paths,
    components: {
      schemas: { Problem: PROBLEM_SCHEMA },
      securitySchemes: {
        session: { type: 'apiKey', in: 'cookie', name: 'whipl_sid' },
      },
    },
  };
}
