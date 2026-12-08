import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  UseInterceptors,
} from '@nestjs/common';
import {
  type AdminLesson,
  adminLessonSchema,
  type LessonCreate,
  lessonCreateSchema,
  type LessonUpdate,
  lessonUpdateSchema,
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
import { LessonsAdminService } from './lessons.admin.service.js';

const WRITE = { session: true, csrf: true } as const;

/** API_SPECIFICATION.md §4.5: lesson CMS for authors. */
@Controller('admin/lessons')
@Roles('author')
@UseInterceptors(NoStoreInterceptor)
export class LessonsAdminController {
  constructor(private readonly lessons: LessonsAdminService) {}

  @Post()
  @HttpCode(201)
  @ApiDoc({
    summary: 'Membuat lesson (draft, di akhir series)',
    body: lessonCreateSchema,
    status: 201,
    response: adminLessonSchema,
    ...WRITE,
    errors: ['slug_taken', 'validation_failed'],
  })
  create(
    @Req() request: FastifyRequest,
    @Body(new ZodPipe(lessonCreateSchema)) body: LessonCreate,
  ): Promise<AdminLesson> {
    return this.lessons.create(actorOf(request), body);
  }

  @Get(':id')
  @ApiDoc({
    summary: 'Detail lesson beserta visualization',
    status: 200,
    response: adminLessonSchema,
    session: true,
    errors: ['not_found'],
  })
  get(@Param('id') id: string): Promise<AdminLesson> {
    return this.lessons.get(idParam(id));
  }

  @Patch(':id')
  @ApiDoc({
    summary: 'Mengubah lesson (wajib version)',
    body: lessonUpdateSchema,
    status: 200,
    response: adminLessonSchema,
    ...WRITE,
    errors: ['not_found', 'version_conflict', 'slug_taken', 'validation_failed'],
  })
  update(
    @Req() request: FastifyRequest,
    @Param('id') id: string,
    @Body(new ZodPipe(lessonUpdateSchema)) body: LessonUpdate,
  ): Promise<AdminLesson> {
    return this.lessons.update(actorOf(request), idParam(id), body);
  }

  @Post(':id/publish')
  @HttpCode(200)
  @ApiDoc({
    summary: 'Menerbitkan lesson (konten terisi, config valid)',
    body: versionBodySchema,
    status: 200,
    response: adminLessonSchema,
    ...WRITE,
    errors: ['not_found', 'version_conflict', 'validation_failed'],
  })
  publish(
    @Req() request: FastifyRequest,
    @Param('id') id: string,
    @Body(new ZodPipe(versionBodySchema)) body: VersionBody,
  ): Promise<AdminLesson> {
    return this.lessons.publish(actorOf(request), idParam(id), body.version);
  }

  @Post(':id/archive')
  @HttpCode(200)
  @ApiDoc({
    summary: 'Mengarsipkan lesson',
    body: versionBodySchema,
    status: 200,
    response: adminLessonSchema,
    ...WRITE,
    errors: ['not_found', 'version_conflict'],
  })
  archive(
    @Req() request: FastifyRequest,
    @Param('id') id: string,
    @Body(new ZodPipe(versionBodySchema)) body: VersionBody,
  ): Promise<AdminLesson> {
    return this.lessons.archive(actorOf(request), idParam(id), body.version);
  }
}
