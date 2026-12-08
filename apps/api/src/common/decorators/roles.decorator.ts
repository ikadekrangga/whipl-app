import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '@whipl/shared';

export const ROLES_KEY = 'roles';

/** learner < author < admin: each role has the rights of the ones before it (SECURITY_GUIDELINES.md §5). */
export const ROLE_RANK: Readonly<Record<UserRole, number>> = { learner: 0, author: 1, admin: 2 };

/**
 * Needs a signed-in user with at least one of these roles (or a higher one):
 * `@Roles('learner')` = any signed-in user, `@Roles('author')` = author or admin.
 * Every route has either @Public() or @Roles(...); anything else is denied (RolesGuard).
 */
export const Roles = (...roles: [UserRole, ...UserRole[]]) => SetMetadata(ROLES_KEY, roles);
