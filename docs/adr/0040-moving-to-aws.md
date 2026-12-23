# ADR-0040: Moving the backend to AWS, when and how

- Status: Accepted as a plan. This records the plan and its trigger now. The move itself is confirmed by a later ADR when the trigger is met.
- Date: 2026-12-22
- Would supersede, when confirmed: the Supabase parts of [ADR-0003](0003-technology-stack.md) and [ADR-0006](0006-guest-identity.md), and the budget of [ADR-0011](0011-cost-policy.md).

## Context
The owner plans to move the backend from Supabase to AWS once the game proves itself. Supabase serves us well today, on its free plan:
- Postgres with RLS;
- anonymous and Google sign-in;
- Realtime;
- scheduled jobs.

**Limits we'll meet as we grow:**
- about 200 realtime connections on Free and 500 on Pro;
- projects that pause when inactive;
- one region;
- the controls an acquirer or a school district may ask for.

AWS offers more room, regions and enterprise controls, at a higher base cost. Moving too early would spend time and money before we know the load.

## Decision

### When
After the gate of [ADR-0032](0032-build-complete-then-prove.md): 100 players returning daily for 14 days. And when at least one of these is true:
- measured load nears a Supabase plan limit (realtime connections, database size or egress);
- Supabase Pro plus add-ons would cost more than the AWS setup below;
- a buyer, investor, school or enterprise customer needs AWS, a region, or controls Supabase can't give;
- the business has the budget, or AWS credits, for it.

### Target, to be confirmed then
| Today (Supabase) | AWS |
|---|---|
| Postgres, RLS, SQL functions, pgTAP | Amazon RDS for PostgreSQL or Aurora PostgreSQL. The same SQL, migrations and tests |
| Auth: anonymous users and Google | Amazon Cognito: user pools for Google and email, identity pools for guests, or a small token service of our own |
| Realtime | AWS AppSync Events, or API Gateway WebSockets |
| `pg_cron` jobs | `pg_cron` on RDS, or EventBridge Scheduler with Lambda |
| Storage for picture and sound assets | Amazon S3 with CloudFront |
| Email (once the domain exists) | Amazon SES |
| Web app on Vercel | Stays on Vercel, or moves to AWS Amplify Hosting, decided then |

### Preparing now, at no cost
- **Keep the logic portable:**
  - rules in `packages/game-engine`;
  - state changes in plain Postgres functions, which run on any Postgres.
- **Keep Supabase-specific calls behind the server modules** in `apps/web/src/server`, so they can be swapped:
  - `auth.uid()` in SQL;
  - the client libraries;
  - Realtime channels.
- **Don't adopt Supabase-only features** without noting them here, for example Edge Functions or storage transformations.
- **Before deciding,** rehearse a restore of a production dump into plain Postgres, and run the pgTAP suite against it.

## Consequences
- Nothing is built or paid for now.
- The later ADR confirms:
  - the target;
  - a new budget (RDS or Aurora alone costs more than today's $0);
  - a migration plan with a rehearsal, a short read-only window, and a way back.
- **AWS Activate credits** for startups may cover the first year. Applying is the owner's call.

## Alternatives considered
- **Move now:** costs more and adds work before there is load to justify it.
- **Stay on Supabase for good:** possible. Supabase Pro and its larger plans may be enough. The trigger above decides on evidence.
- **Another provider** (Google Cloud, Azure, Neon with a separate auth and realtime): weighed in the later ADR, against the owner's preference for AWS.
