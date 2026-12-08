import { defineConfig } from 'prisma/config';

// Prisma CLI configuration. Migrations run with the DDL role (DATABASE_MIGRATION_URL,
// DATABASE_DESIGN.md §6); the app itself connects with DATABASE_URL (DML only).
// The datasource is optional so `prisma generate` works without a database (CI, Docker).
const url = process.env['DATABASE_MIGRATION_URL'];

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  ...(url ? { datasource: { url } } : {}),
});
