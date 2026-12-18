'use client';

import type { RoomSnapshot } from '@brainbrawl/contracts';
import { Clock } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { BrawlerAvatar } from '@/components/brand/brawler-avatar';
import { Button } from '@/components/ui/button';
import { t } from '@/copy';
import { errorText } from '@/features/entry/error-text';
import { startGameAction } from '@/features/lobby/actions';
import { cn } from '@/lib/cn';
import { formatPoints } from '@/lib/format';
import type { useGame } from '@/room/use-game';
import { BoardScreen } from './board-screen';
import styles from './game.module.css';
import { myScore, playerMap } from './parts';
import { QuestionScreen } from './question-screen';
import { RevealScreen } from './reveal-screen';
import { RoundIntro } from './round-intro';

type Game = ReturnType<typeof useGame>;

interface GameScreenProps {
  snapshot: RoomSnapshot;
  game: Game;
  showToast: (text: string, tone?: 'info' | 'error') => void;
}

/** What this phone remembers of the round in play, for the reveal that follows it. */
interface Seen {
  roundId: string;
  streak: number;
  myChoice: number | null;
}

/** The game: one screen per beat, all driven by the snapshot and the server clock (docs/tech/05). */
export function GameScreen({ snapshot, game, showToast }: GameScreenProps) {
  const { stage, now, questions, answers, submit, answeredCount } = game;
  const meId = snapshot.me?.playerId ?? '';
  const total = snapshot.game?.questionCount ?? 0;
  const myStanding = snapshot.game?.standings.find((s) => s.playerId === meId);

  // Remember the round in play (React's "adjust state while rendering"): after it closes, the
  // snapshot moves on to the next round, but the reveal still needs your streak and answer.
  const [seen, setSeen] = useState<Seen | null>(null);
  if (stage?.kind === 'round') {
    const { id, myChoice } = stage.round;
    if (seen?.roundId !== id) setSeen({ roundId: id, streak: myStanding?.streak ?? 0, myChoice });
    else if (myChoice !== null && seen.myChoice === null) setSeen({ ...seen, myChoice });
  }

  if (!stage || stage.kind === 'lobby') return null;

  if (stage.kind === 'nextGame') {
    return <Waiting title={t('state.late.title')} body={t('state.late.nextGame')} />;
  }
  if (stage.kind === 'late') {
    return (
      <Waiting
        title={t('state.late.title')}
        body={`${t('state.late.at', { n: stage.firstRoundNo, total: stage.total })} ${t('state.late.missed')}`}
      />
    );
  }

  if (stage.kind === 'round') {
    const { round, beat } = stage;
    if (beat === 'waiting' || beat === 'intro') {
      return (
        <RoundIntro
          no={round.no}
          total={total}
          revealedAt={round.revealedAt}
          introMs={snapshot.game?.pacing.introMs ?? 3000}
          now={now}
        />
      );
    }
    const local = answers[round.id];
    const mine =
      local ??
      (round.myChoice === null
        ? null
        : { choice: round.myChoice, state: 'locked' as const, lockedAtS: 0 });
    return (
      <QuestionScreen
        no={round.no}
        total={total}
        question={questions[round.id] ?? null}
        endsAt={round.endsAt}
        timeLimitMs={round.timeLimitMs}
        now={now}
        timesUp={beat === 'timesUp'}
        score={myScore(snapshot)}
        mine={mine}
        answered={answeredCount}
        onAnswer={submit}
      />
    );
  }

  if (stage.kind === 'result') {
    const { result } = stage;
    const known = seen?.roundId === result.roundId ? seen : null;
    const local = answers[result.roundId];
    const myChoice = local && local.state !== 'tooLate' ? local.choice : (known?.myChoice ?? null);
    if (stage.beat === 'reveal') {
      return (
        <RevealScreen
          result={result}
          question={questions[result.roundId] ?? null}
          meId={meId}
          myChoice={myChoice}
          missed={myChoice === null && known !== null}
          streakBefore={known?.streak ?? 0}
          endsAt={stage.endsAt}
          now={now}
        />
      );
    }
    return (
      <BoardScreen
        standings={snapshot.game?.standings ?? []}
        players={playerMap(snapshot)}
        meId={meId}
        roundNo={result.no}
        total={total}
        moment={result.moment}
        nextNo={stage.nextNo}
        endsAt={stage.endsAt}
        now={now}
      />
    );
  }

  return <FinalStandings snapshot={snapshot} showToast={showToast} />;
}

function Waiting({ title, body }: { title: string; body: string }) {
  return (
    <div className="m-auto grid justify-items-center gap-4 text-center" role="status">
      <Clock className="size-12 text-accent-highlight" aria-hidden="true" />
      <h1 className="type-display-s text-balance">{title}</h1>
      <p className="text-text-secondary text-balance">{body}</p>
    </div>
  );
}

/** A plain final table until the podium, awards and rematch arrive (milestone 1.5). */
function FinalStandings({ snapshot, showToast }: Pick<GameScreenProps, 'snapshot' | 'showToast'>) {
  const [busy, setBusy] = useState(false);
  const meId = snapshot.me?.playerId ?? '';
  const players = playerMap(snapshot);
  return (
    <div className={styles.screen}>
      <h1 className="type-display-m">{t('final.title')}</h1>
      <ol className={styles.board} aria-label={t('final.title')}>
        {(snapshot.game?.standings ?? []).map((s) => {
          const player = players.get(s.playerId);
          if (!player) return null;
          const you = s.playerId === meId;
          return (
            <li
              key={s.playerId}
              className={cn(styles.row, you && styles.isYou, s.rank === 1 && styles.isFirst)}
            >
              <span className={styles.rank}>{s.rank}</span>
              <span />
              <BrawlerAvatar id={player.avatar.presetId} size={40} you={you} decorative />
              <span className={styles.name}>
                {you ? t('board.you', { name: player.nickname }) : player.nickname}
              </span>
              <span className={styles.rowScore}>{formatPoints(s.score)}</span>
            </li>
          );
        })}
      </ol>
      <p className="text-text-secondary">{t('final.soon')}</p>
      <div className="mt-auto grid gap-3 pt-3">
        {snapshot.me?.isHost ? (
          <Button
            type="button"
            size="lg"
            block
            disabled={busy}
            onClick={() => {
              setBusy(true);
              startGameAction({ roomId: snapshot.room.id })
                .then((result) => {
                  if (!result.ok) showToast(errorText(result.error), 'error');
                })
                .catch(() => {
                  showToast(t('state.error.title'), 'error');
                })
                .finally(() => {
                  setBusy(false);
                });
            }}
          >
            {t('final.playAgain')}
          </Button>
        ) : null}
        <Button asChild variant="ghost" block>
          <Link href="/">{t('state.home')}</Link>
        </Button>
      </div>
    </div>
  );
}
