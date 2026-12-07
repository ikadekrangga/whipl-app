import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Marks a route as accessible without a session. Enforced by the auth guard (T4.x). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
