import type { Moment, RoomSnapshot } from '@quizcrown/contracts';
import { ArrowDown, ArrowUp, Flame, Minus, Sparkles } from 'lucide-react';
import type { CSSProperties } from 'react';
import { AvatarPortrait } from '@/components/brand/avatar-portrait';
import { t } from '@/copy';
import { cn } from '@/lib/cn';
import { formatPoints } from '@/lib/format';
import { boardRows } from '@/room/game-view';
import wide from '@/room/wide.module.css';
import styles from './game.module.css';
import { NextButton, Pips, type NextControl, type Player, secondsUntil } from './parts';

type Standing = NonNullable<RoomSnapshot['game']>['standings'][number];

/** Row height plus gap: how far a row slides per place it moved. */
const ROW_STEP_PX = 60;

interface BoardScreenProps {
  standings: readonly Standing[];
  players: Map<string, Player>;
  meId: string;
  roundNo: number;
  total: number;
  moment: Moment | null;
  nextNo: number | null;
  endsAt: number;
  now: number;
  /** For the host only (ADR-0034). */
  next?: NextControl;
}

/** Screen 10: who's winning, who moved, and one moment worth cheering. */
export function BoardScreen(props: BoardScreenProps) {
  const { standings, players, meId, roundNo, total, moment, nextNo, endsAt, now, next } = props;
  const seconds = secondsUntil(endsAt, now);
  const banner = momentText(moment, players);

  return (
    <div className={cn(styles.screen, wide.wide)}>
      <div className={wide.full}>
        <Pips total={total} done={roundNo} label={t('board.done', { n: roundNo, total })} />
      </div>
      <div className={wide.main}>
        <div className={styles.boardTitle}>
          <h1 className="type-display-m">{t('board.title')}</h1>
          <span className="text-text-secondary">{t('board.after', { n: roundNo, total })}</span>
        </div>
        {banner ? (
          <div className={cn(styles.banner, styles.moment)} role="status">
            <Sparkles aria-hidden="true" />
            <span>{banner}</span>
          </div>
        ) : null}
      </div>
      <div className={wide.side}>
        <ol className={styles.board} aria-label={t('board.title')}>
          {boardRows(standings, meId).map((row) => {
            if (row.kind === 'gap') {
              return (
                <li key="gap" className={styles.gap} aria-hidden="true">
                  •••
                </li>
              );
            }
            const s = row.entry;
            const player = players.get(s.playerId);
            if (!player) return null;
            const moved = s.prevRank === null ? 0 : s.prevRank - s.rank;
            const you = s.playerId === meId;
            return (
              <li
                key={s.playerId}
                className={cn(styles.row, you && styles.isYou, s.rank === 1 && styles.isFirst)}
                style={{ '--from': `${String(-moved * ROW_STEP_PX)}px` } as CSSProperties}
              >
                <span className={styles.rank}>{s.rank}</span>
                <Movement moved={moved} />
                <AvatarPortrait id={player.avatar.presetId} size={40} you={you} decorative />
                <span className={styles.name}>
                  {you ? t('board.you', { name: player.nickname }) : player.nickname}
                  {s.streak >= 2 ? (
                    <small>
                      <Flame aria-hidden="true" />
                      {t('board.streak', { n: s.streak })}
                    </small>
                  ) : null}
                </span>
                <span className={styles.rowScore}>{formatPoints(s.score)}</span>
              </li>
            );
          })}
        </ol>
      </div>
      <div className={cn(styles.footer, wide.full, 'mt-auto')}>
        <span className={styles.footerEnd}>
          {nextNo === null
            ? t('board.last', { s: seconds })
            : t('board.next', { n: nextNo, s: seconds })}
        </span>
        {next && nextNo !== null ? <NextButton next={next} /> : null}
      </div>
    </div>
  );
}

/** Movement is an arrow plus a number, never colour alone. */
function Movement({ moved }: { moved: number }) {
  if (moved > 0) {
    return (
      <span className={cn(styles.move, styles.up)} aria-label={t('board.up', { n: moved })}>
        <ArrowUp aria-hidden="true" />
        {moved}
      </span>
    );
  }
  if (moved < 0) {
    return (
      <span className={cn(styles.move, styles.down)} aria-label={t('board.down', { n: -moved })}>
        <ArrowDown aria-hidden="true" />
        {-moved}
      </span>
    );
  }
  return (
    <span className={cn(styles.move, styles.same)} aria-label={t('board.same')}>
      <Minus aria-hidden="true" />
    </span>
  );
}

function momentText(moment: Moment | null, players: Map<string, Player>): string | null {
  if (!moment) return null;
  if (moment.kind === 'allCorrect') return t('moment.allCorrect');
  const name = players.get(moment.playerId)?.nickname;
  if (!name) return null;
  return moment.kind === 'climb'
    ? t('moment.climb', { name, n: moment.places })
    : t('moment.streak', { name, n: moment.streak });
}
