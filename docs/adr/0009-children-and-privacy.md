# ADR-0009: Children, privacy and safety

- Status: Accepted; for hosts, the "no email" line is superseded by [ADR-0015](0015-host-accounts.md) (hosts from 13 sign in with an email; players stay guests); crew results are kept until 12 months after a crew's last game ([ADR-0021](0021-crews.md)); adults can opt in to a mailing list kept apart from play ([ADR-0019](0019-tester-mailing-list.md))
- Date: 2026-12-17

## Context
BrainBrawl targets families, so children will play. Children's data is regulated (for example COPPA in the US and GDPR-K/age-appropriate design rules in the UK and EU). Building child accounts and photo moderation before we know people enjoy the game would be costly and risky.

## Decision
For the MVP:
- Children under 13 can play **as guests only**: a nickname and a preset avatar.
- **No** child accounts, **no** photo uploads, **no** public profiles, **no** player search, **no** chat.
- Collect the minimum data: nickname, avatar choice, and gameplay events tied to an anonymous id. No email, real name, location or contacts.
- **Nickname filter**: length and character limits plus a profanity/abuse filter (blocklist with normalization against leetspeak), checked on the server. The host can remove a player.
- **Retention**: anonymous users and their room data are deleted after 30 days of inactivity ([ADR-0006](0006-guest-identity.md)).
- **Family-friendly** content filtering is on by default; hosts can turn it off for adult groups.
- Shareable result cards show nicknames and scores only.
- A **privacy policy and terms** must be published before any public launch, which means before sharing the link beyond family and friends.

## Consequences
- The MVP avoids most child-data obligations, but this is not legal advice. Get a legal review before any commercial launch or before adding accounts or uploads.
- Phase 3 (accounts and uploads) requires its own ADR covering age assurance, parental consent, moderation and retention.

## Alternatives considered
- **Age gate plus child accounts in the MVP**: too much compliance work before product validation.
- **No filtering for private rooms**: rejected; families share links, and nicknames show up on shared result cards.
