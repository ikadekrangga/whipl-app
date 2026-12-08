import { Body, Controller, Get, Param, Patch, Query, Req, UseInterceptors } from '@nestjs/common';
import {
  type AdminUser,
  type AdminUserListQuery,
  adminUserListQuerySchema,
  type AdminUserPage,
  adminUserPageSchema,
  adminUserSchema,
  type AdminUserUpdate,
  adminUserUpdateSchema,
  type AuditLogListQuery,
  auditLogListQuerySchema,
  type AuditLogPage,
  auditLogPageSchema,
} from '@whipl/shared';
import type { FastifyRequest } from 'fastify';

import { Roles } from '../../common/decorators/roles.decorator.js';
import { actorOf } from '../../common/http/audit-context.js';
import { NoStoreInterceptor } from '../../common/http/no-store.interceptor.js';
import { ApiDoc } from '../../common/openapi/api-doc.decorator.js';
import { idParam } from '../../common/validation/id-param.js';
import { ZodPipe } from '../../common/validation/zod.pipe.js';
import { AuditLogsAdminService } from './audit-logs.admin.service.js';
import { UsersAdminService } from './users.admin.service.js';

/** API_SPECIFICATION.md §4.5: users and the audit log, admins only. */
@Controller('admin')
@Roles('admin')
@UseInterceptors(NoStoreInterceptor)
export class AdminController {
  constructor(
    private readonly users: UsersAdminService,
    private readonly auditLogs: AuditLogsAdminService,
  ) {}

  @Get('users')
  @ApiDoc({
    summary: 'Daftar dan pencarian pengguna (cursor)',
    status: 200,
    response: adminUserPageSchema,
    session: true,
    errors: ['bad_request'],
  })
  listUsers(
    @Query(new ZodPipe(adminUserListQuerySchema, 'bad_request')) query: AdminUserListQuery,
  ): Promise<AdminUserPage> {
    return this.users.list(query);
  }

  @Patch('users/:id')
  @ApiDoc({
    summary: 'Mengubah role/status pengguna; semua sesinya dicabut',
    body: adminUserUpdateSchema,
    status: 200,
    response: adminUserSchema,
    session: true,
    csrf: true,
    errors: ['not_found', 'last_admin', 'validation_failed'],
  })
  updateUser(
    @Req() request: FastifyRequest,
    @Param('id') id: string,
    @Body(new ZodPipe(adminUserUpdateSchema)) body: AdminUserUpdate,
  ): Promise<AdminUser> {
    return this.users.update(actorOf(request), idParam(id), body);
  }

  @Get('audit-logs')
  @ApiDoc({
    summary: 'Audit log, terbaru dulu (cursor)',
    status: 200,
    response: auditLogPageSchema,
    session: true,
    errors: ['bad_request'],
  })
  listAuditLogs(
    @Query(new ZodPipe(auditLogListQuerySchema, 'bad_request')) query: AuditLogListQuery,
  ): Promise<AuditLogPage> {
    return this.auditLogs.list(query);
  }
}
