import { SetMetadata } from '@nestjs/common';
import type { ErrorCode } from '@whipl/shared';
import type { z } from 'zod';

export const API_DOC_KEY = 'whipl:apiDoc';

/** OpenAPI description of one route, built from the same zod schemas that validate it. */
export interface ApiDocOptions {
  summary: string;
  /** Success status and its body schema (null for an empty body, e.g. 204). */
  status: number;
  response: z.ZodType | null;
  body?: z.ZodType;
  /** Needs a signed-in session. */
  session?: boolean;
  /** Needs `X-CSRF-Token` (every non-GET route that is not @SkipCsrf). */
  csrf?: boolean;
  errors?: ErrorCode[];
}

/** Documents a route in the development-only OpenAPI document (`/api/v1/docs`). */
export const ApiDoc = (options: ApiDocOptions) => SetMetadata(API_DOC_KEY, options);
