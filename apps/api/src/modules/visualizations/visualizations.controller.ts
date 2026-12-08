import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  UseInterceptors,
} from '@nestjs/common';
import {
  type AdminVisualization,
  adminVisualizationSchema,
  type VisualizationCreate,
  visualizationCreateSchema,
  type VisualizationUpdate,
  visualizationUpdateSchema,
  type VisualizerTypeList,
  visualizerTypeListSchema,
} from '@whipl/shared';
import type { FastifyRequest } from 'fastify';

import { Roles } from '../../common/decorators/roles.decorator.js';
import { actorOf } from '../../common/http/audit-context.js';
import { NoStoreInterceptor } from '../../common/http/no-store.interceptor.js';
import { ApiDoc } from '../../common/openapi/api-doc.decorator.js';
import { idParam } from '../../common/validation/id-param.js';
import { ZodPipe } from '../../common/validation/zod.pipe.js';
import { VisualizationsService } from './visualizations.service.js';

const WRITE = { session: true, csrf: true } as const;

/** API_SPECIFICATION.md §4.5: visualizer types and the visualizations of a lesson. */
@Controller('admin')
@Roles('author')
@UseInterceptors(NoStoreInterceptor)
export class VisualizationsController {
  constructor(private readonly visualizations: VisualizationsService) {}

  @Get('visualizer-types')
  @ApiDoc({
    summary: 'Visualizer type dari registry engine (form CMS)',
    status: 200,
    response: visualizerTypeListSchema,
    session: true,
  })
  types(): VisualizerTypeList {
    return { items: this.visualizations.listTypes() };
  }

  @Post('lessons/:id/visualizations')
  @HttpCode(201)
  @ApiDoc({
    summary: 'Menambah visualization ke lesson',
    body: visualizationCreateSchema,
    status: 201,
    response: adminVisualizationSchema,
    ...WRITE,
    errors: ['not_found', 'unknown_visualizer', 'validation_failed', 'conflict'],
  })
  create(
    @Req() request: FastifyRequest,
    @Param('id') lessonId: string,
    @Body(new ZodPipe(visualizationCreateSchema)) body: VisualizationCreate,
  ): Promise<AdminVisualization> {
    return this.visualizations.create(actorOf(request), idParam(lessonId), body);
  }

  @Patch('visualizations/:id')
  @ApiDoc({
    summary: 'Mengubah visualization (config divalidasi ulang)',
    body: visualizationUpdateSchema,
    status: 200,
    response: adminVisualizationSchema,
    ...WRITE,
    errors: ['not_found', 'unknown_visualizer', 'validation_failed', 'conflict'],
  })
  update(
    @Req() request: FastifyRequest,
    @Param('id') id: string,
    @Body(new ZodPipe(visualizationUpdateSchema)) body: VisualizationUpdate,
  ): Promise<AdminVisualization> {
    return this.visualizations.update(actorOf(request), idParam(id), body);
  }

  @Delete('visualizations/:id')
  @HttpCode(204)
  @ApiDoc({
    summary: 'Menghapus visualization',
    status: 204,
    response: null,
    ...WRITE,
    errors: ['not_found'],
  })
  async delete(@Req() request: FastifyRequest, @Param('id') id: string): Promise<void> {
    await this.visualizations.delete(actorOf(request), idParam(id));
  }
}
