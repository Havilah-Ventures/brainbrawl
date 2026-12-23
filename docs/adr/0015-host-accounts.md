# ADR-0015: Host accounts from age 13; players stay guests

- Status: Accepted; the marketing-email line is amended by [ADR-0019](0019-tester-mailing-list.md) (an opt-in mailing list for adults in Phase 1), and hosts can create crews ([ADR-0021](0021-crews.md)). Partly superseded by [ADR-0036](0036-host-sign-in-and-moving-phones.md): an account is needed only to own a crew, make quizzes or buy the host pass, and Google sign-in comes first
- Date: 2026-12-18
- Supersedes: for hosts only, the "no email" line of [ADR-0009](0009-children-and-privacy.md) and the "requiring accounts" rejection in [ADR-0006](0006-guest-identity.md). Everything those ADRs say about players stands.

## Context
The owner wants to know who runs games and how often, and to be able to reach regular hosts. Today every phone is an anonymous guest ([ADR-0006](0006-guest-identity.md)). The database already records rooms, games, players and rematch votes per anonymous id, and a nightly job counts players returning within 7 days, but nobody can be recognised across devices or contacted.

Asking every player for an email was considered and rejected (below): children play, and an email is personal data that brings in parental-consent law (COPPA in the US, GDPR rules for children in the UK and EU). It would also break the promise of joining with only a code.

The host is a different case. Each room has one, it's the person who set the game up, and a host can be expected to be old enough to sign up for an online service. The game is for families, so teenagers should be able to host too.

## Decision

**Who needs an account**
- **Hosts** need an account to create a room. The account also covers every rematch in that room.
- **Players** stay guests: a code, a nickname and a preset Brawler, with no email ([ADR-0009](0009-children-and-privacy.md) unchanged for them). Children of any age can still join.
- An account holder who joins someone else's room plays like any guest there.

**How hosts sign in**
- **Email and a one-time code** (Supabase Auth email OTP). No passwords.
- The email is **linked to the host's existing anonymous user**, keeping the same user id and history. This is the identity linking [ADR-0006](0006-guest-identity.md) planned for Phase 3, brought forward for hosts only.
- The session stays on the device, as for guests. Signing in on another device reaches the same account.

**Age**
- At sign-up the host gives their **country and birth year**. There's no default value and no hint about which answer passes.
- The minimum age is **13, or the age of digital consent in the host's country where that is higher** (for example 16 in Germany, Ireland and the Netherlands, 15 in France). The rule lives in one table in the code, reviewed when countries are added.
- Below the minimum: a neutral message to ask a parent or another adult to host, and a note that they can still join games as a player. The device remembers the answer for 24 hours, so the age can't simply be retried at once.
- **Hosts under 18 can't turn off "family-friendly"**, so a room run by a teenager never gets questions suitable for adults only.

**Data kept for a host**
- Email address, country, birth year and a display name. Nothing else is added for players.
- Used only to sign in, to run the service, and for counts of how often each host plays (games hosted, players per game, rematches, return rate). No marketing email without a separate opt-in, which is not part of Phase 1.
- A host can **delete their account** from the app; their rooms then follow the normal 30-day deletion. Accounts unused for **24 months** are deleted.
- The 30-day deletion of anonymous users ([ADR-0006](0006-guest-identity.md)) never touches linked accounts.

**Before going live**
- **Email delivery:** Supabase's built-in email is for local development only; it sends only a few messages an hour. Production uses a transactional email provider on a free plan. Which one is chosen, and signing up, is asked first ([ADR-0011](0011-cost-policy.md)).
- The **privacy policy and terms** describe host accounts, the age rule and deletion before any host signs up in production.
- A **legal review** of the age rule and the privacy text is recommended before sharing the link beyond family and friends ([ADR-0009](0009-children-and-privacy.md)).

## Consequences
- "Create game" gains a sign-in step the first time on a device. Joining is unchanged.
- The home screen's fine print changes from "no sign-up" to say that players need no sign-up.
- New table for host accounts, readable only by its owner (RLS), and a new server check that only accounts may create rooms. Room creation keeps its rate limits.
- Host-level metrics become possible: a nightly roll-up per host account, alongside the existing anonymous totals.
- One-time codes need rate limits (Supabase provides them) and, if abused, CAPTCHA on sign-up.
- Built as part of milestone 1.7 (production readiness), which already brings https, the privacy policy and the production projects that email sign-in needs.

## Alternatives considered
- **Email for every player**: rejected. Children play; it needs parental consent and adds friction to every join.
- **Hosts 18 and over**: rejected. It shuts out teenagers in a family game. The age-13 line with the country rule and the family-friendly lock cover the risk.
- **Passwords**: rejected. Forgotten passwords and stored credentials cost more than they add.
- **Google or Apple sign-in**: possible later, beside the email code; not needed to answer the question this ADR answers.
- **No accounts, more anonymous metrics**: rejected by the owner. Anonymous ids can't be recognised across devices or contacted.
