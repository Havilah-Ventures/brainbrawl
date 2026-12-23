# 6. Security model

How Quiz Crown keeps scores honest, answer keys hidden, children's data minimal and secrets on the server. It implements [ADR-0004](../adr/0004-game-authority-boundary.md), [ADR-0006](../adr/0006-guest-identity.md), [ADR-0009](../adr/0009-children-and-privacy.md) and the CLAUDE.md security rules.

## The rule in one paragraph

**The browser can read its own room through three functions and nothing else, and it can't write anything directly.** Every change goes through a server action that validates the input with Zod, checks the player's verified session, applies rate limits and filters, and then calls a database function that only the server can execute. Tables have RLS enabled with **no policies for players at all**, so a player who opens the browser console and talks to the database directly finds nothing to read and nothing to call, apart from those three functions.

## Layers

```
Phone ──► Server action ──────────────────────────────► Write function ──► Tables
  │        Zod · verified session · rate limit ·         (server only,       (RLS on, no
  │        nickname filter · engine                       secret key)         player policies)
  │
  ├──► Read functions: get_room_snapshot, get_round_question, heartbeat   (players; membership checked inside)
  └──► Realtime: private channel room:{id}   (RLS on realtime.messages: members only)
```

| Layer | Stops |
|---|---|
| Zod schemas (`contracts`) | Malformed or oversized input, unknown fields |
| Verified session | Pretending to be another player. The server action verifies the session's JWT signature (`getClaims`) and passes the user id to the function itself; the browser never supplies it |
| Rate limits | Code guessing, room spam, join floods |
| Nickname filter | Offensive names (ADR-0009) |
| Engine | Any score not produced by the rules |
| Function guards | Wrong room, wrong state, too late, duplicates, more than 30 players |
| Constraints and indexes | Double answers, duplicate names and avatars, impossible times |
| RLS and grants | Everything else: direct table access, calling server-only functions |

## Database access

### Tables

| Table | Players (`anon`, `authenticated`) | Server (secret key) | Notes |
|---|---|---|---|
| All tables in [the data model](04-data-model.md) | **No access.** RLS on, no policies, privileges revoked | Full | Players read through the read functions below |
| `game_events` | No access | `insert` only | No role, not even the server, may `update` or `delete` it; only retention deletes rows, by cascading from rooms |
| `rate_limits` | No access | Through `hit_rate_limit` only | See [Rate limits](#rate-limits) |
| `mailing_list` | No access, not even to the caller's own row | Through `join_mailing_list` to write; read only by the owner in the SQL editor | Not linked to any player (ADR-0019). Same reply whether an address is new, known or from a bot |

Supabase grants `anon` and `authenticated` access to new tables in `public` by default. The first migration revokes that and changes the default privileges, so a forgotten `revoke` can't expose a future table. The local config also sets `auto_expose_new_tables: false`:

```sql
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
-- PUBLIC's execute on new functions is a global default, so it is revoked globally
alter default privileges revoke execute on functions from public;
-- the server keeps full access to tables, including future ones
alter default privileges in schema public grant all on tables    to service_role;
alter default privileges in schema public grant all on sequences to service_role;
```

The GraphQL endpoint (`pg_graphql`) is disabled; nothing uses it, and it would be a second door.

### Functions

Every function is `security definer`, sets `search_path = ''` and uses fully qualified names (CLAUDE.md), and has `execute` revoked from `public` before it is granted to exactly one role.

| Function | Executed by | Checks inside |
|---|---|---|
| `get_room_snapshot(code)` | Players | Caller is a member (active, or `left` returning). Never returns `questions` rows, `correct_choice` of an unclosed round, or other players' choices |
| `get_round_question(round_id)` | Players | Member and game player; `now() ≥ revealed_at`. Returns text, options in display order, category, difficulty. Never the key |
| `heartbeat(room_id)` | Players | Member; updates only the caller's `last_seen_at` |
| `create_room` · `join_room` · `leave_room` · `update_settings` · `remove_player` · `transfer_host_if_absent` · `add_late_player` · `vote_rematch` · `submit_feedback` | Server | Takes the verified user id as an argument. Host-only actions check `host_player_id`. `join_room` locks the room row, so the 12-player limit holds under simultaneous joins |
| `submit_answer` | Server | Member, eligible for the round, `revealed_at ≤ now() ≤ ends_at + 500 ms`, round `scheduled`; the unique constraint stops a second answer |
| `load_game_start` · `load_round_for_close` | Server | Return what the engine needs. The start: host only; settings, connected players and candidate questions with when the room's players last saw them. The close: member; the round, its answers, game players, who is eligible, whether it may close yet, and the correct slot (from `questions.correct_index` through `option_order`) |
| `start_game` · `apply_round_result` | Server | Write engine output in one transaction with the event and the broadcast. `apply_round_result` is idempotent and rejects stale answer sets ([game flow](05-game-flow.md#why-the-close-is-safe)) |
| `join_mailing_list` | Server | A filled-in hidden field stores nothing and says nothing. The table checks the address shape, lower case and length |
| `hit_rate_limit` | Server | |
| Cleanup jobs | `pg_cron` only | [Retention](#retention) |

The server uses its **secret key** for every function in the "Server" rows. That key never leaves the server ([environments](03-environments-and-secrets.md#variables-and-secrets)).

### Answer-key protection

The correct answer reaches a phone only after its round closes. Each step that could leak it is closed separately:

| Leak path | Closed by |
|---|---|
| Reading `questions` | No player access to the table |
| Reading `rounds.correct_choice` early | No player access to `rounds`; the column is null until close anyway |
| The question fetch | `get_round_question` returns no key; the shuffle means the authored order gives nothing away |
| The snapshot | Includes `correct_choice` only for closed rounds |
| Broadcasts | `round.answered` carries counts only; the key first appears in `round.closed` |
| Server action responses | `submitAnswer` returns `received_at`, never whether the answer was right |
| Logs and Sentry | The server logs round ids, never question content or keys |

A pgTAP test asserts each row of this table ([testing](07-testing-and-delivery.md#database-tests-pgtap)).

### Realtime

Room channels are **private** (`private: true`), so Realtime checks RLS policies on `realtime.messages` when a phone joins a channel:

```sql
-- Receive broadcasts and presence: members of the room only
create policy "members read room channel" on realtime.messages for select to authenticated
using (
  realtime.messages.extension in ('broadcast', 'presence')
  and public.is_room_member(split_part(realtime.topic(), ':', 2)::uuid)
);

-- Send: presence only. Phones never send broadcasts; only the database does (realtime.send)
create policy "members track presence" on realtime.messages for insert to authenticated
with check (
  realtime.messages.extension = 'presence'
  and public.is_room_member(split_part(realtime.topic(), ':', 2)::uuid)
);
```

- `is_room_member` is a `security definer` helper with `search_path = ''`, executable by `authenticated`, returning only true or false. It takes the room id as text, so a malformed topic is a plain "no" rather than an error. The policies also require the topic to start with `room:`.
- Shared helpers live in an `internal` schema that the API doesn't expose and no role may use directly; security-definer functions call them as their owner.
- Public channels are turned off for the project ("allow public access" disabled), so every channel goes through these policies. This is a dashboard setting on the hosted project, applied with the production setup in milestone 1.7.
- A removed player's open connection may still receive messages until it reconnects, because Realtime checks policies when the channel is joined. No message carries anything secret, and their phone switches to the removed screen on `player.removed`.

## Identity

| Topic | Decision |
|---|---|
| Sign-in | `signInAnonymously()` when a person first creates or joins a room, not on the Home screen, so casual visitors don't become users |
| Session | Supabase session in cookies through `@supabase/ssr`, refreshed by `proxy.ts`. A device keeps its identity, which makes reconnects work (ADR-0006) |
| Verifying on the server | Server actions call `getClaims()`, which checks the JWT signature, and use only its `sub` as the user id |
| Abuse | Supabase's built-in limit on anonymous sign-ins per IP is raised to 100 an hour, so a 30-player room on one Wi-Fi fits (ADR-0018; production is set in the project's Auth settings to match `supabase/config.jsonc`). Phones sign in from the browser, not through the server, so the limit counts each phone's address rather than the server's. CAPTCHA (Cloudflare Turnstile, free) is ready to turn on if abuse appears (ADR-0006) |
| Accounts | None in Phase 1. Linking an email later keeps the same user id (Phase 3) |

## Rate limits

Stored in Postgres, so no new service is needed (ADR-0011). A fixed-window counter: `hit_rate_limit(key, limit, window)` increments and returns whether the caller is over the limit, in one statement.

| Action | Per user | Per IP |
|---|---|---|
| Create room | 5 an hour | 20 an hour |
| Join attempt (including wrong codes) | 20 in 10 minutes | 150 in 10 minutes (a 30-player room on one Wi-Fi, ADR-0018) |
| Nickname rejected by the filter | 10 in 10 minutes | — |
| Mailing-list sign-up | 5 an hour | 30 an hour |
| Sign-ups for one email address | 3 a day, keyed by `HMAC(RATE_LIMIT_SECRET, email)`; over it, the reply is still "You're on the list" and nothing is stored | — |
| Move code shown (ADR-0036) | 3 an hour | — |
| Move code tried (including wrong codes) | 10 an hour | — |
| Any other command | 120 a minute | 600 a minute |

- **Move codes can't be guessed or read back.** A code is 10 characters from the same 30 (30¹⁰ ≈ 6 × 10¹⁴), lives 15 minutes, works once, and allows 10 tries an hour per phone. The database keeps only `HMAC(MOVE_CODE_KEY, code)`; the session handed over is sealed with AES-256-GCM under a key derived from the same secret, and deleted once the move is used or taken back.
- **Code guessing is hopeless.** With 30⁶ ≈ 730 million codes and, say, 100 open rooms, one guess has about a 1 in 7 million chance; 60 guesses per 10 minutes per IP makes finding a room by luck impractical.
- **IP addresses are never stored.** The key is a keyed hash, `HMAC(RATE_LIMIT_SECRET, ip)`, and rows are deleted when their window ends. The IP comes from Vercel's `x-forwarded-for` header, which Vercel sets itself.
- Hitting a limit returns `join.error.rateLimited` ("Too many tries. Wait a minute and try again.").

## Nickname filter

Checked on the server in `joinRoom` and `createRoom`, never only in the browser (ADR-0009).

1. **Shape:** 2–16 characters after trimming; letters of any language, digits, spaces and `.'_-`; no more than 3 repeated characters in a row.
2. **Normalise a copy for matching:** Unicode NFKC, lower case, accents removed, leetspeak mapped (`0→o 1→i 3→e 4→a 5→s 7→t @→a $→s`), separators and repeats collapsed.
3. **Match** against a blocklist kept in the repo: strong words match anywhere in the name; words that are also innocent substrings match whole words only, so "Scunthorpe"-style names aren't rejected.
4. **Reserved names:** `host`, `admin`, `moderator`, `quizcrown` and the like.
5. **Message:** always "Let's pick a different name." The rejected word is never repeated or described (design guide §12).

The blocklist is the English [LDNOOBW](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words) list (CC BY 4.0, credited in `THIRD-PARTY-NOTICES.md`) plus our own additions in `apps/web/src/server/nickname/additions.ts`. It lives on the server only and never ships to browsers. Settled in milestone 1.3:

- Words of three letters or fewer, and the words listed in `WHOLE_WORD_ONLY` (`ass`, `cunt`, `tit`…), match only as whole words. Words are split on spaces, punctuation and camelCase, and runs of up to three neighbouring words are also read together, so "T.I.T" and "BigAss" are caught but "Class" and "Scunthorpe" are not.
- Phrases match as whole-word sequences. Phrases that are everyday as names ("Girl On Fire", "Jelly Donut") are listed in `IGNORED`.
- "1" is read both as i and as l. Repeated letters are collapsed only when that can't create a different word: "fuuck" is caught, but "Niger" isn't read as a slur.
- The list is English. Names in other scripts are checked for shape only, and the host's *Remove* covers them.
- The uniqueness key is the tidied name in lower case with spaces removed (NFKC), so "Sam", "SAM" and "S am" are the same name in a room.

False positives are fixed in `additions.ts`, with a test for each one in `filter.test.ts`. The host's *Remove* is the backstop for anything the filter misses.

## Retention

`pg_cron` jobs, SQL only, never game rules (ADR-0004):

| Job | Schedule | Does |
|---|---|---|
| Close idle rooms | Every 15 minutes | Rooms with no activity for 2 hours → `closed`; their running games → `abandoned`; one `room.closed` event each |
| Roll up metrics | Daily, 03:00 UTC | Yesterday's anonymous totals into `metrics_daily` |
| Delete old data | Daily, 03:30 UTC | Rooms with no activity for 30 days (cascades to everything in them); anonymous users not seen for 30 days (`auth.users` where `is_anonymous`), as ADR-0006 and ADR-0009 require |
| Clear rate limits | Hourly | Expired windows |

## Web app hardening

| Control | Setting |
|---|---|
| Content Security Policy | Set per request in `proxy.ts` from `src/lib/security-headers.ts` (ADR-0034). Pages rendered per request that show what other people typed (`/r`, `/join`, `/daily`, `/news`) get a fresh nonce and `'strict-dynamic'`. Static pages (home, host setup, solo, how to play, privacy, terms) can't carry a nonce and stay on the CDN: scripts from `'self'` plus inline page data. Everywhere: `connect-src` only us and our Supabase project (https and wss), `frame-ancestors 'none'`, `object-src 'none'`, `base-uri` and `form-action` `'self'`, no `unsafe-eval` outside `next dev`. Vercel previews also allow the Vercel toolbar |
| Other headers | From `next.config.ts` on every response: `Referrer-Policy: strict-origin-when-cross-origin`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and a `Permissions-Policy` turning off camera, microphone, geolocation and topics (wake lock, sharing and the clipboard keep their default: our own origin). HTTPS and HSTS come from Vercel |
| Server actions | Next's built-in origin check stays on; every action validates input whatever the caller |
| Output | React escapes everything; no `dangerouslySetInnerHTML`. Question and nickname text is always rendered as text |
| Share card | Drawn locally from data already on the phone; nothing is uploaded |

## Threat model

| Threat | Example | Defence |
|---|---|---|
| See the answer early | Read the network tab, query `questions` | [Answer-key protection](#answer-key-protection) |
| Fake a score | Call `apply_round_result` from the console | Server-only function; scores come only from the engine |
| Answer twice or change an answer | Replay the request | Unique `(round_id, player_id)` |
| Answer after time | Delay the request, change the phone clock | Database `now()` against `ends_at + 500 ms`; the phone's clock is never used |
| Act as another player | Send another player's id | The user id comes from the verified JWT, never from input |
| Read another room | Guess a room id or code | Membership checked in every read function and in Realtime policies; rate-limited joins |
| Offensive name | Leetspeak slur | Server-side filter, host removal |
| Spam rooms or users | Script that creates rooms | Rate limits, anonymous sign-in limit, CAPTCHA on standby |
| Exhaust free tiers | Many fake rooms using Realtime | Rate limits; quota alerts ([testing and delivery](07-testing-and-delivery.md#cost-check)) |
| Leaked secret | Key in a commit or a log | Never in the browser or git; gitleaks and push protection; log redaction; rotate on any exposure |
| Malicious dependency | Hijacked package version | Lockfile, `minimumReleaseAge`, blocked install scripts, Dependabot review, SHA-pinned actions ([tooling](02-tooling-and-ci.md#dependency-hygiene)) |
| Children's data | Collecting more than needed | Nickname and avatar only; no IPs stored; 30-day deletion; no chat, uploads or profiles (ADR-0009) |

## Before any public launch

From ADR-0009 and ADR-0011, tracked in the Phase 1 milestones:

- Privacy policy and terms pages published.
- Free-tier limits and terms re-checked.
- A security pass against this document, including the Supabase dashboard's security and performance advisors.
