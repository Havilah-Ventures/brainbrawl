# ADR-0017: Faith & Beliefs, Civics & World, and Tech & Innovation categories

- Status: Accepted
- Date: 2026-12-19
- Changes: the Phase 1 category list in [`docs/strategy.md`](../strategy.md#4-product-scope-phase-1-classic-brawl), from 8 live categories to 11 (Maths and Words from [ADR-0016](0016-school-subject-categories.md) stay paused).

## Context
Playtest 1 testers played rematch after rematch and started seeing questions again: each category had about 50 questions. The owner asked for a much larger bank, and for questions that build understanding of the world: religion, politics and government, science and innovation.

Religion and politics can split a family or a group chat. A party game must teach without taking sides.

## Decision
- Add three categories, available to every host:
  - **Faith & Beliefs** (`faith`): facts about the world's religions and beliefs: festivals, holy books and places, founders, practices and history. Christianity, Islam, Judaism, Hinduism, Buddhism, Sikhism and others, including African traditional religions.
  - **Civics & World** (`civics`): how government works, constitutions and rights, elections, international organisations (UN, AU, ECOWAS, EU), independence movements, and leaders from history.
  - **Tech & Innovation** (`tech`): inventions and inventors, computing and the internet, space, medicine and engineering breakthroughs, and innovation from Africa and the rest of the world.
- **Neutral by rule**, enforced when questions are reviewed:
  - Faith questions state what a tradition teaches or practises ("In Islam…", "According to the Gospels…"), never whether it is true, and never rank or mock any belief.
  - Civics questions ask about institutions, history and settled facts. No political parties, no living politicians' records or positions, no contested current issues, and no office-holders who can change with an election.
- **Bank size:** the whole bank grows to more than 1,500 questions, in several pull requests. Each new category starts with at least 50.
- **Checked like the rest of the bank** ([ADR-0007](0007-ai-question-pipeline.md)): every question cites a Wikipedia article, and its quote is taken word for word from the article by a script, not written from memory. The owner reviews each batch in its pull request before it ships.
- **Defaults unchanged:** a new room still starts with General Knowledge only; hosts tick the new categories. General Knowledge also grows, with a broad mix that includes some civics, faith and innovation questions.
- Icons are neutral: an open book for Faith (no single religion's symbol), scales for Civics, a chip for Tech.

## Consequences
- The contracts, host setup (11 chips), copy and design guide list 11 categories. Categories are created by the seed, so no migration is needed; production needs the regenerated seed loaded before the merge.
- "Select all" draws from 11 categories.
- Review load grows with the bank; batches are sized so the owner can skim them.

## Alternatives considered
- **Fold everything into General Knowledge**: rejected. Hosts want to choose, and a mixed group may want to leave Faith or Civics out.
- **One "Society" category for faith and civics**: rejected. A host may want one without the other.
- **Current affairs**: rejected for now. It goes stale fast and is where neutrality is hardest.
