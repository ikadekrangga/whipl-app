import { Module } from '@nestjs/common';

import { AuditModule } from '../audit/audit.module.js';
import { UsersModule } from '../users/users.module.js';
import { AdminController } from './admin.controller.js';
import { AuditLogsAdminRepository } from './audit-logs.admin.repository.js';
import { AuditLogsAdminService } from './audit-logs.admin.service.js';
import { UsersAdminService } from './users.admin.service.js';

@Module({
  imports: [AuditModule, UsersModule],
  controllers: [AdminController],
  providers: [UsersAdminService, AuditLogsAdminService, AuditLogsAdminRepository],
})
export class AdminModule {}
