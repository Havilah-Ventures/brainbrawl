# Playtest 1: does anyone come back?

Started 2026-12-18. The first time people outside the house play BrainBrawl.

## What we want to learn

Today BrainBrawl is a well-built quiz, and a quiz alone is easy to forget. Before building anything new, we find out how real groups react to what exists, and we test the "know your crew" idea for free over WhatsApp. Playtest 2 then adds the first crew round to the game, and the **same groups** play again, so we can compare.

| Question | How we'll know | Keep going if |
|---|---|---|
| Do groups finish a game? | Games finished ÷ games started | 70% or more |
| Do they want another one? | Groups that start a rematch on their own | 40% or more |
| Do they come back? | Groups that play again within 7 days, without a nudge from us | 30% or more |
| What's the moment people talk about? | The "best or worst moment" answers, and what you hear | Funny or surprising moments, more often in Playtest 2 |

**Kill rule:** ~~if after four weeks fewer than about 30% of groups come back, we change direction again before writing more code.~~ Replaced on 2026-12-21 by the Phase B gate of the Daily-first roadmap ([ADR-0023](../adr/0023-daily-first-strategy.md)). The playtest runs to its four-week mark as a baseline.

## Who to invite

- **5–10 groups of 3–8 people.** Mostly friend groups who already share a group chat, plus one or two families.
- At least one group that **isn't in the same room**, for example on a video call or spread across countries: that's where a phone-only game should shine.
- People who'll be honest. Friends being polite is the biggest risk to this test.

## The invitation

Send this to the group's chat, with the link:

> We're testing a new party trivia game, BrainBrawl. It runs in the browser on your phone: no app, no sign-up, about 10 minutes. One of us creates a game and shares the code; everyone else joins. After the game there are three quick questions, please be honest!
> [link]

## Running a session

1. **The host creates the game** and shares the invite link in the group chat. Don't explain much: how quickly people understand it on their own is part of the test.
2. **Play one game of 10 questions.** Mixed difficulty, family-friendly on if anyone under 18 plays.
3. **After the game, give everyone 15 seconds** to answer the three questions on the results screen before the host starts a rematch.
4. **Don't push a rematch.** Whether they ask for one is the answer we need.

## What to watch for (if you're in the room or on the call)

Write a line or two afterwards:

- When did people **laugh, shout or argue**? Which question or screen caused it?
- When did people go **quiet or look at something else**?
- Did anyone **ask how it works**? About what?
- Did someone **ask for another game** before being prompted? Who?
- What did people **say about it later**, in the chat or the next day?

## The free WhatsApp tests (no code)

Run these with 2–3 of the same groups in the same weeks. They test the "know your crew" idea before we build it.

### Hot Seat (15 minutes, during a get-together or in the chat)

1. Pick one person for the hot seat. Send them a private question with four options, for example *"Your go-to karaoke song?"* with four songs, and they tell you their answer privately.
2. Post the same question as a **WhatsApp poll** in the group: *"What did Chichi pick?"*
3. When everyone has voted, reveal the real answer. Whoever guessed right gets a point; the hot-seat person gets a point for everyone they fooled.
4. Rotate the hot seat for 5 rounds. Watch: is this louder than the trivia game?

### The 9pm reveal (5 days, one group)

1. Each morning, post a **Google Form** with 4 trivia questions and 1 crew question (*"Ghana or Nigeria jollof?"* and *"What will most of this group pick?"*).
2. At 9pm, post the results in the chat: the trivia winner, and the crew result, for example *"Only Chichi thinks Ghana jollof wins. 5 of 6 disagree."*
3. Watch: does the chat talk about it? Do people play on day 4 and 5 without reminders?

## Reading the feedback

The ratings live in the production database for 30 days (the same as everything else, ADR-0009), so **export them every week**. In the Supabase dashboard, open the SQL editor and run:

```sql
-- Every rating, newest first, with its room and game.
select f.sent_at, r.code as room, g.seq as game, f.fun, f.play_again, f.moment
from public.game_feedback f
join public.games g on g.id = f.game_id
join public.rooms r on r.id = g.room_id
order by f.sent_at desc;

-- One line per day: games started and finished, rematches, and returning players.
select d.day, d.games_started, d.games_finished, d.rematches_started, d.returning_players
from public.metrics_daily d
order by d.day desc;
```

Then download the result as CSV (the button above the results). The daily totals in `metrics_daily` hold no names and are kept beyond 30 days.

## After four weeks

Bring back: the exported ratings, your notes from watching, and the WhatsApp test results. We'll compare them with the targets above and decide what Playtest 2 builds.
