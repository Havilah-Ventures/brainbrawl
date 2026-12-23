import { isMoveCode, isTakeBackSecret } from '@quizcrown/contracts/move-code';

// A move under way on the old phone (design guide §19, A3): the code to show, and the take-back
// secret that lets this phone become itself again. Only on this phone; cleared once it's over.
// Checked by hand, not with a schema library, so these screens stay light.

const KEY = 'qc.move';

export interface PendingMove {
  code: string;
  takeBack: string;
  expiresAt: string;
}

function isPendingMove(value: unknown): value is PendingMove {
  if (typeof value !== 'object' || value === null) return false;
  const { code, takeBack, expiresAt } = value as Record<string, unknown>;
  return (
    typeof code === 'string' &&
    isMoveCode(code) &&
    typeof takeBack === 'string' &&
    isTakeBackSecret(takeBack) &&
    typeof expiresAt === 'string' &&
    !Number.isNaN(Date.parse(expiresAt))
  );
}

export function loadPendingMove(): PendingMove | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    const value: unknown = raw === null ? null : JSON.parse(raw);
    return isPendingMove(value) ? value : null;
  } catch {
    return null;
  }
}

export function savePendingMove(move: PendingMove) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(move));
  } catch {
    // Without storage the move still works; only taking it back after a reload needs this.
  }
}

export function clearPendingMove() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
