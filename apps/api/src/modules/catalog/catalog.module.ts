import { Module } from '@nestjs/common';

import { AuditModule } from '../audit/audit.module.js';
import { CategoriesAdminController } from './admin/categories.admin.controller.js';
import { CategoriesAdminService } from './admin/categories.admin.service.js';
import { SeriesAdminController } from './admin/series.admin.controller.js';
import { SeriesAdminRepository } from './admin/series.admin.repository.js';
import { SeriesAdminService } from './admin/series.admin.service.js';
import { CatalogController } from './catalog.controller.js';
import { CatalogService } from './catalog.service.js';
import { CategoryRepository } from './category.repository.js';
import { ContentInvalidation } from './content-invalidation.service.js';
import { SeriesRepository } from './series.repository.js';

@Module({
  imports: [AuditModule],
  controllers: [CatalogController, CategoriesAdminController, SeriesAdminController],
  providers: [
    CatalogService,
    CategoryRepository,
    SeriesRepository,
    CategoriesAdminService,
    SeriesAdminService,
    SeriesAdminRepository,
    ContentInvalidation,
  ],
  exports: [ContentInvalidation],
})
export class CatalogModule {}
