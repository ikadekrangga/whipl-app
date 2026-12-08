-- Database roles for Whipl (DATABASE_DESIGN.md §8). Idempotent: safe to run again, also
-- after migrations (it re-applies grants and the audit_logs restriction).
--
-- Run as a superuser / admin role, connected to the target database:
--   psql -v ON_ERROR_STOP=1 \
--        -v migrator_password=... -v app_password=... -v readonly_password=... \
--        -d whipl -f roles.sql
--
--   whipl_migrator  DDL, owns the schema; used only by `prisma migrate deploy`
--   whipl_app       DML only; INSERT/SELECT on audit_logs (append-only)
--   whipl_readonly  SELECT only (analytics, debugging)

SELECT format('CREATE ROLE %I LOGIN', name)
FROM (VALUES ('whipl_migrator'), ('whipl_app'), ('whipl_readonly')) AS roles(name)
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = name)
\gexec

-- Passwords are always (re)set so rotating them is just running this file again.
SELECT format('ALTER ROLE whipl_migrator WITH LOGIN PASSWORD %L', :'migrator_password') \gexec
SELECT format('ALTER ROLE whipl_app WITH LOGIN PASSWORD %L', :'app_password') \gexec
SELECT format('ALTER ROLE whipl_readonly WITH LOGIN PASSWORD %L', :'readonly_password') \gexec

-- The migrator owns the database and the public schema, so tables it creates belong to it.
SELECT format('ALTER DATABASE %I OWNER TO whipl_migrator', current_database()) \gexec
ALTER SCHEMA public OWNER TO whipl_migrator;
SELECT format('REVOKE CREATE ON DATABASE %I FROM PUBLIC', current_database()) \gexec
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO whipl_app, whipl_readonly;

-- Tables and sequences created later by the migrator.
ALTER DEFAULT PRIVILEGES FOR ROLE whipl_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO whipl_app;
ALTER DEFAULT PRIVILEGES FOR ROLE whipl_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO whipl_app;
ALTER DEFAULT PRIVILEGES FOR ROLE whipl_migrator IN SCHEMA public
  GRANT SELECT ON TABLES TO whipl_readonly;

-- Tables that already exist (when this file is run after migrations).
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO whipl_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO whipl_app;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO whipl_readonly;

-- Keep audit_logs append-only and migration history read-only for the app
-- (same statements as in the init migration).
SELECT 'REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM whipl_app'
WHERE to_regclass('public.audit_logs') IS NOT NULL
\gexec
SELECT 'REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public._prisma_migrations FROM whipl_app'
WHERE to_regclass('public._prisma_migrations') IS NOT NULL
\gexec
