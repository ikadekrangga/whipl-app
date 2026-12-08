import { Prisma } from '../../generated/prisma/client.js';

/** A unique constraint was violated (e.g. a slug already in use). */
export const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

/** update/delete of a row that does not exist. */
export const isNotFound = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025';

/** A foreign key points to a missing row, or a row is still referenced (ON DELETE RESTRICT). */
export const isForeignKeyViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003';
