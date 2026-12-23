# ADR-0036: Sign-in for hosts who want it, and a code to move to a new phone

- Status: Accepted
- Date: 2026-12-22
- Supersedes, in [ADR-0015](0015-host-accounts.md):
  - "Hosts need an account to create a room": a quick game still needs no sign-up;
  - the email-only sign-in method, which comes later beside Google.

  ADR-0015's age rule, data, deletion and family-friendly lock stand.
- Changes: [ADR-0006](0006-guest-identity.md). A player can carry their anonymous identity to a new phone.

## Context
Three planned features need a lasting owner:
- a crew owner whose crew must survive a lost phone ([ADR-0033](0033-crews-and-the-traveling-crown.md));
- a host's own quizzes ([ADR-0038](0038-host-made-quizzes.md));
- a host pass ([ADR-0039](0039-host-pass.md)).

Players need something different. A Daily streak or a crew seat shouldn't vanish with a new phone. The review found "no account to protect a streak".

ADR-0015 planned email sign-in for every host. Two things have changed since:
- **The instant party matters more.** Asking for an account before a quick game would undo it, and the review counts "joining needs no app or sign-up" as a strength.
- **Email needs a sending domain,** which comes last ([ADR-0032](0032-build-complete-then-prove.md)). Supabase's built-in email is for development only.

Children play, so the players' answer must work without personal data ([ADR-0009](0009-children-and-privacy.md)).

## Decision

### Who signs in
- **Nobody, to play or to host a quick game.** Rooms, the Daily, solo and joining stay as they are.
- **A signed-in account** is needed only to:
  - own a crew, aged 18 or over;
  - make quizzes, from 13 or the country's higher age of digital consent;
  - buy the host pass, aged 18 or over.
- **Optional for any player** at the account age who wants their progress kept with an account rather than a phone.

### How
- **Google sign-in now**, through Supabase Auth.
  - Free, and it needs no domain or email provider.
  - The account is linked to the phone's existing anonymous user, so its id, streak and history carry over (identity linking, as ADR-0015 planned).
- **Email one-time code** (ADR-0015's method) joins once the domain and a sending provider exist. Choosing the provider is asked first ([ADR-0011](0011-cost-policy.md)).
- **Sign in with Apple** waits for an Apple developer account, about $99 a year, which is asked first.
- **Age,** as ADR-0015:
  - country and birth year at sign-up, with no default and no hint;
  - under the minimum, a neutral message;
  - hosts under 18 can't turn off family-friendly.
- **Deletion:**
  - an account holder can delete their account in the app;
  - accounts unused for 24 months are deleted.

### Moving to a new phone, for anyone, with no personal data
- **Starting a move:** in the menu, **Move to a new phone** shows a one-time code of 10 characters and a QR code. It's valid for 15 minutes and stored hashed.
- **Finishing it:** on the new phone, **I have a move code** takes the old identity over, with:
  - the Daily streak and history;
  - crew seats and crown history;
  - the knowledge profile;
  - an account link, if there is one.

  The old phone's session ends.
- **Done on the server.** The new phone's fresh anonymous user hands over to the old one, so nothing about the player is re-keyed or copied by the phone.
- **Not moved:** settings kept only on the phone, such as sound and solo bests. They're shown as starting fresh.
- **Limits:** 3 codes an hour per identity, 10 attempts an hour per phone.
- **For crew members,** the owner's one-time rejoin link of ADR-0033 does the same for one crew seat.

### Data
- **An account adds:** the email and name Google returns, country, birth year and a display name. Nothing is added for players without an account.
- **A move code is:** a hash, an expiry and a used time, deleted after 24 hours.
- `/privacy` is updated before sign-in reaches testers. A privacy lawyer reviews it before the public launch.

## Consequences
- **Migrations:**
  - account profiles, readable only by their owner;
  - move codes, with RLS and no direct access;
  - server-only functions to link, move and delete;
  - pgTAP tests for each.
- **Screens, in the design guide first:**
  - sign-in at the moment it's needed: creating a crew, opening the quiz maker, or buying a pass;
  - the account page;
  - the age step;
  - Move to a new phone, and I have a move code.
- **The 30-day clean-up of anonymous users** spares linked accounts and active crew members.
- **Google sign-in setup:** the owner creates a free Google Cloud OAuth client. The client secret lives only in Supabase's settings, never in the repo.
- **End-to-end:**
  - a player with a streak moves to a new browser and keeps it;
  - a signed-in host creates a crew;
  - a quick game still needs no sign-in.
- **Measured:** `account_linked` and `identity_moved`.

## Alternatives considered
- **Accounts for every host,** as ADR-0015 decided: rejected. It slows the instant party, the game's strongest moment.
- **Email only, now:** blocked until the domain exists, and Google covers most people.
- **Optional player accounts with email for everyone:** children play. The move code solves the lost-phone problem with no personal data.
- **Recovery by nickname,** where you tap your name: easily abused outside a crew. A crew's owner can vouch with a rejoin link. A stranger can't.
