import { Module } from '@nestjs/common';

import { AuditModule } from '../audit/audit.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { VisualizationsController } from './visualizations.controller.js';
import { VisualizationsRepository } from './visualizations.repository.js';
import { VisualizationsService } from './visualizations.service.js';

@Module({
  imports: [AuditModule, CatalogModule],
  controllers: [VisualizationsController],
  providers: [VisualizationsService, VisualizationsRepository],
})
export class VisualizationsModule {}
