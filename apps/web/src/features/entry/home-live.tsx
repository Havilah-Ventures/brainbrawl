'use client';

import Link from 'next/link';
import { type ReactNode, useEffect, useState } from 'react';
import { PlaqueName } from '@/components/room/plaque';
import { fill } from '@/copy/fill';
import { forgetCrews, hasCrews } from '@/features/crew/crew-flag';
import { readDoneToday, type DoneToday } from '@/features/daily/done-today';
import { formatPoints } from '@/lib/format';
import { useMounted } from '@/lib/use-mounted';
import type { CrewBanner } from '@/server/commands/crew';
import styles from './home.module.css';

// Home's two live parts (ADR-0043). Home is a static page: it renders the first-visit words, and
// these swap in what this phone knows once it has loaded. Every word arrives as a prop from the
// server, so Home ships no new copy.

/** The nickname this phone last played as, for "Six of seven, Maya." */
function savedName(): string | null {
  try {
    const raw = window.localStorage.getItem('qc.profile');
    const nickname: unknown = raw ? (JSON.parse(raw) as { nickname?: unknown }).nickname : null;
    return typeof nickname === 'string' && nickname.length > 0 && nickname.length <= 16
      ? nickname
      : null;
  } catch {
    return null;
  }
}

/**
 * The plaque on the scene: the most urgent crew's holder for a member of that crew, else a blank
 * line. A phone in no crew never asks. Tapping opens the crew, or Start a crew.
 */
export function HomePlaque({
  crews,
  caption,
  blank,
  className,
}: {
  crews: boolean;
  caption: string;
  blank: string;
  className?: string;
}) {
  const [banner, setBanner] = useState<CrewBanner | null>(null);
  useEffect(() => {
    if (!crews || !hasCrews()) return;
    let current = true;
    const abort = new AbortController();
    fetch('/c/banner', { cache: 'no-store', signal: abort.signal })
      .then((r) => (r.ok ? (r.json() as Promise<CrewBanner | null>) : undefined))
      .then((found) => {
        if (!current || found === undefined) return;
        // Left every crew, or moved: forget, so Home stops asking.
        if (found === null) forgetCrews();
        setBanner(found);
      })
      .catch(() => {
        // Offline: the blank line this time.
      });
    return () => {
      current = false;
      abort.abort();
    };
  }, [crews]);

  const words = <PlaqueName name={banner?.plaque ?? null} caption={caption} blank={blank} />;
  if (!crews) return <div className={className}>{words}</div>;
  return (
    <Link
      href={banner ? `/c/${banner.crewId}` : '/c/new'}
      prefetch={false}
      className={`${styles.plaqueLink} ${className ?? ''}`}
    >
      {words}
    </Link>
  );
}

export interface HomeDailyCopy {
  headline: string;
  note: string;
  play: string;
  named: string;
  plain: string;
  playedNote: string;
  challenge: string;
  /** "Zero" to "Seven". */
  numbers: readonly string[];
}

/**
 * The headline, the one gold button and its caption. Until today's Daily is played: "Seven
 * questions. One crown." and Play today's Daily. Afterwards the score, by name when this phone
 * knows it, and Challenge a friend, which opens the result where the challenge is shared. The
 * server paints the first-visit words; this phone's storage is read once it has loaded.
 */
export function HomeDaily(props: { copy: HomeDailyCopy; children?: ReactNode }) {
  return useMounted() ? (
    <StoredDaily {...props} />
  ) : (
    <DailyLines {...props} done={null} name={null} />
  );
}

function StoredDaily(props: { copy: HomeDailyCopy; children?: ReactNode }) {
  const [done] = useState(() => readDoneToday());
  const [name] = useState(() => (done ? savedName() : null));
  return <DailyLines {...props} done={done} name={name} />;
}

function DailyLines({
  copy,
  children,
  done,
  name,
}: {
  copy: HomeDailyCopy;
  children?: ReactNode;
  done: DoneToday | null;
  name: string | null;
}) {
  const score = done ? (copy.numbers[done.correct] ?? String(done.correct)) : '';
  const headline = done
    ? fill(name ? copy.named : copy.plain, 'home.played', { score, name: name ?? '' })
    : copy.headline;
  return (
    <>
      <h1 className={styles.headline}>{headline}</h1>
      {done ? null : children}
      <Link href="/daily" className={styles.gold}>
        {done ? copy.challenge : copy.play}
      </Link>
      <p className={styles.note} data-done={done ? '' : undefined}>
        {done
          ? fill(copy.playedNote, 'home.played.note', { points: formatPoints(done.points) })
          : copy.note}
      </p>
    </>
  );
}

interface CornerProps {
  streak: string;
  progress: string;
  linkClass: string;
}

/**
 * Top right: the way to Your progress, which reads as the streak once today's Daily is in. Always
 * a link, so moving to a new phone stays one tap from Home.
 */
export function HomeCorner(props: CornerProps) {
  return useMounted() ? <StoredCorner {...props} /> : <Corner {...props} streakDays={null} />;
}

function StoredCorner(props: CornerProps) {
  const [done] = useState(() => readDoneToday());
  return <Corner {...props} streakDays={done?.streak ?? null} />;
}

function Corner({
  streak,
  progress,
  linkClass,
  streakDays,
}: CornerProps & { streakDays: number | null }) {
  return (
    <Link href="/account" prefetch={false} className={linkClass}>
      {streakDays ? fill(streak, 'home.streak', { n: streakDays }) : progress}
    </Link>
  );
}
