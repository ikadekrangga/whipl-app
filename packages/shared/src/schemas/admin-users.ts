import { z } from 'zod';

import { userRoleSchema } from './auth.js';

// User management and the audit log, admin only (API_SPECIFICATION.md §4.5).

export const USER_STATUSES = ['active', 'disabled'] as const;
export const userStatusSchema = z.enum(USER_STATUSES);
export type UserStatus = z.infer<typeof userStatusSchema>;

const pageLimit = z.coerce.number().int().min(1).max(100).default(20);

export const adminUserSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  displayName: z.string(),
  role: userRoleSchema,
  status: userStatusSchema,
  createdAt: z.iso.datetime(),
  lastLoginAt: z.iso.datetime().nullable(),
});
export type AdminUser = z.infer<typeof adminUserSchema>;

export const adminUserListQuerySchema = z.strictObject({
  /** Part of the email or display name, case-insensitive. */
  q: z.string().trim().min(1).max(100).optional(),
  role: userRoleSchema.optional(),
  status: userStatusSchema.optional(),
  /** Opaque: the id of the last item of the previous page. */
  cursor: z.uuid().optional(),
  limit: pageLimit,
});
export type AdminUserListQuery = z.infer<typeof adminUserListQuerySchema>;

export const adminUserPageSchema = z.object({
  /** Newest account first. */
  items: z.array(adminUserSchema),
  nextCursor: z.string().nullable(),
});
export type AdminUserPage = z.infer<typeof adminUserPageSchema>;

export const adminUserUpdateSchema = z
  .strictObject({ role: userRoleSchema, status: userStatusSchema })
  .partial()
  .refine((body) => Object.keys(body).length > 0, { error: 'Tidak ada field yang diubah' });
export type AdminUserUpdate = z.infer<typeof adminUserUpdateSchema>;

export const auditLogSchema = z.object({
  /** bigint, as a string. */
  id: z.string(),
  actorId: z.uuid().nullable(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  ip: z.string().nullable(),
  userAgent: z.string().nullable(),
  requestId: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type AuditLog = z.infer<typeof auditLogSchema>;

export const auditLogListQuerySchema = z
  .strictObject({
    actorId: z.uuid().optional(),
    /** Exact action, e.g. `user.role_change`. */
    action: z.string().trim().min(1).max(100).optional(),
    from: z.iso.datetime({ offset: true }).optional(),
    to: z.iso.datetime({ offset: true }).optional(),
    /** Opaque: the id of the last entry of the previous page. */
    cursor: z
      .string()
      .regex(/^\d{1,19}$/)
      .optional(),
    limit: pageLimit,
  })
  .refine((q) => q.from === undefined || q.to === undefined || new Date(q.from) <= new Date(q.to), {
    error: '`from` harus sebelum `to`',
    path: ['to'],
  });
export type AuditLogListQuery = z.infer<typeof auditLogListQuerySchema>;

export const auditLogPageSchema = z.object({
  /** Newest first. */
  items: z.array(auditLogSchema),
  nextCursor: z.string().nullable(),
});
export type AuditLogPage = z.infer<typeof auditLogPageSchema>;
