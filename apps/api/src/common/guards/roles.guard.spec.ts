import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';

import { Public } from '../decorators/public.decorator.js';
import { Roles } from '../decorators/roles.decorator.js';
import { RolesGuard } from './roles.guard.js';

@Public()
class PublicController {
  open(): void {}
  @Roles('admin')
  adminOnly(): void {}
}

class PlainController {
  undecorated(): void {}
  @Roles('learner')
  signedIn(): void {}
}

type Role = 'learner' | 'author' | 'admin' | null;

function contextFor(controller: object, handler: string, role: Role): ExecutionContext {
  const prototype = (controller as { prototype: Record<string, unknown> }).prototype;
  return {
    getHandler: () => prototype[handler],
    getClass: () => controller,
    switchToHttp: () => ({ getRequest: () => ({ session: { role } }) }),
  } as unknown as ExecutionContext;
}

const guard = new RolesGuard(new Reflector());
const check = (controller: object, handler: string, role: Role) => () =>
  guard.canActivate(contextFor(controller, handler, role));

describe('RolesGuard', () => {
  it('denies a route without @Public() or @Roles() even for an admin (default deny)', () => {
    expect(check(PlainController, 'undecorated', 'admin')).toThrow(
      expect.objectContaining({ code: 'forbidden' }),
    );
  });

  it('@Public() on the controller admits anyone', () => {
    expect(check(PublicController, 'open', null)()).toBe(true);
  });

  it('a handler rule replaces the controller rule', () => {
    expect(check(PublicController, 'adminOnly', null)).toThrow(
      expect.objectContaining({ code: 'unauthenticated' }),
    );
    expect(check(PublicController, 'adminOnly', 'author')).toThrow(
      expect.objectContaining({ code: 'forbidden' }),
    );
    expect(check(PublicController, 'adminOnly', 'admin')()).toBe(true);
  });

  it("@Roles('learner') admits every signed-in role", () => {
    for (const role of ['learner', 'author', 'admin'] as const) {
      expect(check(PlainController, 'signedIn', role)()).toBe(true);
    }
    expect(check(PlainController, 'signedIn', null)).toThrow(
      expect.objectContaining({ code: 'unauthenticated' }),
    );
  });
});
