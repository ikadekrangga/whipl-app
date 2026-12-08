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
  type AdminCategory,
  adminCategoryListSchema,
  adminCategorySchema,
  type CategoryCreate,
  categoryCreateSchema,
  type CategoryUpdate,
  categoryUpdateSchema,
} from '@whipl/shared';
import type { FastifyRequest } from 'fastify';

import { Roles } from '../../../common/decorators/roles.decorator.js';
import { actorOf } from '../../../common/http/audit-context.js';
import { NoStoreInterceptor } from '../../../common/http/no-store.interceptor.js';
import { ApiDoc } from '../../../common/openapi/api-doc.decorator.js';
import { idParam } from '../../../common/validation/id-param.js';
import { ZodPipe } from '../../../common/validation/zod.pipe.js';
import { CategoriesAdminService } from './categories.admin.service.js';

/** API_SPECIFICATION.md §4.5: authors manage categories; only admins delete them. */
@Controller('admin/categories')
@Roles('author')
@UseInterceptors(NoStoreInterceptor)
export class CategoriesAdminController {
  constructor(private readonly categories: CategoriesAdminService) {}

  @Get()
  @ApiDoc({
    summary: 'Semua category, termasuk yang kosong',
    status: 200,
    response: adminCategoryListSchema,
    session: true,
  })
  async list(): Promise<{ items: AdminCategory[] }> {
    return { items: await this.categories.list() };
  }

  @Post()
  @HttpCode(201)
  @ApiDoc({
    summary: 'Membuat category',
    body: categoryCreateSchema,
    status: 201,
    response: adminCategorySchema,
    session: true,
    csrf: true,
    errors: ['slug_taken', 'validation_failed'],
  })
  create(
    @Req() request: FastifyRequest,
    @Body(new ZodPipe(categoryCreateSchema)) body: CategoryCreate,
  ): Promise<AdminCategory> {
    return this.categories.create(actorOf(request), body);
  }

  @Patch(':id')
  @ApiDoc({
    summary: 'Mengubah sebagian field category',
    body: categoryUpdateSchema,
    status: 200,
    response: adminCategorySchema,
    session: true,
    csrf: true,
    errors: ['not_found', 'slug_taken', 'validation_failed'],
  })
  update(
    @Req() request: FastifyRequest,
    @Param('id') id: string,
    @Body(new ZodPipe(categoryUpdateSchema)) body: CategoryUpdate,
  ): Promise<AdminCategory> {
    return this.categories.update(actorOf(request), idParam(id), body);
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(204)
  @ApiDoc({
    summary: 'Menghapus category tanpa series (admin)',
    status: 204,
    response: null,
    session: true,
    csrf: true,
    errors: ['not_found', 'conflict', 'forbidden'],
  })
  async delete(@Req() request: FastifyRequest, @Param('id') id: string): Promise<void> {
    await this.categories.delete(actorOf(request), idParam(id));
  }
}
