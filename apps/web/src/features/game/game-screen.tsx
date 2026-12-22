'use client';

import type { AvatarId, RoomSnapshot } from '@quizcrown/contracts';
import { Clock } from 'lucide-react';
import { useState } from 'react';
import { AvatarPortrait } from '@/components/brand/avatar-portrait';
import { t } from '@/copy';
import { AwardsScreen } from '@/features/finale/awards-screen';
import { PodiumScreen } from '@/features/finale/podium-screen';
import { ResultsScreen } from '@/features/finale/results-screen';
import type { useGame } from '@/room/use-game';
import type { SettingsOptions } from '@/server/ruleset';
import { ReportDialog } from '@/features/report/report-dialog';
import { BoardScreen } from './board-screen';
import { myScore, playerMap } from './parts';
import { QuestionScreen } from './question-screen';
import { RevealScreen } from './reveal-screen';
import { RoundIntro } from './round-intro';

type Game = ReturnType<typeof useGame>;

interface GameScreenProps {
  snapshot: RoomSnapshot;
  game: Game;
  showToast: (text: string, tone?: 'info' | 'error') => void;
  /** For the host's "Change settings" on the final results. */
  options: SettingsOptions;
  daily: boolean;
  onLeft: () => void;
}

/** What this phone remembers of the round in play, for the reveal that follows it. */
interface Seen {
  roundId: string;
  streak: number;
  myChoice: number | null;
}

/**
 * The game, and "Report this question" (ADR-0025): a reveal lasts five seconds, so the report
 * dialog belongs to the game and stays open through the standings, until the next question opens.
 */
export function GameScreen(props: GameScreenProps) {
  const [reporting, setReporting] = useState<string | null>(null);
  const { stage } = props.game;
  const asking = stage?.kind === 'round' && stage.beat !== 'waiting' && stage.beat !== 'intro';
  if (reporting !== null && asking) setReporting(null);
  return (
    <>
      <GameBeats {...props} onReport={setReporting} />
      <ReportDialog
        target={reporting === null ? null : { kind: 'round', roundId: reporting }}
        onClose={() => {
          setReporting(null);
        }}
      />
    </>
  );
}

/** One screen per beat, all driven by the snapshot and the server clock (docs/tech/05). */
function GameBeats({
  snapshot,
  game,
  showToast,
  options,
  daily,
  onLeft,
  onReport,
}: GameScreenProps & { onReport: (roundId: string) => void }) {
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

  const myAvatar = snapshot.players.find((p) => p.id === meId)?.avatar.presetId;
  if (stage.kind === 'nextGame') {
    return (
      <Waiting avatar={myAvatar} title={t('state.late.title')} body={t('state.late.nextGame')} />
    );
  }
  if (stage.kind === 'late') {
    return (
      <Waiting
        avatar={myAvatar}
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
          onReport={() => {
            onReport(result.roundId);
          }}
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

  const players = playerMap(snapshot);
  const standings = snapshot.game?.standings ?? [];
  const awards = snapshot.game?.final?.awards ?? [];
  const pacing = snapshot.game?.pacing;
  if (stage.beat === 'podium' && pacing) {
    return (
      <PodiumScreen
        standings={standings}
        players={players}
        meId={meId}
        awardsNext={awards.length > 0}
        endsAt={stage.endsAt}
        now={now}
        startedAt={(stage.endsAt ?? now) - pacing.podiumMs}
      />
    );
  }
  if (stage.beat === 'awards' && pacing) {
    return (
      <AwardsScreen
        awards={awards}
        players={players}
        meId={meId}
        awardMs={pacing.awardMs}
        endsAt={stage.endsAt}
        now={now}
        startedAt={(stage.endsAt ?? now) - pacing.awardMs * awards.length}
      />
    );
  }
  return (
    <ResultsScreen
      snapshot={snapshot}
      options={options}
      daily={daily}
      showToast={showToast}
      onLeft={onLeft}
    />
  );
}

function Waiting({ title, body, avatar }: { title: string; body: string; avatar?: AvatarId }) {
  return (
    <div className="m-auto grid justify-items-center gap-4 text-center" role="status">
      {avatar ? (
        <AvatarPortrait id={avatar} size={96} you decorative />
      ) : (
        <Clock className="size-12 text-accent-highlight" aria-hidden="true" />
      )}
      <h1 className="type-display-s text-balance">{title}</h1>
      <p className="text-text-secondary text-balance">{body}</p>
    </div>
  );
}
