import type { Moment, RoomSnapshot } from '@quizcrown/contracts';
import { ArrowDown, ArrowUp, Minus } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Jewel } from '@/components/room/jewel';
import play from '@/components/room/play.module.css';
import { Button } from '@/components/ui/button';
import { t } from '@/copy';
import { tr } from '@/copy/room';
import { cn } from '@/lib/cn';
import { formatPoints } from '@/lib/format';
import { boardRows } from '@/room/game-view';
import styles from './board.module.css';
import { type NextControl, type Player, secondsUntil } from './parts';

type Standing = NonNullable<RoomSnapshot['game']>['standings'][number];

/** Row height: how far a row slides per place it moved. */
const ROW_STEP_PX = 57;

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

/**
 * Live standings in the crown room (ADR-0043): who's ahead, who moved, and one moment worth
 * cheering. Hairline rows, names only; the leader gets a small jewel. Never after the last
 * question: the podium keeps the ending (ADR-0034).
 */
export function BoardScreen(props: BoardScreenProps) {
  const { standings, players, meId, roundNo, total, moment, nextNo, endsAt, now, next } = props;
  const seconds = secondsUntil(endsAt, now);
  const line = momentText(moment, players);

  return (
    <div className={cn(play.screen, styles.board)}>
      <header className={play.head}>
        <p className={play.kicker}>{tr('board.afterOf', { n: roundNo, total })}</p>
        <h1 className={play.title}>{t('board.title')}</h1>
        {line ? (
          <p className={play.sub} role="status">
            {line}
          </p>
        ) : null}
      </header>

      <ol className={styles.list} aria-label={t('board.title')}>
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
              className={cn(styles.row, you && styles.isYou)}
              style={{ '--from': `${String(-moved * ROW_STEP_PX)}px` } as CSSProperties}
            >
              <span className={styles.rank}>{s.rank}</span>
              <Movement moved={moved} />
              <span className={styles.name}>
                <span className={styles.nameLine}>
                  {s.rank === 1 ? (
                    <span className={styles.leader} role="img" aria-label={tr('board.leader')}>
                      <Jewel state="right" />
                    </span>
                  ) : null}
                  <span className={styles.nameText}>{player.nickname}</span>
                  {you ? <span className={styles.you}>{tr('board.youMark')}</span> : null}
                </span>
                {s.streak >= 2 ? (
                  <span className={styles.streak}>{t('board.streak', { n: s.streak })}</span>
                ) : null}
              </span>
              <span className={styles.score}>{formatPoints(s.score)}</span>
            </li>
          );
        })}
      </ol>

      <div className={cn(play.foot, styles.foot)}>
        {next && nextNo !== null ? (
          <Button
            size="lg"
            block
            disabled={next.busy}
            aria-busy={next.busy}
            aria-label={t('game.next.label')}
            onClick={next.onNext}
          >
            {tr('reveal.nextQuestion')}
          </Button>
        ) : null}
        <p className={play.hint}>
          {nextNo === null
            ? tr('count.results', { s: seconds })
            : tr('count.question', { n: nextNo, s: seconds })}
        </p>
      </div>
    </div>
  );
}

/** Movement is an arrow plus a number, never colour alone. */
function Movement({ moved }: { moved: number }) {
  if (moved > 0) {
    return (
      <span className={styles.move} aria-label={t('board.up', { n: moved })}>
        <ArrowUp aria-hidden="true" />
        {moved}
      </span>
    );
  }
  if (moved < 0) {
    return (
      <span className={styles.move} aria-label={t('board.down', { n: -moved })}>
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
  if (moment.kind === 'allCorrect') return tr('moment.everyone');
  const name = players.get(moment.playerId)?.nickname;
  if (!name) return null;
  return moment.kind === 'climb'
    ? tr('moment.climbs', { name, n: moment.places })
    : tr('moment.onStreak', { name, n: moment.streak });
}
