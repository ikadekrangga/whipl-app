import type { PipeTransform } from '@nestjs/common';
import { z } from 'zod';

import { AppError } from '../errors/app-error.js';

// Fallback messages (e.g. "unknown key") in Indonesian; the shared schemas set their own.
z.config(z.locales.id());

/**
 * Validates a value with a zod schema from @whipl/shared: `@Body(new ZodPipe(schema))`.
 * Failure → 422 validation_failed (or 400 bad_request) with one entry per issue (§2).
 * (nestjs-zod does not support NestJS 12 yet; this is the part of it we need.)
 */
export class ZodPipe<S extends z.ZodType> implements PipeTransform<unknown, z.output<S>> {
  /** `bad_request` for query strings: an unknown parameter is a 400 (API_SPECIFICATION.md §2). */
  constructor(
    readonly schema: S,
    readonly code: 'validation_failed' | 'bad_request' = 'validation_failed',
  ) {}

  transform(value: unknown): z.output<S> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    throw new AppError(this.code, {
      detail: 'Beberapa field tidak valid.',
      errors: result.error.issues.map((issue) => ({
        path: issue.path.map(String).join('.'),
        message: issue.message,
      })),
    });
  }
}
