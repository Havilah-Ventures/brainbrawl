import type { Award } from '@quizcrown/contracts';
import { type CSSProperties, useState } from 'react';
import { AvatarPortrait } from '@/components/brand/avatar-portrait';
import { t } from '@/copy';
import { cn } from '@/lib/cn';
import { formatPlace, formatPoints } from '@/lib/format';
import type { Player } from '@/features/game/parts';
import { secondsUntil } from '@/features/game/parts';
import styles from './finale.module.css';

interface AwardsScreenProps {
  awards: readonly Award[];
  players: Map<string, Player>;
  meId: string;
  /** One card per `awardMs`, as the server paces it (design guide §13.12). */
  awardMs: number;
  endsAt: number | null;
  now: number;
  /** When this beat began (database time). A phone arriving late joins the animation part-way. */
  startedAt: number;
}

/** Screen 12: the stories behind the scores. */
export function AwardsScreen(props: AwardsScreenProps) {
  const { awards, players, meId, awardMs, endsAt, now, startedAt } = props;
  // Fixed at mount: the clock ticks every 200 ms, and the animation delays must not move with it.
  const [elapsedMs] = useState(() => Math.max(0, now - startedAt));
  const seconds = endsAt === null ? 0 : secondsUntil(endsAt, now);
  return (
    <div className={styles.screen}>
      <div className={cn(styles.center, 'mt-3')}>
        <h1 className="type-display-m">{t('awards.title')}</h1>
        <p className="text-text-secondary">{t('awards.sub')}</p>
      </div>
      <ul className={styles.awards}>
        {awards.map((award, i) => {
          const player = players.get(award.playerId);
          const { name, why } = awardText(award);
          return (
            <li
              key={award.kind}
              className={cn(
                styles.award,
                award.kind !== 'brainiac' && styles[award.kind],
                award.playerId === meId && styles.mine,
              )}
              style={{ '--at': `${String(i * awardMs - elapsedMs)}ms` } as CSSProperties}
            >
              <span className={styles.badge}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <polygon points="12,1.5 21.1,6.75 21.1,17.25 12,22.5 2.9,17.25 2.9,6.75" />
                </svg>
                <AwardIcon kind={award.kind} />
              </span>
              <div className={styles.awardText}>
                <p className={styles.awardName}>{name}</p>
                <p className={styles.awardWhy}>{why}</p>
              </div>
              {player ? (
                <span className={styles.awardWho}>
                  <AvatarPortrait
                    id={player.avatar.presetId}
                    size={40}
                    you={award.playerId === meId}
                    decorative
                  />
                  <span className={styles.awardWhoName}>
                    {award.playerId === meId
                      ? t('board.you', { name: player.nickname })
                      : player.nickname}
                  </span>
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
      <p className={cn(styles.fine, 'mt-auto')}>{t('awards.next', { s: seconds })}</p>
    </div>
  );
}

function awardText(award: Award): { name: string; why: string } {
  switch (award.kind) {
    case 'brainiac':
      return {
        name: t('award.brainiac'),
        why: t('award.brainiac.why', { score: formatPoints(award.score) }),
      };
    case 'speed':
      return {
        name: t('award.speed'),
        why: t('award.speed.why', { s: (award.avgTMs / 1000).toFixed(1) }),
      };
    case 'comeback':
      return {
        name: t('award.comeback'),
        why: t('award.comeback.why', { from: formatPlace(award.from), to: formatPlace(award.to) }),
      };
    case 'unlucky':
      return {
        name: t('award.unlucky'),
        why: t('award.unlucky.why', { n: award.correct, place: formatPlace(award.place) }),
      };
    case 'photo':
      return { name: t('award.photo'), why: t('award.photo.why', { n: formatPoints(award.gap) }) };
    case 'lightning':
      return {
        name: t('award.lightning'),
        why: t('award.lightning.why', { s: (award.tMs / 1000).toFixed(1), n: award.roundNo }),
      };
    case 'steady':
      return { name: t('award.steady'), why: t('award.steady.why', { n: award.answered }) };
    case 'bloomer':
      return {
        name: t('award.bloomer'),
        why: t('award.bloomer.why', { points: formatPoints(award.points) }),
      };
    case 'bold':
      return { name: t('award.bold'), why: t('award.bold.why', { n: award.correct }) };
  }
}

/** Each award has its own icon as well as its colour (never colour alone). */
function AwardIcon({ kind }: { kind: Award['kind'] }) {
  const common = {
    viewBox: '0 0 24 24',
    'aria-hidden': true,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  } as const;
  switch (kind) {
    case 'brainiac':
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M9.5 4A3 3 0 0 0 6.6 6.3 3 3 0 0 0 4.5 11a3 3 0 0 0 1.3 4.6A3 3 0 0 0 9.5 20H12V4zM14.5 4a3 3 0 0 1 2.9 2.3 3 3 0 0 1 2.1 4.7 3 3 0 0 1-1.3 4.6A3 3 0 0 1 14.5 20H12M9 9.5h1.5M13.5 13.5H15" />
        </svg>
      );
    case 'speed':
      return (
        <svg {...common} fill="currentColor">
          <path d="M13.5 2L4 14h6.5L9 22l11-13h-6.5z" />
        </svg>
      );
    case 'comeback':
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2.4">
          <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />
        </svg>
      );
    case 'unlucky':
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 12C9 9 6 7.5 6 5.5a3 3 0 0 1 6-.5 3 3 0 0 1 6 .5c0 2-3 3.5-6 6.5zM12 12c-3 3-4.5 6-6.5 6a3 3 0 0 1-.5-6 3 3 0 0 1 .5-6M12 12c3 3 4.5 6 6.5 6a3 3 0 0 0 .5-6M12 12v9" />
        </svg>
      );
    // classic@v3 (design guide §22 R10): a finish flag, a bolt, a balance, a bloom, a target.
    case 'photo':
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4 4v16M4 4h4v4H4M8 8h4v4H8M12 4h4v4h-4M16 8h4v4h-4M4 12h4v4H4M12 12h4v4h-4" />
        </svg>
      );
    case 'lightning':
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M13 2L4 14h7l-1 8 9-12h-7z" />
        </svg>
      );
    case 'steady':
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 3v18M5 7h14M5 7l-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0zM8 21h8" />
        </svg>
      );
    case 'bloomer':
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 5a3 3 0 1 0 0 6 3 3 0 1 0 0-6M12 11v10M12 16c-3 0-5-2-5-4 3 0 5 2 5 4zM12 18c3 0 5-2 5-4-3 0-5 2-5 4z" />
        </svg>
      );
    case 'bold':
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10M20 4l-6.5 6.5" />
        </svg>
      );
  }
}
