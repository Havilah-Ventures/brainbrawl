'use client';

import type { RoomCode } from '@brainbrawl/contracts';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { t } from '@/copy';
import { loadSnapshot } from '@/features/lobby/load-snapshot';
import { forgetLastRoom, loadLastRoom } from './profile';

/**
 * "Back to your game" (design guide §13.1): shown when this device is still in a live room.
 * The snapshot decides; a room that has closed, or that this device left, is forgotten.
 */
export function ResumeBanner() {
  const [code, setCode] = useState<RoomCode | null>(null);

  useEffect(() => {
    const last = loadLastRoom();
    if (!last) return;
    let current = true;
    void loadSnapshot(last).then((result) => {
      if (!current) return;
      const live =
        result.kind === 'ok' &&
        result.snapshot.players.some(
          (p) => p.id === result.snapshot.me?.playerId && p.status === 'active',
        );
      if (live) setCode(last);
      else if (result.kind !== 'error') forgetLastRoom();
    });
    return () => {
      current = false;
    };
  }, []);

  if (!code) return null;
  return (
    <Link
      href={`/r/${code}`}
      className="flex min-h-touch items-center justify-between gap-3 rounded-md border border-accent-electric/40 bg-bg-raised px-4 font-bold text-text-primary no-underline"
    >
      {t('home.resume', { code })}
      <ArrowRight className="size-5 text-accent-electric" aria-hidden="true" />
    </Link>
  );
}
