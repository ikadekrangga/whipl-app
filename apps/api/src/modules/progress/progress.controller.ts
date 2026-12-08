import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Put,
  Req,
  UseInterceptors,
} from '@nestjs/common';
import {
  type LessonProgress,
  lessonProgressSchema,
  type ProgressOverview,
  progressOverviewSchema,
  type ProgressUpdate,
  progressUpdateSchema,
} from '@whipl/shared';
import type { FastifyRequest } from 'fastify';

import { Roles } from '../../common/decorators/roles.decorator.js';
import { actorOf } from '../../common/http/audit-context.js';
import { NoStoreInterceptor } from '../../common/http/no-store.interceptor.js';
import { ApiDoc } from '../../common/openapi/api-doc.decorator.js';
import { idParam } from '../../common/validation/id-param.js';
import { ZodPipe } from '../../common/validation/zod.pipe.js';
import { ProgressService } from './progress.service.js';

/** API_SPECIFICATION.md §4.4: the signed-in user's own progress (never someone else's). */
@Controller('me/progress')
@Roles('learner')
@UseInterceptors(NoStoreInterceptor)
export class ProgressController {
  constructor(private readonly progress: ProgressService) {}

  @Get()
  @ApiDoc({
    summary: 'Progress per lesson dan per series',
    status: 200,
    response: progressOverviewSchema,
    session: true,
  })
  overview(@Req() request: FastifyRequest): Promise<ProgressOverview> {
    return this.progress.overview(actorOf(request).actorId);
  }

  @Put(':lessonId')
  @ApiDoc({
    summary: 'Menandai lesson sedang dipelajari atau selesai (status hanya naik)',
    body: progressUpdateSchema,
    status: 200,
    response: lessonProgressSchema,
    session: true,
    csrf: true,
    errors: ['not_found', 'validation_failed'],
  })
  set(
    @Req() request: FastifyRequest,
    @Param('lessonId') lessonId: string,
    @Body(new ZodPipe(progressUpdateSchema)) body: ProgressUpdate,
  ): Promise<LessonProgress> {
    return this.progress.set(actorOf(request).actorId, idParam(lessonId), body.status);
  }

  @Delete(':lessonId')
  @HttpCode(204)
  @ApiDoc({
    summary: 'Mereset progress lesson',
    status: 204,
    response: null,
    session: true,
    csrf: true,
    errors: ['not_found'],
  })
  async reset(@Req() request: FastifyRequest, @Param('lessonId') lessonId: string): Promise<void> {
    await this.progress.reset(actorOf(request).actorId, idParam(lessonId));
  }
}
