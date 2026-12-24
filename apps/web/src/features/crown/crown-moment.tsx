'use client';

import type { CommandResult } from '@quizcrown/contracts';
import { ArrowRight } from 'lucide-react';
import { type CSSProperties, useEffect, useState } from 'react';
import { AvatarPortrait } from '@/components/brand/avatar-portrait';
import { tc } from '@/copy/crew';
import { CrownIcon } from '@/features/crew/parts';
import { defencesText, reignText } from '@/features/crew/time';
import { crownMomentAction } from '@/features/lobby/actions';
import { formatPoints } from '@/lib/format';
import { play } from '@/lib/sound';
import type { CrownMoment as Moment } from '@/server/commands/crown';
import styles from './crown-moment.module.css';

/** The hold on "The crown goes to…" before the crown moves (design guide §20, C9). */
const HOLD_MS = 1500;
const FLIGHT_MS = 900;

interface Words {
  title: string;
  body: string;
  /** Announced once to screen readers. */
  announce: string;
}

function wordsFor(moment: Moment): Words {
  const winner = moment.winner?.nickname ?? '';
  const holder = moment.previous?.nickname ?? '';
  switch (moment.kind) {
    case 'stolen': {
      const title = tc('crown.stole', { winner });
      return {
        title,
        body: tc('crown.stole.body', {
          holder,
          length: reignText(moment.endedReignMs ?? 0),
          margin: formatPoints(moment.margin ?? 0),
        }),
        announce: tc('crown.announce.stole', { winner, holder }),
      };
    }
    case 'defended': {
      const title = tc('crown.kept', { winner });
      return {
        title,
        body: tc('crown.kept.body', { defences: defencesText(moment.defences) }),
        announce: title,
      };
    }
    case 'claimed': {
      const title = moment.upForGrabs
        ? tc('crown.took', { winner })
        : tc('crown.claimed', { winner });
      return {
        title,
        body: moment.upForGrabs ? tc('crown.took.body', { winner }) : tc('crown.claimed.body'),
        announce: title,
      };
    }
    case 'absent':
      return {
        title: tc('crown.absent'),
        body: tc('crown.absent.body'),
        announce: tc('crown.absent'),
      };
    case 'void':
      return {
        title: tc('crown.void'),
        body: moment.voidReason === 'members' ? tc('crown.void.members') : tc('crown.void.other'),
        announce: tc('crown.void'),
      };
  }
}

/**
 * C9 · The crown moment (design guide §20): after the podium, before the awards, on every phone in
 * the room. A hold on "The crown goes to…", then the crown flies from the old holder to the new
 * (it appears with a fade under reduced motion), then the words. Nothing is shown as lost.
 */
export function CrownMoment({
  gameId,
  startedAt,
  now,
  load = crownMomentAction,
}: {
  gameId: string;
  /** When this beat began (database time): a phone arriving late joins part-way. */
  startedAt: number;
  now: number;
  /** How to ask for the moment: a player's phone, or a big screen with no seat (ADR-0035). */
  load?: (input: { gameId: string }) => Promise<CommandResult<Moment | null>>;
}) {
  // Fixed at mount: the clock ticks, and the animation delays must not move with it.
  const [elapsedMs] = useState(() => Math.max(0, now - startedAt));
  const [moment, setMoment] = useState<Moment | null | 'loading'>('loading');

  useEffect(() => {
    let live = true;
    load({ gameId })
      .then((result) => {
        if (live) setMoment(result.ok ? result.value : null);
      })
      .catch(() => {
        if (live) setMoment(null);
      });
    return () => {
      live = false;
    };
  }, [gameId, load]);

  const moved =
    moment !== 'loading' &&
    moment !== null &&
    (moment.kind === 'claimed' || moment.kind === 'stolen' || moment.kind === 'defended');
  useEffect(() => {
    if (!moved) return;
    const at = setTimeout(
      () => {
        play('fanfare');
      },
      Math.max(0, HOLD_MS - elapsedMs),
    );
    return () => {
      clearTimeout(at);
    };
  }, [moved, elapsedMs]);

  if (moment === 'loading' || moment === null) {
    return (
      <div className={styles.moment}>
        <p className={styles.overline}>{tc('crown.goesTo')}</p>
        <CrownIcon className="w-16" />
        <p className={styles.fine} role="status">
          {moment === 'loading' ? tc('crown.loading') : tc('crown.void.other')}
        </p>
      </div>
    );
  }

  const words = wordsFor(moment);
  const timing = {
    ['--hold' as string]: `${String(HOLD_MS - elapsedMs)}ms`,
    ['--words' as string]: `${String(HOLD_MS + FLIGHT_MS - elapsedMs)}ms`,
    ['--distance' as string]: '96px',
  } as CSSProperties;
  const steal = moment.kind === 'stolen' && moment.previous !== null;

  return (
    <div className={styles.moment} style={timing}>
      <p className={styles.overline}>{tc('crown.goesTo')}</p>
      {moment.winner ? (
        <div className={styles.pair}>
          {steal && moment.previous ? (
            <>
              <span className={`${styles.seat} ${styles.from}`}>
                <AvatarPortrait id={moment.previous.avatar} size={64} decorative />
                {moment.previous.nickname}
              </span>
              <ArrowRight className={styles.arrow} aria-hidden="true" />
            </>
          ) : null}
          <span className={styles.seat}>
            {moved ? (
              <CrownIcon className={`${styles.crown} ${steal ? styles.flies : styles.lands}`} />
            ) : null}
            <AvatarPortrait id={moment.winner.avatar} size={96} decorative />
            {moment.winner.nickname}
          </span>
        </div>
      ) : (
        <CrownIcon className="w-16" />
      )}
      <div className={styles.words}>
        <h2>{words.title}</h2>
        <p>{words.body}</p>
      </div>
      <p className="sr-only" role="status">
        {words.announce}
      </p>
    </div>
  );
}
