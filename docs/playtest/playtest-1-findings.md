# Playtest 1: early findings

Snapshot taken 2026-12-20, two days into the four-week playtest ([plan](playtest-1.md)). These are early signals, not a verdict: most groups have only just played, and the comeback question can't be answered before day 7. Some of these games are our own testing.

## The numbers

From the production database (rooms, games and the rating after each game).

| | |
|---|---|
| Rooms created | 21 |
| Rooms where a game was played | 13 |
| Games played | 27, all finished |
| Rooms that played more than one game | 7 of 13 |
| Distinct hosts who played | 6 |
| Distinct people (phones) | 19 |
| Players per game | 3.5 on average, 6 at most |
| Ratings sent | 40 |
| Fun score | 4.93 out of 5 |
| "Would play again" | 40 of 40 |

### Against the targets

| Question | Target | So far |
|---|---|---|
| Do groups finish a game? | 70% or more | **100%** (27 of 27) |
| Do they want another one? | 40% or more start a rematch | **54%** of rooms (7 of 13) |
| Do they come back within 7 days? | 30% or more | **Too early.** 1 of 6 hosts has played on a second day |
| What's the moment people talk about? | Funny or surprising moments | Being tricked, not knowing the answer, playing with parents |

Finishing and rematching are well above target. The fun score and "would play again" are close to perfect, which is the risk the plan warned about: friends being polite. The comeback number, the one the kill rule rests on, is the one to watch.

### Categories chosen

A room can pick several categories, so these add up to more than the number of games.

| Category | Picked |
|---|---|
| General Knowledge | 19 |
| Sports | 16 |
| Movies & TV, Science, Music | 12 each |
| Fun & Weird, Geography | 11 each |
| History | 4 |
| Faith & Beliefs, Civics & World, Tech & Innovation | 0 |

The three newest categories had only just gone live when this was taken, so their zero says little yet.

## What people said

The free-text answers to "best or worst moment", grouped. Quotes are as typed.

**Sound.** "Can we add sounds". Sound has since shipped, with three styles to choose from.

**The moments that land.** "Being tricked", "Not knowing the answer", "My dad and mom". Playing with family and being caught out are what people remember, which supports the "know your crew" direction.

**Playing without a group.** "Can you play this game alone?", "Can we play with random people", "Where can u play with other people". Three people asked, without being prompted, how to play when their group isn't around. This is the clearest request in the data.

**Studying.** "Where can you create your own lessons for studying?", "Can you upload study material to study?". Some players see it as a study tool. This would need uploads and question generation, both later phases (strategy §3), and uploads need the privacy and consent design that ADR-0009 requires.

**More variety.** "Make it more interesting", "Let more ideas". Vague but worth keeping: the question bank has since grown from 424 to 1,303, rooms to 30 players and Brawlers to 36.

## What we're proposing

1. **Solo mode** ([ADR-0020](../adr/0020-solo-mode.md)): play alone, against the clock, with the same questions and scoring. It answers the most common request and gives a reason to open the game between group nights, which helps the comeback number.
2. **A tester mailing list** ([ADR-0019](../adr/0019-tester-mailing-list.md)): adults can opt in to hear about the new name, the launch and new features. Today we have no way to reach anyone who played, by design.
3. **Not now:**
   - **Playing with strangers** needs matchmaking and moderation, and children play. It stays out of scope.
   - **Study material uploads** wait for the later phases above.

## Next snapshot

On day 7 (2026-12-25) and day 28 (2027-01-15), rerun the queries in the [plan](playtest-1.md#reading-the-feedback) and update this page. The comeback rate decides what Playtest 2 builds.
