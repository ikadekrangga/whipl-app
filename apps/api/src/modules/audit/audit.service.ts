import { Injectable, Logger } from '@nestjs/common';

import type { Tx } from '../../infra/prisma/transaction.js';
import { type AuditEvent, AuditRepository } from './audit.repository.js';

/**
 * Writes the audit log (SECURITY_GUIDELINES.md §12). Changes are audited with `record(tx, …)`
 * inside the transaction that makes them, so both commit or neither does. Failed attempts
 * (e.g. auth.login_failed) use `recordAsync`, off the request's critical path.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly audit: AuditRepository) {}

  /** `tx` undefined only for events without a data change of their own (e.g. auth.logout). */
  record(tx: Tx | undefined, event: AuditEvent): Promise<void> {
    return this.audit.record(event, tx);
  }

  /** Fire and forget; a failure is logged (action only), never thrown. */
  recordAsync(event: AuditEvent): void {
    this.audit.record(event).catch((error: unknown) => {
      this.logger.warn(
        `audit ${event.action} not written (${error instanceof Error ? error.name : 'unknown'})`,
      );
    });
  }
}
