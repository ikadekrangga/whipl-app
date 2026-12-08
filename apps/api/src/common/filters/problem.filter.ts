import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException } from '@nestjs/common';
import { ERROR_CODES, type ErrorCode, type ProblemDetails } from '@whipl/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';

import type { Logger } from '../../infra/logger/logger.js';
import { AppError } from '../errors/app-error.js';

const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  400: 'bad_request',
  401: 'unauthenticated',
  403: 'forbidden',
  404: 'not_found',
  409: 'conflict',
  413: 'payload_too_large',
  422: 'validation_failed',
  429: 'rate_limited',
  503: 'unavailable',
};

function statusOf(exception: unknown): number | undefined {
  if (exception instanceof HttpException) return exception.getStatus();
  // Fastify errors (body too large, invalid JSON, ...) carry a statusCode.
  if (typeof exception === 'object' && exception !== null && 'statusCode' in exception) {
    const { statusCode } = exception;
    if (typeof statusCode === 'number' && statusCode >= 400 && statusCode < 600) return statusCode;
  }
  return undefined;
}

function codeOf(exception: unknown): ErrorCode {
  if (exception instanceof AppError) return exception.code;
  const status = statusOf(exception);
  if (status === undefined || status >= 500) return 'internal_error';
  return CODE_BY_STATUS[status] ?? 'bad_request';
}

export interface ProblemFilterOptions {
  /** Base for the `type` URI, e.g. https://whipl.app → https://whipl.app/errors/<code>. */
  appOrigin: string;
  logger: Logger;
  reportError: (error: unknown, context: { requestId: string }) => void;
}

/**
 * Renders every error as application/problem+json (API_SPECIFICATION.md §2). Only AppError
 * details reach the client; unexpected errors become a generic 500 without internals.
 */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  constructor(private readonly options: ProblemFilterOptions) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const request = host.switchToHttp().getRequest<FastifyRequest>();
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    const problem = this.toProblem(exception, request.id);

    if (problem.status >= 500) {
      this.options.logger.error(
        { err: exception, requestId: request.id, errorCode: problem.code },
        'unhandled error',
      );
      this.options.reportError(exception, { requestId: request.id });
    }

    if (exception instanceof AppError) void reply.headers(exception.headers);
    void reply
      .status(problem.status)
      .header('Content-Type', 'application/problem+json; charset=utf-8')
      .send(problem);
  }

  toProblem(exception: unknown, requestId: string): ProblemDetails {
    const code = codeOf(exception);
    const { status, title } = ERROR_CODES[code];
    const problem: ProblemDetails = {
      type: `${this.options.appOrigin}/errors/${code}`,
      title,
      status,
      code,
      requestId,
    };
    if (exception instanceof AppError) {
      if (exception.detail !== undefined) problem.detail = exception.detail;
      if (exception.errors !== undefined) problem.errors = exception.errors;
    }
    return problem;
  }
}
