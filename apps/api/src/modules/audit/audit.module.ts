import { Global, Module } from '@nestjs/common';

import { AuditRepository } from './audit.repository.js';

/** Audit log writer, used by every module that changes data (completed in T4.5). */
@Global()
@Module({ providers: [AuditRepository], exports: [AuditRepository] })
export class AuditModule {}
