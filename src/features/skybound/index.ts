/**
 * SKYBOUND - A Pixel-Art Hot Air Balloon Trivia Challenge.
 * Public surface of the feature module.
 */
export * from './types';
export { SKYBOUND_RULES, MODE_LABELS, timerStateFor } from './constants';
export { RARITY_TIERS, NO_LIFT, tierForPoints } from './data/rarityTiers';
export { SKYBOUND_QUESTIONS, questionById } from './data/questions';
export {
  SKY_SECTIONS,
  LANDMARKS,
  getEnvironmentForScore,
  highestLandmarkForScore,
  landmarksBetween,
  sectionIndexForScore,
} from './data/environments';
export { normalizeAnswer } from './engine/answerNormalizer';
export { gradeAnswer, recordUnknownAnswer } from './engine/answerGrader';
export {
  calculateAltitude,
  calculateRoundScore,
  calculateTotalScore,
  altitudeDelta,
} from './engine/scoreCalculator';
export {
  selectDailyQuestions,
  selectPracticeQuestions,
  selectDuelQuestions,
  dailyChallengeId,
} from './engine/dailySelection';
export {
  createRoundEngine,
  submitAnswer,
  restoreRoundEngine,
  buildPlayerResult,
} from './engine/roundEngine';
export { useSkyboundGame, type SkyboundGameApi, type SkyboundGameConfig } from './hooks/useSkyboundGame';
export {
  createDuelSession,
  buildLeaderboard,
  winnerSummary,
  recordPlayerResult,
} from './duel/duelAdapter';
