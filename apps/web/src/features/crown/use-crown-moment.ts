'use client';

import { useEffect, useState } from 'react';
import { crownMomentAction } from '@/features/lobby/actions';
import type { CrownMoment } from '@/server/commands/crown';

/** One request per game: the rematch label and the share card read the same answer. */
let asked: { gameId: string; moment: Promise<CrownMoment | null> } | null = null;

function momentOf(gameId: string): Promise<CrownMoment | null> {
  if (asked?.gameId !== gameId) {
    const moment = crownMomentAction({ gameId }).then(
      (result) => (result.ok ? result.value : null),
      () => null,
    );
    asked = { gameId, moment };
    // Not settled yet, or the request failed: ask again next time.
    void moment.then((value) => {
      if (value === null && asked?.moment === moment) asked = null;
    });
  }
  return asked.moment;
}

/**
 * How a finished crown match moved the crown (design guide §20, C9), for the results screen. Null
 * while loading, when the game isn't a crown game, or when nothing can be said.
 */
export function useCrownMoment(gameId: string | null): CrownMoment | null {
  const [moment, setMoment] = useState<{ gameId: string; value: CrownMoment } | null>(null);

  useEffect(() => {
    if (!gameId) return;
    let current = true;
    void momentOf(gameId).then((value) => {
      if (current && value) setMoment({ gameId, value });
    });
    return () => {
      current = false;
    };
  }, [gameId]);

  return moment?.gameId === gameId ? moment.value : null;
}
