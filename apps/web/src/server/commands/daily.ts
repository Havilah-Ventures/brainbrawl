import 'server-only';
import {
  AgeRating,
  CategoryId,
  DailyAnswerInput,
  DailyAttemptInput,
  DailyLoadInput,
  DailyNoteInput,
  DailyQuestionInput,
  DailyShareInput,
  type DailySquare,
  DailyStartInput,
  Difficulty,
  LocalDate,
  StreakState,
  type CommandResult,
} from '@quizcrown/contracts';
import {
  addDays,
  canCatchUp,
  dailyNumber,
  dailyV2,
  dateSeed,
  getRuleset,
  isTimeZone,
  msUntilNextDay,
  pickLearned,
  planDailyMix,
  playerCount,
  playStreak,
  resolveDay,
  scoreAnswer,
  squareFor,
  viewStreak,
  worldSplit,
  worldStanding,
  type StreakView,
  type WorldSplit,
  type WorldStanding,
} from '@quizcrown/game-engine';
import { z } from 'zod';
import { ANALYTICS_HEADERS } from '../analytics';
import { readChallenge, signChallenge } from '../challenge';
import type { Json } from '../database.types';
import { overLimit } from '../rate-limit';
import { badInput, badReply, dbFailure, fail, ok, type CommandContext } from './context';
import type { Db } from '../supabase';

// The Daily's server steps (ADR-0024, docs/tech/04#the-daily). The database keeps the clock, the
// order and the one attempt; the engine decides the day, the points, the streak and the result
// rules. The phone never sees an answer before its own is locked.

/** Every Daily plays by these; new classic mixes record their version (ADR-0041). */
const RULES = dailyV2;
const SCORING = getRuleset(RULES.scoring);

// ── Database replies ─────────────────────────────────────────────────────────

const Outcome = z.enum(['correct', 'wrong', 'missed']);

const Attempt = z.object({
  attemptId: z.uuid(),
  date: LocalDate,
  kind: z.enum(['today', 'catchup']),
  status: z.enum(['playing', 'finished']),
  correctCount: z.number().int().nullable(),
  points: z.number().int().nullable(),
  theme: z.string().nullable(),
  source: z.enum(['written', 'mix']),
  timeLimitMs: z.number().int().positive(),
  answers: z.array(
    z.object({
      position: z.number().int(),
      outcome: Outcome.nullable(),
      tMs: z.number().int().nullable(),
      points: z.number().int().nullable(),
      endsAt: z.number(),
      answered: z.boolean(),
    }),
  ),
});
type Attempt = z.infer<typeof Attempt>;

const Player = z.object({
  launchDate: LocalDate.nullable(),
  zone: z.object({ timeZone: z.string(), date: LocalDate }).nullable(),
  streak: StreakState,
});
type Player = z.infer<typeof Player>;

const Day = z.object({
  puzzle: z.object({ theme: z.string().nullable(), source: z.enum(['written', 'mix']) }).nullable(),
  attempt: Attempt.nullable(),
});

const Question = z.object({
  position: z.number().int(),
  openedAt: z.number(),
  endsAt: z.number(),
  answered: z.boolean(),
  categoryId: CategoryId,
  difficulty: Difficulty,
  text: z.string(),
  options: z.array(z.string()).length(4),
});

const ScoreInput = z.object({
  closable: z.literal(true),
  position: z.number().int(),
  revealedAt: z.number(),
  endsAt: z.number(),
  receivedAt: z.number().nullable(),
  correct: z.boolean(),
  streakBefore: z.number().int().nonnegative(),
  scored: z.boolean().optional(),
});
const NotYet = z.object({ closable: z.literal(false), endsAt: z.number() });

const World = z
  .object({
    picks: z.array(z.number().int()).length(4),
    missed: z.number().int(),
    correct: z.number().int(),
  })
  .nullable()
  .optional();

const HomeExtras = z.object({
  players: z.number().int().nonnegative(),
  stumper: z
    .object({
      date: z.string(),
      text: z.string(),
      options: z.array(z.string()).length(4),
      explanation: z.string().nullable(),
      deeper: z.string().nullable(),
      world: z.object({
        picks: z.array(z.number().int()).length(4),
        missed: z.number().int(),
        correct: z.number().int(),
      }),
    })
    .nullable(),
});

const Reveal = z.object({
  position: z.number().int(),
  outcome: Outcome,
  choice: z.number().int().nullable(),
  correctChoice: z.number().int(),
  tMs: z.number().int().nullable(),
  speedPoints: z.number().int(),
  streakPoints: z.number().int(),
  points: z.number().int(),
  streak: z.number().int(),
  explanation: z.string().nullable(),
  deeper: z.string().nullable(),
  world: World,
});

const Finished = Attempt.extend({
  standing: z
    .object({ above: z.number().int(), below: z.number().int(), players: z.number().int() })
    .nullable(),
});

const Review = z.array(
  z.object({
    position: z.number().int(),
    questionId: z.uuid(),
    text: z.string(),
    answer: z.string(),
    explanation: z.string().nullable(),
    deeper: z.string().nullable(),
    world: World,
  }),
);

// ── What the phone gets ──────────────────────────────────────────────────────

export type { StreakView, WorldSplit, WorldStanding };

/** One square per question in play order: null until that question is scored. */
export type DailySquares = (DailySquare | null)[];

export interface DailyAttemptView {
  attemptId: string;
  kind: 'today' | 'catchup';
  /** The written theme, or null for a classic mix. */
  theme: string | null;
  finished: boolean;
  points: number;
  squares: DailySquares;
  /** The question to open next, or null once all seven are scored. */
  next: number | null;
}

export interface DailyHomeView {
  date: string;
  /** Daily #n, counted from the launch date; null before a launch date is set. */
  number: number | null;
  /** The written theme, or null for a classic mix (or a Daily not built yet). */
  theme: string | null;
  streak: StreakView;
  attempt: DailyAttemptView | null;
  /** Yesterday's Daily, when it can still be played as a catch-up. */
  catchUp: { number: number | null } | null;
  /** Until the player's own midnight. */
  resetsInMs: number;
  /** A friend's challenge for this player's today, from a valid link: their score. */
  challenge: { score: number } | null;
  /** "{n} players have played today", or null below 500: never faked (design guide §16, D1). */
  players: number | null;
  /** Question 7 of the latest Daily that has ended everywhere, from 50 answers. */
  stumper: DailyStumperView | null;
}

/** Yesterday's stumper (D1): its answer is out only once its day has ended everywhere. */
export interface DailyStumperView {
  /** False when it's from the day before yesterday: yesterday hasn't ended everywhere yet. */
  yesterday: boolean;
  text: string;
  options: string[];
  correctChoice: number;
  explanation: string | null;
  deeper: string | null;
  world: WorldSplit;
}

export interface DailyQuestionView {
  position: number;
  text: string;
  options: string[];
  categoryId: CategoryId;
  difficulty: Difficulty;
  endsAt: number;
  timeLimitMs: number;
  /** Already answered (a reload before the reveal): ask for the reveal instead. */
  answered: boolean;
  /** The server's time when it replied, for the phone's countdown only. */
  serverNow: number;
}

export interface DailyRevealView {
  position: number;
  outcome: 'correct' | 'wrong' | 'missed';
  square: DailySquare;
  choice: number | null;
  correctChoice: number;
  tMs: number | null;
  points: number;
  speedPoints: number;
  streakPoints: number;
  streak: number;
  /** The streak this answer ended, for "Your 5-answer streak ended". */
  streakBefore: number;
  explanation: string | null;
  deeper: string | null;
  /** The world's split, by display slot (ADR-0025). */
  world: WorldSplit;
}

export type DailyCloseView =
  { done: true; reveal: DailyRevealView } | { done: false; endsAt: number; serverNow: number };

export interface DailyLearned {
  position: number;
  text: string;
  answer: string;
  fact: string;
}

export interface DailyResultView {
  attemptId: string;
  number: number | null;
  theme: string | null;
  kind: 'today' | 'catchup';
  correctCount: number;
  points: number;
  squares: DailySquare[];
  /** Null for a catch-up, which has no standing. */
  standing: WorldStanding | null;
  /** Null for a catch-up, which never touches the streak. */
  streak: { current: number; best: number; newBest: boolean } | null;
  learned: DailyLearned[];
  /** The day's questions, for "Was any question wrong or unclear?" (ADR-0030). */
  questions: { position: number; text: string }[];
  /** Today's result as a signed challenge for friends; null for a catch-up. */
  challenge: string | null;
  /** Both scores, when this Daily was played from a friend's challenge. */
  versus: { yours: number; theirs: number } | null;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function squaresOf(attempt: Attempt): DailySquares {
  return Array.from({ length: RULES.questionCount }, (_, i) => {
    const a = attempt.answers.find((x) => x.position === i + 1);
    return a?.outcome ? squareFor(RULES, { outcome: a.outcome, tMs: a.tMs }) : null;
  });
}

function attemptView(attempt: Attempt): DailyAttemptView {
  const scored = attempt.answers.filter((a) => a.outcome !== null).length;
  return {
    attemptId: attempt.attemptId,
    kind: attempt.kind,
    theme: attempt.theme,
    finished: attempt.status === 'finished',
    points: attempt.answers.reduce((sum, a) => sum + (a.points ?? 0), 0),
    squares: squaresOf(attempt),
    next: attempt.status === 'finished' || scored >= RULES.questionCount ? null : scored + 1,
  };
}

function worldOf(world: z.infer<typeof World>): WorldSplit {
  return world ? worldSplit(RULES, world) : { kind: 'first' };
}

async function loadPlayer(ctx: CommandContext): Promise<Player | null> {
  const { data, error } = await ctx.db.rpc('daily_load_player', { p_user_id: ctx.userId });
  if (error) return null;
  const player = Player.safeParse(data);
  return player.success ? player.data : null;
}

/** The player's Daily date now, from their recorded zone and the one the phone reports. */
function dayOf(player: Player, timeZone: string) {
  return resolveDay({ atMs: Date.now(), timeZone, recorded: player.zone });
}

/**
 * A player's streak as it shows outside the Daily (your progress, a move): the engine's view on
 * their own Daily date, from the zone the server recorded.
 */
export async function streakOf(db: Db, userId: string): Promise<{ current: number; best: number }> {
  const { data, error } = await db.rpc('daily_load_player', { p_user_id: userId });
  const parsed = Player.safeParse(data);
  if (error || !parsed.success) return { current: 0, best: 0 };
  const player = parsed.data;
  const { date } = dayOf(player, player.zone?.timeZone ?? 'UTC');
  const view = viewStreak(RULES, player.streak, date);
  return { current: view.current, best: view.best };
}

/** Builds the classic mix for a date with no Daily (ADR-0024): never a day without one. */
async function scheduleMix(ctx: CommandContext, date: string): Promise<boolean> {
  const loaded = await ctx.db.rpc('daily_mix_candidates');
  if (loaded.error) return false;
  const candidates = z
    .array(
      z.object({
        id: z.uuid(),
        categoryId: CategoryId,
        difficulty: Difficulty,
        ageRating: AgeRating,
        regions: z.array(z.string()),
        answered: z.number().int(),
        correct: z.number().int(),
      }),
    )
    .safeParse(loaded.data);
  if (!candidates.success) return false;
  const rounds = planDailyMix({
    rules: RULES,
    candidates: candidates.data,
    seed: dateSeed(date),
  });
  const stored = await ctx.db.rpc('daily_schedule_mix', {
    p_date: date,
    p_rounds: rounds as unknown as Json,
    p_ruleset_version: RULES.version,
  });
  return !stored.error;
}

/** Scores a question that can be scored with the engine, stores it and returns the reveal. */
async function scoreAndReveal(
  ctx: CommandContext,
  attemptId: string,
  input: z.infer<typeof ScoreInput>,
): Promise<CommandResult<DailyRevealView>> {
  const scored = scoreAnswer(SCORING, {
    revealedAt: input.revealedAt,
    endsAt: input.endsAt,
    receivedAt: input.receivedAt,
    correct: input.correct,
    streakBefore: input.streakBefore,
  });
  // The database refuses answers past the grace, so "late" can't reach here.
  if (scored.outcome === 'late') return badReply('daily_score');
  const applied = await ctx.db.rpc('daily_apply_answer', {
    p_user_id: ctx.userId,
    p_attempt_id: attemptId,
    p_position: input.position,
    p_scored: scored as unknown as Json,
  });
  if (applied.error) return dbFailure('daily_apply_answer', applied.error);
  const reveal = Reveal.safeParse(applied.data);
  if (!reveal.success) return badReply('daily_apply_answer');
  const r = reveal.data;
  return ok({
    position: r.position,
    outcome: r.outcome,
    square: squareFor(RULES, { outcome: r.outcome, tMs: r.tMs }),
    choice: r.choice,
    correctChoice: r.correctChoice,
    tMs: r.tMs,
    points: r.points,
    speedPoints: r.speedPoints,
    streakPoints: r.streakPoints,
    streak: r.streak,
    streakBefore: input.streakBefore,
    explanation: r.explanation,
    deeper: r.deeper,
    world: worldOf(r.world),
  });
}

/** A friend's challenge, if the token is one this server signed for this Daily date. */
function challengeFor(
  ctx: CommandContext,
  token: string | undefined,
  date: string,
): { score: number } | null {
  const challenge = readChallenge(token, ctx.hash);
  return challenge?.date === date ? { score: challenge.score } : null;
}

// ── Commands ─────────────────────────────────────────────────────────────────

/** Home: today's Daily for this player, their attempt and streak, and a catch-up if open. */
export async function loadDaily(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<DailyHomeView>> {
  const input = DailyLoadInput.safeParse(raw);
  if (!input.success || !isTimeZone(input.data.timeZone)) return badInput('loadDaily');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');

  const player = await loadPlayer(ctx);
  if (!player) return badReply('daily_load_player');
  const { date } = dayOf(player, input.data.timeZone);
  const yesterday = addDays(date, -1);
  const [today, before, more] = await Promise.all([
    ctx.db.rpc('daily_load_day', { p_user_id: ctx.userId, p_date: date }),
    ctx.db.rpc('daily_load_day', { p_user_id: ctx.userId, p_date: yesterday }),
    ctx.db.rpc('daily_home_extras', { p_date: date }),
  ]);
  if (today.error) return dbFailure('daily_load_day', today.error);
  if (before.error) return dbFailure('daily_load_day', before.error);
  if (more.error) return dbFailure('daily_home_extras', more.error);
  const day = Day.safeParse(today.data);
  const prev = Day.safeParse(before.data);
  const extras = HomeExtras.safeParse(more.data);
  if (!day.success || !prev.success) return badReply('daily_load_day');
  if (!extras.success) return badReply('daily_home_extras');
  const { stumper } = extras.data;

  const launch = player.launchDate;
  const numberOf = (d: string) => (launch ? dailyNumber(d, launch) : null);
  const attempt = day.data.attempt;
  const catchUpOpen =
    attempt?.status === 'finished' &&
    attempt.kind === 'today' &&
    (!launch || numberOf(yesterday) !== null) &&
    canCatchUp(RULES, { today: date, date: yesterday, attempted: prev.data.attempt !== null });

  return ok({
    date,
    number: numberOf(date),
    theme: day.data.puzzle?.theme ?? null,
    streak: viewStreak(RULES, player.streak, date),
    attempt: attempt ? attemptView(attempt) : null,
    catchUp: catchUpOpen ? { number: numberOf(yesterday) } : null,
    resetsInMs: msUntilNextDay(Date.now(), input.data.timeZone),
    challenge: challengeFor(ctx, input.data.challenge, date),
    players: playerCount(RULES, extras.data.players),
    stumper: stumper
      ? {
          yesterday: stumper.date === yesterday,
          text: stumper.text,
          options: stumper.options,
          correctChoice: stumper.world.correct,
          explanation: stumper.explanation,
          deeper: stumper.deeper,
          world: worldOf(stumper.world),
        }
      : null,
  });
}

/** Starts today's Daily, or yesterday's as a catch-up; a second start resumes the first. */
export async function startDaily(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<DailyAttemptView>> {
  const input = DailyStartInput.safeParse(raw);
  if (!input.success || !isTimeZone(input.data.timeZone)) return badInput('startDaily');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');

  const player = await loadPlayer(ctx);
  if (!player) return badReply('daily_load_player');
  const { date, zone } = dayOf(player, input.data.timeZone);
  const catchUp = input.data.kind === 'catchup';
  const target = catchUp ? addDays(date, -1) : date;

  // From a friend's challenge: the Daily's events carry referral `challenge` (ADR-0025).
  const fromChallenge = !catchUp && challengeFor(ctx, input.data.challenge, target) !== null;
  const start = () => {
    const call = ctx.db.rpc('daily_start', {
      p_user_id: ctx.userId,
      p_date: target,
      p_kind: input.data.kind,
      p_zone: zone.timeZone,
      p_zone_date: zone.date,
    });
    return fromChallenge ? call.setHeader(ANALYTICS_HEADERS.referral, 'challenge') : call;
  };
  let started = await start();
  if (started.error?.message === 'daily.notScheduled') {
    if (!(await scheduleMix(ctx, target))) return fail('state.error.title');
    started = await start();
  }
  if (started.error) return dbFailure('daily_start', started.error);
  const attempt = Attempt.safeParse(started.data);
  if (!attempt.success) return badReply('daily_start');
  return ok(attemptView(attempt.data));
}

/** Opens question n of the attempt; the 20 seconds start on the database clock now. */
export async function openDailyQuestion(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<DailyQuestionView>> {
  const input = DailyQuestionInput.safeParse(raw);
  if (!input.success) return badInput('openDailyQuestion');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');

  const opened = await ctx.db.rpc('daily_open_question', {
    p_user_id: ctx.userId,
    p_attempt_id: input.data.attemptId,
    p_position: input.data.position,
  });
  if (opened.error) return dbFailure('daily_open_question', opened.error);
  const question = Question.safeParse(opened.data);
  if (!question.success) return badReply('daily_open_question');
  const q = question.data;
  return ok({
    position: q.position,
    text: q.text,
    options: q.options,
    categoryId: q.categoryId,
    difficulty: q.difficulty,
    endsAt: q.endsAt,
    timeLimitMs: q.endsAt - q.openedAt,
    answered: q.answered,
    serverNow: Date.now(),
  });
}

/** Locks an answer, scores it with the engine and returns the reveal. */
export async function answerDaily(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<DailyRevealView>> {
  const input = DailyAnswerInput.safeParse(raw);
  if (!input.success) return badInput('answerDaily');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');

  const submitted = await ctx.db.rpc('daily_submit_answer', {
    p_user_id: ctx.userId,
    p_attempt_id: input.data.attemptId,
    p_position: input.data.position,
    p_choice: input.data.choice,
  });
  if (submitted.error) return dbFailure('daily_submit_answer', submitted.error);
  const score = ScoreInput.safeParse(submitted.data);
  if (!score.success) return badReply('daily_submit_answer');
  return scoreAndReveal(ctx, input.data.attemptId, score.data);
}

/**
 * The reveal of a question that can be scored: answered, or run out (a miss). Before its time is
 * up it says when to ask again, so a phone can never close a question early.
 */
export async function closeDailyQuestion(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<DailyCloseView>> {
  const input = DailyQuestionInput.safeParse(raw);
  if (!input.success) return badInput('closeDailyQuestion');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');

  const loaded = await ctx.db.rpc('daily_load_score', {
    p_user_id: ctx.userId,
    p_attempt_id: input.data.attemptId,
    p_position: input.data.position,
  });
  if (loaded.error) return dbFailure('daily_load_score', loaded.error);
  const notYet = NotYet.safeParse(loaded.data);
  if (notYet.success) return ok({ done: false, endsAt: notYet.data.endsAt, serverNow: Date.now() });
  const score = ScoreInput.safeParse(loaded.data);
  if (!score.success) return badReply('daily_load_score');
  const reveal = await scoreAndReveal(ctx, input.data.attemptId, score.data);
  return reveal.ok ? ok({ done: true, reveal: reveal.value }) : reveal;
}

/**
 * Finishes an attempt (storing today's streak from the engine) and returns the result. Opening a
 * finished attempt again returns the same result: never a second scored attempt.
 */
export async function finishDaily(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<DailyResultView>> {
  const input = DailyAttemptInput.safeParse(raw);
  if (!input.success) return badInput('finishDaily');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');

  const [loaded, player] = await Promise.all([
    ctx.db.rpc('daily_load_attempt', { p_user_id: ctx.userId, p_attempt_id: input.data.attemptId }),
    loadPlayer(ctx),
  ]);
  if (loaded.error) return dbFailure('daily_load_attempt', loaded.error);
  const attempt = Attempt.safeParse(loaded.data);
  if (!attempt.success || !player) return badReply('daily_load_attempt');
  const a = attempt.data;

  let streak: DailyResultView['streak'] = null;
  let stored: StreakState | null = null;
  if (a.kind === 'today') {
    const firstFinish = a.status === 'playing';
    if (firstFinish) {
      const after = playStreak(RULES, player.streak, a.date);
      stored = after.state;
      streak = { current: after.state.current, best: after.state.best, newBest: after.newBest };
    } else {
      const s = player.streak;
      streak = { current: s.current, best: s.best, newBest: s.current > 1 && s.current === s.best };
    }
  }

  // Played from a friend's challenge: daily_finished carries referral `challenge` too.
  const theirs = a.kind === 'today' ? challengeFor(ctx, input.data.challenge, a.date) : null;
  const finish = ctx.db.rpc('daily_finish', {
    p_user_id: ctx.userId,
    p_attempt_id: a.attemptId,
    p_streak: stored as unknown as Json,
  });
  const finished = await (theirs
    ? finish.setHeader(ANALYTICS_HEADERS.referral, 'challenge')
    : finish);
  if (finished.error) return dbFailure('daily_finish', finished.error);
  const result = Finished.safeParse(finished.data);
  if (!result.success) return badReply('daily_finish');
  const reviewed = await ctx.db.rpc('daily_review', {
    p_user_id: ctx.userId,
    p_attempt_id: a.attemptId,
  });
  if (reviewed.error) return dbFailure('daily_review', reviewed.error);
  const review = Review.safeParse(reviewed.data);
  if (!review.success) return badReply('daily_review');

  const r = result.data;
  const correctCount = r.correctCount ?? 0;
  const rateOf = (world: z.infer<typeof World>) => {
    if (!world) return null;
    const total = world.picks.reduce((sum, n) => sum + n, 0) + world.missed;
    return total >= RULES.statsMinAnswers ? (world.picks[world.correct] ?? 0) / total : null;
  };
  const answers = review.data.map((q) => {
    const mine = r.answers.find((x) => x.position === q.position);
    return {
      questionId: q.questionId,
      position: q.position,
      outcome: mine?.outcome ?? 'missed',
      tMs: mine?.tMs ?? null,
      worldRate: rateOf(q.world),
    };
  });
  const learnedIds = pickLearned(RULES, answers);
  const learned = learnedIds
    .map((id) => review.data.find((q) => q.questionId === id))
    .filter((q) => q !== undefined)
    .map((q) => ({
      position: q.position,
      text: q.text,
      answer: q.answer,
      fact: q.deeper ?? q.explanation ?? '',
    }));

  return ok({
    attemptId: r.attemptId,
    number: player.launchDate ? dailyNumber(r.date, player.launchDate) : null,
    theme: r.theme,
    kind: r.kind,
    correctCount,
    points: r.points ?? 0,
    squares: squaresOf(r).map((s) => s ?? 'missed'),
    standing: r.standing ? worldStanding(RULES, r.standing) : null,
    streak,
    learned,
    questions: review.data
      .map((q) => ({ position: q.position, text: q.text }))
      .sort((a, b) => a.position - b.position),
    challenge:
      r.kind === 'today' ? signChallenge({ date: r.date, score: correctCount }, ctx.hash) : null,
    versus: theirs ? { yours: correctCount, theirs: theirs.score } : null,
  });
}

/** Go deeper opened, or a fact saved (ADR-0025). */
export async function noteDaily(ctx: CommandContext, raw: unknown): Promise<CommandResult<null>> {
  const input = DailyNoteInput.safeParse(raw);
  if (!input.success) return badInput('noteDaily');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');
  const noted = await ctx.db.rpc('daily_note', {
    p_user_id: ctx.userId,
    p_attempt_id: input.data.attemptId,
    p_type: input.data.type,
    p_position: input.data.position,
  });
  if (noted.error) return dbFailure('daily_note', noted.error);
  return ok(null);
}

/** The grid or a challenge was shared: `daily_shared` (ADR-0025). */
export async function shareDaily(ctx: CommandContext, raw: unknown): Promise<CommandResult<null>> {
  const input = DailyShareInput.safeParse(raw);
  if (!input.success) return badInput('shareDaily');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');
  const shared = await ctx.db.rpc('daily_shared', {
    p_user_id: ctx.userId,
    p_attempt_id: input.data.attemptId,
    p_method: input.data.method,
  });
  if (shared.error) return dbFailure('daily_shared', shared.error);
  return ok(null);
}
