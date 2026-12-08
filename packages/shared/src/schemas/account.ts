import { z } from 'zod';

import { currentPasswordSchema, displayNameSchema, newPasswordSchema } from './auth.js';

// The signed-in user's own account (API_SPECIFICATION.md §4.4).

export const profileUpdateSchema = z.strictObject({ displayName: displayNameSchema });
export type ProfileUpdate = z.infer<typeof profileUpdateSchema>;

export const passwordChangeSchema = z.strictObject({
  currentPassword: currentPasswordSchema,
  newPassword: newPasswordSchema,
});
export type PasswordChange = z.infer<typeof passwordChangeSchema>;

export const accountDeleteSchema = z.strictObject({ password: currentPasswordSchema });
export type AccountDelete = z.infer<typeof accountDeleteSchema>;
