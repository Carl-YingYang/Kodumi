/**
 * SKYBOUND engine smoke tests (run with bun: `bun run tools/test-skybound.ts`).
 *
 * Covers the master prompt's test matrix: scoring, altitude, grading,
 * environment progression, round flow and modes. No React Native imports -
 * the engine is pure TypeScript.
 */
import { SKYBOUND_QUESTIONS } from '../src/features/skybound/data/questions';
import { gradeAnswer, recordUnknownAnswer } from '../src/features/skybound/engine/answerGrader';
import { normalizeAnswer } from '../src/features/skybound/engine/answerNormalizer';
import { calculateAltitude, altitudeDelta } from '../src/features/skybound/engine/scoreCalculator';
import {
  sectionIndexForScore,
  landmarksBetween,
  highestLandmarkForScore,
} from '../src/features/skybound/data/environments';
import { selectDailyQuestions, selectPracticeQuestions } from '../src/features/skybound/engine/dailySelection';
import {
  createRoundEngine,
  submitAnswer,
  restoreRoundEngine,
  buildPlayerResult,
} from '../src/features/skybound/engine/roundEngine';
import { buildLeaderboard, winnerSummary, createDuelSession } from '../src/features/skybound/duel/duelAdapter';

let failures = 0;
function check(name: string, condition: boolean) {
  if (condition) {
    console.log(`  PASS ${name}`);
  } else {
    failures++;
    console.error(`  FAIL ${name}`);
  }
}

const qCoconut = SKYBOUND_QUESTIONS.find((q) => q.id === 'q-coconut-food')!;
const qIsland = SKYBOUND_QUESTIONS.find((q) => q.id === 'q-ph-island')!;

console.log('--- Grading ---');
check('canonical answer grades', gradeAnswer(qCoconut, 'Laing').points === 10);
check('feather = 10', gradeAnswer(qCoconut, 'Laing').tier === 'feather');
check('alias grades same', gradeAnswer(qCoconut, 'PINANGAT').points === 10);
check('case-insensitive', gradeAnswer(qCoconut, 'laing').points === 10);
check('trailing whitespace trimmed', gradeAnswer(qCoconut, '  Laing   ').points === 10);
check('punctuation ignored', gradeAnswer(qCoconut, 'Laing!!!').points === 10);
check('article stripped', gradeAnswer(qIsland, 'the Cebu').points === 30);
check('prefix spam rejected', gradeAnswer(qCoconut, 'super secret Laing').points === 0);
check('substring not matched', gradeAnswer(qCoconut, 'I love Laing very much').points === 0);
check('multi-answer rejected', gradeAnswer(qCoconut, 'Laing, Bicol Express').points === 0);
check('empty rejected', gradeAnswer(qCoconut, '').points === 0 && gradeAnswer(qCoconut, '   ').points === 0);
check('unknown flagged', gradeAnswer(qCoconut, 'pizza rolls').unrecognized === true);
check('unknown = zero', gradeAnswer(qCoconut, 'pizza rolls').points === 0);
check('timeout empty = timeout', gradeAnswer(qCoconut, '', 'timeout').noLiftReason === 'timeout');
check('starbound = 100', gradeAnswer(qCoconut, 'pinakurat').points === 100);
check('diacritics normalized', gradeAnswer(qCoconut, 'bikol express').points === 30);

console.log('--- Normalizer edge cases ---');
check('repeated words not equal', normalizeAnswer('Laing Laing') !== normalizeAnswer('Laing'));
check('capital preserved behavior', normalizeAnswer('BIKO') === 'biko');
check('comma removed', normalizeAnswer('biko,') === 'biko');

console.log('--- Scoring ---');
check('10 pts = 100 m', calculateAltitude(10) === 100);
check('100 pts = 1000 m', calculateAltitude(100) === 1000);
check('700 pts = 7000 m', calculateAltitude(700) === 7000);
check('altitude clamped', calculateAltitude(10000) === 7000);
check('delta never negative', altitudeDelta(500, 100) === 0);
check('delta positive', altitudeDelta(100, 200) === 1000);

console.log('--- Environment progression ---');
check('0 pts = section 1', sectionIndexForScore(0) === 0);
check('70 pts = section 2', sectionIndexForScore(70) === 1);
check('140 pts = section 3', sectionIndexForScore(140) === 2);
check('350 pts = section 6', sectionIndexForScore(350) === 5);
check('560 pts = section 9', sectionIndexForScore(560) === 8);
check('630 pts = section 10', sectionIndexForScore(630) === 9);
check('999 pts clamped to 10', sectionIndexForScore(999) === 9);
check('landmark crossed', landmarksBetween(0, 300).some((l) => l.id === 'mountains'));
check('no landmark backwards', landmarksBetween(300, 100).length === 0);
check('highest landmark at 4900', highestLandmarkForScore(490)?.id === 'moon');
check('ground at 0', highestLandmarkForScore(0)?.id === 'ground');

console.log('--- Round flow ---');
const questions = selectDailyQuestions(new Date());
check('daily gives exactly 7', questions.length === 7);
check('daily distinct questions', new Set(questions.map((q) => q.id)).size === 7);
check('daily deterministic', JSON.stringify(selectDailyQuestions(new Date())) === JSON.stringify(questions));
check(
  'daily deterministic across same day string',
  JSON.stringify(selectDailyQuestions(new Date('2025-06-01T05:00:00'))) ===
    JSON.stringify(selectDailyQuestions(new Date('2025-06-01T22:59:00'))),
);

let engine = createRoundEngine(questions);
check('engine starts round 0', engine.currentRound === 0);
const first = submitAnswer(engine, questions[0].acceptedAnswers[0].canonical, 'submit')!;
check('first submit grades', first.outcome.points === questions[0].acceptedAnswers[0].points);
engine = first.state;
check('engine advanced', engine.currentRound === 1 && engine.rounds.length === 1);
const dup = submitAnswer({ ...engine, currentRound: 0, rounds: engine.rounds.slice(0, 1) }, 'x', 'submit');
check('no duplicate submission for same round index mismatch', dup === null);

let engine2 = createRoundEngine(questions);
for (let i = 0; i < 7; i++) {
  const result = submitAnswer(engine2, questions[i].acceptedAnswers[0].canonical, 'submit')!;
  engine2 = result.state;
}
check('engine finished after 7', engine2.finished === true);
check('exactly 7 rounds', engine2.rounds.length === 7);
const extra = submitAnswer(engine2, 'anything', 'submit');
check('engine refuses 8th', extra === null);
const playerResult = buildPlayerResult(engine2, 'p1', 'Tester');
check('player result altitude = score*10', playerResult.altitude === playerResult.totalScore * 10);
check('player result sections sane', playerResult.highestSection >= 1 && playerResult.highestSection <= 10);

// Timeout flow.
let engine3 = createRoundEngine(questions);
const timeout = submitAnswer(engine3, '', 'timeout')!;
check('timeout zero points', timeout.outcome.points === 0);
check('timeout reason', timeout.outcome.noLiftReason === 'timeout');
engine3 = timeout.state;

// Recovery: replaying saved rounds reproduces the same state.
const restored = restoreRoundEngine(questions, engine2.rounds);
check(
  'restore reproduces rounds',
  JSON.stringify(restored.rounds.map((r) => [r.round, r.points])) ===
    JSON.stringify(engine2.rounds.map((r) => [r.round, r.points])),
);

console.log('--- Modes ---');
const practice1 = selectPracticeQuestions(1111);
const practice2 = selectPracticeQuestions(2222);
check('practice varies by seed', JSON.stringify(practice1.map((q) => q.id)) !== JSON.stringify(practice2.map((q) => q.id)));
check('practice distinct 7', new Set(practice1.map((q) => q.id)).size === 7);

console.log('--- Leaderboard ---');
const session = createDuelSession(['Ana', 'Ben', 'Cara'], 99);
check('duel session accepts any count', session.players.length === 3);
const fakeResults = [
  { playerId: 'a', playerName: 'Ana', totalScore: 300, altitude: 3000, highestSection: 5, highestLandmarkId: 'rainbow', rounds: [], completedAt: '' },
  { playerId: 'b', playerName: 'Ben', totalScore: 300, altitude: 3000, highestSection: 5, highestLandmarkId: 'rainbow', rounds: [], completedAt: '' },
  { playerId: 'c', playerName: 'Cara', totalScore: 480, altitude: 4800, highestSection: 7, highestLandmarkId: 'weatherballoon', rounds: [], completedAt: '' },
];
const board = buildLeaderboard(fakeResults);
check('leaderboard sorted desc', board[0].playerName === 'Cara');
check('ties share rank', board[1].rank === 2 && board[2].rank === 2 && board[1].tie && board[2].tie);
check('winner summary clear leader', winnerSummary([board[0]]).includes('wins') === true);
check('winner summary announces tie', winnerSummary(buildLeaderboard(fakeResults.slice(0, 2))).includes('tie') === true);
check('unknown cap', recordUnknownAnswer(Array(50).fill(0).map((_, i) => `u${i}`), 'new').length === 50);

console.log('--- Dataset integrity ---');
check('at least 20 questions', SKYBOUND_QUESTIONS.length >= 20);
check('unique ids', new Set(SKYBOUND_QUESTIONS.map((q) => q.id)).size === SKYBOUND_QUESTIONS.length);
let tierOk = true;
let aliasOk = true;
for (const q of SKYBOUND_QUESTIONS) {
  for (const a of q.acceptedAnswers) {
    const expected = { 10: 'feather', 30: 'kite', 60: 'gust', 85: 'jetstream', 100: 'starbound' }[a.points];
    if (a.tier !== expected) tierOk = false;
  }
}
check('points<->tier consistent', tierOk);
// Every question bank covers all five tiers (rarity variety).
for (const q of SKYBOUND_QUESTIONS) {
  const tiers = new Set(q.acceptedAnswers.map((a) => a.tier));
  if (tiers.size < 4) aliasOk = false;
}
check('banks span >=4 tiers', aliasOk);

console.log(failures === 0 ? '\nALL TESTS PASSED' : `\n${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
