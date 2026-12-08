#!/bin/sh
# Dev only (compose.dev.yml): create the Whipl roles on first start of an empty volume.
# Passwords match DATABASE_URL / DATABASE_MIGRATION_URL in .env.example.
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v migrator_password=whipl_dev -v app_password=whipl_dev -v readonly_password=whipl_dev \
  -f /whipl/roles.sql
# `prisma migrate dev` creates a temporary shadow database.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -c 'ALTER ROLE whipl_migrator CREATEDB'
