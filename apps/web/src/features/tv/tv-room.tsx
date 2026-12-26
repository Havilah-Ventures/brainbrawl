'use client';

import type { QuestionView, RoomSnapshot } from '@quizcrown/contracts';
import { CROWN_MOMENT_MS } from '@quizcrown/game-engine/display';
import { ArrowDown, ArrowUp } from 'lucide-react';
import dynamic from 'next/dynamic';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { Jewel } from '@/components/room/jewel';
import { SceneBackdrop } from '@/components/room/scene-backdrop';
import { t } from '@/copy';
import { tr } from '@/copy/room';
import { tv } from '@/copy/tv';
import { clientEnv } from '@/env';
import { playerMap, secondsUntil } from '@/features/game/parts';
import { CATEGORIES } from '@/features/host/categories';
import { QrCode } from '@/features/lobby/qr-code';
import { cn } from '@/lib/cn';
import { formatPoints } from '@/lib/format';
import { inviteLink } from '@/lib/invite';
import { sceneOf, showsScene } from '@/lib/scenes';
import { play } from '@/lib/sound';
import type { Stage } from '@/room/game-view';
import { useRoomMusic } from '@/room/use-music';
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
  // The big screen plays the room's music (ADR-0044); its mute silences it with the sounds.
  useRoomMusic({
    roomId: view.at === 'room' ? view.snapshot.room.id : '',
    role: 'screen',
    screenPaired: true,
    scene: view.at === 'room' ? view.snapshot.room.settings.scene : undefined,
    moment: view.at === 'room' ? (stage ?? null) : null,
  });

  if (view.at !== 'room' || !stage) {
    return (
      <p className={styles.center} role="status">
        {tv('tv.pair.linking')}
      </p>
    );
  }
  const scene = view.snapshot.room.settings.scene;
  return (
    <>
      {/* The host's scene fills the wall behind the lobby, the intro and the podium (ADR-0044). */}
      {scene && showsScene(stage) ? <SceneBackdrop scene={scene} /> : null}
      <StageView
        snapshot={view.snapshot}
        stage={stage}
        now={now}
        answered={answeredCount}
        questions={view.questions}
      />
    </>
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
          scene={sceneOf(snapshot.room.settings)}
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

/** T2: join here, and the players arriving: names only (ADR-0043). */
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
        <p className={styles.over}>{tv('tv.lobby.join', { site: new URL(origin).host })}</p>
        <p className={styles.code} aria-label={t('lobby.code.label', { code })}>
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
          <p className={styles.over}>{t('lobby.crown.strip', { crew: crown.crewName })}</p>
        ) : null}
        <p className={styles.m}>
          {players.length === 1
            ? tv('tv.lobby.playerOne')
            : tv('tv.lobby.players', { n: players.length })}
        </p>
        <ul className={styles.players} aria-live="polite">
          {players.map((p) => (
            <li key={p.id} className={styles.arrive}>
              {p.nickname}
            </li>
          ))}
        </ul>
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
      <p className={styles.over}>{category ?? tv('tv.question.of', { n: no, total })}</p>
      <p className={styles.number} aria-label={tv('tv.question.of', { n: no, total })}>
        {no}
      </p>
      <p className={styles.muted} aria-hidden="true">
        {tv('tv.question.ofTotal', { total })}
      </p>
    </div>
  );
}

/**
 * T3, from the desktop question of the crown room (ADR-0043): the seconds left large in gold, the
 * question in Bodoni, the four answers as hairline rows lettered A to D, and the timer line.
 */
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
      <div className={styles.ask}>
        <div className={styles.askText}>
          <p
            className={cn(styles.seconds, urgent && styles.hot)}
            role="timer"
            aria-label={left > 0 ? t('timer.label', { seconds: left }) : tv('tv.question.timesUp')}
          >
            <span aria-hidden="true">{left}</span>
          </p>
          <h1 className={styles.q} data-length={question.text.length > 90 ? 'long' : undefined}>
            {question.text}
          </h1>
        </div>
        <Rows options={question.options} />
      </div>
      <div className={styles.foot}>
        <span
          className={cn(styles.line, urgent && styles.hot)}
          style={{ '--left': `${String(fraction * 100)}%` } as CSSProperties}
          aria-hidden="true"
        />
        {answered ? (
          <p className={styles.muted}>
            {tv('tv.question.answered', { n: answered.answered, total: answered.eligible })}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** The answers as hairline rows: the letter in gold italic, the words in Bodoni. */
function Rows({
  options,
  correct = null,
  counts = null,
}: {
  options: readonly string[];
  correct?: number | null;
  counts?: readonly number[] | null;
}) {
  return (
    <ul className={styles.rows}>
      {options.map((text, i) => {
        const slot = SLOTS[i] ?? 'a';
        const right = correct === i;
        return (
          <li
            key={slot}
            className={cn(styles.row, correct !== null && (right ? styles.ok : styles.dim))}
          >
            <span className={styles.letter} aria-hidden="true">
              {slot.toUpperCase()}
            </span>
            <span className={styles.text}>
              <span className="sr-only">{`${slot.toUpperCase()}: `}</span>
              {text}
              {right ? <span className={styles.correct}>{tv('tv.reveal.correct')}</span> : null}
            </span>
            {counts ? (
              <span className={styles.count}>
                <span className="sr-only">{tv('tv.reveal.picked', { n: counts[i] ?? 0 })}</span>
                <span aria-hidden="true">{counts[i] ?? 0}</span>
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** T4: the right answer in purple, how the room split, and why. */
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
    <div className={styles.reveal}>
      <div className={styles.ask}>
        <div className={styles.askText} role="status">
          <p className={styles.m}>{tv('tv.reveal.right', { n: gotIt, total: players })}</p>
          {question ? <h1 className={styles.qSmall}>{question.text}</h1> : null}
          <p className={styles.b}>{explanation}</p>
        </div>
        {question ? <Rows options={question.options} correct={correct} counts={counts} /> : null}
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
    <div className={styles.standings}>
      <div className={styles.standingsHead}>
        <p className={styles.over}>{tv('tv.standings.after', { n: no, total })}</p>
        <h1 className={styles.m}>{t('board.title')}</h1>
        {standings.length > TOP ? (
          <p className={styles.muted}>{tv('tv.standings.more', { n: standings.length - TOP })}</p>
        ) : null}
      </div>
      <Board rows={shown} players={players} moves />
    </div>
  );
}

/** Hairline rows: rank, name, score; the leader with a small jewel (ADR-0043). */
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
    <ol className={styles.board} data-many={rows.length > 6 ? 'true' : undefined}>
      {rows.map((s) => {
        const player = players.get(s.playerId);
        if (!player) return null;
        const moved = s.prevRank === null ? 0 : s.prevRank - s.rank;
        return (
          <li key={s.playerId}>
            <span className={styles.rank}>{s.rank}</span>
            <span className={styles.name}>
              {s.rank === 1 ? (
                <span className={styles.leader} role="img" aria-label={tr('board.leader')}>
                  <Jewel state="right" />
                </span>
              ) : null}
              {player.nickname}
            </span>
            <span
              className={styles.move}
              aria-label={
                !moves || moved === 0
                  ? undefined
                  : moved > 0
                    ? tv('tv.standings.up', { n: moved })
                    : tv('tv.standings.down', { n: -moved })
              }
            >
              {moves && moved !== 0 ? (
                <>
                  {moved > 0 ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />}
                  <span aria-hidden="true">{Math.abs(moved)}</span>
                </>
              ) : null}
            </span>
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
    <div className={styles.standings}>
      <div className={styles.standingsHead}>
        <p className={styles.over}>{t('final.standings')}</p>
        <p className={styles.m} role="status">
          {votes === 0
            ? tv('tv.results.rematchNone')
            : votes === 1
              ? tv('tv.results.rematchOne')
              : tv('tv.results.rematch', { n: votes })}
        </p>
        <div className={styles.hostOwn}>
          <QrCode
            value={`${origin}/host?via=room`}
            label={tv('tv.results.hostQr')}
            className={styles.qrSmall}
          />
          <p className={styles.b}>{tv('tv.results.host')}</p>
        </div>
      </div>
      <Board rows={shown} players={players} moves={false} />
    </div>
  );
}
