# ADR-0033: Crews and the traveling crown

- Status: Accepted; who may start a crown match is changed by the note at the end (2026-12-23)
- Date: 2026-12-22
- Supersedes: [ADR-0021](0021-crews.md). It keeps the crew, its invite link and guest members, and adds a crown that travels. Seasons and the Crew Champion give way to the crown.
- Changes:
  - [ADR-0006](0006-guest-identity.md) and [ADR-0009](0009-children-and-privacy.md): the 30-day deletion spares active crew members and crown history (below).
  - [ADR-0015](0015-host-accounts.md), as changed by [ADR-0036](0036-host-sign-in-and-moving-phones.md): crew owners are signed in and 18 or over.

## Context
Every game starts from zero, so nothing pulls a group back next week. The review's answer is one crown per group that someone always holds and someone always wants to take:
- "I got 6 out of 7" is a score.
- "I stole Dad's crown" is a story people retell and share.

ADR-0021 planned Crews: lasting groups with running scores. Running totals reward whoever plays most, and they rarely make a moment. The crown adds the moment: a steal, a defence, a reign with a length, and a deadline that forces a rematch.

**Benchmarks, and how we beat them:**
- **Pub-quiz leagues and family tallies:** the same rivalry, but our history keeps itself and the steal is a scene everyone sees at once.
- **Duolingo leagues:** a weekly reason to return, but with people you actually know.
- **Kahoot and Jackbox:** they remember nothing between games.
- **Wordle:** the steal is shareable like its grid, and it invites the reader to play straight away.

## Decision

### Crews
A crew is a lasting group, such as a family, an office, a class or a youth group. A room is one game night inside it.
- **The owner** is a signed-in host aged 18 or over ([ADR-0036](0036-host-sign-in-and-moving-phones.md)), so the crew survives a lost phone and an adult answers for it.
  - They name the crew. The name goes through the nickname filter.
  - They can own several crews.
  - The owner can't assign the crown by hand, or a win would mean nothing.
- **Members** are guests: a nickname and an avatar, with no email or real name, so children can be members ([ADR-0009](0009-children-and-privacy.md) stands).
  - One person may belong to several crews.
  - Nicknames are unique within a crew.
- **Joining:**
  - through the crew's invite link or its 8-character code, which the owner can reset;
  - or, the main way crews begin, from a quick game's results: "Keep this group? Start a crew" lists the players, and each one accepts on their own phone.
- **Size:**
  - up to 200 members, a ceiling against abuse;
  - a game still holds 30 phones ([ADR-0018](0018-larger-rooms-and-more-brawlers.md));
  - non-members can join a crew game with the room code and play, but nothing they do counts for the crew.
- **Changing phones:**
  - the member uses the move code of ADR-0036;
  - or the owner sends a one-time rejoin link, valid for 24 hours and stored hashed, which restores the member's seat, name and history.
- **Leaving and removing:**
  - a member can leave;
  - the owner can rename or remove a member;
  - a member who leaves is shown as "Former member" in old history.

### The crown, `crown@v1`
One crown per crew. Only a finished crown match can move it.

| Rule | Setting |
|---|---|
| Crown match | The owner starts a room as "Play for the crown". It is fixed as a crown match when the game starts |
| Qualifying match | 5 or more questions, 2 or more eligible members, finished normally, top score above zero. Otherwise it's void and nothing moves |
| Eligible | Active members present from question 1. Late joiners and non-members can top the scoreboard, but can't take the crown |
| First crown | The top eligible member of the crew's first qualifying match |
| Steal | The holder plays, and another eligible member finishes ahead of every eligible player |
| Defence | The holder plays, and no eligible member finishes ahead |
| Tie for first | The holder keeps it. Without the holder, the game's ranking decides ([ADR-0005](0005-scoring-ruleset.md) tie-break, then who joined the crew first) |
| Holder absent | Before the deadline, the crown stays put |
| Defence deadline | 7 days after the last win or defence. The owner can choose 14 when creating the crew, or between reigns. A match that starts before the deadline counts |
| After the deadline | The crown is up for grabs: the next qualifying match awards it, whether or not the holder plays |
| Holder leaves or is removed | The crown is vacant at once |
| Holder quits mid-match | They still count: they were in at question 1 |
| Rematches | Each counts, up to 5 crown matches per crew per day. One live crown match per crew at a time |

- **Up for grabs is never stored.** It's true whenever the defence deadline has passed, so no timer job can fail or run late.
- **Where the rules live:** in `packages/game-engine` as `crown@v1`, a pure, versioned ruleset tested before any UI ([ADR-0004](0004-game-authority-boundary.md), [ADR-0005](0005-scoring-ruleset.md)). The engine is given:
  - the crown's state;
  - the eligible players, with their ranks and scores;
  - when the match started and finished.

  It returns the result: claimed, stolen, defended, absent or void.
- **How a match settles:**
  - The server runs the engine when the game finishes.
  - A database function then writes the result in one transaction, under a lock on the crown.
  - The game id is the key of the history row, so a match settles once.
  - If settling fails, the game still finishes, and an hourly job settles any finished crown match that has no row, oldest first.
  - The review's draft SQL is the starting point for the tables. Its rules move into the engine.

### Running scores
Each member's crew record is kept beside the crown:
- games played, wins, total and average points;
- defences, longest reign, and steals.

The crew page ranks by crowns won, then by total points. ADR-0021's seasons are dropped: the deadline already keeps the crown winnable for newcomers.

### Screens
New, designed in the design guide before code:
1. **Crew home** (`/c/[id]`, members only):
   - the holder, the reign ("12 days, 3 defences"), the clock ("Defend within 2 days 4 hours"), *Play for the crown* and *See crown history*;
   - when the clock runs out: "The crown is up for grabs".
2. **The steal**, in the room after the last question:
   - a hold on "The crown goes to…", the crown moving from one avatar to the other, then the headline: "Maya stole the crown! Dad ruled for 12 days. Won by 40 points";
   - a defence reads "Dad keeps the crown. 4 defences";
   - then *Share the steal* and "Dad wants it back: rematch";
   - sound, and a reduced-motion version, as in [ADR-0028](0028-game-show-polish-and-sharing.md).
3. **Shared steal** (`/s/[token]`, public):
   - "Maya just stole the crown. Think you could take it from her?";
   - one real question from that match, playable at once with no name first;
   - then *Start your own crew*, or *Play today's Daily*;
   - names appear only if the sharer ticks *Show names*; otherwise it reads "The crown was just stolen";
   - the link expires after 30 days.
4. **Crown history** (`/c/[id]/history`, members only): every reign, newest first, and the longest reign.

Changes to existing screens:
- **Home:** returning members see "Dad holds the crown · 2 days left" at the top, above the Daily.
- **Create a room:** *Quick game* or *Play for the crown*, with a crew picker.
- **Lobby:** a crown badge on the holder; members and guests labelled.
- **Results:** after a quick game, the host sees "Keep this group? Start a crew".

### Reminders
- In the app first: the Home banner, and a share-sheet nudge from the crew page ("Tell Dad he has 2 days left").
- By email, at most 2 a week, only to adults who asked, each with an unsubscribe link:
  - "Maya stole the crown from Dad. Your move."
  - "Defend your crown by tomorrow or lose it."
  - "The Okafor Family crown is up for grabs."
- Email waits for the owned domain and a sending provider ([ADR-0032](0032-build-complete-then-prove.md)). It's built behind a switch, off until then.

### Data, privacy and safety
- **Stored:**
  - the crew: name, owner, invite code and deadline;
  - members: nickname, avatar, status, and the anonymous id holding the seat;
  - the crown: holder, held since, defend by, defences;
  - one history row per settled match: result, winner, previous holder, margin, reign length;
  - share tokens and hashed rejoin tokens.

  No answers, contacts or locations.
- **Who can read it:** only the crew's members and owner, through functions that check membership. Every new table has RLS with no direct policies, and functions that take a user id are callable by the server only. The shared steal returns no ids.
- **Kept:**
  - while the crew is active;
  - **deleted 12 months after its last game**, or at once when the owner deletes the crew or their account.

  Active members of a crew used in the last 12 months are kept by the 30-day clean-up. History rows don't reference games, so deleting old rooms leaves the history whole.
- **Privacy:** `/privacy` gets a Crews section before testers use it: what is kept, who sees it, how long, and how a member is removed or becomes "Former member". A privacy lawyer reviews crews, share links and retention before the public launch.
- **Abuse:**
  - invite codes are 8 characters, rate-limited, and the owner can reset them;
  - crew names are filtered;
  - one live crown match per crew;
  - each match settles once.

### Measured ([ADR-0025](0025-answer-stats-and-analytics.md))
- **New events:**
  - `crew_created` and `crew_joined`;
  - `crown_claimed`, `crown_stolen` and `crown_defended`;
  - `crown_up_for_grabs_seen`;
  - `crown_share_created`, `crown_share_opened` and `crown_share_answered`.
- **Pilot measures** (judgement calls, not benchmarks):

  | Measure | Continue | Rethink |
  |---|---|---|
  | Crews playing in week 4 without a reminder from us | 6 of 10 or more | 3 or fewer |
  | Crews where the crown changed hands twice or more | 7 or more | 4 or fewer |
  | Steals that get shared | 30% or more | under 10% |
  | New crews started by invited players | 3 or more | 0 |

## Consequences
- Builds after host sign-in (ADR-0036).
- **Migrations:**
  - crews, members, crowns, crown history, crown shares and rejoin links;
  - a crew link on rooms and a crown-match mark on games;
  - the clean-up changes.

  All with pgTAP tests: members only, settles once, history survives the clean-up, the shared link shows no names unless allowed.
- **Engine:** `crown@v1` with full unit tests behind the 95% coverage gate. These cover every row of the rules table, including a match that starts before the deadline and ends after it.
- **End-to-end:** a crown changes hands on two phones, and both show the same holder. A late joiner who tops the scoreboard doesn't get the crown. Quick games, the Daily and solo behave exactly as before.
- Released behind a switch that turns crowns on for chosen crews, for the pilot.
- **Cost:** a few small rows per match, inside the free database plan.

## Alternatives considered
- **ADR-0021 as it stands,** with points standings and seasons: kept as the running record, but without the crown it gives no moment to share.
- **The crown decided inside the database,** as the review's draft SQL does: rejected. Rules live only in the engine (ADR-0004), where they're pure and tested.
- **Owners from 13** (ADR-0021): rejected by the owner. An adult answers for a lasting group that children may join.
- **Members with email:** rejected. Children play. The move code and rejoin link restore a seat without personal data.
- **Not in version 1:**
  - challenges played at different times;
  - crew against crew, or city against city;
  - betting;
  - double-point rounds in crown matches;
  - cash prizes, never.

  Each waits for the pilot to show that groups care about the crown.

## Note: any member may start a crown match (2026-12-23, approved by the owner)
- **Changed:** any crew member can host a room as *Play for the crown*, not only the owner. Families rarely wait for the owner, and the defence deadline needs matches to happen.
- **Unchanged:** only the owner manages the crew (names, members, rejoin links, the invite code, the deadline, deleting it), and nobody can hand the crown to anyone. One live crown match per crew and at most 5 a day still apply.
- **Where the crown moment sits:** after the podium, before the awards, so the podium never spoils it and the crew's question comes last. The screens are in the design guide, §20.

