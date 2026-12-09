import { ERROR_CODES, type ErrorCode, type FieldError } from '@whipl/shared';
import { z } from 'zod';

import { isProduction } from './build-env';

/** API codes (API_SPECIFICATION.md §2) plus the two failures the client itself detects. */
export type ApiErrorCode = ErrorCode | 'network_error' | 'invalid_response';

/** Every failed call to the API, from the browser or the server, surfaces as an ApiError. */
export class ApiError extends Error {
  override name = 'ApiError';

  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    readonly fieldErrors: readonly FieldError[] = [],
    readonly requestId?: string,
  ) {
    super(`${status} ${code}`);
  }
}

const problemSchema = z.object({
  code: z.string(),
  errors: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  requestId: z.string().optional(),
});

function isErrorCode(value: string): value is ErrorCode {
  return Object.hasOwn(ERROR_CODES, value);
}

/** For bodies that are not problem+json (e.g. a proxy's HTML 502): the first code of that status. */
function codeForStatus(status: number): ErrorCode {
  const match = (Object.keys(ERROR_CODES) as ErrorCode[]).find(
    (code) => ERROR_CODES[code].status === status,
  );
  return match ?? (status >= 500 ? 'internal_error' : 'bad_request');
}

/** Reads a non-2xx response into an ApiError. Never throws. */
export async function toApiError(response: Response): Promise<ApiError> {
  const requestId = response.headers.get('x-request-id') ?? undefined;
  const body: unknown = await response.json().catch(() => undefined);
  const problem = problemSchema.safeParse(body);
  if (!problem.success || !isErrorCode(problem.data.code)) {
    return new ApiError(response.status, codeForStatus(response.status), [], requestId);
  }
  return new ApiError(
    response.status,
    problem.data.code,
    problem.data.errors ?? [],
    problem.data.requestId ?? requestId,
  );
}

/**
 * Checks a response body against its shared zod schema in development and test, so contract
 * drift fails loudly there; production trusts the API and skips the cost.
 */
export function checkBody<S extends z.ZodType>(
  schema: S,
  body: unknown,
  status: number,
): z.output<S> {
  if (isProduction) return body as z.output<S>;
  const result = schema.safeParse(body);
  if (!result.success) throw new ApiError(status, 'invalid_response');
  return result.data;
}

/**
 * Puts the 422 field errors of a failed submit on the form (react-hook-form's `setError` fits).
 * Returns false when the error has no field errors, so the caller shows a general message.
 */
export function applyFieldErrors<Name extends string>(
  error: unknown,
  setError: (name: Name, error: { type: 'server'; message: string }) => void,
): boolean {
  if (!(error instanceof ApiError) || error.status !== 422 || error.fieldErrors.length === 0) {
    return false;
  }
  for (const { path, message } of error.fieldErrors) {
    setError((path === '' ? 'root' : path) as Name, { type: 'server', message });
  }
  return true;
}
