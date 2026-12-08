import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseInterceptors,
} from '@nestjs/common';
import {
  idempotencyKeySchema,
  type Snippet,
  type SnippetCreate,
  snippetCreateSchema,
  type SnippetListQuery,
  snippetListQuerySchema,
  type SnippetPage,
  snippetPageSchema,
  snippetSchema,
  type SnippetUpdate,
  snippetUpdateSchema,
} from '@whipl/shared';
import type { FastifyRequest } from 'fastify';

import { Roles } from '../../common/decorators/roles.decorator.js';
import { actorOf } from '../../common/http/audit-context.js';
import { NoStoreInterceptor } from '../../common/http/no-store.interceptor.js';
import { ApiDoc } from '../../common/openapi/api-doc.decorator.js';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator.js';
import { byUser } from '../../common/rate-limit/rate-limit.keys.js';
import { idParam } from '../../common/validation/id-param.js';
import { ZodPipe } from '../../common/validation/zod.pipe.js';
import { SnippetsService } from './snippets.service.js';

/** API_SPECIFICATION.md §6: one budget for every snippet write of a user. */
const WRITE_LIMIT = ['snippets_write', 60, 60_000, byUser] as const;
const WRITE = { session: true, csrf: true } as const;

/** API_SPECIFICATION.md §4.4: the signed-in user's own snippets. */
@Controller('me/snippets')
@Roles('learner')
@UseInterceptors(NoStoreInterceptor)
export class SnippetsController {
  constructor(private readonly snippets: SnippetsService) {}

  @Get()
  @ApiDoc({
    summary: 'Snippet saya, terbaru dulu (cursor)',
    status: 200,
    response: snippetPageSchema,
    session: true,
    errors: ['bad_request'],
  })
  list(
    @Req() request: FastifyRequest,
    @Query(new ZodPipe(snippetListQuerySchema, 'bad_request')) query: SnippetListQuery,
  ): Promise<SnippetPage> {
    return this.snippets.list(actorOf(request).actorId, query);
  }

  @Post()
  @HttpCode(201)
  @RateLimit(...WRITE_LIMIT)
  @ApiDoc({
    summary: 'Menyimpan snippet (header Idempotency-Key opsional)',
    body: snippetCreateSchema,
    status: 201,
    response: snippetSchema,
    ...WRITE,
    errors: ['quota_exceeded', 'validation_failed', 'bad_request', 'rate_limited'],
  })
  create(
    @Req() request: FastifyRequest,
    @Headers('idempotency-key') key: string | undefined,
    @Body(new ZodPipe(snippetCreateSchema)) body: SnippetCreate,
  ): Promise<Snippet> {
    const idempotencyKey =
      key === undefined
        ? undefined
        : new ZodPipe(idempotencyKeySchema, 'bad_request').transform(key);
    return this.snippets.create(actorOf(request).actorId, body, idempotencyKey);
  }

  @Get(':id')
  @ApiDoc({
    summary: 'Detail snippet (milik sendiri)',
    status: 200,
    response: snippetSchema,
    session: true,
    errors: ['not_found'],
  })
  get(@Req() request: FastifyRequest, @Param('id') id: string): Promise<Snippet> {
    return this.snippets.get(actorOf(request).actorId, idParam(id));
  }

  @Patch(':id')
  @RateLimit(...WRITE_LIMIT)
  @ApiDoc({
    summary: 'Mengubah judul atau kode snippet',
    body: snippetUpdateSchema,
    status: 200,
    response: snippetSchema,
    ...WRITE,
    errors: ['not_found', 'validation_failed', 'rate_limited'],
  })
  update(
    @Req() request: FastifyRequest,
    @Param('id') id: string,
    @Body(new ZodPipe(snippetUpdateSchema)) body: SnippetUpdate,
  ): Promise<Snippet> {
    return this.snippets.update(actorOf(request).actorId, idParam(id), body);
  }

  @Delete(':id')
  @HttpCode(204)
  @RateLimit(...WRITE_LIMIT)
  @ApiDoc({
    summary: 'Menghapus snippet',
    status: 204,
    response: null,
    ...WRITE,
    errors: ['not_found', 'rate_limited'],
  })
  async delete(@Req() request: FastifyRequest, @Param('id') id: string): Promise<void> {
    await this.snippets.delete(actorOf(request).actorId, idParam(id));
  }
}
