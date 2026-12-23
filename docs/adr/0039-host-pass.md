# ADR-0039: The host pass, built now and switched on later

- Status: Accepted
- Date: 2026-12-22
- Decides: the first paid tier sketched as "Pro" in [ADR-0023](0023-daily-first-strategy.md). Its business-model rules and [ADR-0028](0028-game-show-polish-and-sharing.md)'s monetisation rules bind it.

## Context
The review scored business readiness at 2 out of 10: "I found no pricing." It suggested testing a paid host pass before any ads, and keeping joining free forever.

Companies pay for proven players or revenue. A payment flow that is built and tested, and can be switched on the day the domain and terms are ready, makes that test cheap.

**Benchmarks:**
- **Kahoot's personal plans** cap free rooms at 10 players. Ours allows 30 for free, and keeps that.
- **Jackbox** sells packs.
- Our pass sells extras for the host only. No player ever pays, and nothing bought changes a score.

## Decision

### What players and hosts get free, always
- Joining any room.
- Hosting quick games of up to 30.
- The Daily, solo, Crews and the crown, TV mode, every round type and team play.
- 3 host-made quizzes.

A paywall never blocks joining a friend's room. **Money never buys points, answers, time or rank.**

### What the host pass adds
- Up to 100 host-made quizzes, and a higher daily cap on AI drafts once they're on ([ADR-0038](0038-host-made-quizzes.md)).
- TV-mode themes, and the room's name and a logo-free title card on the big screen.
- Custom crown designs and crew colours, which are cosmetic only.
- Room history and a results export for the host, with no player data beyond nicknames.
- **Later, each by its own ADR:**
  - rooms over 30, once load-tested;
  - school and event plans;
  - branding for companies.

### Buying
- **Who:** signed-in hosts aged 18 or over ([ADR-0036](0036-host-sign-in-and-moving-phones.md)).
- **Plans:** monthly and yearly, plus a one-off **event pass** for a single night.
- **Prices:**
  - set by the owner before launch;
  - adjusted by region for purchasing power;
  - shown with tax included where the law requires.
- **Payment:** through **Stripe Checkout**. Card details never touch our servers.
  - A signed webhook writes the host's entitlement on the server.
  - The app reads entitlements only from the server.
- **Cancel** at any time from the account page, through Stripe's customer portal.

### Switched off until
1. the owned domain is live ([ADR-0032](0032-build-complete-then-prove.md));
2. the terms include pricing, renewal and refunds, reviewed by a lawyer;
3. Vercel moves to Pro, about $20 a month, because Hobby is non-commercial ([ADR-0011](0011-cost-policy.md));
4. the owner approves Stripe's per-sale fees and sets up the company's Stripe account and tax settings.

Until then, the whole flow runs in Stripe's **test mode** for testers: no real money, and testers can try the pass.

## Consequences
- **Migrations:**
  - entitlements per account, written only by the webhook through a server-only function;
  - RLS: the owner reads their own;
  - pgTAP tests.
- **The webhook route** verifies Stripe's signature. The Stripe secret keys live only in Vercel's encrypted environment, never in the repo.
- **Screens, in the design guide first:**
  - the pass page;
  - where extras appear locked, with a gentle prompt and never during a game;
  - the account page's plan.
- **End-to-end, in test mode:** buy, the extras unlock, cancel, and they lock again at the period's end.
- **Measured:**
  - `pass_viewed`, `pass_started` and `pass_bought`;
  - the share of hosts who first came as guests.
- **Cost:** none while in test mode. Live costs are Stripe's fees per sale and Vercel Pro, both asked for first.

## Alternatives considered
- **Ads first:** rejected. Children play, the moments that matter are in-game, and ads would need legal review ([ADR-0023](0023-daily-first-strategy.md)).
- **Charge players, or sell power-ups:** rejected. Pay-to-win is a non-goal.
- **Charge for crowns or TV mode:** these are what make people return and spread the game. Keeping them free grows the base the pass sells to.
- **Build payments only after the gate:** slower to learn. Building now in test mode costs nothing and is ready on day one.
