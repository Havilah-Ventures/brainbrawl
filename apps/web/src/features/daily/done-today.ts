// Today's Daily as this phone last saw it finished (ADR-0043): Home's headline, button and
// streak read it without asking the server, so Home stays static and within its budget. A copy
// of the server's answer, never the truth: the Daily screen always asks the server.

const KEY = 'qc.daily.done';

export interface DoneToday {
  /** When this player's day ends (their own midnight), in ms since the epoch. */
  until: number;
  correct: number;
  points: number;
  /** The streak after today, or null when the server gave none. */
  streak: number | null;
}

function isDone(value: unknown): value is DoneToday {
  if (typeof value !== 'object' || value === null) return false;
  const { until, correct, points, streak } = value as Record<string, unknown>;
  return (
    typeof until === 'number' &&
    typeof correct === 'number' &&
    Number.isInteger(correct) &&
    correct >= 0 &&
    correct <= 7 &&
    typeof points === 'number' &&
    points >= 0 &&
    (streak === null || (typeof streak === 'number' && streak >= 0))
  );
}

/** Today's finished Daily, or null once the player's midnight has passed. */
export function readDoneToday(now: number = Date.now()): DoneToday | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isDone(parsed) && parsed.until > now ? parsed : null;
  } catch {
    return null;
  }
}

export function rememberDoneToday(done: DoneToday) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(done));
  } catch {
    // Private browsing or a full disk: Home shows the first-visit words instead.
  }
}
