'use client';

import type { QuestionView, RoomSnapshot } from '@quizcrown/contracts';
import { CROWN_MOMENT_MS } from '@quizcrown/game-engine/display';
import { Check } from 'lucide-react';
import dynamic from 'next/dynamic';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { AvatarPortrait } from '@/components/brand/avatar-portrait';
import { t } from '@/copy';
import { tv } from '@/copy/tv';
import { clientEnv } from '@/env';
import { playerMap, secondsUntil } from '@/features/game/parts';
import { CATEGORIES } from '@/features/host/categories';
import { QrCode } from '@/features/lobby/qr-code';
import { cn } from '@/lib/cn';
import { formatPoints } from '@/lib/format';
import { inviteLink } from '@/lib/invite';
import { play } from '@/lib/sound';
import type { Stage } from '@/room/game-view';
import { screenCrownMomentAction } from './actions';
import styles from './tv.module.css';
import { useScreenRoom } from './use-screen-room';

// The finale loads when the game is nearly over; only crown matches show the crown moment.
const PodiumScreen = dynamic(() =>
  import('@/features/finale/podium-screen').then((m) => m.PodiumScreen),
);
const AwardsScreen = dynamic(() =>
  import('@/features/finale/awards-screen').then((m) => m.AwardsScreen),
);
const CrownMoment = dynamic(() =>
  import('@/features/crown/crown-moment').then((m) => m.CrownMoment),
);

const SLOTS = ['a', 'b', 'c', 'd'] as const;
/** The standings show the top 10 (design guide §21, T5). */
const TOP = 10;

/** The room on the big screen: one view per beat, from the same snapshot and clock as the phones. */
export function TvRoom({ code, onEnded }: { code: string; onEnded: () => void }) {
  const { view, stage, now, answeredCount } = useScreenRoom(code);

  const ended = view.at === 'ended';
  useEffect(() => {
    if (ended) onEnded();
  }, [ended, onEnded]);

  if (view.at !== 'room' || !stage) {
    return (
      <p className={styles.center} role="status">
        {tv('tv.pair.linking')}
      </p>
    );
  }
  return (
    <StageView
      snapshot={view.snapshot}
      stage={stage}
      now={now}
      answered={answeredCount}
      questions={view.questions}
    />
  );
}

function StageView({
  snapshot,
  stage,
  now,
  answered,
  questions,
}: {
  snapshot: RoomSnapshot;
  stage: Stage;
  now: number;
  answered: { answered: number; eligible: number } | null;
  questions: Readonly<Record<string, QuestionView>>;
}) {
  const game = snapshot.game;
  const total = game?.questionCount ?? 0;
  const players = playerMap(snapshot);

  if (stage.kind === 'lobby' || stage.kind === 'nextGame' || stage.kind === 'late' || !game) {
    return <Lobby snapshot={snapshot} />;
  }

  if (stage.kind === 'round') {
    const question = stage.round.question ?? questions[stage.round.id] ?? null;
    if (stage.beat === 'waiting' || stage.beat === 'intro' || !question) {
      return <Intro no={stage.round.no} total={total} categoryId={question?.categoryId ?? null} />;
    }
    return (
      <Question
        question={question}
        no={stage.round.no}
        total={total}
        secondsLeft={
          stage.beat === 'timesUp' || stage.endsAt === null ? 0 : secondsUntil(stage.endsAt, now)
        }
        timeLimitS={stage.round.timeLimitMs / 1000}
        answered={answered}
      />
    );
  }

  if (stage.kind === 'result') {
    const question = questions[stage.result.roundId] ?? null;
    if (stage.beat === 'reveal') {
      return (
        <Reveal
          question={question}
          correct={stage.result.correctChoice}
          counts={stage.result.counts}
          gotIt={stage.result.gotIt}
          explanation={stage.result.explanation}
          players={stage.result.players.length}
        />
      );
    }
    return <Standings snapshot={snapshot} no={stage.result.no} total={total} />;
  }

  const standings = game.standings;
  const awards = game.final?.awards ?? [];
  const pacing = game.pacing;
  if (stage.beat === 'podium') {
    return (
      <div className={styles.zoomed}>
        <PodiumScreen
          standings={standings}
          players={players}
          meId=""
          awardsNext={awards.length > 0}
          endsAt={stage.endsAt}
          now={now}
          startedAt={(stage.endsAt ?? now) - pacing.podiumMs}
        />
      </div>
    );
  }
  if (stage.beat === 'crown') {
    return (
      <div className={styles.zoomed}>
        <CrownMoment
          gameId={game.id}
          now={now}
          startedAt={(stage.endsAt ?? now) - CROWN_MOMENT_MS}
          load={screenCrownMomentAction}
        />
      </div>
    );
  }
  if (stage.beat === 'awards') {
    return (
      <div className={styles.zoomed}>
        <AwardsScreen
          awards={awards}
          players={players}
          meId=""
          awardMs={pacing.awardMs}
          endsAt={stage.endsAt}
          now={now}
          startedAt={(stage.endsAt ?? now) - pacing.awardMs * awards.length}
        />
      </div>
    );
  }
  return <Results snapshot={snapshot} />;
}

/** T2: join here, and the players arriving. */
function Lobby({ snapshot }: { snapshot: RoomSnapshot }) {
  const origin = clientEnv().NEXT_PUBLIC_SITE_URL ?? window.location.origin;
  const code = snapshot.room.code;
  const players = snapshot.players.filter((p) => p.status === 'active');
  const host = players.find((p) => p.id === snapshot.room.hostPlayerId);
  const settings = snapshot.room.settings;
  const crown = snapshot.room.crown;
  return (
    <div className={styles.split}>
      <div className={styles.joinSide}>
        <p className={styles.b}>{tv('tv.lobby.join', { site: new URL(origin).host })}</p>
        <p className={cn(styles.xl, styles.code)} aria-label={t('lobby.code.label', { code })}>
          {code}
        </p>
        <QrCode
          value={inviteLink(origin, code, 'qr')}
          label={tv('tv.lobby.qr', { code })}
          className={styles.qr}
        />
      </div>
      <div className={styles.playersSide}>
        {crown ? (
          <p className={styles.strip}>{t('lobby.crown.strip', { crew: crown.crewName })}</p>
        ) : null}
        <ul className={styles.players} aria-live="polite">
          {players.map((p) => (
            <li key={p.id} className={styles.arrive}>
              <AvatarPortrait id={p.avatar.presetId} size={120} decorative />
              <span>{p.nickname}</span>
            </li>
          ))}
        </ul>
        <p className={styles.lab}>
          {players.length === 1
            ? tv('tv.lobby.playerOne')
            : tv('tv.lobby.players', { n: players.length })}
        </p>
        <p className={styles.muted}>
          {tv('tv.lobby.settings', {
            questions: settings.questionCount,
            difficulty: t(`difficulty.${settings.difficulty}`),
            seconds: settings.timeLimitMs / 1000,
          })}
        </p>
        {host ? (
          <p className={styles.muted}>{tv('tv.lobby.waiting', { host: host.nickname })}</p>
        ) : null}
      </div>
    </div>
  );
}

function categoryName(id: string | null): string | null {
  const category = CATEGORIES.find((c) => c.id === id);
  return category ? t(category.label) : null;
}

/** The category and question number, before the question appears. */
function Intro({
  no,
  total,
  categoryId,
}: {
  no: number;
  total: number;
  categoryId: string | null;
}) {
  useEffect(() => {
    play('intro');
  }, [no]);
  const category = categoryName(categoryId);
  return (
    <div className={styles.center}>
      {category ? <p className={styles.over}>{category}</p> : null}
      <p className={styles.xl}>{tv('tv.question.of', { n: no, total })}</p>
    </div>
  );
}

/** T3: the question, the four answers with their shapes, the timer and the count. */
function Question(props: {
  question: QuestionView;
  no: number;
  total: number;
  secondsLeft: number;
  timeLimitS: number;
  answered: { answered: number; eligible: number } | null;
}) {
  const { question, no, total, secondsLeft, timeLimitS, answered } = props;
  const left = Math.max(0, Math.ceil(secondsLeft));
  const urgent = left > 0 && left <= 5;
  const fraction = timeLimitS > 0 ? Math.min(1, secondsLeft / timeLimitS) : 0;
  const lastTickRef = useRef(left);
  useEffect(() => {
    if (left !== lastTickRef.current && left > 0 && left <= 5) play('tickUrgent');
    lastTickRef.current = left;
  }, [left]);
  const category = categoryName(question.categoryId);
  return (
    <div className={styles.round}>
      <p className={styles.over}>
        {category ? `${category} · ` : ''}
        {tv('tv.question.of', { n: no, total })}
      </p>
      <div className={styles.qhead}>
        <h1 className={styles.q}>{question.text}</h1>
        <div
          className={cn(styles.ring, urgent && styles.hot)}
          style={{ '--left': `${String(fraction * 100)}%` } as CSSProperties}
          role="timer"
          aria-label={left > 0 ? t('timer.label', { seconds: left }) : tv('tv.question.timesUp')}
        >
          <b aria-hidden="true">{left}</b>
        </div>
      </div>
      <Tiles options={question.options} />
      {answered ? (
        <p className={cn(styles.lab, styles.end)}>
          {tv('tv.question.answered', { n: answered.answered, total: answered.eligible })}
        </p>
      ) : null}
    </div>
  );
}

function Tiles({
  options,
  correct = null,
  counts = null,
  players = 0,
}: {
  options: readonly string[];
  correct?: number | null;
  counts?: readonly number[] | null;
  players?: number;
}) {
  return (
    <ul className={styles.tiles}>
      {options.map((text, i) => {
        const slot = SLOTS[i] ?? 'a';
        const right = correct === i;
        const count = counts?.[i] ?? 0;
        return (
          <li
            key={slot}
            className={cn(
              styles.tile,
              styles[slot],
              correct !== null && (right ? styles.ok : styles.dim),
            )}
          >
            <span className={styles.badge}>
              <svg aria-hidden="true">
                <use href={`/brand/answer-shapes.svg#qc-shape-${slot}`} />
              </svg>
              <b aria-hidden="true">{slot.toUpperCase()}</b>
            </span>
            <span className={styles.text}>
              <span className="sr-only">{`${slot.toUpperCase()}: `}</span>
              {text}
              {right ? (
                <span className={styles.correct}>
                  <Check aria-hidden="true" />
                  {tv('tv.reveal.correct')}
                </span>
              ) : null}
            </span>
            {counts ? (
              <>
                <span className={styles.count}>{count}</span>
                <span
                  className={styles.bar}
                  style={{ width: `${String(players > 0 ? (count / players) * 100 : 0)}%` }}
                  aria-hidden="true"
                />
              </>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** T4: the right answer, how the room split, and why. */
function Reveal(props: {
  question: QuestionView | null;
  /** The right slot; null in a closest-number round (ADR-0037), which has none. */
  correct: number | null;
  counts: readonly number[];
  gotIt: number;
  explanation: string;
  players: number;
}) {
  const { question, correct, counts, gotIt, explanation, players } = props;
  useEffect(() => {
    play('correct');
  }, []);
  return (
    <div className={styles.round}>
      {question ? <h1 className={styles.q}>{question.text}</h1> : null}
      {question ? (
        <Tiles options={question.options} correct={correct} counts={counts} players={players} />
      ) : null}
      <div className={styles.band} role="status">
        <p className={styles.lab}>{tv('tv.reveal.right', { n: gotIt, total: players })}</p>
        <p className={styles.b}>{explanation}</p>
      </div>
    </div>
  );
}

/** T5: the top 10, with how each moved. */
function Standings({ snapshot, no, total }: { snapshot: RoomSnapshot; no: number; total: number }) {
  const players = playerMap(snapshot);
  const standings = snapshot.game?.standings ?? [];
  const shown = standings.slice(0, TOP);
  return (
    <div className={styles.round}>
      <p className={styles.over}>{tv('tv.standings.after', { n: no, total })}</p>
      <Board rows={shown} players={players} moves />
      {standings.length > TOP ? (
        <p className={styles.muted}>{tv('tv.standings.more', { n: standings.length - TOP })}</p>
      ) : null}
    </div>
  );
}

function Board({
  rows,
  players,
  moves,
}: {
  rows: NonNullable<RoomSnapshot['game']>['standings'];
  players: ReturnType<typeof playerMap>;
  moves: boolean;
}) {
  return (
    <ol className={styles.board}>
      {rows.map((s) => {
        const player = players.get(s.playerId);
        if (!player) return null;
        const moved = s.prevRank === null ? 0 : s.prevRank - s.rank;
        return (
          <li key={s.playerId} className={cn(s.rank === 1 && styles.first)}>
            <span>{s.rank}</span>
            <span
              className={cn(styles.move, moved < 0 && styles.down)}
              aria-label={
                !moves || moved === 0
                  ? undefined
                  : moved > 0
                    ? tv('tv.standings.up', { n: moved })
                    : tv('tv.standings.down', { n: -moved })
              }
            >
              {moves && moved !== 0 ? `${moved > 0 ? '▲' : '▼'} ${String(Math.abs(moved))}` : ''}
            </span>
            <AvatarPortrait id={player.avatar.presetId} size={64} decorative />
            <span className={styles.name}>{player.nickname}</span>
            <span className={styles.pts}>{formatPoints(s.score)}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** T7: the final standings, the rematch meter, and a way to host your own. */
function Results({ snapshot }: { snapshot: RoomSnapshot }) {
  const origin = clientEnv().NEXT_PUBLIC_SITE_URL ?? window.location.origin;
  const players = playerMap(snapshot);
  const standings = snapshot.game?.standings ?? [];
  const votes = snapshot.game?.rematchVotes.length ?? 0;
  const [shown] = useState(() => standings.slice(0, TOP));
  return (
    <div className={cn(styles.split, styles.top)}>
      <Board rows={shown} players={players} moves={false} />
      <div className={styles.center}>
        <p className={styles.m} role="status">
          {votes === 0
            ? tv('tv.results.rematchNone')
            : votes === 1
              ? tv('tv.results.rematchOne')
              : tv('tv.results.rematch', { n: votes })}
        </p>
        <p className={styles.muted}>{tv('tv.results.host')}</p>
        <QrCode
          value={`${origin}/host?via=room`}
          label={tv('tv.results.hostQr')}
          className={styles.qrSmall}
        />
      </div>
    </div>
  );
}
