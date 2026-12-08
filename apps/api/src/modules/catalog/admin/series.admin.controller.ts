import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseInterceptors,
} from '@nestjs/common';
import {
  type AdminSeries,
  type AdminSeriesDetail,
  adminSeriesDetailSchema,
  type AdminSeriesListQuery,
  adminSeriesListQuerySchema,
  type AdminSeriesPage,
  adminSeriesPageSchema,
  adminSeriesSchema,
  type ReorderLessons,
  reorderLessonsSchema,
  type SeriesCreate,
  seriesCreateSchema,
  type SeriesUpdate,
  seriesUpdateSchema,
  type VersionBody,
  versionBodySchema,
} from '@whipl/shared';
import type { FastifyRequest } from 'fastify';

import { Roles } from '../../../common/decorators/roles.decorator.js';
import { actorOf } from '../../../common/http/audit-context.js';
import { NoStoreInterceptor } from '../../../common/http/no-store.interceptor.js';
import { ApiDoc } from '../../../common/openapi/api-doc.decorator.js';
import { idParam } from '../../../common/validation/id-param.js';
import { ZodPipe } from '../../../common/validation/zod.pipe.js';
import { SeriesAdminService } from './series.admin.service.js';

const WRITE = { session: true, csrf: true } as const;

/** API_SPECIFICATION.md §4.5: series CMS for authors. */
@Controller('admin/series')
@Roles('author')
@UseInterceptors(NoStoreInterceptor)
export class SeriesAdminController {
  constructor(private readonly series: SeriesAdminService) {}

  @Get()
  @ApiDoc({
    summary: 'Series semua status (cursor)',
    status: 200,
    response: adminSeriesPageSchema,
    session: true,
    errors: ['bad_request'],
  })
  list(
    @Query(new ZodPipe(adminSeriesListQuerySchema, 'bad_request')) query: AdminSeriesListQuery,
  ): Promise<AdminSeriesPage> {
    return this.series.list(query);
  }

  @Post()
  @HttpCode(201)
  @ApiDoc({
    summary: 'Membuat series (draft)',
    body: seriesCreateSchema,
    status: 201,
    response: adminSeriesSchema,
    ...WRITE,
    errors: ['slug_taken', 'validation_failed'],
  })
  create(
    @Req() request: FastifyRequest,
    @Body(new ZodPipe(seriesCreateSchema)) body: SeriesCreate,
  ): Promise<AdminSeries> {
    return this.series.create(actorOf(request), body);
  }

  @Get(':id')
  @ApiDoc({
    summary: 'Detail series beserta lesson semua status',
    status: 200,
    response: adminSeriesDetailSchema,
    session: true,
    errors: ['not_found'],
  })
  get(@Param('id') id: string): Promise<AdminSeriesDetail> {
    return this.series.get(idParam(id));
  }

  @Patch(':id')
  @ApiDoc({
    summary: 'Mengubah series (wajib version)',
    body: seriesUpdateSchema,
    status: 200,
    response: adminSeriesSchema,
    ...WRITE,
    errors: ['not_found', 'version_conflict', 'slug_taken', 'validation_failed'],
  })
  update(
    @Req() request: FastifyRequest,
    @Param('id') id: string,
    @Body(new ZodPipe(seriesUpdateSchema)) body: SeriesUpdate,
  ): Promise<AdminSeries> {
    return this.series.update(actorOf(request), idParam(id), body);
  }

  @Post(':id/publish')
  @HttpCode(200)
  @ApiDoc({
    summary: 'Menerbitkan series (≥ 1 lesson terbit)',
    body: versionBodySchema,
    status: 200,
    response: adminSeriesSchema,
    ...WRITE,
    errors: ['not_found', 'version_conflict', 'validation_failed'],
  })
  publish(
    @Req() request: FastifyRequest,
    @Param('id') id: string,
    @Body(new ZodPipe(versionBodySchema)) body: VersionBody,
  ): Promise<AdminSeries> {
    return this.series.publish(actorOf(request), idParam(id), body.version);
  }

  @Post(':id/archive')
  @HttpCode(200)
  @ApiDoc({
    summary: 'Mengarsipkan series',
    body: versionBodySchema,
    status: 200,
    response: adminSeriesSchema,
    ...WRITE,
    errors: ['not_found', 'version_conflict'],
  })
  archive(
    @Req() request: FastifyRequest,
    @Param('id') id: string,
    @Body(new ZodPipe(versionBodySchema)) body: VersionBody,
  ): Promise<AdminSeries> {
    return this.series.archive(actorOf(request), idParam(id), body.version);
  }

  @Post(':id/lessons/reorder')
  @HttpCode(200)
  @ApiDoc({
    summary: 'Mengurutkan ulang lesson dalam satu transaksi',
    body: reorderLessonsSchema,
    status: 200,
    response: adminSeriesDetailSchema,
    ...WRITE,
    errors: ['not_found', 'validation_failed'],
  })
  reorder(
    @Req() request: FastifyRequest,
    @Param('id') id: string,
    @Body(new ZodPipe(reorderLessonsSchema)) body: ReorderLessons,
  ): Promise<AdminSeriesDetail> {
    return this.series.reorderLessons(actorOf(request), idParam(id), body);
  }
}
