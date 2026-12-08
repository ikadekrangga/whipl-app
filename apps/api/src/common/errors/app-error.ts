import { ERROR_CODES, type ErrorCode, type FieldError } from '@whipl/shared';

/** Domain error rendered as problem+json by ProblemFilter (SYSTEM_ARCHITECTURE.md §9.4). */
export class AppError extends Error {
  readonly status: number;
  readonly detail: string | undefined;
  readonly errors: FieldError[] | undefined;

  constructor(
    readonly code: ErrorCode,
    options: { detail?: string; errors?: FieldError[]; cause?: unknown } = {},
  ) {
    super(options.detail ?? code, { cause: options.cause });
    this.name = 'AppError';
    this.status = ERROR_CODES[code].status;
    this.detail = options.detail;
    this.errors = options.errors;
  }
}
