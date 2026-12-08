import { Injectable } from '@nestjs/common';
import type { PublicUser } from '@whipl/shared';

import type { User } from '../../generated/prisma/client.js';
import { UsersRepository } from './users.repository.js';

/** The API shape of a user (publicUserSchema): never the password hash or status. */
export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}

@Injectable()
export class UsersService {
  constructor(private readonly users: UsersRepository) {}

  /** An active user by id, or null if deleted or disabled. */
  async findActive(id: string): Promise<User | null> {
    const user = await this.users.findById(id);
    return user?.status === 'active' ? user : null;
  }
}
