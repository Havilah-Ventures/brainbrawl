# ADR-0021: Crews, groups that keep their scores between games

- Status: Accepted. Scheduled in Phase C of the Daily-first roadmap ([ADR-0023](0023-daily-first-strategy.md))
- Date: 2026-12-20
- Changes:
  - [ADR-0009](0009-children-and-privacy.md) and [ADR-0006](0006-guest-identity.md): play data is deleted after 30 days of inactivity. Crew results are kept while the crew is active (below).
  - [`docs/strategy.md`](../strategy.md#3-phased-roadmap): game history is Phase 3. Crews bring a small part of it into Phase 1, for crew members only. Player accounts stay in Phase 3.
  - Builds on [ADR-0015](0015-host-accounts.md): only signed-in hosts can create a crew.

## Context
Every BrainBrawl game today starts from zero. When a family or friend group plays again next week, nothing remembers who won last time, so there's no running story to come back for. Playtest 1 is measuring exactly this: whether groups come back within 7 days ([findings](../playtest/playtest-1-findings.md)).

Groups already play this way off-screen: a family's running quiz tally, a pub-quiz team's season. A crew gives each group a home where its members and their scores persist, and it's where the "know your crew" rounds planned for Playtest 2 will live.

This is an addition, not a replacement. Quick games with a code work exactly as today.

## Decision

### Creating a crew
- **Only a signed-in host** ([ADR-0015](0015-host-accounts.md), 13 or over) can create a crew. They name it, for example "The Okafor Family" or "Friday Squad". Crew names go through the same filter as nicknames.
- Each crew has a **permanent invite link**. The host can reset it if it leaks.
- A host can own several crews, for example family and office.

### Members
- A member joins once through the invite link, choosing a **nickname and a Brawler**. That's their seat in the crew. Members are guests: **no email, real name or account** ([ADR-0009](0009-children-and-privacy.md) stands), so children can be members.
- **No limit on the size of the crew.** A game still holds up to 30 phones ([ADR-0018](0018-larger-rooms-and-more-brawlers.md)), so in a bigger crew, whoever joins first plays. A safety ceiling of 200 members per crew stops abuse; the host can ask for it to be raised.
- A member's phone remembers their seat. On a new or cleared phone, they tap their name on the crew list to take it back. The host sees which seats are in use and can release one. Nicknames are unique within a crew.
- Members keep their crew Brawler in every crew game when it's free; when two members share one, the second picks again for that game.
- The host can rename or remove a member; a member can leave a crew.
- **People who aren't members** can still join a crew game with the room code. They play and appear in that game, but their score isn't added to the crew.

### Playing
- The host taps **Play with crew**. A normal room opens, and members can join from the crew page with one tap, no code needed.
- The lobby shows the **crew standings** before the game starts.
- The game itself is unchanged: same questions, timer and `classic@v1` scoring ([ADR-0005](0005-scoring-ruleset.md)).
- When the game ends, each member's points are **added to their crew total**, and the results screen shows the movement ("Dad moves up to 2nd", "Chichi extends her lead to 340").
- A rematch counts too. Every finished game counts; abandoned games don't.

### Standings
- **Ranked by straight points total** for the season, as decided.
- Because a straight total rewards whoever plays most, each row also shows **games played and average points per game**, and members can sort by average. The ranking stays by total.
- **Seasons, set by the host.** When creating the crew, or at any time, the host chooses:
  - a season of **a set number of games** (for example 10, 20 or 50), which ends by itself after the last game, or
  - an **open season** that runs until the host ends it.

  At the end of a season, the top member is crowned **Crew Champion** for that season and a new season starts at zero. The host can also end a season early.
- **All-time totals** and past champions are kept alongside the season.
- The standings rules (adding a game, ending a season, tie-breaks) live in `packages/game-engine` as a versioned, pure ruleset, `crew@v1`, tested before any UI. A tie is broken by more wins, then by higher average.

### What each member sees
- **Their profile in the crew:** games played, wins, total and average points, best streak, best category, and their record against every other member ("You've beaten Mum 7–4").
- **The crew page:** season standings, past champions, the last 20 games, and crew records (highest score in a game, longest streak).

### Data and privacy
- **Stored:**
  - the crew: name, owner, invite token, season settings;
  - members: nickname, Brawler, and the anonymous id of the phone holding the seat;
  - one row per member per finished game: points, correct answers, place, best streak.

  No answers, names, contacts or locations.
- **Who can read it:** only the crew's host and members, through row-level security. Nothing is public, and there's no global leaderboard.
- **Writes:** only the server adds results, after a game finishes, inside the same function that closes the game. A phone can't change a score.
- **Kept:**
  - while the crew is active;
  - **deleted 12 months after its last game**, or straight away when the host deletes the crew or their account.

  Removing a member deletes their results. The 30-day clean-up still deletes everything that isn't a crew result.
- The privacy page gets a "Crews" section before launch: what's kept, who sees it, and how long.

## Consequences
- **It comes after host accounts.** Crews need an owner who survives a cleared phone, so the build order is host accounts (milestone 1.7), then Crews.
- **Database:** migrations for crews, members, seasons and crew results, with RLS and pgTAP tests (members only; scores written only when a game closes; deletion cascades).
- **Engine:** `crew@v1` standings with full unit tests, behind the 95% coverage gate.
- **Design and copy:** the design guide gets a Crews section first, for approval: crew page, join-by-link, seat picker, lobby standings, results movement, season end and champion moment.
- **End-to-end test:**
  1. a host creates a crew and two members join through the link;
  2. they play two games;
  3. the standings add up;
  4. a member on a new phone reclaims their seat;
  5. a non-member's score isn't counted.
- **Cost:** one small row per member per game. The free database plan holds millions ([ADR-0011](0011-cost-policy.md)).
- **Risk:** a seat can be taken by someone who taps the wrong name. The stakes are low and the host can fix it. Real proof of identity would need player accounts (Phase 3).

## Alternatives considered
- **Any player can create a crew**: rejected. Children would own data they can't manage, and a crew could vanish with a cleared phone.
- **Placing points or average as the ranking**: fairer when attendance varies, but the owner chose a straight total, which is simpler to read at a glance. Average is shown beside it instead.
- **Members with accounts or emails**: rejected, for the reasons in [ADR-0015](0015-host-accounts.md): children play.
- **No seasons, all-time only**: a new member could never catch up. Host-set seasons keep it winnable, with all-time kept as well.
- **Members limited to 30**: rejected by the owner. Bigger communities (classes, youth groups) have more members than play at once.
