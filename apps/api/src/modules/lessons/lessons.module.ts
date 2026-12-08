import { Module } from '@nestjs/common';

import { AuditModule } from '../audit/audit.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { LessonsAdminController } from './admin/lessons.admin.controller.js';
import { LessonsAdminRepository } from './admin/lessons.admin.repository.js';
import { LessonsAdminService } from './admin/lessons.admin.service.js';
import { LessonsPublicController } from './lessons.public.controller.js';
import { LessonsRepository } from './lessons.repository.js';
import { LessonsService } from './lessons.service.js';

@Module({
  imports: [AuditModule, CatalogModule],
  controllers: [LessonsPublicController, LessonsAdminController],
  providers: [LessonsService, LessonsRepository, LessonsAdminService, LessonsAdminRepository],
})
export class LessonsModule {}
