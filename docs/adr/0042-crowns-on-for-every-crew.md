# ADR-0042: The crown is on for every crew

- Status: Accepted
- Date: 2026-12-23
- Supersedes: in [ADR-0033](0033-crews-and-the-traveling-crown.md), "Released behind a switch that turns crowns on for chosen crews, for the pilot".

## Context
ADR-0033 released the traveling crown behind a switch per crew (`crews.crowns_on`, off by default), so that only the pilot crews of Playtest 2 played for it. Every new crew then needed someone on the team to turn the crown on by hand before its members could win it.

The owner decided that the crown should simply work: anyone who starts a crew and plays should see the crown go to the winner, with nobody needing to do anything.

## Decision
- **Every crew plays for the crown,** new and existing: `crowns_on` defaults to on, and every crew that has it off today is turned on.
- **The switch stays,** as a way to take the crown off one crew if it's ever needed (for example, a crew reported for abuse). Turning it off is done by the team in the database; there is no control for it in the app.
- **The crown rules are unchanged** (`crown@v1`, ADR-0033): five crown matches a day per crew, late joiners and guests can't take the crown, and so on.
- **Playtest 2's crown pilot** still runs with 10 crews and the same measures (ADR-0033, "Pilot measures"). It now measures crews that play with the crown from their first game, rather than crews we chose.

## Consequences
- One migration: the column default and the update of existing crews, with a pgTAP test that a new crew plays for the crown.
- If the pilot's measures land in "Rethink", changing the rules gets its own ADR; the switch can turn the crown off for every crew in one statement meanwhile.
- No cost change.
