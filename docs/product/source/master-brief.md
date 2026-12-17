# BrainBrawl — Master Product & Engineering Brief

## Product vision

Build BrainBrawl, a polished, responsive, multiplayer trivia party game for families and friends.

Tagline: Think Fast. Play Smart. Beat Your People.

The application should feel like a premium interactive game show, not a conventional quiz website.

## Target users

- Families
- Friends
- Teenagers and adults
- Small social groups

Players should be able to join a game from their own phones using a six-character room code without creating an account.

## Technology stack

- Next.js with App Router
- TypeScript
- Tailwind CSS
- shadcn/ui
- Supabase PostgreSQL
- Supabase Realtime
- Supabase Auth for optional registered accounts
- Vercel deployment

## MVP features

1. Home screen with Create Game and Join Game.
2. Game setup with category, difficulty and question count.
3. Six-character room codes.
4. Guest player entry using nicknames.
5. Multiplayer waiting room.
6. Real-time question delivery.
7. Four multiple-choice answers per question.
8. Server-controlled countdown and answer locking.
9. Server-side scoring.
10. Live leaderboard.
11. Final winner podium.
12. Rematch functionality.

## Game rules

- Support 2–12 players.
- Default game length: 10 questions.
- Default question duration: 20 seconds.
- Correct answer: 1,000 base points.
- Speed bonus: up to 500 points.
- Incorrect answer: zero points.
- Apply bonus streaks according to documented scoring rules.

## Design direction

Create a premium, energetic visual identity.

- Dark navy foundation.
- Electric purple, cyan and orange accents.
- Rounded cards.
- Large readable typography.
- Smooth transitions.
- Animated countdown.
- Attractive player avatars.
- Responsive mobile-first layouts.
- Clear visual feedback when answers are selected and submitted.

Avoid generic administrative dashboard aesthetics.

## Engineering requirements

- Use strict TypeScript.
- Use reusable components.
- Keep business logic separate from UI components.
- Validate all inputs on the server.
- Protect answer keys from client-side exposure.
- Server-authoritative game state and scoring.
- Prevent duplicate submissions.
- Handle player disconnections and reconnections.
- Implement room expiration and cleanup.
- Add appropriate database indexes.
- Implement Supabase Row Level Security.
- Never expose service-role keys or API secrets to the browser.
- Add useful error handling and logging.
- Include a README with setup and deployment instructions.

## Development approach

Work in milestones.

First inspect the project and propose the architecture.

Then implement the foundation, multiplayer lobby, gameplay, scoring and results in separate milestones.

After each milestone:
- Run the application.
- Run TypeScript checks.
- Run linting.
- Test relevant functionality.
- Fix errors before continuing.
- Report what was completed and what remains.

Do not implement future features outside the MVP scope without approval.

## First task

Do not start writing the entire application immediately.

First produce:
1. Proposed folder structure.
2. Database schema.
3. Game-state architecture.
4. Security model.
5. Implementation milestones.
6. Any technical risks or assumptions.

Wait for approval before proceeding with implementation.