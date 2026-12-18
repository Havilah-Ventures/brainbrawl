# Supabase

The local database for BrainBrawl. Commands run from the repo root and need Docker Desktop.

| Command | Does |
|---|---|
| `pnpm db:start` / `pnpm db:stop` | Local Supabase up and down (Studio at http://localhost:54323) |
| `pnpm db:reset` | Recreate the database from `migrations/` and load `seed/seed.sql` |
| `pnpm db:new <name>` | New migration file. Migrations are the only way to change the schema |
| `pnpm db:test` | pgTAP tests in `tests/`, the integration tests in `integration/` (Vitest), then the web app's command tests (`apps/web/src/server/commands/*.db.test.ts`) |
| `pnpm db:types` | Regenerate `apps/web/src/server/database.types.ts` after a migration |
| `pnpm seed:build` | Validate `seed/questions/*.json` and regenerate `seed/seed.sql` |

Design: [data model](../docs/tech/04-data-model.md) and [security model](../docs/tech/06-security-model.md).
