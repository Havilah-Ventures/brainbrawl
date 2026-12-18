// Public API of @brainbrawl/game-engine. Pure functions only: time and seeds are passed in.
// Browser code imports @brainbrawl/game-engine/display instead (docs/tech/02).
export { classicV1, getRuleset } from './rulesets';
export { scoreAnswer, type AnswerOutcome, type ScoreInput, type ScoredAnswer } from './scoring';
export { rankPlayers, type RankInput, type Standing } from './ranking';
export { newPlayerState, latePlayerState, type PlayerState } from './player-state';
export {
  planGame,
  NotEnoughQuestionsError,
  type CandidateQuestion,
  type GamePlan,
  type OptionOrder,
  type PlannedRound,
} from './plan';
export {
  closeRound,
  type PlayerRoundResult,
  type RoundInput,
  type RoundOutcome,
  type SubmittedAnswer,
} from './round';
export { pickMoment } from './moments';
export { computeAwards } from './awards';
export { firstEligibleRound } from './late-join';
export { assertSettings } from './settings';
