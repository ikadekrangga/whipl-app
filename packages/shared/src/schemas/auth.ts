import { z } from 'zod';

// Request and response contracts of API_SPECIFICATION.md §4.2. Used by the API (validation,
// OpenAPI) and by the web forms, so both sides reject the same input with the same message.

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

/** Normalised (NFC, trimmed, lowercase) as DATABASE_DESIGN.md §3.1 requires. */
export const emailSchema = z
  .string({ error: 'Email wajib diisi' })
  .normalize('NFC')
  .trim()
  .toLowerCase()
  .max(254, { error: 'Email maksimal 254 karakter' })
  .pipe(z.email({ error: 'Format email tidak valid' }));

/** NIST SP 800-63B: length only, no composition rules (SECURITY_GUIDELINES.md §2). */
export const newPasswordSchema = z
  .string({ error: 'Password wajib diisi' })
  .min(PASSWORD_MIN_LENGTH, { error: `Password minimal ${PASSWORD_MIN_LENGTH} karakter` })
  .max(PASSWORD_MAX_LENGTH, { error: `Password maksimal ${PASSWORD_MAX_LENGTH} karakter` });

export const displayNameSchema = z
  .string({ error: 'Nama tampilan wajib diisi' })
  .normalize('NFC')
  .trim()
  .min(2, { error: 'Nama tampilan minimal 2 karakter' })
  .max(50, { error: 'Nama tampilan maksimal 50 karakter' });

export const userRoleSchema = z.enum(['learner', 'author', 'admin']);
export type UserRole = z.infer<typeof userRoleSchema>;

export const registerRequestSchema = z.strictObject({
  email: emailSchema,
  password: newPasswordSchema,
  displayName: displayNameSchema,
});
export type RegisterRequest = z.infer<typeof registerRequestSchema>;

/**
 * An existing password typed to prove identity (login, password change, account deletion).
 * No length rule beyond the maximum: it never reveals which passwords are allowed.
 */
export const currentPasswordSchema = z
  .string({ error: 'Password wajib diisi' })
  .min(1, { error: 'Password wajib diisi' })
  .max(PASSWORD_MAX_LENGTH, { error: `Password maksimal ${PASSWORD_MAX_LENGTH} karakter` });

export const loginRequestSchema = z.strictObject({
  email: emailSchema,
  password: currentPasswordSchema,
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const forgotPasswordRequestSchema = z.strictObject({ email: emailSchema });
export type ForgotPasswordRequest = z.infer<typeof forgotPasswordRequestSchema>;

export const forgotPasswordResponseSchema = z.object({ message: z.string() });
export type ForgotPasswordResponse = z.infer<typeof forgotPasswordResponseSchema>;

export const resetPasswordRequestSchema = z.strictObject({
  // Any unknown, used or expired token is answered with 422 token_invalid by the API.
  token: z.string({ error: 'Token wajib diisi' }).min(1, { error: 'Token wajib diisi' }).max(256),
  newPassword: newPasswordSchema,
});
export type ResetPasswordRequest = z.infer<typeof resetPasswordRequestSchema>;

/** The signed-in user as the API returns it. Never contains the password hash. */
export const publicUserSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  displayName: z.string(),
  role: userRoleSchema,
  createdAt: z.iso.datetime(),
});
export type PublicUser = z.infer<typeof publicUserSchema>;

export const userResponseSchema = z.object({ user: publicUserSchema });
export type UserResponse = z.infer<typeof userResponseSchema>;

export const csrfResponseSchema = z.object({ csrfToken: z.string() });
export type CsrfResponse = z.infer<typeof csrfResponseSchema>;
