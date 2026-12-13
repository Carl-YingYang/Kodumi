/**
 * Setup recommender tests - PURE assertions, no framework, no app/UI imports.
 * Run standalone: `bun run src/features/onboarding/recommender.test.ts`
 */
import {
  DEFAULT_COURSE_ID,
  GOAL_BY_MINUTES,
  goalXpFromMinutes,
  isSetupInterest,
  isSetupLevel,
  isSetupMinutes,
  recommendFirstCourse,
  INTEREST_COURSES,
} from './recommender';

let passed = 0;
let failed = 0;

function eq(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    passed++;
  } else {
    failed++;
    console.error(`FAIL: ${name}\n  actual:   ${a}\n  expected: ${e}`);
  }
}

// Goal mapping: aligned with the Settings goal options.
eq('5 minutes -> 20 XP', goalXpFromMinutes(5), 20);
eq('10 minutes -> 30 XP', goalXpFromMinutes(10), 30);
eq('15 minutes -> 50 XP', goalXpFromMinutes(15), 50);
eq('unknown minutes fall back to the default goal', goalXpFromMinutes(7), 30);
eq('goal table matches options', [GOAL_BY_MINUTES[5], GOAL_BY_MINUTES[10], GOAL_BY_MINUTES[15]], [20, 30, 50]);

// Course mapping: beginner-first per interest.
eq('money -> budgeting-saving', recommendFirstCourse('money', 'brand-new'), 'budgeting-saving');
eq('business -> project-management-basics', recommendFirstCourse('business', 'brand-new'), 'project-management-basics');
eq('creative -> graphic-design-foundations', recommendFirstCourse('creative', 'some-experience'), 'graphic-design-foundations');
eq('tech-ai -> ai-foundations', recommendFirstCourse('tech-ai', 'brand-new'), 'ai-foundations');
eq('coding -> python-foundations', recommendFirstCourse('coding', 'some-experience'), 'python-foundations');

// Level keeps beginners on the beginner track (documented decision: all
// candidates are beginner courses today; level is future-proofing input).
eq('level does not eject beginners from beginner courses', recommendFirstCourse('money', 'some-experience'), 'budgeting-saving');

// Every recommended id is a beginner catalog course that actually exists.
const catalog: { id: string; difficulty: string; available: boolean }[] = require('../../../data/courses/catalog.json');
{
  let ok = true;
  const ids = new Set(catalog.map((entry) => entry.id));
  for (const candidates of Object.values(INTEREST_COURSES)) {
    for (const id of candidates) {
      const entry = catalog.find((e) => e.id === id);
      if (!ids.has(id) || !entry || entry.difficulty !== 'beginner' || entry.available !== true) ok = false;
    }
  }
  eq('all candidates are available beginner catalog courses', ok, true);
}

// Defensive loaders.
eq('isSetupInterest accepts money', isSetupInterest('money'), true);
eq('isSetupInterest rejects junk', isSetupInterest('stocks'), false);
eq('isSetupLevel accepts brand-new', isSetupLevel('brand-new'), true);
eq('isSetupLevel rejects junk', isSetupLevel('expert'), false);
eq('isSetupMinutes accepts 10', isSetupMinutes(10), true);
eq('isSetupMinutes rejects junk', isSetupMinutes(45), false);

// Fallback id exists in the catalog.
eq('fallback course exists', catalog.some((e) => e.id === DEFAULT_COURSE_ID && e.available), true);

console.log(`recommender tests: ${passed} assertions passed, ${failed} failed`);
if (failed > 0) process.exit(1);
