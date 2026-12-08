// pnpm --filter @whipl/api create-admin --email <email> --name <display name>
// The password is read from stdin (never from argv, which ends up in shell history), e.g.
//   printf '%s' "$PASSWORD" | pnpm --filter @whipl/api create-admin --email a@b.c --name Admin
// DEPLOYMENT_GUIDE.md §11: the first admin is created this way, never by the seed.
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

import { PrismaPg } from '@prisma/adapter-pg';
import { displayNameSchema, emailSchema, newPasswordSchema, uuidv7 } from '@whipl/shared';

import { hashPassword } from '../src/common/security/password-hash.js';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { loadCommonPasswords } from '../src/modules/auth/password.service.js';
import { loadScriptEnv } from '../src/infra/config/seed-env.js';

export interface CreateAdminInput {
  email: string;
  displayName: string;
  password: string;
}

export type CreateAdminResult = { id: string; outcome: 'created' | 'promoted' | 'unchanged' };

/**
 * Creates an active admin, or makes an existing account an active admin (its password is
 * kept). Audited with actor_id NULL: the actor is whoever ran the script on the server.
 */
export async function createAdmin(
  db: PrismaClient,
  input: CreateAdminInput,
  commonPasswords: ReadonlySet<string>,
): Promise<CreateAdminResult> {
  const email = emailSchema.parse(input.email);
  const displayName = displayNameSchema.parse(input.displayName);
  return db.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({ where: { email } });
    if (existing !== null) {
      if (existing.role === 'admin' && existing.status === 'active') {
        return { id: existing.id, outcome: 'unchanged' };
      }
      await tx.user.update({
        where: { id: existing.id },
        data: { role: 'admin', status: 'active' },
      });
      await tx.auditLog.create({
        data: {
          action: 'user.role_change',
          entityType: 'user',
          entityId: existing.id,
          metadata: { from: existing.role, to: 'admin', via: 'create-admin' },
        },
      });
      return { id: existing.id, outcome: 'promoted' };
    }
    const password = newPasswordSchema.parse(input.password);
    if (commonPasswords.has(password.toLowerCase())) {
      throw new Error('Password terlalu umum. Pilih password lain.');
    }
    const id = uuidv7();
    await tx.user.create({
      data: { id, email, displayName, role: 'admin', passwordHash: await hashPassword(password) },
    });
    await tx.auditLog.create({
      data: {
        action: 'user.create_admin',
        entityType: 'user',
        entityId: id,
        metadata: { via: 'create-admin' },
      },
    });
    return { id, outcome: 'created' };
  });
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks)
    .toString('utf8')
    .replace(/\r?\n$/, '');
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { email: { type: 'string' }, name: { type: 'string' } },
    strict: true,
  });
  if (values.email === undefined || values.name === undefined) {
    throw new Error(
      'Usage: create-admin --email <email> --name <display name> (password via stdin)',
    );
  }
  const { DATABASE_URL } = loadScriptEnv();
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: DATABASE_URL }) });
  try {
    const result = await createAdmin(
      db,
      { email: values.email, displayName: values.name, password: await readStdin() },
      await loadCommonPasswords(),
    );
    console.log(`create-admin: ${result.outcome} (${result.id})`);
  } finally {
    await db.$disconnect();
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    // zod messages and our own text only; never the password.
    console.error(error instanceof Error ? error.message : 'create-admin failed');
    process.exitCode = 1;
  });
}
