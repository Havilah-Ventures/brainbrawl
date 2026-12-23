// Public API of @quizcrown/game-engine. Pure functions only: time and seeds are passed in.
// Browser code imports @quizcrown/game-engine/display instead (docs/tech/02).
export {
  classicV1,
  classicV2,
  crownV1,
  dailyV1,
  dailyV2,
  getCrownRuleset,
  getDailyRuleset,
  getRuleset,
} from './rulesets';
export { calibratedDifficulty, calibrationV1 } from './calibration';
export * from './daily';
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
export { assertSettings, pacingFor } from './settings';
export {
  canStartCrownMatch,
  crownAfterLeaving,
  isUpForGrabs,
  settleCrown,
  vacantCrown,
  viewCrown,
  type CrownMatch,
  type CrownMatchCheck,
  type CrownPlayer,
  type CrownResult,
  type CrownView,
} from './crown';
