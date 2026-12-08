import { z } from 'zod';

import { AppError } from '../errors/app-error.js';

const uuid = z.uuid();

/** A route id that is not a UUID cannot exist: 404 without querying the database. */
export function idParam(value: string): string {
  if (!uuid.safeParse(value).success) throw new AppError('not_found');
  return value;
}
