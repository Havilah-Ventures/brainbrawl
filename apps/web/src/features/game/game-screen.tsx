'use client';

import type { AvatarId, RoomSnapshot } from '@quizcrown/contracts';
import { CROWN_MOMENT_MS, worldSplit } from '@quizcrown/game-engine/display';
import { Clock } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import { AvatarPortrait } from '@/components/brand/avatar-portrait';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { t } from '@/copy';
import { AwardsScreen } from '@/features/finale/awards-screen';
import { PodiumScreen } from '@/features/finale/podium-screen';
import { ResultsScreen } from '@/features/finale/results-screen';
import { advanceRoundAction, leaveRoomAction } from '@/features/lobby/actions';
import { SoloResults } from '@/features/solo/solo-results';
import { roomJewels } from '@/room/jewels';
import type { useGame } from '@/room/use-game';
import { useRoomJewels } from '@/room/use-jewels';
import type { SettingsOptions } from '@/server/ruleset';
import { BoardScreen } from './board-screen';
import { myScore, playerMap } from './parts';
import { QuestionScreen } from './question-screen';
import { RevealScreen } from './reveal-screen';
import { RoundIntro } from './round-intro';

type Game = ReturnType<typeof useGame>;

// Only crown matches show it: loaded when the beat comes, so other games carry none of it.
const CrownMoment = dynamic(() =>
  import('@/features/crown/crown-moment').then((m) => m.CrownMoment),
);

interface GameScreenProps {
  snapshot: RoomSnapshot;
  game: Game;
  showToast: (text: string, tone?: 'info' | 'error') => void;
  /** For the host's "Change settings" on the final results. */
  options: SettingsOptions;
  daily: boolean;
  crews?: boolean;
  onLeft: () => void;
}

/** What this phone remembers of the round in play, for the reveal that follows it. */
interface Seen {
  roundId: string;
  streak: number;
  myChoice: number | null;
}

/** The game: one screen per beat, all driven by the snapshot and the server clock (docs/tech/05). */
export function GameScreen({
  snapshot,
  game,
  showToast,
  options,
  daily,
  crews = false,
  onLeft,
}: GameScreenProps) {
  const { stage, now, questions, answers, submit, answeredCount } = game;
  const meId = snapshot.me?.playerId ?? '';
  const total = snapshot.game?.questionCount ?? 0;
  const myStanding = snapshot.game?.standings.find((s) => s.playerId === meId);

  // Remember the round in play (React's "adjust state while rendering"): after it closes, the
  // snapshot moves on to the next round, but the reveal still needs your streak and answer.
  const [seen, setSeen] = useState<Seen | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [leaveBusy, setLeaveBusy] = useState(false);
  const [nextBusy, setNextBusy] = useState(false);
  const marks = useRoomJewels(snapshot);
  const jewelsAt = (current: number | null) => roomJewels(marks, total, current);
  if (stage?.kind === 'round') {
    const { id, myChoice } = stage.round;
    if (seen?.roundId !== id) setSeen({ roundId: id, streak: myStanding?.streak ?? 0, myChoice });
    else if (myChoice !== null && seen.myChoice === null) setSeen({ ...seen, myChoice });
  }

  if (!stage || stage.kind === 'lobby') return null;

  // Solo (ADR-0031, design guide §17): a room of one, with a Leave that asks first.
  const solo = snapshot.room.solo;
  const askLeave = () => {
    setLeaving(true);
  };
  const leaveDialog = solo ? (
    <ConfirmDialog
      open={leaving}
      title={t('solo.leave.title')}
      body={t('solo.leave.body')}
      cancelLabel={t('solo.leave.stay')}
      confirmLabel={t('solo.leave.go')}
      busy={leaveBusy}
      onCancel={() => {
        setLeaving(false);
      }}
      onConfirm={() => {
        setLeaveBusy(true);
        // Leaving stops the game where it is: it never finishes, so it never counts.
        leaveRoomAction({ roomId: snapshot.room.id })
          .catch(() => undefined)
          .finally(() => {
            setLeaveBusy(false);
            setLeaving(false);
            onLeft();
          });
      }}
    />
  ) : null;

  // The host's Next (ADR-0034): the server moves the next round's times, and every phone follows
  // the broadcast. A tap too soon or too late changes nothing, so its reply needs no message.
  const nextOffered =
    (snapshot.me?.isHost ?? false) && snapshot.game?.pacing.nextMinMs !== undefined;
  const next = nextOffered
    ? {
        busy: nextBusy,
        onNext: () => {
          setNextBusy(true);
          advanceRoundAction({ roomId: snapshot.room.id })
            .catch(() => undefined)
            .finally(() => {
              setNextBusy(false);
            });
        },
      }
    : undefined;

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
        body={[
          t('state.late.at', { n: stage.firstRoundNo, total: stage.total }),
          t('state.late.missed'),
          // A crew member who arrives after question 1 can't take the crown this game (C8).
          snapshot.room.crown?.counts && snapshot.room.crown.members.includes(meId)
            ? t('lobby.crown.late')
            : '',
        ]
          .filter(Boolean)
          .join(' ')}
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
          jewels={jewelsAt(round.no)}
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
      <>
        <QuestionScreen
          no={round.no}
          question={questions[round.id] ?? null}
          endsAt={round.endsAt}
          timeLimitMs={round.timeLimitMs}
          now={now}
          timesUp={beat === 'timesUp'}
          score={myScore(snapshot)}
          jewels={jewelsAt(round.no)}
          mine={mine}
          answered={solo ? null : answeredCount}
          onAnswer={submit}
          {...(solo ? { solo: { onLeave: askLeave } } : {})}
          {...(snapshot.room.screen ? { screen: snapshot.room.screen } : {})}
        />
        {leaveDialog}
      </>
    );
  }

  if (stage.kind === 'result') {
    const { result } = stage;
    const known = seen?.roundId === result.roundId ? seen : null;
    const local = answers[result.roundId];
    const myChoice = local && local.state !== 'tooLate' ? local.choice : (known?.myChoice ?? null);
    const lockedAtS = local?.state === 'locked' ? local.lockedAtS : null;
    const told = {
      result,
      question: questions[result.roundId] ?? null,
      meId,
      myChoice,
      lockedAtS,
      missed: myChoice === null && known !== null,
      streakBefore: known?.streak ?? 0,
      jewels: jewelsAt(null),
      score: myScore(snapshot),
      now,
    };
    const pacing = snapshot.game?.pacing;
    const last = stage.nextNo === null;
    if (solo && pacing) {
      // The reveal stays through the leaderboard's slot: one countdown to the next question.
      // The last question has no leaderboard, so its reveal leads straight to the results.
      const boardMs = last ? 0 : pacing.boardMs;
      const endsAt = stage.beat === 'reveal' ? stage.endsAt + boardMs : stage.endsAt;
      return (
        <>
          <RevealScreen
            key={result.roundId}
            {...told}
            endsAt={endsAt}
            solo={{
              world: result.world ? worldSplit(options.world, result.world) : { kind: 'first' },
              nextNo: stage.nextNo,
              onLeave: askLeave,
              ...(next && !last ? { next } : {}),
            }}
          />
          {leaveDialog}
        </>
      );
    }
    if (stage.beat === 'reveal') {
      return (
        <RevealScreen
          key={result.roundId}
          {...told}
          endsAt={stage.endsAt}
          last={last}
          crown={snapshot.room.crown?.counts === true}
          {...(next && !last ? { next } : {})}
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
        {...(next ? { next } : {})}
      />
    );
  }

  if (solo) return <SoloResults snapshot={snapshot} daily={daily} showToast={showToast} />;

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
  if (stage.beat === 'crown' && snapshot.game) {
    return (
      <CrownMoment
        gameId={snapshot.game.id}
        now={now}
        startedAt={(stage.endsAt ?? now) - CROWN_MOMENT_MS}
        crewName={snapshot.room.crown?.crewName}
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
      crews={crews}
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
