# Supabase Workflow

This project now treats SQL migrations in `supabase/migrations/` as the source of truth for database structure changes.

## Recommended flow

1. Create a new migration file in `supabase/migrations/` using a timestamp prefix.
2. Write the schema change in SQL.
3. Run that exact SQL in Supabase SQL Editor against the target project.
4. Commit the migration file together with any related app code changes.
5. Keep `supabase-schema.sql` as a human-readable current snapshot/reference.

## Naming convention

Use:

`YYYYMMDDHHMMSS_descriptive_name.sql`

Example:

`20260416120000_add_page_count_to_nexus.sql`

## Important rule

Do not make schema changes only in the Supabase dashboard without also creating a matching migration file in this repo.
