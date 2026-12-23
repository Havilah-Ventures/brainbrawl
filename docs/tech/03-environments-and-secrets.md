# 3. Environments and secrets

Implements [ADR-0003](../adr/0003-technology-stack.md), [ADR-0011](../adr/0011-cost-policy.md) (free tiers only) and the CLAUDE.md rule that secrets stay server-side and are never committed.

## Environments

| | Local | CI | Production |
|---|---|---|---|
| Purpose | Development and phone testing on the home network | Every PR and push | Family and friends tests, then public |
| Web app | `next dev` | `next build && next start` | Vercel Hobby |
| Supabase | Supabase CLI in Docker | Supabase CLI in Docker, fresh each run | One Supabase Free project |
| Data | Seed questions + whatever you play | Seed only; thrown away | Real games; 30-day retention (ADR-0009) |
| Created in | Phase 0 | Phase 0 | When Phase 1 is ready for the first family test |

**No staging environment** for now. CI runs against a fresh local stack that matches production's migrations, and the Free plan's second project is kept in reserve. A staging project is worth adding when real players depend on production staying up.

**No Vercel preview deployments.** They would either break (no database) or point at production data. Turned off in `vercel.json` (`git.deploymentEnabled: false`), since releases go through GitHub Actions ([below](#release-flow)).

### Testing on real phones (local)

Phones on the same Wi-Fi can play a local game:

- Run `next dev` bound to the network (`-H 0.0.0.0`) and set `NEXT_PUBLIC_SUPABASE_URL` to the PC's LAN address (for example `http://192.168.1.20:54321`), not `localhost`.
- Set `DEV_ORIGIN` to the same address (for example `192.168.1.20`) in `apps/web/.env.development.local`. `next.config.ts` then allows that origin, which Next.js otherwise blocks for pages loaded from another device.
- Plain HTTP on a LAN address is not a secure context, so the Wake Lock API and clipboard sharing don't work there. The app already treats both as optional (design guide §13), and real-phone checks of those happen on production.
- Windows Firewall must allow the two ports on private networks; Phase 0 documents the exact commands.

### Free-tier facts that shape the plan

Checked again at Phase 0 and before any public launch (ADR-0011).

- **Supabase Free pauses a project after a week without activity.** Before a planned game night, open the dashboard and resume it if needed. No keep-alive hacks.
- **Realtime limits** (concurrent connections and messages per month) cap how many rooms can run at once; step 3 does the arithmetic for a 12-player game.
- **Vercel Hobby is for non-commercial use.** Monetisation means a plan change first ([ADR-0011](../adr/0011-cost-policy.md)).

## Variables and secrets

| Name | Secret? | Used by | Local | CI | Production |
|---|---|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | No | Browser + server | `.env.local` (from `supabase status`) | Set by the job | Vercel env |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | No (public by design; RLS protects data) | Browser + server | `.env.local` | Set by the job | Vercel env |
| `NEXT_PUBLIC_SITE_URL` | No | Browser: invite links and QR codes | Leave unset (links use the opened address) | Unset | Vercel env: `https://quizcrown.vercel.app` |
| `SUPABASE_SECRET_KEY` | **Yes** | Server only: `server/supabase.ts` | `.env.local` | Set by the job | Vercel env (sensitive) |
| `RATE_LIMIT_SECRET` | **Yes** | Server only: keys IP addresses for rate limits so raw IPs are never stored | `.env.local` (any random value) | Set by the job | Vercel env (sensitive) |
| `GOOGLE_SIGN_IN` | No | `on` shows Google sign-in (ADR-0036). Turn it on only once production's Supabase has the Google client, *Allow manual linking* and the `/auth/callback` redirect URL. The client secret lives only in Supabase, never here | `.env.local` (`on`; local Supabase has a placeholder Google client) | `on` in Playwright | Vercel env, Production and Preview |
| `MOVE_CODE_KEY` | For moves | Server only: hashes move codes and seals the session a phone hands over (ADR-0036); at least 32 characters. Changing it ends every move under way, nothing else. Without it, moving says it can't start | `.env.local` (`openssl rand -hex 32`) | Set by the job | Vercel env (sensitive), Production and Preview |
| `DAILY_ENABLED` | No | Server only: `on` turns the Daily (`/daily`) on; off unless set. Read per request, so switching needs no rebuild | `.env.local` (`on` to try it) | `on` for the Daily's e2e test (Playwright config) | Vercel env: Preview `on`; Production unset until launch |
| `NEXT_PUBLIC_SENTRY_DSN` | No | Browser + server | Unset (Sentry off) | Unset | Vercel env |
| `SENTRY_AUTH_TOKEN` | **Yes** | Release build only (uploads source maps) | — | — | GitHub secret |
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | Token **yes** | Release workflow | — | — | GitHub secrets |
| `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_REF` | Token and password **yes** | Release workflow (`supabase db push`) | — | — | GitHub secrets |
| `OPENAI_API_KEY` | **Yes** | Phase 2 pipeline only; never the web app (ADR-0007) | — | — | — |

Supabase's current API keys are used: a **publishable** key for the browser and a **secret** key for the server. They replace the older `anon` and `service_role` JWT keys and can be rotated without downtime. Supabase rejects a secret key sent from a browser.

### Why the server needs the secret key at all (P7)

Round results are computed by the engine in a server action, then written by `apply_round_result` ([ADR-0004](../adr/0004-game-authority-boundary.md)). If a player's session could call that function, a player could post any scores they liked from the browser console. The same goes for joining: a direct call would skip the nickname filter and the rate limits.

So **every write function is executable only by the server** (`revoke execute … from public, anon, authenticated`) and is called with the secret key from `server/commands/`, passing the user id from the verified session. Players can call only three read functions directly: the snapshot, the question and the heartbeat. The [security model](06-security-model.md#database-access) lists every function and who may call it.

### Rules

1. **Committed:** `.env.example` with every name and no values. **Never committed:** any `.env*` file with values (already in `.gitignore`).
2. **Validated at startup:** `src/env.ts` parses the environment with Zod and fails the build or boot with a clear message. The client part may only contain `NEXT_PUBLIC_*` names; the schema enforces it.
3. **One reader:** only `env.ts` reads `process.env`; only `server/supabase.ts` reads the secret key ([lint rules](02-tooling-and-ci.md#enforcing-the-architecture)).
4. **Not in logs:** the structured logger redacts any field named like a key, token or password, and Sentry runs with `sendDefaultPii: false`. Logs carry room and round ids, never nicknames.
5. **Scanned:** gitleaks in CI on every PR.
6. **Rotated** if one ever appears in a commit, a log or a chat, even briefly: rotate first, then clean up.

## Release flow

### Today (since Playtest 1, 2026-12-19)

Production went live before the release workflow below was built, so for now:

- **Vercel deploys from GitHub on every merge to `main`** (Git integration; preview deployments off). Project `quizcrown` in the `havilah-ventures-projects` team, root `apps/web`, functions in London (`lhr1`), at <https://quizcrown.vercel.app> (the address to share; invite links use it through `NEXT_PUBLIC_SITE_URL`).
- **The database is updated by hand, before the merge.** Vercel deploys the moment a PR merges, so a PR that adds a migration must have it applied to production first: `supabase db push --remote` (the linked project, `quizcrown` in London, `eu-west-2`). "Expand, then contract" keeps the old app working against the new schema in between.
- **Question bank changes are loaded the same way, before the merge**: `supabase db push --remote --include-seed`. The CLI remembers the seed file in `supabase_migrations.seed_files`, and when the file changes it only updates that record ("Updating seed hash") without running it. So first delete the record (`delete from supabase_migrations.seed_files where path = 'supabase/seed/seed.sql'`), then push, and check the per-category counts afterwards. The seed upserts by `ref`, so running it again is safe.
- **Settings** were set once: anonymous sign-ins turned on by pushing a config that declares only that setting (a full `supabase config push` would copy local-only values to production), and the two secrets added to Vercel as sensitive variables straight from the CLI, never printed.

When `release.yml` lands (milestone 1.7), the Git integration is switched off and the flow below replaces this section.

### Planned

One workflow, `.github/workflows/release.yml`, runs after CI passes on `main` (and can also be started by hand).

```
merge to main ─► CI green ─► release.yml
                               1. supabase db push        (apply new migrations to production)
                               2. vercel build --prod     (Sentry source maps uploaded here)
                               3. vercel deploy --prebuilt --prod
                               4. smoke check: GET /api/health → 200, database reachable
```

- **Migrations go first**, so new code never runs against an old schema. In return, every migration must keep the previous app version working: add columns and functions first, remove old ones in a later release ("expand, then contract").
- **Deploying from GitHub Actions** instead of Vercel's Git integration keeps that order guaranteed, removes preview deployments, and works whatever the repo's visibility or owner.
- **Rollback:** the app rolls back instantly with Vercel's "promote previous deployment". The database doesn't roll back; a bad migration is fixed with a new forward migration, which "expand, then contract" keeps small.
- **Concurrency:** one release at a time (`concurrency: release`, no cancellation), so two merges can't interleave migrations.
- **The production Supabase project and Vercel project are created at the first family-test milestone**, not in Phase 0, so nothing idles on a free tier before it's needed. Creating them needs no payment, but you create both accounts and grant the GitHub secrets yourself.
