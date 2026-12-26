'use client';

import type { CommandResult, SceneId } from '@quizcrown/contracts';
import { type CSSProperties, useEffect, useState } from 'react';
import { PlaqueName } from '@/components/room/plaque';
import { tc } from '@/copy/crew';
import { tr } from '@/copy/room';
import { defencesText, reignText } from '@/features/crew/time';
import { crownMomentAction } from '@/features/lobby/actions';
import { cn } from '@/lib/cn';
import { formatPoints } from '@/lib/format';
import { SCENE_IMAGES } from '@/lib/scenes';
import { play } from '@/lib/sound';
import type { CrownMoment as Moment } from '@/server/commands/crown';
import styles from './crown-moment.module.css';

/** The hold on "The crown goes to…" before the name changes (design guide §20, C9). */
const HOLD_MS = 1500;
/** The old name out (400 ms), then the new one in (600 ms), as ADR-0043 sets. */
const CHANGE_MS = 1000;

interface Words {
  title: string;
  body: string;
  /** Announced once to screen readers. */
  announce: string;
}

function wordsFor(moment: Moment): Words {
  const winner = moment.winner?.nickname ?? '';
  const holder = moment.previous?.nickname ?? '';
  const margin = moment.margin === null ? '' : formatPoints(moment.margin);
  switch (moment.kind) {
    case 'stolen': {
      const title = tc('crown.stole', { winner });
      return {
        title,
        body: tc('crown.stole.body', {
          winner,
          holder,
          length: reignText(moment.endedReignMs ?? 0),
          margin,
        }),
        announce: tc('crown.announce.stole', { winner, holder }),
      };
    }
    case 'defended': {
      const title = tc('crown.kept', { winner });
      return {
        title,
        body: [
          margin ? tc('crown.margin', { margin }) : '',
          tc('crown.kept.body', { defences: defencesText(moment.defences) }),
        ]
          .filter(Boolean)
          .join(' '),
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
    case 'absent': {
      const title = holder ? tc('crown.stays', { holder }) : tc('crown.absent');
      return { title, body: tc('crown.absent.body'), announce: title };
    }
    case 'void':
      return {
        title: tc('crown.void'),
        body: moment.voidReason === 'members' ? tc('crown.void.members') : tc('crown.void.other'),
        announce: tc('crown.void'),
      };
  }
}

/** The name on the brass before the match and after it. */
function plaqueNames(moment: Moment): { before: string | null; after: string | null } {
  const winner = moment.winner?.nickname ?? null;
  const previous = moment.previous?.nickname ?? null;
  switch (moment.kind) {
    case 'stolen':
    case 'claimed':
      return { before: previous, after: winner };
    case 'defended':
      return { before: winner, after: winner };
    case 'absent':
    case 'void':
      return { before: previous, after: previous };
  }
}

/**
 * The crown changes hands (ADR-0043, crown-moment.png; design guide §20, C9): on every phone of a
 * crown match. The crown on its stand; after a hold on "The crown goes to…", the old name leaves
 * the plaque and the new one arrives, then one headline and the margin. A match that didn't
 * count has no crown scene, only the reason.
 */
export function CrownMoment({
  gameId,
  startedAt,
  now,
  crewName,
  scene = 'crownRoom',
  load = crownMomentAction,
}: {
  gameId: string;
  /** When this beat began (database time): a phone arriving late joins part-way. */
  startedAt: number;
  now: number;
  /** The crew's name above the crown, for those in the room. */
  crewName?: string | undefined;
  /** The room's scene (ADR-0044): the crown on its stand, in the room the host picked. */
  scene?: SceneId;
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

  const crew = crewName ? <p className={styles.crew}>{crewName}</p> : null;

  if (moment === 'loading' || moment === null || moment.kind === 'void') {
    const words = moment !== 'loading' && moment !== null ? wordsFor(moment) : null;
    return (
      <div className={cn(styles.moment, styles.plain)}>
        {crew}
        <div className={styles.told}>
          <h1 className={styles.title}>{words ? words.title : tc('crown.goesTo')}</h1>
          <p className={styles.body} role="status">
            {words
              ? words.body
              : moment === 'loading'
                ? tc('crown.loading')
                : tc('crown.void.other')}
          </p>
        </div>
      </div>
    );
  }

  const words = wordsFor(moment);
  const { before, after } = plaqueNames(moment);
  const timing = {
    '--hold': `${String(HOLD_MS - elapsedMs)}ms`,
    '--words': `${String(HOLD_MS + CHANGE_MS - elapsedMs)}ms`,
  } as CSSProperties;
  const name = (value: string | null) => (
    <PlaqueName name={value} caption={tr('plaque.belongsTo')} blank={tr('plaque.blank')} />
  );

  return (
    <div className={styles.moment} style={timing}>
      {crew}
      <div className={styles.scene}>
        {/* The page's one picture; the name is never in it (ADR-0043). */}
        {/* eslint-disable-next-line @next/next/no-img-element -- a plain picture keeps the room's bundle small */}
        <img
          src={SCENE_IMAGES[scene].crown}
          alt=""
          width={780}
          height={1160}
          className={styles.sceneImage}
          decoding="async"
        />
        <div className={styles.plaque}>
          {before === after ? (
            <div>{name(after)}</div>
          ) : (
            <>
              <div className={styles.leaves} aria-hidden="true">
                {name(before)}
              </div>
              <div className={styles.arrives}>{name(after)}</div>
            </>
          )}
        </div>
      </div>
      <div className={styles.words}>
        <p className={styles.goesTo} aria-hidden="true">
          {tc('crown.goesTo')}
        </p>
        <div className={styles.told}>
          <h1 className={styles.title}>{words.title}</h1>
          <p className={styles.body}>{words.body}</p>
        </div>
      </div>
      <p className="sr-only" role="status">
        {words.announce}
      </p>
    </div>
  );
}
