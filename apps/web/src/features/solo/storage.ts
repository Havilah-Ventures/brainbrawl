import type { CategoryId, GameSettings } from '@quizcrown/contracts';
import { CATEGORY_IDS } from '@quizcrown/contracts/categories';

// What this phone remembers of solo (design guide §17): the last chosen settings and the best
// score for each game length. Only on the phone, never on the server (ADR-0031). Free of Zod so
// Home can read it within its budget; storage can hold anything, so every value is checked.

const SETTINGS_KEY = 'qc.solo.settings';
const BEST_KEY = 'qc.solo.best';

/** Quick game: 10 Mixed questions, 20 seconds, family-friendly, every topic but Faith (opt-in). */
export const QUICK_GAME: GameSettings = {
  categories: CATEGORY_IDS.filter((id) => id !== 'faith'),
  difficulty: 'mixed',
  questionCount: 10,
  timeLimitMs: 20_000,
  familyFriendly: true,
};

function read(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing or a full disk: remembering is a convenience, never a requirement.
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The settings from the last *Choose*, or null when there are none or they're malformed. */
export function loadSoloSettings(): GameSettings | null {
  const value = read(SETTINGS_KEY);
  if (!isRecord(value)) return null;
  const { categories, difficulty, questionCount, timeLimitMs, familyFriendly } = value;
  const ids: readonly string[] = CATEGORY_IDS;
  if (
    !Array.isArray(categories) ||
    categories.length === 0 ||
    !categories.every((c) => typeof c === 'string' && ids.includes(c)) ||
    (difficulty !== 'easy' && difficulty !== 'mixed' && difficulty !== 'hard') ||
    typeof questionCount !== 'number' ||
    typeof timeLimitMs !== 'number' ||
    typeof familyFriendly !== 'boolean'
  ) {
    return null;
  }
  return {
    categories: categories as CategoryId[],
    difficulty,
    questionCount,
    timeLimitMs,
    familyFriendly,
  };
}

export function saveSoloSettings(settings: GameSettings) {
  write(SETTINGS_KEY, settings);
}

/** The settings Quick game plays: the last *Choose*, or the Quick game defaults. */
export function soloSettings(): GameSettings {
  return loadSoloSettings() ?? QUICK_GAME;
}

/** Best scores by game length. */
function loadBests(): Record<string, number> {
  const value = read(BEST_KEY);
  if (!isRecord(value)) return {};
  const bests: Record<string, number> = {};
  for (const [count, score] of Object.entries(value)) {
    if (typeof score === 'number' && Number.isFinite(score) && score >= 0) bests[count] = score;
  }
  return bests;
}

/** The best solo score at any length, for Your progress (design guide §19). */
export function bestSolo(): number | null {
  const scores = Object.values(loadBests());
  return scores.length > 0 ? Math.max(...scores) : null;
}

export function loadBest(questionCount: number): number | null {
  return loadBests()[String(questionCount)] ?? null;
}

/**
 * Records a finished game once: returns the best before it (null for the first game of this
 * length), and keeps the higher of the two. `gameId` stops a reload from counting a game twice.
 */
export function recordGame(
  gameId: string,
  questionCount: number,
  score: number,
): { previous: number | null; best: number } {
  const bests = loadBests();
  const key = String(questionCount);
  const recorded = read(`${BEST_KEY}.last`);
  const stored = bests[key] ?? null;
  if (isRecord(recorded) && recorded.gameId === gameId) {
    const previous = typeof recorded.previous === 'number' ? recorded.previous : null;
    return { previous, best: stored ?? score };
  }
  const best = Math.max(stored ?? 0, score);
  write(BEST_KEY, { ...bests, [key]: best });
  write(`${BEST_KEY}.last`, { gameId, previous: stored });
  return { previous: stored, best };
}

/** The rating card asks once a day, after the first solo game (design guide §17). */
const RATED_KEY = 'qc.solo.rated';

export function rateToday(gameId: string, today: string): boolean {
  const value = read(RATED_KEY);
  if (isRecord(value) && value.day === today) return value.gameId === gameId;
  write(RATED_KEY, { day: today, gameId });
  return true;
}
