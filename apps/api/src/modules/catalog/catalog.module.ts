import { Module } from '@nestjs/common';

import { CatalogController } from './catalog.controller.js';
import { CatalogService } from './catalog.service.js';
import { CategoryRepository } from './category.repository.js';
import { SeriesRepository } from './series.repository.js';

@Module({
  controllers: [CatalogController],
  providers: [CatalogService, CategoryRepository, SeriesRepository],
})
export class CatalogModule {}
