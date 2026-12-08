import type { PipeTransform } from '@nestjs/common';
import { z } from 'zod';

import { AppError } from '../errors/app-error.js';

// Fallback messages (e.g. "unknown key") in Indonesian; the shared schemas set their own.
z.config(z.locales.id());

/**
 * Validates a value with a zod schema from @whipl/shared: `@Body(new ZodPipe(schema))`.
 * Failure → 422 validation_failed with one entry per issue (API_SPECIFICATION.md §2).
 * (nestjs-zod does not support NestJS 12 yet; this is the part of it we need.)
 */
export class ZodPipe<S extends z.ZodType> implements PipeTransform<unknown, z.output<S>> {
  constructor(readonly schema: S) {}

  transform(value: unknown): z.output<S> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    throw new AppError('validation_failed', {
      detail: 'Beberapa field tidak valid.',
      errors: result.error.issues.map((issue) => ({
        path: issue.path.map(String).join('.'),
        message: issue.message,
      })),
    });
  }
}
