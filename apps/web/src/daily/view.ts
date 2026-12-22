import type { DailySquare } from '@quizcrown/contracts';
import type { WorldSplit, WorldStanding } from '@quizcrown/game-engine';
import { t } from '@/copy';

// What the Daily's screens say (design guide §16), kept apart from the components so it's tested.

/** "Resets in 3 h 12 min"; under an hour, minutes only; never "0 min". */
export function formatDuration(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? t('daily.time.hoursMinutes', { h, m }) : t('daily.time.minutes', { m });
}

function squareWords(squares: readonly (DailySquare | null)[]): string {
  return squares
    .filter((s): s is DailySquare => s !== null)
    .map((s) => t(`daily.square.${s}`))
    .join(', ');
}

/** The progress row as a sentence: "Question 5 of 7. So far: right and fast, right, …". */
export function progressLabel(squares: readonly (DailySquare | null)[], now: number): string {
  const list = squareWords(squares.slice(0, now - 1));
  return list ? t('daily.q.progress', { n: now, list }) : t('daily.q.progressStart');
}

/** The result grid as a sentence. */
export function gridLabel(squares: readonly DailySquare[]): string {
  return t('daily.result.grid', { list: squareWords(squares) });
}

/** The world card's headline (design guide §16): first, "Only 18%…", or "62%…". */
export function worldHeadline(world: WorldSplit, options: readonly string[]): string {
  if (world.kind === 'first') return t('daily.world.first');
  const head = t(world.only ? 'daily.world.only' : 'daily.world.pct', { pct: world.percent });
  const most = world.mostGuessed === null ? undefined : options[world.mostGuessed];
  return world.only && most !== undefined
    ? `${head} ${t('daily.world.most', { option: most })}`
    : head;
}

/** The polite announcement after a reveal. */
export function worldAnnouncement(world: WorldSplit): string {
  if (world.kind === 'first') return t('daily.world.firstAnnounce');
  return t(world.only ? 'daily.world.only' : 'daily.world.pct', { pct: world.percent });
}

/** "Top 9% worldwide today", "Better than 38%…", the first-50 line, or nothing. */
export function standingText(standing: WorldStanding | null): string | null {
  if (!standing) return null;
  switch (standing.kind) {
    case 'first':
      return t('daily.result.first');
    case 'top':
      return t('daily.result.top', { n: standing.percent });
    case 'better':
      return t('daily.result.better', { n: standing.percent });
    default:
      return null;
  }
}

/** The facts saved on this phone (design guide §16): `qc.facts`, newest first, at most 100. */
export const FACTS_KEY = 'qc.facts';
const FACTS_MAX = 100;

export interface SavedFact {
  text: string;
  answer: string;
  fact: string;
}

export function readFacts(storage: Pick<Storage, 'getItem'>): SavedFact[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(FACTS_KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter(
          (f): f is SavedFact =>
            typeof f === 'object' &&
            f !== null &&
            typeof (f as SavedFact).text === 'string' &&
            typeof (f as SavedFact).fact === 'string' &&
            typeof (f as SavedFact).answer === 'string',
        )
      : [];
  } catch {
    return [];
  }
}

/** Saves or forgets one fact; returns whether it is saved now. */
export function toggleFact(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  fact: SavedFact,
): boolean {
  const facts = readFacts(storage);
  const has = facts.some((f) => f.text === fact.text);
  const next = has
    ? facts.filter((f) => f.text !== fact.text)
    : [fact, ...facts].slice(0, FACTS_MAX);
  storage.setItem(FACTS_KEY, JSON.stringify(next));
  return !has;
}

/**
 * The shared grid (design guide §16, D5). Emoji appear only here, never in the interface: the
 * share text is read in chat apps, where they are the grid.
 */
const SHARE_SQUARES: Record<DailySquare, string> = {
  right: '\u{1F7E9}',
  fast: '\u26A1',
  wrong: '\u{1F7E5}',
  missed: '\u2B1B',
};

export function gridShareText(input: {
  number: number | null;
  score: number;
  squares: readonly DailySquare[];
  streak: number;
  link: string;
}): string {
  const title =
    input.number === null
      ? t('daily.share.titleNoNumber', { score: input.score })
      : t('daily.share.title', { n: input.number, score: input.score });
  const lines = [title, input.squares.map((s) => SHARE_SQUARES[s]).join('')];
  // The streak line from 2 days: "1" is no streak yet.
  if (input.streak >= 2) lines.push(`\u{1F525} ${String(input.streak)}`);
  lines.push(input.link);
  return lines.join('\n');
}

/** "Can you beat 6/7?" and the link. */
export function challengeShareText(score: number, link: string): string {
  return `${t('daily.share.challengeText', { score })}\n${link}`;
}

/** The link a challenge travels in. Nothing about the sharer is in it (design guide §16). */
export function challengeLink(origin: string, token: string): string {
  return `${origin}/daily?c=${encodeURIComponent(token)}`;
}

/** "You beat their score!", a tie, or "They win this one". */
export function versusLine(versus: { yours: number; theirs: number }): string {
  if (versus.yours > versus.theirs) return t('daily.challenge.win');
  if (versus.yours === versus.theirs) return t('daily.challenge.tie');
  return t('daily.challenge.lose');
}
