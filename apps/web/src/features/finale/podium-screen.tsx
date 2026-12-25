import type { StandingEntry } from '@quizcrown/contracts';
import { type CSSProperties, useEffect, useState } from 'react';
import { Jewel } from '@/components/room/jewel';
import { t } from '@/copy';
import { cn } from '@/lib/cn';
import { formatPlace, formatPoints } from '@/lib/format';
import { play } from '@/lib/sound';
import type { Player } from '@/features/game/parts';
import { secondsUntil } from '@/features/game/parts';
import { podiumPlaces } from '@/room/finale-view';
import styles from './finale.module.css';

/** When each pedestal rises, in ms from the podium's start: 3rd, then 2nd, a pause, then 1st. */
const RISE_AT = { 1: 2600, 2: 1200, 3: 300 } as const;

interface PodiumScreenProps {
  standings: readonly StandingEntry[];
  players: Map<string, Player>;
  meId: string;
  /** Awards follow, or the final results when no award was won. */
  awardsNext: boolean;
  endsAt: number | null;
  now: number;
  /** When this beat began (database time). A phone arriving late joins the animation part-way. */
  startedAt: number;
}

/**
 * Screen 11: the winner in front of everyone, in the crown room (ADR-0043): names on three hairline
 * plinths that rise 3rd, 2nd, then 1st, and a small jewel for the winner. No avatars or confetti.
 */
export function PodiumScreen(props: PodiumScreenProps) {
  const { standings, players, meId, awardsNext, endsAt, now, startedAt } = props;
  // Fixed at mount: the clock ticks every 200 ms, and the animation delays must not move with it.
  const [elapsedMs] = useState(() => Math.max(0, now - startedAt));
  const places = podiumPlaces(standings);
  const winners = places[0] ?? [];
  const winnerName = players.get(winners[0]?.playerId ?? '')?.nickname ?? '';
  const seconds = endsAt === null ? 0 : secondsUntil(endsAt, now);
  const at = (rank: 1 | 2 | 3) => `${String(RISE_AT[rank] - elapsedMs)}ms`;
  const iWon = winners.some((s) => s.playerId === meId);

  // The fanfare as the champion's pedestal rises; sparkles on the champion's own phone. A phone
  // that arrives after that moment stays quiet rather than playing it late.
  useEffect(() => {
    const wait = RISE_AT[1] - elapsedMs;
    if (wait < -500) return;
    const fanfare = setTimeout(
      () => {
        play('fanfare');
      },
      Math.max(0, wait),
    );
    const sparkle = setTimeout(
      () => {
        if (iWon) play('champion');
      },
      Math.max(0, wait) + 1100,
    );
    return () => {
      clearTimeout(fanfare);
      clearTimeout(sparkle);
    };
  }, [elapsedMs, iWon]);

  return (
    <div className={styles.screen} style={{ '--first-at': at(1) } as CSSProperties}>
      {iWon ? (
        <div className={styles.champSplash} aria-hidden="true">
          <p>{winners.length > 1 ? t('podium.shared') : t('podium.champion')}</p>
        </div>
      ) : null}
      <div className={styles.podiumTitle}>
        <p>{t('podium.kicker')}</p>
        <h1>{winners.length > 1 ? t('podium.tie') : t('podium.wins', { name: winnerName })}</h1>
      </div>
      <ol
        className={cn(
          styles.podium,
          places.length === 2 && styles.pair,
          places.length === 1 && styles.solo,
        )}
      >
        {places.map((place) => {
          const rank = place[0]?.rank as 1 | 2 | 3;
          const names = place.map((s) => players.get(s.playerId)?.nickname ?? '').join(', ');
          const score = formatPoints(place[0]?.score ?? 0);
          return (
            <li
              key={rank}
              className={cn(styles.place, styles[`p${String(rank)}`])}
              style={{ '--at': at(rank) } as CSSProperties}
              aria-label={t('podium.label', { place: formatPlace(rank), names, score })}
            >
              {rank === 1 ? (
                <span className={styles.winnerJewel}>
                  <Jewel state="right" />
                </span>
              ) : null}
              <span className={styles.placeName} aria-hidden="true">
                {place
                  .map((s) => {
                    const name = players.get(s.playerId)?.nickname ?? '';
                    return s.playerId === meId ? t('board.you', { name }) : name;
                  })
                  .join(' · ')}
              </span>
              <span className={styles.placeScore} aria-hidden="true">
                {score}
              </span>
              <span className={styles.pedestal} aria-hidden="true">
                {rank}
                <small>{formatPlace(rank)}</small>
              </span>
            </li>
          );
        })}
      </ol>
      <p className={styles.fine}>
        {awardsNext ? t('podium.next', { s: seconds }) : t('podium.results', { s: seconds })}
      </p>
    </div>
  );
}
