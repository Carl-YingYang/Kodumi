#!/usr/bin/env node
/**
 * One-off pilot content rewrite (teach-one-test-one phase).
 *
 * Rewrites the FIRST 3 LESSONS of the four pilot courses to the new
 * authoring standard:
 *   - 3-4 learn cards, max 20 words each, REQUIRED icon, optional example
 *     max 12 words, total card reading <= 80 words per lesson;
 *   - 10-12 exercises per lesson, each solvable in under 30 seconds;
 *   - at most 3 multiple_choice; no same type twice in a row; >=70% non-MC;
 *     >=2 of the new tap-first types (chat_reply / swipe_cards /
 *     spot_the_issue) where the subject fits - the coding course uses
 *     arrange/complete/predict/word_bank instead;
 *   - prompts <= 12 words (MC/TF), <= 25 words (scenario/chat); MC options
 *     <= 6 target / 10 hard; explanations <= 25 words;
 *   - everyday Filipino-context examples, concrete pesos, plain words;
 *   - per-lesson XP preserved by scaling per-question xp
 *     (PM 6/q, budgeting 5-7/q, GD 5-7/q, python unchanged).
 *
 * Existing question ids are kept where a question remains (id stability for
 * progress rows); new questions follow the same id pattern. Run:
 *
 *   node tools/pilot-teach-one-rewrite.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const coursesDir = join(root, 'data', 'courses');

// ---------------------------------------------------------------------------
// Authored content
// ---------------------------------------------------------------------------

/** Base question fields every authored question shares. */
function q(courseId, moduleId, lessonId, id, patch) {
  return {
    id,
    courseId,
    moduleId,
    lessonId,
    topicId: patch.topicId,
    learningObjective: patch.learningObjective,
    type: patch.type,
    difficulty: patch.difficulty ?? 1,
    prompt: patch.prompt,
    explanation: patch.explanation,
    xp: patch.xp,
    cardIndex: patch.cardIndex,
    ...(patch.extra ?? {}),
  };
}

const PM = 'project-management-basics';

const pmLessons = {
  'pm-l01-what-is-a-project': {
    cards: [
      { text: 'A project is a one-time goal with a deadline - like a school fair or a house repair.', icon: 'flag' },
      { text: 'Every project has three parts: a clear goal, a deadline, and a budget.', icon: 'list' },
      { text: 'Projects end. When the goal is done, the team closes it and moves on.', icon: 'checkmark-circle', example: 'Repaint a store in one weekend for P3,000.' },
    ],
    questions: [
      q(PM, 'm1', 'pm-l01-what-is-a-project', 'pm-l01-what-is-a-project-q1', {
        topicId: 't-project-management', learningObjective: 'Recognize what counts as a project.', type: 'swipe_cards',
        prompt: 'Project or everyday? Sort each one.', explanation: 'A project is one-time with a deadline; routines repeat with no end date.',
        xp: 6, cardIndex: 0,
        extra: {
          leftLabel: 'Routine', rightLabel: 'Project',
          cards: [
            { id: 'pm-l01-what-is-a-project-q1-c1', text: 'Repainting the store this weekend', correct: true },
            { id: 'pm-l01-what-is-a-project-q1-c2', text: 'Buying rice every week', correct: false },
            { id: 'pm-l01-what-is-a-project-q1-c3', text: 'A wedding on December 20', correct: true },
            { id: 'pm-l01-what-is-a-project-q1-c4', text: 'Your daily commute to work', correct: false },
            { id: 'pm-l01-what-is-a-project-q1-c5', text: 'Building a jeepney sidecar', correct: true },
          ],
        },
      }),
      q(PM, 'm1', 'pm-l01-what-is-a-project', 'pm-l01-what-is-a-project-q2', {
        topicId: 't-project-management', learningObjective: 'Recall the three project parts.', type: 'true_false',
        prompt: 'Every project has a deadline.', explanation: 'A project is temporary: it always has an end date.',
        xp: 6, cardIndex: 0, extra: { correctAnswer: true },
      }),
      q(PM, 'm1', 'pm-l01-what-is-a-project', 'pm-l01-what-is-a-project-q3', {
        topicId: 't-project-management', learningObjective: 'Identify a project from a list.', type: 'multiple_choice',
        prompt: 'Which one is a project?', explanation: 'One-time, with an end date - repainting fits. The rest repeat forever.',
        xp: 6, cardIndex: 0,
        extra: {
          answers: [
            { id: 'pm-l01-what-is-a-project-q3-a0', text: 'Repainting the store this weekend' },
            { id: 'pm-l01-what-is-a-project-q3-a1', text: 'Cooking dinner every day' },
            { id: 'pm-l01-what-is-a-project-q3-a2', text: 'Going to school daily' },
            { id: 'pm-l01-what-is-a-project-q3-a3', text: 'Buying load every week' },
          ],
          correctAnswerId: 'pm-l01-what-is-a-project-q3-a0',
        },
      }),
      q(PM, 'm1', 'pm-l01-what-is-a-project', 'pm-l01-what-is-a-project-q4', {
        topicId: 't-project-management', learningObjective: 'Name each project part.', type: 'match_pairs',
        prompt: 'Match each project part to its meaning.', explanation: 'Goal says what done looks like; deadline, budget and team frame the work.',
        xp: 6, cardIndex: 0,
        extra: {
          left: [
            { id: 'pm-l01-what-is-a-project-q4-l1', text: 'Goal' },
            { id: 'pm-l01-what-is-a-project-q4-l2', text: 'Deadline' },
            { id: 'pm-l01-what-is-a-project-q4-l3', text: 'Budget' },
          ],
          right: [
            { id: 'pm-l01-what-is-a-project-q4-r1', text: 'What done looks like' },
            { id: 'pm-l01-what-is-a-project-q4-r2', text: 'When it must finish' },
            { id: 'pm-l01-what-is-a-project-q4-r3', text: 'Money you may spend' },
          ],
          correctPairs: [
            { leftId: 'pm-l01-what-is-a-project-q4-l1', rightId: 'pm-l01-what-is-a-project-q4-r1' },
            { leftId: 'pm-l01-what-is-a-project-q4-l2', rightId: 'pm-l01-what-is-a-project-q4-r2' },
            { leftId: 'pm-l01-what-is-a-project-q4-l3', rightId: 'pm-l01-what-is-a-project-q4-r3' },
          ],
        },
      }),
      q(PM, 'm1', 'pm-l01-what-is-a-project', 'pm-l01-what-is-a-project-q5', {
        topicId: 't-project-management', learningObjective: 'Define project in one sentence.', type: 'word_bank',
        prompt: 'Fill the blank.', explanation: 'A project is a one-time effort with a deadline - not a repeating routine.',
        xp: 6, cardIndex: 1,
        extra: {
          sentence: 'A ___ is a one-time effort with a deadline.',
          bank: [
            { id: 'pm-l01-what-is-a-project-q5-w1', text: 'project' },
            { id: 'pm-l01-what-is-a-project-q5-w2', text: 'hobby' },
            { id: 'pm-l01-what-is-a-project-q5-w3', text: 'routine' },
            { id: 'pm-l01-what-is-a-project-q5-w4', text: 'wish' },
          ],
          correctWordIds: ['pm-l01-what-is-a-project-q5-w1'],
        },
      }),
      q(PM, 'm1', 'pm-l01-what-is-a-project', 'pm-l01-what-is-a-project-q6', {
        topicId: 't-project-management', learningObjective: 'Respond to an unorganized teammate.', type: 'chat_reply',
        prompt: "Teammate: 'Help! Our booth has no plan and no budget.' What first?", explanation: 'Start with the goal and the money - the plan needs both before any work.',
        xp: 6, cardIndex: 1,
        extra: {
          messages: [{ from: 'Mika', text: 'Our booth keeps failing. No plan, no budget!' }],
          options: [
            { id: 'pm-l01-what-is-a-project-q6-o1', text: "Let's list our goal and money first" },
            { id: 'pm-l01-what-is-a-project-q6-o2', text: 'Just invite more helpers' },
            { id: 'pm-l01-what-is-a-project-q6-o3', text: "Let's start selling right now" },
          ],
          correctAnswerId: 'pm-l01-what-is-a-project-q6-o1',
          consequences: { 'pm-l01-what-is-a-project-q6-o2': 'More hands, still no plan.', 'pm-l01-what-is-a-project-q6-o3': 'Selling before planning usually loses money.' },
        },
      }),
      q(PM, 'm1', 'pm-l01-what-is-a-project', 'pm-l01-what-is-a-project-q7', {
        topicId: 't-project-management', learningObjective: 'Separate projects from routines.', type: 'sort_buckets',
        prompt: 'Sort: project or everyday routine?', explanation: 'Projects finish and stop; routines repeat without ending.',
        xp: 6, cardIndex: 1,
        extra: {
          buckets: [
            { id: 'pm-l01-what-is-a-project-q7-b1', label: 'Project' },
            { id: 'pm-l01-what-is-a-project-q7-b2', label: 'Routine' },
          ],
          items: [
            { id: 'pm-l01-what-is-a-project-q7-i1', text: 'School fair on Friday', bucketId: 'pm-l01-what-is-a-project-q7-b1' },
            { id: 'pm-l01-what-is-a-project-q7-i2', text: 'Washing dishes nightly', bucketId: 'pm-l01-what-is-a-project-q7-b2' },
            { id: 'pm-l01-what-is-a-project-q7-i3', text: 'Repairing the tricycle this month', bucketId: 'pm-l01-what-is-a-project-q7-b1' },
            { id: 'pm-l01-what-is-a-project-q7-i4', text: 'Watering plants each morning', bucketId: 'pm-l01-what-is-a-project-q7-b2' },
          ],
        },
      }),
      q(PM, 'm1', 'pm-l01-what-is-a-project', 'pm-l01-what-is-a-project-q8', {
        topicId: 't-project-management', learningObjective: 'Know when a project ends.', type: 'multiple_choice',
        prompt: 'What closes a project?', explanation: 'When the goal is delivered, the project closes - it never runs forever.',
        xp: 6, cardIndex: 2,
        extra: {
          answers: [
            { id: 'pm-l01-what-is-a-project-q8-a0', text: 'The goal is done' },
            { id: 'pm-l01-what-is-a-project-q8-a1', text: 'The money runs out' },
            { id: 'pm-l01-what-is-a-project-q8-a2', text: 'People get tired' },
            { id: 'pm-l01-what-is-a-project-q8-a3', text: 'The year ends' },
          ],
          correctAnswerId: 'pm-l01-what-is-a-project-q8-a0',
        },
      }),
      q(PM, 'm1', 'pm-l01-what-is-a-project', 'pm-l01-what-is-a-project-q9', {
        topicId: 't-project-management', learningObjective: 'Plan a small real project.', type: 'scenario_choice',
        prompt: 'You have P500 and two weeks to build a small barangay garden.',
        explanation: 'Planning tasks, costs and the date first keeps the small budget alive.',
        xp: 6, cardIndex: 2,
        extra: {
          scenario: 'You have P500 and two weeks to make a small garden for your barangay.',
          role: 'You are the coordinator',
          answers: [
            { id: 'pm-l01-what-is-a-project-q9-a0', text: 'List tasks, costs, deadline' },
            { id: 'pm-l01-what-is-a-project-q9-a1', text: 'Buy plants right away' },
            { id: 'pm-l01-what-is-a-project-q9-a2', text: 'Ask friends for money' },
          ],
          correctAnswerId: 'pm-l01-what-is-a-project-q9-a0',
          consequences: {
            'pm-l01-what-is-a-project-q9-a0': 'A plan first: tasks, costs, deadline.',
            'pm-l01-what-is-a-project-q9-a1': 'Spending first is how P500 disappears.',
            'pm-l01-what-is-a-project-q9-a2': 'Asking is fine - after a plan exists.',
          },
        },
      }),
      q(PM, 'm1', 'pm-l01-what-is-a-project', 'pm-l01-what-is-a-project-q10', {
        topicId: 't-project-management', learningObjective: 'Order the starting moves.', type: 'order_steps',
        prompt: 'Order the first steps of a project.', explanation: 'Goal first, then tasks, then money, then the deadline they must fit.',
        xp: 6, cardIndex: 3,
        extra: {
          steps: [
            { id: 'pm-l01-what-is-a-project-q10-s1', text: 'Pick one clear goal' },
            { id: 'pm-l01-what-is-a-project-q10-s2', text: 'List the tasks' },
            { id: 'pm-l01-what-is-a-project-q10-s3', text: 'Set the budget' },
            { id: 'pm-l01-what-is-a-project-q10-s4', text: 'Set the deadline' },
          ],
          correctOrder: ['pm-l01-what-is-a-project-q10-s1', 'pm-l01-what-is-a-project-q10-s2', 'pm-l01-what-is-a-project-q10-s3', 'pm-l01-what-is-a-project-q10-s4'],
        },
      }),
      q(PM, 'm1', 'pm-l01-what-is-a-project', 'pm-l01-what-is-a-project-q11', {
        topicId: 't-project-management', learningObjective: 'Spot a plan with holes.', type: 'spot_the_issue',
        prompt: 'Tap the missing parts of this plan.', explanation: 'A plan without a budget or an owner fails on day one.',
        xp: 6, cardIndex: 3,
        extra: {
          chunks: [
            { id: 'pm-l01-what-is-a-project-q11-ch1', text: 'Plan: paint the store', isIssue: false },
            { id: 'pm-l01-what-is-a-project-q11-ch2', text: 'this Saturday,', isIssue: false },
            { id: 'pm-l01-what-is-a-project-q11-ch3', text: 'budget TBD,', isIssue: true },
            { id: 'pm-l01-what-is-a-project-q11-ch4', text: 'no helper assigned.', isIssue: true },
          ],
        },
      }),
    ],
  },

  'pm-l02-goals-and-success-criteria': {
    cards: [
      { text: 'A good goal says what done looks like - clear, countable, and dated.', icon: 'bulb' },
      { text: 'Vague goals hide the finish line. Countable goals show it.', icon: 'flag', example: "'50 customers by Friday' beats 'more sales'." },
      { text: 'Success criteria are your checks: 2-3 quick tests that prove you won.', icon: 'checkmark-circle' },
    ],
    questions: [
      q(PM, 'm1', 'pm-l02-goals-and-success-criteria', 'pm-l02-goals-and-success-criteria-q1', {
        topicId: 't-project-management', learningObjective: 'Recall what a clear goal includes.', type: 'true_false',
        prompt: 'A clear goal has a number and a date.', explanation: 'Numbers and dates make the finish line visible to everyone.',
        xp: 6, cardIndex: 0, extra: { correctAnswer: true },
      }),
      q(PM, 'm1', 'pm-l02-goals-and-success-criteria', 'pm-l02-goals-and-success-criteria-q2', {
        topicId: 't-project-management', learningObjective: 'Pick the countable goal.', type: 'multiple_choice',
        prompt: 'Which goal is clear?', explanation: 'It names the number (50 shirts) and the date (Friday).',
        xp: 6, cardIndex: 0,
        extra: {
          answers: [
            { id: 'pm-l02-goals-and-success-criteria-q2-a0', text: 'Sell 50 shirts by Friday' },
            { id: 'pm-l02-goals-and-success-criteria-q2-a1', text: 'Sell more shirts' },
            { id: 'pm-l02-goals-and-success-criteria-q2-a2', text: 'Be successful soon' },
            { id: 'pm-l02-goals-and-success-criteria-q2-a3', text: 'Make customers happy' },
          ],
          correctAnswerId: 'pm-l02-goals-and-success-criteria-q2-a0',
        },
      }),
      q(PM, 'm1', 'pm-l02-goals-and-success-criteria', 'pm-l02-goals-and-success-criteria-q3', {
        topicId: 't-project-management', learningObjective: 'Turn vague into measurable.', type: 'match_pairs',
        prompt: 'Match each vague wish to its clear fix.', explanation: 'Every clear version has a number or a date - usually both.',
        xp: 6, cardIndex: 0,
        extra: {
          left: [
            { id: 'pm-l02-goals-and-success-criteria-q3-l1', text: "'More sales'" },
            { id: 'pm-l02-goals-and-success-criteria-q3-l2', text: "'Better service'" },
            { id: 'pm-l02-goals-and-success-criteria-q3-l3', text: "'Finish fast'" },
          ],
          right: [
            { id: 'pm-l02-goals-and-success-criteria-q3-r1', text: '10 sales by Sunday' },
            { id: 'pm-l02-goals-and-success-criteria-q3-r2', text: '5-star rating this month' },
            { id: 'pm-l02-goals-and-success-criteria-q3-r3', text: 'Done by June 5' },
          ],
          correctPairs: [
            { leftId: 'pm-l02-goals-and-success-criteria-q3-l1', rightId: 'pm-l02-goals-and-success-criteria-q3-r1' },
            { leftId: 'pm-l02-goals-and-success-criteria-q3-l2', rightId: 'pm-l02-goals-and-success-criteria-q3-r2' },
            { leftId: 'pm-l02-goals-and-success-criteria-q3-l3', rightId: 'pm-l02-goals-and-success-criteria-q3-r3' },
          ],
        },
      }),
      q(PM, 'm1', 'pm-l02-goals-and-success-criteria', 'pm-l02-goals-and-success-criteria-q4', {
        topicId: 't-project-management', learningObjective: 'Define success criteria.', type: 'word_bank',
        prompt: 'Fill the blank.', explanation: 'Criteria are the checks that tell you when the goal is met.',
        xp: 6, cardIndex: 1,
        extra: {
          sentence: 'Success criteria tell you ___ the goal is met.',
          bank: [
            { id: 'pm-l02-goals-and-success-criteria-q4-w1', text: 'when' },
            { id: 'pm-l02-goals-and-success-criteria-q4-w2', text: 'why' },
            { id: 'pm-l02-goals-and-success-criteria-q4-w3', text: 'who' },
            { id: 'pm-l02-goals-and-success-criteria-q4-w4', text: 'where' },
          ],
          correctWordIds: ['pm-l02-goals-and-success-criteria-q4-w1'],
        },
      }),
      q(PM, 'm1', 'pm-l02-goals-and-success-criteria', 'pm-l02-goals-and-success-criteria-q5', {
        topicId: 't-project-management', learningObjective: 'Coach a teammate on goals.', type: 'chat_reply',
        prompt: "Teammate: 'Boss said our goal is too vague.' What do we do?", explanation: 'Add a number and a deadline - that is what makes goals clear.',
        xp: 6, cardIndex: 1,
        extra: {
          messages: [{ from: 'Jomar', text: 'Boss said our goal is too vague. Ano gawin natin?' }],
          options: [
            { id: 'pm-l02-goals-and-success-criteria-q5-o1', text: 'Add a number and deadline' },
            { id: 'pm-l02-goals-and-success-criteria-q5-o2', text: 'Wait for clearer orders' },
            { id: 'pm-l02-goals-and-success-criteria-q5-o3', text: 'Just work harder' },
          ],
          correctAnswerId: 'pm-l02-goals-and-success-criteria-q5-o1',
          consequences: {
            'pm-l02-goals-and-success-criteria-q5-o2': 'Vague goals never fix themselves.',
            'pm-l02-goals-and-success-criteria-q5-o3': 'Hard work on a vague goal still misses.',
          },
        },
      }),
      q(PM, 'm1', 'pm-l02-goals-and-success-criteria', 'pm-l02-goals-and-success-criteria-q6', {
        topicId: 't-project-management', learningObjective: 'Rate goals for clarity.', type: 'swipe_cards',
        prompt: 'Clear goal or not? Sort them.', explanation: 'Clear goals carry a number, a date, or both.',
        xp: 6, cardIndex: 1,
        extra: {
          leftLabel: 'Vague', rightLabel: 'Clear',
          cards: [
            { id: 'pm-l02-goals-and-success-criteria-q6-c1', text: 'Save P1,000 by March 15', correct: true },
            { id: 'pm-l02-goals-and-success-criteria-q6-c2', text: 'Get rich someday', correct: false },
            { id: 'pm-l02-goals-and-success-criteria-q6-c3', text: 'Read 5 pages nightly for 30 days', correct: true },
            { id: 'pm-l02-goals-and-success-criteria-q6-c4', text: 'Try my best always', correct: false },
            { id: 'pm-l02-goals-and-success-criteria-q6-c5', text: 'Lose 2 kg in 4 weeks', correct: true },
          ],
        },
      }),
      q(PM, 'm1', 'pm-l02-goals-and-success-criteria', 'pm-l02-goals-and-success-criteria-q7', {
        topicId: 't-project-management', learningObjective: 'React to a missed target.', type: 'scenario_choice',
        prompt: 'Your stall sold 12 of the 50 target cups this week.',
        explanation: 'Checking prices and foot traffic finds the real cause before changing anything.',
        xp: 6, cardIndex: 2,
        extra: {
          scenario: 'Your milk-tea stall sold only 12 of the 50 cups it targeted this week.',
          role: 'You are the owner',
          answers: [
            { id: 'pm-l02-goals-and-success-criteria-q7-a0', text: 'Check prices and foot traffic' },
            { id: 'pm-l02-goals-and-success-criteria-q7-a1', text: 'Change nothing, hope' },
            { id: 'pm-l02-goals-and-success-criteria-q7-a2', text: 'Close the stall early daily' },
          ],
          correctAnswerId: 'pm-l02-goals-and-success-criteria-q7-a0',
          consequences: {
            'pm-l02-goals-and-success-criteria-q7-a0': 'Find the cause before changing anything.',
            'pm-l02-goals-and-success-criteria-q7-a1': 'Hoping is not a success criterion.',
            'pm-l02-goals-and-success-criteria-q7-a2': 'Closing early shrinks sales further.',
          },
        },
      }),
      q(PM, 'm1', 'pm-l02-goals-and-success-criteria', 'pm-l02-goals-and-success-criteria-q8', {
        topicId: 't-project-management', learningObjective: 'Define countable goals.', type: 'multiple_choice',
        prompt: 'What makes a goal countable?', explanation: 'A number you can count - sales, kilos, pages - makes progress checkable.',
        xp: 6, cardIndex: 2,
        extra: {
          answers: [
            { id: 'pm-l02-goals-and-success-criteria-q8-a0', text: 'A number to reach' },
            { id: 'pm-l02-goals-and-success-criteria-q8-a1', text: 'A happy feeling' },
            { id: 'pm-l02-goals-and-success-criteria-q8-a2', text: 'A long story' },
            { id: 'pm-l02-goals-and-success-criteria-q8-a3', text: 'A big word' },
          ],
          correctAnswerId: 'pm-l02-goals-and-success-criteria-q8-a0',
        },
      }),
      q(PM, 'm1', 'pm-l02-goals-and-success-criteria', 'pm-l02-goals-and-success-criteria-q9', {
        topicId: 't-project-management', learningObjective: 'Order the goal check.', type: 'order_steps',
        prompt: 'Order the weekly goal check.', explanation: 'Read, count, compare, then decide - that loop keeps goals honest.',
        xp: 6, cardIndex: 3,
        extra: {
          steps: [
            { id: 'pm-l02-goals-and-success-criteria-q9-s1', text: 'Read the goal' },
            { id: 'pm-l02-goals-and-success-criteria-q9-s2', text: 'Count the result' },
            { id: 'pm-l02-goals-and-success-criteria-q9-s3', text: 'Compare with the target' },
            { id: 'pm-l02-goals-and-success-criteria-q9-s4', text: 'Decide the next step' },
          ],
          correctOrder: ['pm-l02-goals-and-success-criteria-q9-s1', 'pm-l02-goals-and-success-criteria-q9-s2', 'pm-l02-goals-and-success-criteria-q9-s3', 'pm-l02-goals-and-success-criteria-q9-s4'],
        },
      }),
      q(PM, 'm1', 'pm-l02-goals-and-success-criteria', 'pm-l02-goals-and-success-criteria-q10', {
        topicId: 't-project-management', learningObjective: 'Spot vague goal wording.', type: 'spot_the_issue',
        prompt: 'Tap the vague parts of this goal.', explanation: "'Better', 'soon' and 'maybe' carry no number or date - classic vague words.",
        xp: 6, cardIndex: 3,
        extra: {
          chunks: [
            { id: 'pm-l02-goals-and-success-criteria-q10-ch1', text: 'Goal:', isIssue: false },
            { id: 'pm-l02-goals-and-success-criteria-q10-ch2', text: 'get better at selling', isIssue: true },
            { id: 'pm-l02-goals-and-success-criteria-q10-ch3', text: 'soon', isIssue: true },
            { id: 'pm-l02-goals-and-success-criteria-q10-ch4', text: 'maybe online.', isIssue: true },
          ],
        },
      }),
      q(PM, 'm1', 'pm-l02-goals-and-success-criteria', 'pm-l02-goals-and-success-criteria-q11', {
        topicId: 't-project-management', learningObjective: 'Recall how many checks suffice.', type: 'true_false',
        prompt: 'Two or three success checks are enough.', explanation: 'Two or three checks prove it without drowning you in tracking.',
        xp: 6, cardIndex: 3, extra: { correctAnswer: true },
      }),
    ],
  },

  'pm-l03-scope-and-deliverables': {
    cards: [
      { text: 'Scope is the agreed list of work. Deliverables are what you hand over.', icon: 'cube' },
      { text: 'Inside scope: the 15 cupcakes. Outside scope: the party banner.', icon: 'swap-horizontal', example: 'Cupcakes in, banner out.' },
      { text: 'Write the scope down. Not on the list? Not the job.', icon: 'document-text' },
    ],
    questions: [
      q(PM, 'm1', 'pm-l03-scope-and-deliverables', 'pm-l03-scope-and-deliverables-q1', {
        topicId: 't-project-management', learningObjective: 'Define deliverable.', type: 'multiple_choice',
        prompt: 'A deliverable is something you...', explanation: 'Deliverables are hand-overs: files, boxes, printed items - finished things.',
        xp: 6, cardIndex: 0,
        extra: {
          answers: [
            { id: 'pm-l03-scope-and-deliverables-q1-a0', text: 'Hand over when done' },
            { id: 'pm-l03-scope-and-deliverables-q1-a1', text: 'Dream about someday' },
            { id: 'pm-l03-scope-and-deliverables-q1-a2', text: 'Discuss in meetings' },
            { id: 'pm-l03-scope-and-deliverables-q1-a3', text: 'Hide from the client' },
          ],
          correctAnswerId: 'pm-l03-scope-and-deliverables-q1-a0',
        },
      }),
      q(PM, 'm1', 'pm-l03-scope-and-deliverables', 'pm-l03-scope-and-deliverables-q2', {
        topicId: 't-project-management', learningObjective: 'Sort scope inside and out.', type: 'match_pairs',
        prompt: 'Match each request to its scope.', explanation: 'Only the 15 cupcakes were agreed - the rest are out of scope.',
        xp: 6, cardIndex: 0,
        extra: {
          left: [
            { id: 'pm-l03-scope-and-deliverables-q2-l1', text: '15 vanilla cupcakes' },
            { id: 'pm-l03-scope-and-deliverables-q2-l2', text: 'Birthday banner' },
            { id: 'pm-l03-scope-and-deliverables-q2-l3', text: 'Extra fondant art' },
          ],
          right: [
            { id: 'pm-l03-scope-and-deliverables-q2-r1', text: 'Inside the deal' },
            { id: 'pm-l03-scope-and-deliverables-q2-r2', text: 'Outside the deal' },
            { id: 'pm-l03-scope-and-deliverables-q2-r3', text: 'Outside the deal' },
          ],
          correctPairs: [
            { leftId: 'pm-l03-scope-and-deliverables-q2-l1', rightId: 'pm-l03-scope-and-deliverables-q2-r1' },
            { leftId: 'pm-l03-scope-and-deliverables-q2-l2', rightId: 'pm-l03-scope-and-deliverables-q2-r2' },
            { leftId: 'pm-l03-scope-and-deliverables-q2-l3', rightId: 'pm-l03-scope-and-deliverables-q2-r3' },
          ],
        },
      }),
      q(PM, 'm1', 'pm-l03-scope-and-deliverables', 'pm-l03-scope-and-deliverables-q3', {
        topicId: 't-project-management', learningObjective: 'Recall the scope rule.', type: 'true_false',
        prompt: 'Not on the scope list? Not the job.', explanation: 'The written scope is the contract - unwritten favors become free work.',
        xp: 6, cardIndex: 1, extra: { correctAnswer: true },
      }),
      q(PM, 'm1', 'pm-l03-scope-and-deliverables', 'pm-l03-scope-and-deliverables-q4', {
        topicId: 't-project-management', learningObjective: 'Push back on scope creep politely.', type: 'chat_reply',
        prompt: "Client: 'Add 20 candles too - free na lang!' Best reply?", explanation: 'Point to the agreed scope, then quote the extra as paid work.',
        xp: 6, cardIndex: 1,
        extra: {
          messages: [{ from: 'Client Aling Rosa', text: 'Add 20 candles too - free na lang, diba?' }],
          options: [
            { id: 'pm-l03-scope-and-deliverables-q4-o1', text: 'Quote the candles as add-on' },
            { id: 'pm-l03-scope-and-deliverables-q4-o2', text: 'Agree to free candles' },
            { id: 'pm-l03-scope-and-deliverables-q4-o3', text: 'Cancel the whole order' },
          ],
          correctAnswerId: 'pm-l03-scope-and-deliverables-q4-o1',
          consequences: {
            'pm-l03-scope-and-deliverables-q4-o2': 'Free extras teach clients that scope is optional.',
            'pm-l03-scope-and-deliverables-q4-o3': 'Canceling loses the paid work too.',
          },
        },
      }),
      q(PM, 'm1', 'pm-l03-scope-and-deliverables', 'pm-l03-scope-and-deliverables-q5', {
        topicId: 't-project-management', learningObjective: 'Identify real deliverables.', type: 'swipe_cards',
        prompt: 'Deliverable or not? Sort them.', explanation: 'Deliverables are handed over; meetings and chats are activities.',
        xp: 6, cardIndex: 1,
        extra: {
          leftLabel: 'Not a deliverable', rightLabel: 'Deliverable',
          cards: [
            { id: 'pm-l03-scope-and-deliverables-q5-c1', text: '50 printed flyers', correct: true },
            { id: 'pm-l03-scope-and-deliverables-q5-c2', text: 'A team meeting', correct: false },
            { id: 'pm-l03-scope-and-deliverables-q5-c3', text: 'The finished logo file', correct: true },
            { id: 'pm-l03-scope-and-deliverables-q5-c4', text: 'A friendly chat', correct: false },
            { id: 'pm-l03-scope-and-deliverables-q5-c5', text: '100 packed boxes', correct: true },
          ],
        },
      }),
      q(PM, 'm1', 'pm-l03-scope-and-deliverables', 'pm-l03-scope-and-deliverables-q6', {
        topicId: 't-project-management', learningObjective: 'Explain why scope exists.', type: 'word_bank',
        prompt: 'Fill the blank.', explanation: 'Scope stops the job from growing forever without extra pay or time.',
        xp: 6, cardIndex: 2,
        extra: {
          sentence: 'Scope stops the job ___ growing forever.',
          bank: [
            { id: 'pm-l03-scope-and-deliverables-q6-w1', text: 'from' },
            { id: 'pm-l03-scope-and-deliverables-q6-w2', text: 'with' },
            { id: 'pm-l03-scope-and-deliverables-q6-w3', text: 'for' },
            { id: 'pm-l03-scope-and-deliverables-q6-w4', text: 'by' },
          ],
          correctWordIds: ['pm-l03-scope-and-deliverables-q6-w1'],
        },
      }),
      q(PM, 'm1', 'pm-l03-scope-and-deliverables', 'pm-l03-scope-and-deliverables-q7', {
        topicId: 't-project-management', learningObjective: 'Separate outputs from activities.', type: 'sort_buckets',
        prompt: 'Sort: deliverable or activity?', explanation: 'Finished things you hand over are deliverables; doing-things are activities.',
        xp: 6, cardIndex: 2,
        extra: {
          buckets: [
            { id: 'pm-l03-scope-and-deliverables-q7-b1', label: 'Deliverable' },
            { id: 'pm-l03-scope-and-deliverables-q7-b2', label: 'Activity' },
          ],
          items: [
            { id: 'pm-l03-scope-and-deliverables-q7-i1', text: '200 baked cookies', bucketId: 'pm-l03-scope-and-deliverables-q7-b1' },
            { id: 'pm-l03-scope-and-deliverables-q7-i2', text: 'Baking the cookies', bucketId: 'pm-l03-scope-and-deliverables-q7-b2' },
            { id: 'pm-l03-scope-and-deliverables-q7-i3', text: 'Signed contract copy', bucketId: 'pm-l03-scope-and-deliverables-q7-b1' },
            { id: 'pm-l03-scope-and-deliverables-q7-i4', text: 'Calling suppliers', bucketId: 'pm-l03-scope-and-deliverables-q7-b2' },
          ],
        },
      }),
      q(PM, 'm1', 'pm-l03-scope-and-deliverables', 'pm-l03-scope-and-deliverables-q8', {
        topicId: 't-project-management', learningObjective: 'Recall what scope protects.', type: 'multiple_choice',
        prompt: 'What does scope protect?', explanation: 'Scope protects the budget and the deadline from free extras.',
        xp: 6, cardIndex: 2,
        extra: {
          answers: [
            { id: 'pm-l03-scope-and-deliverables-q8-a0', text: 'Budget and deadline' },
            { id: 'pm-l03-scope-and-deliverables-q8-a1', text: "The client's mood" },
            { id: 'pm-l03-scope-and-deliverables-q8-a2', text: "The team's snacks" },
            { id: 'pm-l03-scope-and-deliverables-q8-a3', text: 'The weather plan' },
          ],
          correctAnswerId: 'pm-l03-scope-and-deliverables-q8-a0',
        },
      }),
      q(PM, 'm1', 'pm-l03-scope-and-deliverables', 'pm-l03-scope-and-deliverables-q9', {
        topicId: 't-project-management', learningObjective: 'Handle a mid-project extra.', type: 'scenario_choice',
        prompt: 'Midway, the client asks for a free second design. Deadline is tight.',
        explanation: 'Show the agreed scope and price the extra - never absorb silent free work.',
        xp: 6, cardIndex: 3,
        extra: {
          scenario: 'Midway, your client asks for a free second logo design. The deadline is tight.',
          role: 'You are the designer',
          answers: [
            { id: 'pm-l03-scope-and-deliverables-q9-a0', text: 'Show scope; quote the add-on' },
            { id: 'pm-l03-scope-and-deliverables-q9-a1', text: 'Do it free overnight' },
            { id: 'pm-l03-scope-and-deliverables-q9-a2', text: 'Quit the project' },
          ],
          correctAnswerId: 'pm-l03-scope-and-deliverables-q9-a0',
          consequences: {
            'pm-l03-scope-and-deliverables-q9-a0': 'The scope quotes it: paid work, protected deadline.',
            'pm-l03-scope-and-deliverables-q9-a1': 'Free overnight work risks the paid deadline.',
            'pm-l03-scope-and-deliverables-q9-a2': 'Quitting burns the client and the payment.',
          },
        },
      }),
      q(PM, 'm1', 'pm-l03-scope-and-deliverables', 'pm-l03-scope-and-deliverables-q10', {
        topicId: 't-project-management', learningObjective: 'Order the handover.', type: 'order_steps',
        prompt: 'Order the project handover.', explanation: 'Finish, check against scope, send, then collect sign-off.',
        xp: 6, cardIndex: 3,
        extra: {
          steps: [
            { id: 'pm-l03-scope-and-deliverables-q10-s1', text: 'Finish the deliverables' },
            { id: 'pm-l03-scope-and-deliverables-q10-s2', text: 'Check against the scope' },
            { id: 'pm-l03-scope-and-deliverables-q10-s3', text: 'Send to the client' },
            { id: 'pm-l03-scope-and-deliverables-q10-s4', text: 'Get sign-off' },
          ],
          correctOrder: ['pm-l03-scope-and-deliverables-q10-s1', 'pm-l03-scope-and-deliverables-q10-s2', 'pm-l03-scope-and-deliverables-q10-s3', 'pm-l03-scope-and-deliverables-q10-s4'],
        },
      }),
      q(PM, 'm1', 'pm-l03-scope-and-deliverables', 'pm-l03-scope-and-deliverables-q11', {
        topicId: 't-project-management', learningObjective: 'Spot scope creep early.', type: 'spot_the_issue',
        prompt: 'Tap the parts that cause scope creep.', explanation: 'Free extras beyond the agreed list are scope creep in the making.',
        xp: 6, cardIndex: 3,
        extra: {
          chunks: [
            { id: 'pm-l03-scope-and-deliverables-q11-ch1', text: 'Make 100 halo-halo cups', isIssue: false },
            { id: 'pm-l03-scope-and-deliverables-q11-ch2', text: 'for P3,000', isIssue: false },
            { id: 'pm-l03-scope-and-deliverables-q11-ch3', text: 'by Saturday,', isIssue: false },
            { id: 'pm-l03-scope-and-deliverables-q11-ch4', text: 'plus free tarp design', isIssue: true },
            { id: 'pm-l03-scope-and-deliverables-q11-ch5', text: 'plus 2 extra flavors.', isIssue: true },
          ],
        },
      }),
    ],
  },
};

const BS = 'budgeting-saving';

const bsLessons = {
  'bs-l01-why-budgeting-matters': {
    cards: [
      { text: 'A budget is a plan for your money before you spend it.', icon: 'cash', example: 'P500 split: fare, food, savings.' },
      { text: 'Without a plan, money vanishes fast - then Friday has no fare.', icon: 'alert-circle' },
      { text: 'A budget gives every peso a job: needs first, wants second, savings always.', icon: 'wallet' },
    ],
    questions: [
      q(BS, 'm1', 'bs-l01-why-budgeting-matters', 'bs-l01-why-budgeting-matters-q1', {
        topicId: 't-budgeting', learningObjective: 'Define a budget.', type: 'multiple_choice',
        prompt: 'What is a budget?', explanation: 'A budget plans spending in advance; recording the past is tracking, not budgeting.',
        xp: 6, cardIndex: 0,
        extra: {
          answers: [
            { id: 'bs-l01-why-budgeting-matters-q1-a0', text: 'A plan for your money' },
            { id: 'bs-l01-why-budgeting-matters-q1-a1', text: 'A record of past spending' },
            { id: 'bs-l01-why-budgeting-matters-q1-a2', text: 'A rule to ban spending' },
            { id: 'bs-l01-why-budgeting-matters-q1-a3', text: 'A loan you repay' },
          ],
          correctAnswerId: 'bs-l01-why-budgeting-matters-q1-a0',
        },
      }),
      q(BS, 'm1', 'bs-l01-why-budgeting-matters', 'bs-l01-why-budgeting-matters-q2', {
        topicId: 't-budgeting', learningObjective: 'Recall when a budget is made.', type: 'true_false',
        prompt: 'A budget is made before you spend.', explanation: 'Planning happens first - that is what separates a budget from a receipt.',
        xp: 6, cardIndex: 0, extra: { correctAnswer: true },
      }),
      q(BS, 'm1', 'bs-l01-why-budgeting-matters', 'bs-l01-why-budgeting-matters-q3', {
        topicId: 't-budgeting', learningObjective: 'Rate money habits.', type: 'swipe_cards',
        prompt: 'Good money habit or not? Sort them.', explanation: 'Plan first, save small amounts, and track - spend-now-worry-later always loses.',
        xp: 6, cardIndex: 0,
        extra: {
          leftLabel: 'Not a habit', rightLabel: 'Good habit',
          cards: [
            { id: 'bs-l01-why-budgeting-matters-q3-c1', text: 'Plan your P500 before Monday', correct: true },
            { id: 'bs-l01-why-budgeting-matters-q3-c2', text: 'Spend first, worry later', correct: false },
            { id: 'bs-l01-why-budgeting-matters-q3-c3', text: 'Save P20 every allowance', correct: true },
            { id: 'bs-l01-why-budgeting-matters-q3-c4', text: 'Borrow for load every week', correct: false },
            { id: 'bs-l01-why-budgeting-matters-q3-c5', text: 'Track where pesos went', correct: true },
          ],
        },
      }),
      q(BS, 'm1', 'bs-l01-why-budgeting-matters', 'bs-l01-why-budgeting-matters-q4', {
        topicId: 't-budgeting', learningObjective: 'Name the basic money words.', type: 'match_pairs',
        prompt: 'Match each money word.', explanation: 'Budget = the plan; expense = out; savings = what you keep.',
        xp: 6, cardIndex: 1,
        extra: {
          left: [
            { id: 'bs-l01-why-budgeting-matters-q4-l1', text: 'Budget' },
            { id: 'bs-l01-why-budgeting-matters-q4-l2', text: 'Expense' },
            { id: 'bs-l01-why-budgeting-matters-q4-l3', text: 'Savings' },
          ],
          right: [
            { id: 'bs-l01-why-budgeting-matters-q4-r1', text: 'Your money plan' },
            { id: 'bs-l01-why-budgeting-matters-q4-r2', text: 'Money that goes out' },
            { id: 'bs-l01-why-budgeting-matters-q4-r3', text: 'Money you keep' },
          ],
          correctPairs: [
            { leftId: 'bs-l01-why-budgeting-matters-q4-l1', rightId: 'bs-l01-why-budgeting-matters-q4-r1' },
            { leftId: 'bs-l01-why-budgeting-matters-q4-l2', rightId: 'bs-l01-why-budgeting-matters-q4-r2' },
            { leftId: 'bs-l01-why-budgeting-matters-q4-l3', rightId: 'bs-l01-why-budgeting-matters-q4-r3' },
          ],
        },
      }),
      q(BS, 'm1', 'bs-l01-why-budgeting-matters', 'bs-l01-why-budgeting-matters-q5', {
        topicId: 't-budgeting', learningObjective: 'Explain the jobs-of-money idea.', type: 'word_bank',
        prompt: 'Fill the blank.', explanation: 'Every peso gets assigned a job - that is what a plan does.',
        xp: 6, cardIndex: 1,
        extra: {
          sentence: 'A budget gives every peso a ___.',
          bank: [
            { id: 'bs-l01-why-budgeting-matters-q5-w1', text: 'job' },
            { id: 'bs-l01-why-budgeting-matters-q5-w2', text: 'gift' },
            { id: 'bs-l01-why-budgeting-matters-q5-w3', text: 'name' },
            { id: 'bs-l01-why-budgeting-matters-q5-w4', text: 'color' },
          ],
          correctWordIds: ['bs-l01-why-budgeting-matters-q5-w1'],
        },
      }),
      q(BS, 'm1', 'bs-l01-why-budgeting-matters', 'bs-l01-why-budgeting-matters-q6', {
        topicId: 't-budgeting', learningObjective: 'Defend budgeting to a skeptic.', type: 'chat_reply',
        prompt: "Brother: 'Planning is useless - your allowance is small anyway.'", explanation: 'Small money needs a plan most - leaks hurt more when income is tiny.',
        xp: 6, cardIndex: 1,
        extra: {
          messages: [{ from: 'Kuya Raffy', text: "Ba't ka nagpaplano? Maliit lang naman allowance mo." }],
          options: [
            { id: 'bs-l01-why-budgeting-matters-q6-o1', text: 'Small money needs a plan most' },
            { id: 'bs-l01-why-budgeting-matters-q6-o2', text: "You're right, I'll stop" },
            { id: 'bs-l01-why-budgeting-matters-q6-o3', text: "I'll just borrow when short" },
          ],
          correctAnswerId: 'bs-l01-why-budgeting-matters-q6-o1',
          consequences: {
            'bs-l01-why-budgeting-matters-q6-o2': 'Stopping the plan is how Friday runs out of fare.',
            'bs-l01-why-budgeting-matters-q6-o3': 'Borrowing weekly digs a hole, not a budget.',
          },
        },
      }),
      q(BS, 'm1', 'bs-l01-why-budgeting-matters', 'bs-l01-why-budgeting-matters-q7', {
        topicId: 't-budgeting', learningObjective: 'Separate expenses from savings.', type: 'sort_buckets',
        prompt: 'Sort: expense or savings?', explanation: 'Money going out is an expense; money set aside is savings.',
        xp: 6, cardIndex: 2,
        extra: {
          buckets: [
            { id: 'bs-l01-why-budgeting-matters-q7-b1', label: 'Expense' },
            { id: 'bs-l01-why-budgeting-matters-q7-b2', label: 'Savings' },
          ],
          items: [
            { id: 'bs-l01-why-budgeting-matters-q7-i1', text: 'Jeepney fare', bucketId: 'bs-l01-why-budgeting-matters-q7-b1' },
            { id: 'bs-l01-why-budgeting-matters-q7-i2', text: 'P50 to the alkansya', bucketId: 'bs-l01-why-budgeting-matters-q7-b2' },
            { id: 'bs-l01-why-budgeting-matters-q7-i3', text: 'Load top-up', bucketId: 'bs-l01-why-budgeting-matters-q7-b1' },
            { id: 'bs-l01-why-budgeting-matters-q7-i4', text: 'Coins saved for school shoes', bucketId: 'bs-l01-why-budgeting-matters-q7-b2' },
          ],
        },
      }),
      q(BS, 'm1', 'bs-l01-why-budgeting-matters', 'bs-l01-why-budgeting-matters-q8', {
        topicId: 't-budgeting', learningObjective: 'Order the budget priorities.', type: 'multiple_choice',
        prompt: 'What gets money first?', explanation: 'Needs come first - fare and food beat milk tea and games.',
        xp: 6, cardIndex: 2,
        extra: {
          answers: [
            { id: 'bs-l01-why-budgeting-matters-q8-a0', text: 'Needs like food and fare' },
            { id: 'bs-l01-why-budgeting-matters-q8-a1', text: 'Wants like milk tea' },
            { id: 'bs-l01-why-budgeting-matters-q8-a2', text: 'Random treats' },
            { id: 'bs-l01-why-budgeting-matters-q8-a3', text: 'Nothing - spend freely' },
          ],
          correctAnswerId: 'bs-l01-why-budgeting-matters-q8-a0',
        },
      }),
      q(BS, 'm1', 'bs-l01-why-budgeting-matters', 'bs-l01-why-budgeting-matters-q9', {
        topicId: 't-budgeting', learningObjective: 'Plan a tight allowance.', type: 'scenario_choice',
        prompt: 'Your P500 allowance must last until Friday.',
        explanation: 'Listing needs and a daily limit makes P500 reach Friday.',
        xp: 6, cardIndex: 2,
        extra: {
          scenario: 'Your P500 allowance must last until Friday. Market day is Monday.',
          role: 'You manage the allowance',
          answers: [
            { id: 'bs-l01-why-budgeting-matters-q9-a0', text: 'List needs, set daily limit' },
            { id: 'bs-l01-why-budgeting-matters-q9-a1', text: 'Spend big on Monday' },
            { id: 'bs-l01-why-budgeting-matters-q9-a2', text: 'Skip meals to save all' },
          ],
          correctAnswerId: 'bs-l01-why-budgeting-matters-q9-a0',
          consequences: {
            'bs-l01-why-budgeting-matters-q9-a0': 'A daily limit makes P500 reach Friday.',
            'bs-l01-why-budgeting-matters-q9-a1': 'A big Monday means a hungry Thursday.',
            'bs-l01-why-budgeting-matters-q9-a2': 'Skipping meals is not budgeting - it is harm.',
          },
        },
      }),
      q(BS, 'm1', 'bs-l01-why-budgeting-matters', 'bs-l01-why-budgeting-matters-q10', {
        topicId: 't-budgeting', learningObjective: 'Diagnose a broken budget.', type: 'multiple_choice',
        prompt: 'Why did this budget fail?', explanation: 'It covered one day only - a budget plans the whole week.',
        xp: 6, cardIndex: 3,
        extra: {
          answers: [
            { id: 'bs-l01-why-budgeting-matters-q10-a0', text: 'No plan for the whole week' },
            { id: 'bs-l01-why-budgeting-matters-q10-a1', text: 'The fare was too cheap' },
            { id: 'bs-l01-why-budgeting-matters-q10-a2', text: 'Food cost too little' },
            { id: 'bs-l01-why-budgeting-matters-q10-a3', text: 'It was too organized' },
          ],
          correctAnswerId: 'bs-l01-why-budgeting-matters-q10-a0',
        },
      }),
    ],
  },

  'bs-l02-tracking-expenses': {
    cards: [
      { text: 'Tracking means writing down what you really spent - not what you planned.', icon: 'clipboard' },
      { text: 'Small leaks sink boats: P20 milk tea daily is P600 a month.', icon: 'trending-down', example: 'P20 x 30 days = P600.' },
      { text: 'Track one full week. Surprises show up fast.', icon: 'search' },
    ],
    questions: [
      q(BS, 'm1', 'bs-l02-tracking-expenses', 'bs-l02-tracking-expenses-q1', {
        topicId: 't-budgeting', learningObjective: 'Define tracking.', type: 'true_false',
        prompt: 'Tracking means writing down real spending.', explanation: 'Real numbers, not guesses - that is why you write as you spend.',
        xp: 6, cardIndex: 0, extra: { correctAnswer: true },
      }),
      q(BS, 'm1', 'bs-l02-tracking-expenses', 'bs-l02-tracking-expenses-q2', {
        topicId: 't-budgeting', learningObjective: 'Compute a small leak.', type: 'word_bank',
        prompt: 'Fill the blank.', explanation: 'P20 a day looks small but compounds: 30 days makes about P600.',
        xp: 6, cardIndex: 0,
        extra: {
          sentence: 'P20 milk tea daily is about P600 a ___.',
          bank: [
            { id: 'bs-l02-tracking-expenses-q2-w1', text: 'month' },
            { id: 'bs-l02-tracking-expenses-q2-w2', text: 'day' },
            { id: 'bs-l02-tracking-expenses-q2-w3', text: 'year' },
            { id: 'bs-l02-tracking-expenses-q2-w4', text: 'week' },
          ],
          correctWordIds: ['bs-l02-tracking-expenses-q2-w1'],
        },
      }),
      q(BS, 'm1', 'bs-l02-tracking-expenses', 'bs-l02-tracking-expenses-q3', {
        topicId: 't-budgeting', learningObjective: 'Identify an expense tracker.', type: 'multiple_choice',
        prompt: 'What is an expense tracker?', explanation: 'A tracker is simply a list of what you actually spent.',
        xp: 6, cardIndex: 0,
        extra: {
          answers: [
            { id: 'bs-l02-tracking-expenses-q3-a0', text: 'A list of what you spent' },
            { id: 'bs-l02-tracking-expenses-q3-a1', text: 'A savings bank' },
            { id: 'bs-l02-tracking-expenses-q3-a2', text: 'A credit card' },
            { id: 'bs-l02-tracking-expenses-q3-a3', text: 'A shopping wish list' },
          ],
          correctAnswerId: 'bs-l02-tracking-expenses-q3-a0',
        },
      }),
      q(BS, 'm1', 'bs-l02-tracking-expenses', 'bs-l02-tracking-expenses-q4', {
        topicId: 't-budgeting', learningObjective: 'Judge what gets tracked.', type: 'swipe_cards',
        prompt: 'Track it or skip it? Sort them.', explanation: 'Anything you pay for gets tracked; free things do not cost money.',
        xp: 6, cardIndex: 1,
        extra: {
          leftLabel: 'Skip', rightLabel: 'Track',
          cards: [
            { id: 'bs-l02-tracking-expenses-q4-c1', text: 'P15 jeepney fare', correct: true },
            { id: 'bs-l02-tracking-expenses-q4-c2', text: 'Free office water', correct: false },
            { id: 'bs-l02-tracking-expenses-q4-c3', text: 'P25 load data', correct: true },
            { id: 'bs-l02-tracking-expenses-q4-c4', text: 'Air you breathe', correct: false },
            { id: 'bs-l02-tracking-expenses-q4-c5', text: 'P60 lunch', correct: true },
          ],
        },
      }),
      q(BS, 'm1', 'bs-l02-tracking-expenses', 'bs-l02-tracking-expenses-q5', {
        topicId: 't-budgeting', learningObjective: 'Convert habits to monthly cost.', type: 'match_pairs',
        prompt: 'Match each habit to its monthly cost.', explanation: 'Multiply the daily or weekly habit by the month - leaks get big fast.',
        xp: 6, cardIndex: 1,
        extra: {
          left: [
            { id: 'bs-l02-tracking-expenses-q5-l1', text: 'P40 snacks daily' },
            { id: 'bs-l02-tracking-expenses-q5-l2', text: 'P150 game weekly' },
            { id: 'bs-l02-tracking-expenses-q5-l3', text: 'P10 tips daily' },
          ],
          right: [
            { id: 'bs-l02-tracking-expenses-q5-r1', text: 'About P1,200 a month' },
            { id: 'bs-l02-tracking-expenses-q5-r2', text: 'About P600 a month' },
            { id: 'bs-l02-tracking-expenses-q5-r3', text: 'About P300 a month' },
          ],
          correctPairs: [
            { leftId: 'bs-l02-tracking-expenses-q5-l1', rightId: 'bs-l02-tracking-expenses-q5-r1' },
            { leftId: 'bs-l02-tracking-expenses-q5-l2', rightId: 'bs-l02-tracking-expenses-q5-r2' },
            { leftId: 'bs-l02-tracking-expenses-q5-l3', rightId: 'bs-l02-tracking-expenses-q5-r3' },
          ],
        },
      }),
      q(BS, 'm1', 'bs-l02-tracking-expenses', 'bs-l02-tracking-expenses-q6', {
        topicId: 't-budgeting', learningObjective: 'Advise a friend on tracking.', type: 'chat_reply',
        prompt: "Friend: 'I never know where my P1,000 goes. Help!'", explanation: 'One week of writing every spend reveals the leaks immediately.',
        xp: 6, cardIndex: 1,
        extra: {
          messages: [{ from: 'Bench', text: 'I never know where my P1,000 goes. Help!' }],
          options: [
            { id: 'bs-l02-tracking-expenses-q6-o1', text: 'Write every spend for 7 days' },
            { id: 'bs-l02-tracking-expenses-q6-o2', text: 'Just spend less, maybe' },
            { id: 'bs-l02-tracking-expenses-q6-o3', text: 'Find another job' },
          ],
          correctAnswerId: 'bs-l02-tracking-expenses-q6-o1',
          consequences: {
            'bs-l02-tracking-expenses-q6-o2': 'Vague advice changes nothing.',
            'bs-l02-tracking-expenses-q6-o3': 'More income without tracking still leaks.',
          },
        },
      }),
      q(BS, 'm1', 'bs-l02-tracking-expenses', 'bs-l02-tracking-expenses-q7', {
        topicId: 't-budgeting', learningObjective: 'Trim from tracked data.', type: 'scenario_choice',
        prompt: 'Week totals: fare P100, food P350, load P150, milk tea P200.',
        explanation: 'Cut the want, not the need - milk tea shrinks, fare and food stay.',
        xp: 6, cardIndex: 2,
        extra: {
          scenario: 'You tracked one week: fare P100, food P350, load P150, milk tea P200.',
          role: 'Balancing the week',
          answers: [
            { id: 'bs-l02-tracking-expenses-q7-a0', text: 'Cut milk tea to P100' },
            { id: 'bs-l02-tracking-expenses-q7-a1', text: 'Cut food to P100' },
            { id: 'bs-l02-tracking-expenses-q7-a2', text: 'Stop riding jeepneys' },
          ],
          correctAnswerId: 'bs-l02-tracking-expenses-q7-a0',
          consequences: {
            'bs-l02-tracking-expenses-q7-a0': 'Milk tea shrinks; fare and food stay.',
            'bs-l02-tracking-expenses-q7-a1': 'P100 a week for food is not realistic.',
            'bs-l02-tracking-expenses-q7-a2': 'No fare means no work or school.',
          },
        },
      }),
      q(BS, 'm1', 'bs-l02-tracking-expenses', 'bs-l02-tracking-expenses-q8', {
        topicId: 't-budgeting', learningObjective: 'Classify needs vs wants.', type: 'sort_buckets',
        prompt: 'Sort: need or want?', explanation: 'Needs keep you living and earning; wants are nice-to-haves.',
        xp: 6, cardIndex: 2,
        extra: {
          buckets: [
            { id: 'bs-l02-tracking-expenses-q8-b1', label: 'Need' },
            { id: 'bs-l02-tracking-expenses-q8-b2', label: 'Want' },
          ],
          items: [
            { id: 'bs-l02-tracking-expenses-q8-i1', text: 'Rice and eggs', bucketId: 'bs-l02-tracking-expenses-q8-b1' },
            { id: 'bs-l02-tracking-expenses-q8-i2', text: 'Halo-halo after lunch', bucketId: 'bs-l02-tracking-expenses-q8-b2' },
            { id: 'bs-l02-tracking-expenses-q8-i3', text: 'Jeepney to work', bucketId: 'bs-l02-tracking-expenses-q8-b1' },
            { id: 'bs-l02-tracking-expenses-q8-i4', text: 'Concert ticket', bucketId: 'bs-l02-tracking-expenses-q8-b2' },
          ],
        },
      }),
      q(BS, 'm1', 'bs-l02-tracking-expenses', 'bs-l02-tracking-expenses-q9', {
        topicId: 't-budgeting', learningObjective: 'Recall the tracking habit.', type: 'true_false',
        prompt: 'A one-week log shows your real habits.', explanation: 'Seven days of real numbers reveal the leaks you can cut.',
        xp: 6, cardIndex: 3, extra: { correctAnswer: true },
      }),
      q(BS, 'm1', 'bs-l02-tracking-expenses', 'bs-l02-tracking-expenses-q10', {
        topicId: 't-budgeting', learningObjective: 'Explain why tracking precedes budgeting.', type: 'multiple_choice',
        prompt: 'Why track before budgeting?', explanation: 'You cannot plan money you cannot see - tracking reveals real habits.',
        xp: 6, cardIndex: 3,
        extra: {
          answers: [
            { id: 'bs-l02-tracking-expenses-q10-a0', text: 'You see your real habits' },
            { id: 'bs-l02-tracking-expenses-q10-a1', text: 'It looks productive' },
            { id: 'bs-l02-tracking-expenses-q10-a2', text: 'Apps demand data' },
            { id: 'bs-l02-tracking-expenses-q10-a3', text: 'Banks require it' },
          ],
          correctAnswerId: 'bs-l02-tracking-expenses-q10-a0',
        },
      }),
    ],
  },

  'bs-l03-simple-monthly-budget': {
    cards: [
      { text: 'A simple monthly budget: list income, list needs, list wants, balance.', icon: 'calculator' },
      { text: 'The 50-30-20 rule: about half needs, some wants, a slice saved.', icon: 'pie-chart', example: 'P1,000: 500 needs, 300 wants, 200 save.' },
      { text: 'If money runs out, cut wants first - never the fare to work.', icon: 'trending-down' },
    ],
    questions: [
      q(BS, 'm1', 'bs-l03-simple-monthly-budget', 'bs-l03-simple-monthly-budget-q1', {
        topicId: 't-budgeting', learningObjective: 'Start a budget correctly.', type: 'multiple_choice',
        prompt: 'What comes first in a monthly budget?', explanation: 'Income is the ceiling - every plan starts from what actually arrives.',
        xp: 7, cardIndex: 0,
        extra: {
          answers: [
            { id: 'bs-l03-simple-monthly-budget-q1-a0', text: 'Your total income' },
            { id: 'bs-l03-simple-monthly-budget-q1-a1', text: 'Your wants list' },
            { id: 'bs-l03-simple-monthly-budget-q1-a2', text: 'Your debts only' },
            { id: 'bs-l03-simple-monthly-budget-q1-a3', text: "Your friends' budgets" },
          ],
          correctAnswerId: 'bs-l03-simple-monthly-budget-q1-a0',
        },
      }),
      q(BS, 'm1', 'bs-l03-simple-monthly-budget', 'bs-l03-simple-monthly-budget-q2', {
        topicId: 't-budgeting', learningObjective: 'Recall the 50-30-20 slices.', type: 'word_bank',
        prompt: 'Fill the blank.', explanation: 'Half needs, 30% wants, 20% savings - a simple starting split.',
        xp: 7, cardIndex: 0,
        extra: {
          sentence: '50-30-20: half for needs, 30% for ___, 20% saved.',
          bank: [
            { id: 'bs-l03-simple-monthly-budget-q2-w1', text: 'wants' },
            { id: 'bs-l03-simple-monthly-budget-q2-w2', text: 'taxes' },
            { id: 'bs-l03-simple-monthly-budget-q2-w3', text: 'rent' },
            { id: 'bs-l03-simple-monthly-budget-q2-w4', text: 'school' },
          ],
          correctWordIds: ['bs-l03-simple-monthly-budget-q2-w1'],
        },
      }),
      q(BS, 'm1', 'bs-l03-simple-monthly-budget', 'bs-l03-simple-monthly-budget-q3', {
        topicId: 't-budgeting', learningObjective: 'Apply 50-30-20 to P100.', type: 'allocate_budget',
        prompt: 'Split P100 the 50-30-20 way.', explanation: 'About half needs, a third wants, a fifth saved - tolerance is small.',
        xp: 7, cardIndex: 0,
        extra: {
          currencyLabel: '\u20b1',
          total: 100,
          tolerance: 3,
          categories: [
            { id: 'bs-l03-simple-monthly-budget-q3-cat1', label: 'Needs', min: 0, max: 100 },
            { id: 'bs-l03-simple-monthly-budget-q3-cat2', label: 'Wants', min: 0, max: 100 },
            { id: 'bs-l03-simple-monthly-budget-q3-cat3', label: 'Savings', min: 0, max: 100 },
          ],
          target: {
            'bs-l03-simple-monthly-budget-q3-cat1': [45, 55],
            'bs-l03-simple-monthly-budget-q3-cat2': [25, 35],
            'bs-l03-simple-monthly-budget-q3-cat3': [15, 25],
          },
        },
      }),
      q(BS, 'm1', 'bs-l03-simple-monthly-budget', 'bs-l03-simple-monthly-budget-q4', {
        topicId: 't-budgeting', learningObjective: 'Rank the slices by size.', type: 'true_false',
        prompt: 'In 50-30-20, savings gets the smallest slice.', explanation: '20% is the smallest of the three slices - but it always gets paid.',
        xp: 7, cardIndex: 1, extra: { correctAnswer: true },
      }),
      q(BS, 'm1', 'bs-l03-simple-monthly-budget', 'bs-l03-simple-monthly-budget-q5', {
        topicId: 't-budgeting', learningObjective: 'Advise on an unbalanced budget.', type: 'chat_reply',
        prompt: "Nanay: 'Our budget never balances by mid-month. What do we cut?'", explanation: 'Cut wants before needs - fare and food stay protected.',
        xp: 7, cardIndex: 1,
        extra: {
          messages: [{ from: 'Nanay Lita', text: 'Our budget never balances by mid-month. Ano puputulin natin?' }],
          options: [
            { id: 'bs-l03-simple-monthly-budget-q5-o1', text: 'Cut wants before needs' },
            { id: 'bs-l03-simple-monthly-budget-q5-o2', text: 'Cut food and fare first' },
            { id: 'bs-l03-simple-monthly-budget-q5-o3', text: 'Ignore it until next month' },
          ],
          correctAnswerId: 'bs-l03-simple-monthly-budget-q5-o1',
          consequences: {
            'bs-l03-simple-monthly-budget-q5-o2': 'Cutting needs breaks health and income first.',
            'bs-l03-simple-monthly-budget-q5-o3': 'Same plan, same hole, next month.',
          },
        },
      }),
      q(BS, 'm1', 'bs-l03-simple-monthly-budget', 'bs-l03-simple-monthly-budget-q6', {
        topicId: 't-budgeting', learningObjective: 'Rate budget moves.', type: 'swipe_cards',
        prompt: 'Balanced-budget move or not? Sort them.', explanation: 'Protect needs and savings; borrowing for wants is the opposite.',
        xp: 6, cardIndex: 1,
        extra: {
          leftLabel: 'Not a move', rightLabel: 'Good move',
          cards: [
            { id: 'bs-l03-simple-monthly-budget-q6-c1', text: 'Cut milk tea, keep fare', correct: true },
            { id: 'bs-l03-simple-monthly-budget-q6-c2', text: 'Skip rent to buy shoes', correct: false },
            { id: 'bs-l03-simple-monthly-budget-q6-c3', text: 'Cook adobo at home', correct: true },
            { id: 'bs-l03-simple-monthly-budget-q6-c4', text: 'Borrow for a concert', correct: false },
            { id: 'bs-l03-simple-monthly-budget-q6-c5', text: 'Set P100 weekly savings', correct: true },
          ],
        },
      }),
      q(BS, 'm1', 'bs-l03-simple-monthly-budget', 'bs-l03-simple-monthly-budget-q7', {
        topicId: 't-budgeting', learningObjective: 'Name what each slice buys.', type: 'match_pairs',
        prompt: 'Match each budget slice to its examples.', explanation: 'Needs keep life running; wants are treats; savings is future you.',
        xp: 7, cardIndex: 2,
        extra: {
          left: [
            { id: 'bs-l03-simple-monthly-budget-q7-l1', text: 'Needs' },
            { id: 'bs-l03-simple-monthly-budget-q7-l2', text: 'Wants' },
            { id: 'bs-l03-simple-monthly-budget-q7-l3', text: 'Savings' },
          ],
          right: [
            { id: 'bs-l03-simple-monthly-budget-q7-r1', text: 'Food, fare, rent' },
            { id: 'bs-l03-simple-monthly-budget-q7-r2', text: 'Milk tea, games' },
            { id: 'bs-l03-simple-monthly-budget-q7-r3', text: 'Future you' },
          ],
          correctPairs: [
            { leftId: 'bs-l03-simple-monthly-budget-q7-l1', rightId: 'bs-l03-simple-monthly-budget-q7-r1' },
            { leftId: 'bs-l03-simple-monthly-budget-q7-l2', rightId: 'bs-l03-simple-monthly-budget-q7-r2' },
            { leftId: 'bs-l03-simple-monthly-budget-q7-l3', rightId: 'bs-l03-simple-monthly-budget-q7-r3' },
          ],
        },
      }),
      q(BS, 'm1', 'bs-l03-simple-monthly-budget', 'bs-l03-simple-monthly-budget-q8', {
        topicId: 't-budgeting', learningObjective: 'Classify spending slices.', type: 'sort_buckets',
        prompt: 'Sort: need or want?', explanation: 'Uniform and medicine protect health and school; upgrades can wait.',
        xp: 7, cardIndex: 2,
        extra: {
          buckets: [
            { id: 'bs-l03-simple-monthly-budget-q8-b1', label: 'Need' },
            { id: 'bs-l03-simple-monthly-budget-q8-b2', label: 'Want' },
          ],
          items: [
            { id: 'bs-l03-simple-monthly-budget-q8-i1', text: 'School uniform', bucketId: 'bs-l03-simple-monthly-budget-q8-b1' },
            { id: 'bs-l03-simple-monthly-budget-q8-i2', text: 'Skin-care haul', bucketId: 'bs-l03-simple-monthly-budget-q8-b2' },
            { id: 'bs-l03-simple-monthly-budget-q8-i3', text: 'Medicine', bucketId: 'bs-l03-simple-monthly-budget-q8-b1' },
            { id: 'bs-l03-simple-monthly-budget-q8-i4', text: 'New phone (old one works)', bucketId: 'bs-l03-simple-monthly-budget-q8-b2' },
          ],
        },
      }),
      q(BS, 'm1', 'bs-l03-simple-monthly-budget', 'bs-l03-simple-monthly-budget-q9', {
        topicId: 't-budgeting', learningObjective: 'Choose the first cut.', type: 'multiple_choice',
        prompt: 'Money runs out early. Cut what first?', explanation: 'Wants absorb the squeeze; needs and fare keep life working.',
        xp: 7, cardIndex: 3,
        extra: {
          answers: [
            { id: 'bs-l03-simple-monthly-budget-q9-a0', text: 'Wants like milk tea' },
            { id: 'bs-l03-simple-monthly-budget-q9-a1', text: 'Fare to work' },
            { id: 'bs-l03-simple-monthly-budget-q9-a2', text: 'Rice and eggs' },
            { id: 'bs-l03-simple-monthly-budget-q9-a3', text: 'Savings, always' },
          ],
          correctAnswerId: 'bs-l03-simple-monthly-budget-q9-a0',
        },
      }),
      q(BS, 'm1', 'bs-l03-simple-monthly-budget', 'bs-l03-simple-monthly-budget-q10', {
        topicId: 't-budgeting', learningObjective: 'Spot an unbalanced split.', type: 'spot_the_issue',
        prompt: 'Tap what breaks this budget.', explanation: 'Wants above income share and zero savings break the 50-30-20 shape.',
        xp: 7, cardIndex: 3,
        extra: {
          chunks: [
            { id: 'bs-l03-simple-monthly-budget-q10-ch1', text: 'Income P1,000,', isIssue: false },
            { id: 'bs-l03-simple-monthly-budget-q10-ch2', text: 'needs P500,', isIssue: false },
            { id: 'bs-l03-simple-monthly-budget-q10-ch3', text: 'wants P700,', isIssue: true },
            { id: 'bs-l03-simple-monthly-budget-q10-ch4', text: 'savings P0.', isIssue: true },
          ],
        },
      }),
      q(BS, 'm1', 'bs-l03-simple-monthly-budget', 'bs-l03-simple-monthly-budget-q11', {
        topicId: 't-budgeting', learningObjective: 'Rebalance a tight budget.', type: 'scenario_choice',
        prompt: 'Income P1,000: needs P600, you want P300 fun and P200 savings.',
        explanation: 'Trimming the want keeps savings alive - both fit after the trim.',
        xp: 7, cardIndex: 3,
        extra: {
          scenario: 'Budget: income P1,000. Needs P600. You still want P300 fun and P200 savings.',
          role: 'Balancing the month',
          answers: [
            { id: 'bs-l03-simple-monthly-budget-q11-a0', text: 'Make fun P200, save P200' },
            { id: 'bs-l03-simple-monthly-budget-q11-a1', text: 'Borrow P100 from a friend' },
            { id: 'bs-l03-simple-monthly-budget-q11-a2', text: 'Drop savings to zero' },
          ],
          correctAnswerId: 'bs-l03-simple-monthly-budget-q11-a0',
          consequences: {
            'bs-l03-simple-monthly-budget-q11-a0': 'P600 + 200 + 200 = P1,000 - balanced.',
            'bs-l03-simple-monthly-budget-q11-a1': 'Borrowing covers overspending, never fixes it.',
            'bs-l03-simple-monthly-budget-q11-a2': 'Zero savings makes every emergency a crisis.',
          },
        },
      }),
    ],
  },
};

const GD = 'graphic-design-foundations';

const gdLessons = {
  'gd-l01-what-is-graphic-design': {
    cards: [
      { text: 'Graphic design sends a message using type, color, and space.', icon: 'color-palette' },
      { text: 'Clear first, pretty second: a poster must be read.', icon: 'eye' },
      { text: 'Every choice - font, color, spacing - sends a feeling.', icon: 'create', example: 'Red sale poster = urgent.' },
    ],
    questions: [
      q(GD, 'm1', 'gd-l01-what-is-graphic-design', 'gd-l01-what-is-graphic-design-q1', {
        topicId: 't-graphic-design', learningObjective: 'Define graphic design.', type: 'multiple_choice',
        prompt: 'What is graphic design?', explanation: 'It is communication made visual - not decoration for its own sake.',
        xp: 6, cardIndex: 0,
        extra: {
          answers: [
            { id: 'gd-l01-what-is-graphic-design-q1-a0', text: 'A message made visual' },
            { id: 'gd-l01-what-is-graphic-design-q1-a1', text: 'Random pretty art' },
            { id: 'gd-l01-what-is-graphic-design-q1-a2', text: 'Only logo making' },
            { id: 'gd-l01-what-is-graphic-design-q1-a3', text: 'Phone photography' },
          ],
          correctAnswerId: 'gd-l01-what-is-graphic-design-q1-a0',
        },
      }),
      q(GD, 'm1', 'gd-l01-what-is-graphic-design', 'gd-l01-what-is-graphic-design-q2', {
        topicId: 't-graphic-design', learningObjective: 'Rank clarity over beauty.', type: 'true_false',
        prompt: 'Good design puts clarity before beauty.', explanation: 'A beautiful poster nobody can read has failed at its one job.',
        xp: 6, cardIndex: 0, extra: { correctAnswer: true },
      }),
      q(GD, 'm1', 'gd-l01-what-is-graphic-design', 'gd-l01-what-is-graphic-design-q3', {
        topicId: 't-graphic-design', learningObjective: 'Rate design choices.', type: 'swipe_cards',
        prompt: 'Good design choice or not? Sort them.', explanation: 'Big titles, contrast and spacing help; font pile-ups hurt.',
        xp: 6, cardIndex: 0,
        extra: {
          leftLabel: 'Not a choice', rightLabel: 'Good choice',
          cards: [
            { id: 'gd-l01-what-is-graphic-design-q3-c1', text: 'One big clear title', correct: true },
            { id: 'gd-l01-what-is-graphic-design-q3-c2', text: 'Ten different fonts', correct: false },
            { id: 'gd-l01-what-is-graphic-design-q3-c3', text: 'High-contrast text', correct: true },
            { id: 'gd-l01-what-is-graphic-design-q3-c4', text: 'Yellow text on white', correct: false },
            { id: 'gd-l01-what-is-graphic-design-q3-c5', text: 'Space around the message', correct: true },
          ],
        },
      }),
      q(GD, 'm1', 'gd-l01-what-is-graphic-design', 'gd-l01-what-is-graphic-design-q4', {
        topicId: 't-graphic-design', learningObjective: 'Name the core elements.', type: 'match_pairs',
        prompt: 'Match each design element to its role.', explanation: 'Font is the letter style, color sets mood, space gives breathing room.',
        xp: 6, cardIndex: 1,
        extra: {
          left: [
            { id: 'gd-l01-what-is-graphic-design-q4-l1', text: 'Font' },
            { id: 'gd-l01-what-is-graphic-design-q4-l2', text: 'Color' },
            { id: 'gd-l01-what-is-graphic-design-q4-l3', text: 'Space' },
          ],
          right: [
            { id: 'gd-l01-what-is-graphic-design-q4-r1', text: 'The letter style' },
            { id: 'gd-l01-what-is-graphic-design-q4-r2', text: 'The mood setter' },
            { id: 'gd-l01-what-is-graphic-design-q4-r3', text: 'The breathing room' },
          ],
          correctPairs: [
            { leftId: 'gd-l01-what-is-graphic-design-q4-l1', rightId: 'gd-l01-what-is-graphic-design-q4-r1' },
            { leftId: 'gd-l01-what-is-graphic-design-q4-l2', rightId: 'gd-l01-what-is-graphic-design-q4-r2' },
            { leftId: 'gd-l01-what-is-graphic-design-q4-l3', rightId: 'gd-l01-what-is-graphic-design-q4-r3' },
          ],
        },
      }),
      q(GD, 'm1', 'gd-l01-what-is-graphic-design', 'gd-l01-what-is-graphic-design-q5', {
        topicId: 't-graphic-design', learningObjective: 'Define the designer goal.', type: 'word_bank',
        prompt: 'Fill the blank.', explanation: 'Every design choice exists to deliver the message to the viewer.',
        xp: 6, cardIndex: 1,
        extra: {
          sentence: 'Design sends a ___ to the viewer.',
          bank: [
            { id: 'gd-l01-what-is-graphic-design-q5-w1', text: 'message' },
            { id: 'gd-l01-what-is-graphic-design-q5-w2', text: 'price' },
            { id: 'gd-l01-what-is-graphic-design-q5-w3', text: 'shadow' },
            { id: 'gd-l01-what-is-graphic-design-q5-w4', text: 'frame' },
          ],
          correctWordIds: ['gd-l01-what-is-graphic-design-q5-w1'],
        },
      }),
      q(GD, 'm1', 'gd-l01-what-is-graphic-design', 'gd-l01-what-is-graphic-design-q6', {
        topicId: 't-graphic-design', learningObjective: 'Manage client font requests.', type: 'chat_reply',
        prompt: "Client: 'Make it maarte - all the fonts, all the colors!'", explanation: 'Two fonts and three colors keep it artistic AND readable.',
        xp: 6, cardIndex: 1,
        extra: {
          messages: [{ from: 'Client', text: 'Make the poster maarte - lahat ng fonts, lahat ng colors!' }],
          options: [
            { id: 'gd-l01-what-is-graphic-design-q6-o1', text: 'Keep two fonts, three colors' },
            { id: 'gd-l01-what-is-graphic-design-q6-o2', text: 'Add everything they said' },
            { id: 'gd-l01-what-is-graphic-design-q6-o3', text: 'Design it blind' },
          ],
          correctAnswerId: 'gd-l01-what-is-graphic-design-q6-o1',
          consequences: {
            'gd-l01-what-is-graphic-design-q6-o2': 'Ten fonts make a poster unreadable.',
            'gd-l01-what-is-graphic-design-q6-o3': 'Designing blind never ends well.',
          },
        },
      }),
      q(GD, 'm1', 'gd-l01-what-is-graphic-design', 'gd-l01-what-is-graphic-design-q7', {
        topicId: 't-graphic-design', learningObjective: 'Sort clear vs confusing choices.', type: 'sort_buckets',
        prompt: 'Sort: clear choice or confusing choice?', explanation: 'Restraint reads clearly; chaos and tiny walls of text confuse.',
        xp: 6, cardIndex: 2,
        extra: {
          buckets: [
            { id: 'gd-l01-what-is-graphic-design-q7-b1', label: 'Clear choice' },
            { id: 'gd-l01-what-is-graphic-design-q7-b2', label: 'Confusing choice' },
          ],
          items: [
            { id: 'gd-l01-what-is-graphic-design-q7-i1', text: 'Two fonts max', bucketId: 'gd-l01-what-is-graphic-design-q7-b1' },
            { id: 'gd-l01-what-is-graphic-design-q7-i2', text: 'Neon green text on red', bucketId: 'gd-l01-what-is-graphic-design-q7-b2' },
            { id: 'gd-l01-what-is-graphic-design-q7-i3', text: 'Centered title', bucketId: 'gd-l01-what-is-graphic-design-q7-b1' },
            { id: 'gd-l01-what-is-graphic-design-q7-i4', text: 'A wall of tiny text', bucketId: 'gd-l01-what-is-graphic-design-q7-b2' },
          ],
        },
      }),
      q(GD, 'm1', 'gd-l01-what-is-graphic-design', 'gd-l01-what-is-graphic-design-q8', {
        topicId: 't-graphic-design', learningObjective: 'Explain why space matters.', type: 'multiple_choice',
        prompt: 'Why does spacing matter?', explanation: 'Space separates ideas so the eye can rest and read.',
        xp: 6, cardIndex: 2,
        extra: {
          answers: [
            { id: 'gd-l01-what-is-graphic-design-q8-a0', text: 'It lets ideas breathe' },
            { id: 'gd-l01-what-is-graphic-design-q8-a1', text: 'It fills the page' },
            { id: 'gd-l01-what-is-graphic-design-q8-a2', text: 'It hides mistakes' },
            { id: 'gd-l01-what-is-graphic-design-q8-a3', text: 'It prints faster' },
          ],
          correctAnswerId: 'gd-l01-what-is-graphic-design-q8-a0',
        },
      }),
      q(GD, 'm1', 'gd-l01-what-is-graphic-design', 'gd-l01-what-is-graphic-design-q9', {
        topicId: 't-graphic-design', learningObjective: 'Spot unreadable poster parts.', type: 'spot_the_issue',
        prompt: 'Tap the unreadable parts of this poster.', explanation: 'Tiny script fonts and busy backgrounds bury the sale message.',
        xp: 6, cardIndex: 3,
        extra: {
          chunks: [
            { id: 'gd-l01-what-is-graphic-design-q9-ch1', text: 'SALE 50% OFF', isIssue: false },
            { id: 'gd-l01-what-is-graphic-design-q9-ch2', text: 'in tiny gray script font,', isIssue: true },
            { id: 'gd-l01-what-is-graphic-design-q9-ch3', text: 'on a busy photo background,', isIssue: true },
            { id: 'gd-l01-what-is-graphic-design-q9-ch4', text: 'plus five emojis.', isIssue: true },
          ],
        },
      }),
      q(GD, 'm1', 'gd-l01-what-is-graphic-design', 'gd-l01-what-is-graphic-design-q10', {
        topicId: 't-graphic-design', learningObjective: 'Fix a failing poster.', type: 'scenario_choice',
        prompt: 'Your store poster got no buyers - the text is too small.',
        explanation: 'Bigger title, fewer words - readability brings the buyers back.',
        xp: 6, cardIndex: 3,
        extra: {
          scenario: 'Your sari-sari store poster got no buyers - the text is too small.',
          role: 'You are the designer',
          answers: [
            { id: 'gd-l01-what-is-graphic-design-q10-a0', text: 'Bigger title, fewer words' },
            { id: 'gd-l01-what-is-graphic-design-q10-a1', text: 'List more products' },
            { id: 'gd-l01-what-is-graphic-design-q10-a2', text: 'Print smaller to save ink' },
          ],
          correctAnswerId: 'gd-l01-what-is-graphic-design-q10-a0',
          consequences: {
            'gd-l01-what-is-graphic-design-q10-a0': 'Big and short reads from across the street.',
            'gd-l01-what-is-graphic-design-q10-a1': 'More listings make the text smaller still.',
            'gd-l01-what-is-graphic-design-q10-a2': 'Smaller print fixes nothing.',
          },
        },
      }),
    ],
  },

  'gd-l02-visual-hierarchy': {
    cards: [
      { text: 'Hierarchy guides the eye: read this first, then this, then that.', icon: 'layers' },
      { text: 'Make the most important thing the biggest thing.', icon: 'sparkles', example: 'Title huge, details small.' },
      { text: 'One clear focal point beats five competing boxes.', icon: 'bulb' },
    ],
    questions: [
      q(GD, 'm1', 'gd-l02-visual-hierarchy', 'gd-l02-visual-hierarchy-q1', {
        topicId: 't-graphic-design', learningObjective: 'Define visual hierarchy.', type: 'multiple_choice',
        prompt: 'What does visual hierarchy do?', explanation: 'It orders attention: first thing, second thing, last thing.',
        xp: 6, cardIndex: 0,
        extra: {
          answers: [
            { id: 'gd-l02-visual-hierarchy-q1-a0', text: 'Guides the eye in order' },
            { id: 'gd-l02-visual-hierarchy-q1-a1', text: 'Hides the message' },
            { id: 'gd-l02-visual-hierarchy-q1-a2', text: 'Adds random colors' },
            { id: 'gd-l02-visual-hierarchy-q1-a3', text: 'Speeds up printing' },
          ],
          correctAnswerId: 'gd-l02-visual-hierarchy-q1-a0',
        },
      }),
      q(GD, 'm1', 'gd-l02-visual-hierarchy', 'gd-l02-visual-hierarchy-q2', {
        topicId: 't-graphic-design', learningObjective: 'Recall the size rule.', type: 'true_false',
        prompt: 'The most important item should be the biggest.', explanation: 'Size is the loudest hierarchy signal you have.',
        xp: 6, cardIndex: 0, extra: { correctAnswer: true },
      }),
      q(GD, 'm1', 'gd-l02-visual-hierarchy', 'gd-l02-visual-hierarchy-q3', {
        topicId: 't-graphic-design', learningObjective: 'Rank the hierarchy levels.', type: 'match_pairs',
        prompt: 'Match each level to its look.', explanation: 'Titles shout, details talk, footers whisper.',
        xp: 6, cardIndex: 0,
        extra: {
          left: [
            { id: 'gd-l02-visual-hierarchy-q3-l1', text: 'Title' },
            { id: 'gd-l02-visual-hierarchy-q3-l2', text: 'Details' },
            { id: 'gd-l02-visual-hierarchy-q3-l3', text: 'Footer' },
          ],
          right: [
            { id: 'gd-l02-visual-hierarchy-q3-r1', text: 'Biggest, boldest' },
            { id: 'gd-l02-visual-hierarchy-q3-r2', text: 'Small, calm' },
            { id: 'gd-l02-visual-hierarchy-q3-r3', text: 'Tiny, muted' },
          ],
          correctPairs: [
            { leftId: 'gd-l02-visual-hierarchy-q3-l1', rightId: 'gd-l02-visual-hierarchy-q3-r1' },
            { leftId: 'gd-l02-visual-hierarchy-q3-l2', rightId: 'gd-l02-visual-hierarchy-q3-r2' },
            { leftId: 'gd-l02-visual-hierarchy-q3-l3', rightId: 'gd-l02-visual-hierarchy-q3-r3' },
          ],
        },
      }),
      q(GD, 'm1', 'gd-l02-visual-hierarchy', 'gd-l02-visual-hierarchy-q4', {
        topicId: 't-graphic-design', learningObjective: 'Rate hierarchy strength.', type: 'swipe_cards',
        prompt: 'Strong hierarchy or not? Sort them.', explanation: 'One hero, numbered flow and clear order work; equal boxes compete.',
        xp: 6, cardIndex: 1,
        extra: {
          leftLabel: 'Weak', rightLabel: 'Strong',
          cards: [
            { id: 'gd-l02-visual-hierarchy-q4-c1', text: 'One huge headline', correct: true },
            { id: 'gd-l02-visual-hierarchy-q4-c2', text: 'Six equal boxes', correct: false },
            { id: 'gd-l02-visual-hierarchy-q4-c3', text: 'Numbered steps list', correct: true },
            { id: 'gd-l02-visual-hierarchy-q4-c4', text: 'Everything in bold', correct: false },
            { id: 'gd-l02-visual-hierarchy-q4-c5', text: 'Clear top-to-bottom flow', correct: true },
          ],
        },
      }),
      q(GD, 'm1', 'gd-l02-visual-hierarchy', 'gd-l02-visual-hierarchy-q5', {
        topicId: 't-graphic-design', learningObjective: 'Name the focal point idea.', type: 'word_bank',
        prompt: 'Fill the blank.', explanation: 'One focal point anchors the eye; competing points scatter it.',
        xp: 6, cardIndex: 1,
        extra: {
          sentence: 'A poster needs one clear ___ point.',
          bank: [
            { id: 'gd-l02-visual-hierarchy-q5-w1', text: 'focal' },
            { id: 'gd-l02-visual-hierarchy-q5-w2', text: 'color' },
            { id: 'gd-l02-visual-hierarchy-q5-w3', text: 'extra' },
            { id: 'gd-l02-visual-hierarchy-q5-w4', text: 'random' },
          ],
          correctWordIds: ['gd-l02-visual-hierarchy-q5-w1'],
        },
      }),
      q(GD, 'm1', 'gd-l02-visual-hierarchy', 'gd-l02-visual-hierarchy-q6', {
        topicId: 't-graphic-design', learningObjective: 'Coach a teammate on priority.', type: 'chat_reply',
        prompt: "Teammate: 'Everything looks equal - walang priority!'", explanation: 'Choose the hero message and enlarge it; bolding everything flattens hierarchy.',
        xp: 6, cardIndex: 1,
        extra: {
          messages: [{ from: 'Ella', text: 'Everything looks equal - walang priority!' }],
          options: [
            { id: 'gd-l02-visual-hierarchy-q6-o1', text: 'Pick one hero, enlarge it' },
            { id: 'gd-l02-visual-hierarchy-q6-o2', text: 'Bold all the text' },
            { id: 'gd-l02-visual-hierarchy-q6-o3', text: 'Add more boxes' },
          ],
          correctAnswerId: 'gd-l02-visual-hierarchy-q6-o1',
          consequences: {
            'gd-l02-visual-hierarchy-q6-o2': 'All-bold means nothing is bold.',
            'gd-l02-visual-hierarchy-q6-o3': 'More boxes add more competition.',
          },
        },
      }),
      q(GD, 'm1', 'gd-l02-visual-hierarchy', 'gd-l02-visual-hierarchy-q7', {
        topicId: 't-graphic-design', learningObjective: 'Resolve competing elements.', type: 'scenario_choice',
        prompt: 'Event poster: the date and the DJ name fight for attention.',
        explanation: 'Decide the main message first; everything else steps down a level.',
        xp: 6, cardIndex: 2,
        extra: {
          scenario: 'Your event poster: the date and the DJ name fight for attention.',
          role: 'You are the designer',
          answers: [
            { id: 'gd-l02-visual-hierarchy-q7-a0', text: 'Pick the main message first' },
            { id: 'gd-l02-visual-hierarchy-q7-a1', text: 'Make both huge' },
            { id: 'gd-l02-visual-hierarchy-q7-a2', text: 'Add a third element' },
          ],
          correctAnswerId: 'gd-l02-visual-hierarchy-q7-a0',
          consequences: {
            'gd-l02-visual-hierarchy-q7-a0': 'One hero message; everything else steps down.',
            'gd-l02-visual-hierarchy-q7-a1': 'Two heroes cancel each other out.',
            'gd-l02-visual-hierarchy-q7-a2': 'A third fighter makes it worse.',
          },
        },
      }),
      q(GD, 'm1', 'gd-l02-visual-hierarchy', 'gd-l02-visual-hierarchy-q8', {
        topicId: 't-graphic-design', learningObjective: 'Recognize clear hierarchy.', type: 'multiple_choice',
        prompt: 'Which shows clear hierarchy?', explanation: 'Big title, small details - the classic readable order.',
        xp: 6, cardIndex: 2,
        extra: {
          answers: [
            { id: 'gd-l02-visual-hierarchy-q8-a0', text: 'Big title, small details' },
            { id: 'gd-l02-visual-hierarchy-q8-a1', text: 'All caps everywhere' },
            { id: 'gd-l02-visual-hierarchy-q8-a2', text: 'Seven neon colors' },
            { id: 'gd-l02-visual-hierarchy-q8-a3', text: 'Upside-down text' },
          ],
          correctAnswerId: 'gd-l02-visual-hierarchy-q8-a0',
        },
      }),
      q(GD, 'm1', 'gd-l02-visual-hierarchy', 'gd-l02-visual-hierarchy-q9', {
        topicId: 't-graphic-design', learningObjective: 'Spot hierarchy mistakes.', type: 'spot_the_issue',
        prompt: 'Tap the hierarchy mistakes in this poster.', explanation: 'The title should lead - a small title at the bottom hides it.',
        xp: 6, cardIndex: 3,
        extra: {
          chunks: [
            { id: 'gd-l02-visual-hierarchy-q9-ch1', text: 'Poster:', isIssue: false },
            { id: 'gd-l02-visual-hierarchy-q9-ch2', text: 'small title at the bottom,', isIssue: true },
            { id: 'gd-l02-visual-hierarchy-q9-ch3', text: 'giant QR code center,', isIssue: true },
            { id: 'gd-l02-visual-hierarchy-q9-ch4', text: 'clear price tag.', isIssue: false },
          ],
        },
      }),
      q(GD, 'm1', 'gd-l02-visual-hierarchy', 'gd-l02-visual-hierarchy-q10', {
        topicId: 't-graphic-design', learningObjective: 'Recall the focal-point count.', type: 'true_false',
        prompt: 'Five competing focal points help the viewer.', explanation: 'Five focal points scatter attention - one focal point leads.',
        xp: 6, cardIndex: 3, extra: { correctAnswer: false },
      }),
    ],
  },

  'gd-l03-using-contrast': {
    cards: [
      { text: 'Contrast is difference: big vs small, dark vs light, rough vs smooth.', icon: 'swap-horizontal' },
      { text: 'Strong contrast makes words readable and key parts pop.', icon: 'eye', example: 'White text on navy works.' },
      { text: 'Low contrast hides messages: gray on gray, yellow on white.', icon: 'alert-circle' },
    ],
    questions: [
      q(GD, 'm1', 'gd-l03-using-contrast', 'gd-l03-using-contrast-q1', {
        topicId: 't-graphic-design', learningObjective: 'Define contrast.', type: 'multiple_choice',
        prompt: 'What is contrast in design?', explanation: 'Contrast is clear difference - it separates and emphasizes elements.',
        xp: 7, cardIndex: 0,
        extra: {
          answers: [
            { id: 'gd-l03-using-contrast-q1-a0', text: 'Clear difference between elements' },
            { id: 'gd-l03-using-contrast-q1-a1', text: 'Same colors everywhere' },
            { id: 'gd-l03-using-contrast-q1-a2', text: 'Random noise' },
            { id: 'gd-l03-using-contrast-q1-a3', text: 'Thicker paper' },
          ],
          correctAnswerId: 'gd-l03-using-contrast-q1-a0',
        },
      }),
      q(GD, 'm1', 'gd-l03-using-contrast', 'gd-l03-using-contrast-q2', {
        topicId: 't-graphic-design', learningObjective: 'Compare contrast visually.', type: 'visual_compare',
        prompt: 'Which poster is readable outdoors?', explanation: 'Dark text on light background survives glare; low contrast melts.',
        xp: 7, cardIndex: 0,
        extra: {
          options: [
            {
              id: 'gd-l03-using-contrast-q2-o1',
              label: 'Poster A',
              spec: { layout: 'poster', bg: '#3a3f6b', fg: '#fff6e6', accent: '#f2c14e', title: 'BARANGAY FIESTA', body: 'Saturday 6 PM', contrast: 'high' },
            },
            {
              id: 'gd-l03-using-contrast-q2-o2',
              label: 'Poster B',
              spec: { layout: 'poster', bg: '#8f8a94', fg: '#c9c4c8', accent: '#e3b9a0', title: 'BARANGAY FIESTA', body: 'Saturday 6 PM', contrast: 'low' },
            },
          ],
          correctAnswerId: 'gd-l03-using-contrast-q2-o1',
        },
      }),
      q(GD, 'm1', 'gd-l03-using-contrast', 'gd-l03-using-contrast-q3', {
        topicId: 't-graphic-design', learningObjective: 'Rate readable pairings.', type: 'swipe_cards',
        prompt: 'Readable pairing or not? Sort them.', explanation: 'Dark-on-light and high-contrast pairs read; tone-on-tone pairs hide.',
        xp: 7, cardIndex: 0,
        extra: {
          leftLabel: 'Hard to read', rightLabel: 'Readable',
          cards: [
            { id: 'gd-l03-using-contrast-q3-c1', text: 'White text on navy', correct: true },
            { id: 'gd-l03-using-contrast-q3-c2', text: 'Yellow text on white', correct: false },
            { id: 'gd-l03-using-contrast-q3-c3', text: 'Black on light gray', correct: true },
            { id: 'gd-l03-using-contrast-q3-c4', text: 'Gray on gray', correct: false },
            { id: 'gd-l03-using-contrast-q3-c5', text: 'Dark text on cream', correct: true },
          ],
        },
      }),
      q(GD, 'm1', 'gd-l03-using-contrast', 'gd-l03-using-contrast-q4', {
        topicId: 't-graphic-design', learningObjective: 'Recall who contrast helps.', type: 'true_false',
        prompt: 'Contrast also helps older readers.', explanation: 'Aging eyes lose contrast sensitivity first - contrast is accessibility.',
        xp: 7, cardIndex: 1, extra: { correctAnswer: true },
      }),
      q(GD, 'm1', 'gd-l03-using-contrast', 'gd-l03-using-contrast-q5', {
        topicId: 't-graphic-design', learningObjective: 'Offer a better contrast sample.', type: 'chat_reply',
        prompt: "Client: 'I want light pink text on white - classy diba?'", explanation: 'Show a darker pink sample next to theirs - proof beats arguing.',
        xp: 7, cardIndex: 1,
        extra: {
          messages: [{ from: 'Client', text: 'I want light pink text on white. Classy diba?' }],
          options: [
            { id: 'gd-l03-using-contrast-q5-o1', text: 'Show a darker pink sample' },
            { id: 'gd-l03-using-contrast-q5-o2', text: 'Do exactly as asked' },
            { id: 'gd-l03-using-contrast-q5-o3', text: 'Say nothing, print it' },
          ],
          correctAnswerId: 'gd-l03-using-contrast-q5-o1',
          consequences: {
            'gd-l03-using-contrast-q5-o2': 'Unreadable print costs the client money.',
            'gd-l03-using-contrast-q5-o3': 'Silence is not a design process.',
          },
        },
      }),
      q(GD, 'm1', 'gd-l03-using-contrast', 'gd-l03-using-contrast-q6', {
        topicId: 't-graphic-design', learningObjective: 'Match contrast roles.', type: 'match_pairs',
        prompt: 'Match each element to its contrast partner.', explanation: 'Dark needs light, big needs small, bright needs muted - pairs create contrast.',
        xp: 7, cardIndex: 1,
        extra: {
          left: [
            { id: 'gd-l03-using-contrast-q6-l1', text: 'Dark text' },
            { id: 'gd-l03-using-contrast-q6-l2', text: 'Big headline' },
            { id: 'gd-l03-using-contrast-q6-l3', text: 'Bright accent' },
          ],
          right: [
            { id: 'gd-l03-using-contrast-q6-r1', text: 'Light background' },
            { id: 'gd-l03-using-contrast-q6-r2', text: 'Small body text' },
            { id: 'gd-l03-using-contrast-q6-r3', text: 'Muted background' },
          ],
          correctPairs: [
            { leftId: 'gd-l03-using-contrast-q6-l1', rightId: 'gd-l03-using-contrast-q6-r1' },
            { leftId: 'gd-l03-using-contrast-q6-l2', rightId: 'gd-l03-using-contrast-q6-r2' },
            { leftId: 'gd-l03-using-contrast-q6-l3', rightId: 'gd-l03-using-contrast-q6-r3' },
          ],
        },
      }),
      q(GD, 'm1', 'gd-l03-using-contrast', 'gd-l03-using-contrast-q7', {
        topicId: 't-graphic-design', learningObjective: 'Explain low contrast harm.', type: 'word_bank',
        prompt: 'Fill the blank.', explanation: 'Low contrast camouflages the message - the eye simply skips it.',
        xp: 7, cardIndex: 2,
        extra: {
          sentence: 'Low contrast ___ the message.',
          bank: [
            { id: 'gd-l03-using-contrast-q7-w1', text: 'hides' },
            { id: 'gd-l03-using-contrast-q7-w2', text: 'boosts' },
            { id: 'gd-l03-using-contrast-q7-w3', text: 'sells' },
            { id: 'gd-l03-using-contrast-q7-w4', text: 'prints' },
          ],
          correctWordIds: ['gd-l03-using-contrast-q7-w1'],
        },
      }),
      q(GD, 'm1', 'gd-l03-using-contrast', 'gd-l03-using-contrast-q8', {
        topicId: 't-graphic-design', learningObjective: 'Pick the strongest pairing.', type: 'multiple_choice',
        prompt: 'Which pairing has strong contrast?', explanation: 'Black on white is the maximum contrast pair - always readable.',
        xp: 7, cardIndex: 2,
        extra: {
          answers: [
            { id: 'gd-l03-using-contrast-q8-a0', text: 'Black on white' },
            { id: 'gd-l03-using-contrast-q8-a1', text: 'Gray on gray' },
            { id: 'gd-l03-using-contrast-q8-a2', text: 'Yellow on cream' },
            { id: 'gd-l03-using-contrast-q8-a3', text: 'Red on orange' },
          ],
          correctAnswerId: 'gd-l03-using-contrast-q8-a0',
        },
      }),
      q(GD, 'm1', 'gd-l03-using-contrast', 'gd-l03-using-contrast-q9', {
        topicId: 't-graphic-design', learningObjective: 'Sort readable vs unreadable.', type: 'sort_buckets',
        prompt: 'Sort: readable or hard to read?', explanation: 'Dark-on-light reads; neon-on-neon and tone-on-tone do not.',
        xp: 7, cardIndex: 3,
        extra: {
          buckets: [
            { id: 'gd-l03-using-contrast-q9-b1', label: 'Readable' },
            { id: 'gd-l03-using-contrast-q9-b2', label: 'Hard to read' },
          ],
          items: [
            { id: 'gd-l03-using-contrast-q9-i1', text: 'Navy text on white', bucketId: 'gd-l03-using-contrast-q9-b1' },
            { id: 'gd-l03-using-contrast-q9-i2', text: 'Neon green on yellow', bucketId: 'gd-l03-using-contrast-q9-b2' },
            { id: 'gd-l03-using-contrast-q9-i3', text: 'Black on beige', bucketId: 'gd-l03-using-contrast-q9-b1' },
            { id: 'gd-l03-using-contrast-q9-i4', text: 'Light blue on white', bucketId: 'gd-l03-using-contrast-q9-b2' },
          ],
        },
      }),
      q(GD, 'm1', 'gd-l03-using-contrast', 'gd-l03-using-contrast-q10', {
        topicId: 't-graphic-design', learningObjective: 'Spot contrast failures.', type: 'spot_the_issue',
        prompt: 'Tap the contrast problems in this menu.', explanation: 'Six-point light-gray prices and white-on-white zones are unreadable.',
        xp: 7, cardIndex: 3,
        extra: {
          chunks: [
            { id: 'gd-l03-using-contrast-q10-ch1', text: 'Menu:', isIssue: false },
            { id: 'gd-l03-using-contrast-q10-ch2', text: 'P45 silog in bold black,', isIssue: false },
            { id: 'gd-l03-using-contrast-q10-ch3', text: 'prices in 6pt light gray,', isIssue: true },
            { id: 'gd-l03-using-contrast-q10-ch4', text: 'white text on white.', isIssue: true },
          ],
        },
      }),
      q(GD, 'm1', 'gd-l03-using-contrast', 'gd-l03-using-contrast-q11', {
        topicId: 't-graphic-design', learningObjective: 'Fix sun-faded ads.', type: 'scenario_choice',
        prompt: 'Your tarpaulin fades at noon - light text washes out.',
        explanation: 'Darker, thicker text survives glare; reprinting the same fails again.',
        xp: 7, cardIndex: 3,
        extra: {
          scenario: 'Your tarpaulin ad fades under noontime sun; light text washes out.',
          role: 'You are the designer',
          answers: [
            { id: 'gd-l03-using-contrast-q11-a0', text: 'Darker text, thicker weight' },
            { id: 'gd-l03-using-contrast-q11-a1', text: 'Print the same again' },
            { id: 'gd-l03-using-contrast-q11-a2', text: 'Shrink the text' },
          ],
          correctAnswerId: 'gd-l03-using-contrast-q11-a0',
          consequences: {
            'gd-l03-using-contrast-q11-a0': 'Dark, thick text survives the noontime glare.',
            'gd-l03-using-contrast-q11-a1': 'Same file, same washout.',
            'gd-l03-using-contrast-q11-a2': 'Smaller text fades just as fast.',
          },
        },
      }),
    ],
  },
};

// ---------------------------------------------------------------------------
// Python: keep every question + id; shorten long explanations, add cards and
// cardIndex, reorder l01 to avoid two multiple_choice in a row.
// ---------------------------------------------------------------------------

const pythonExplanationFixes = {
  'l01-q2': 'A program is a list of instructions the computer follows from top to bottom.',
  'l01-q3': 'Python was designed to be readable, so beginners focus on ideas, not strange symbols.',
  'l01-q4': 'print("Hi") is valid: name, brackets, quoted text. The others miss brackets or quotes.',
  'l01-what-is-python-xu1': 'Variables store values and print() shows them. = stores a value; quotes make text.',
  'l01-what-is-python-xt1': 'Lines run strictly top to bottom, so the output is A, then B, then C.',
  'l01-what-is-python-xq1': 'Python runs one line at a time, top to bottom, so variables must exist before use.',
  'l02-q1': 'Text needs quotes, values go inside brackets: print("Hi"). Square brackets and write() are wrong here.',
  'l02-q2': 'print() joins values with a space; 2 + 3 is calculated first and prints as 5.',
  'l02-q4': 'World is text, so it needs quotes. Without quotes Python looks for a variable named World.',
  'l02-q5': 'Every print() ends with a new line, so C appears on its own row.',
  'l02-using-print-xa1': 'Each print shows the value stored at that moment, so the text changes after msg updates.',
  'l02-using-print-xc1': 'Wrap text in quotes, so the blank needs "Kodumi rocks". Without quotes Python sees a variable name.',
  'l02-using-print-xq1': 'Quotes make "2 + 3" plain text, so it prints as written instead of 5.',
  'l03-q2': 'Starting with # makes the line a comment, so Python skips it. // and -- cause errors.',
  'l03-q3': 'The # turns the whole line into a comment. Delete the # and the line prints Hi.',
  'l03-q4': 'A comment can fill a line or follow code; Python ignores everything from # onward.',
  'l03-comments-xt1': 'Line 2 starts with #, so Python skips it. Only lines 1 and 3 print.',
};

const pythonMatchPairPrompts = {
  'l01-q4': 'Match each line to its result.',
  'l02-q4': 'Match each print to its output.',
  'l03-q4': 'Match each comment style to its effect.',
};

const pythonCards = {
  'l01-what-is-python': [
    { text: 'Python is a friendly coding language used for apps, AI, and automation.', icon: 'code-slash' },
    { text: 'You write short commands; Python runs them top to bottom.', icon: 'terminal' },
    { text: 'print() shows text on the screen - your first tool.', icon: 'chatbox', example: "print('Kumusta!') shows: Kumusta!" },
    { text: 'You will write, predict, trace, and arrange real code in lessons.', icon: 'build' },
  ],
  'l02-using-print': [
    { text: 'print() writes anything you give it onto the screen.', icon: 'chatbox' },
    { text: 'Text needs quotes: print(\'Kumusta\'). Numbers do not.', icon: 'terminal', example: 'print(2 + 3) shows 5.' },
    { text: 'You can print several things by separating them with commas.', icon: 'swap-horizontal' },
    { text: 'Predict-then-run beats memorizing: guess, check, adjust.', icon: 'repeat' },
  ],
  'l03-comments': [
    { text: 'Comments are notes for humans. Python ignores them completely.', icon: 'pencil' },
    { text: 'Start a comment with #. Everything after # on that line is skipped.', icon: 'terminal', example: '# total price with discount' },
    { text: 'Good comments explain why the code exists, not what it does.', icon: 'bulb' },
    { text: 'Use comments to plan, to leave reminders, and to help teammates.', icon: 'people' },
  ],
};

/** Even cardIndex distribution for python lessons (n questions across 4 cards). */
function distribute(n, cards) {
  const out = [];
  let remaining = n;
  for (let c = 0; c < cards; c++) {
    const take = Math.ceil(remaining / (cards - c));
    for (let i = 0; i < take; i++) out.push(c);
    remaining -= take;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Apply
// ---------------------------------------------------------------------------

function writeCourse(id, lessonsPatch) {
  const file = join(coursesDir, `${id}.json`);
  const course = JSON.parse(readFileSync(file, 'utf8'));
  for (const [lessonId, patch] of Object.entries(lessonsPatch)) {
    const lesson = course.lessons.find((l) => l.id === lessonId);
    if (!lesson) throw new Error(`lesson ${lessonId} not found in ${id}`);
    lesson.intro.cards = patch.cards;
    lesson.questions = patch.questions;
  }
  writeFileSync(file, JSON.stringify(course, null, 2) + '\n', 'utf8');
  console.log(`rewrote ${id}: ${Object.keys(lessonsPatch).length} lessons`);
}

writeCourse(PM, pmLessons);
writeCourse(BS, bsLessons);
writeCourse(GD, gdLessons);

// Python: additive cards + cardIndex + explanation fixes + l01 reorder.
{
  const file = join(coursesDir, 'python-foundations.json');
  const course = JSON.parse(readFileSync(file, 'utf8'));
  for (const lesson of course.lessons.slice(0, 3)) {
    const cards = pythonCards[lesson.id];
    lesson.intro.cards = cards;
    const distribution = distribute(lesson.questions.length, cards.length);
    lesson.questions.forEach((question, index) => {
      question.cardIndex = distribution[index];
      if (pythonExplanationFixes[question.id]) {
        question.explanation = pythonExplanationFixes[question.id];
      }
      if (pythonMatchPairPrompts[question.id]) {
        question.prompt = pythonMatchPairPrompts[question.id];
      }
    });
    if (lesson.id === 'l01-what-is-python') {
      // Move the scenario between the two adjacent multiple_choice questions.
      const from = lesson.questions.findIndex((question) => question.id === 'l01-q3');
      const [scenario] = lesson.questions.splice(from, 1);
      lesson.questions.splice(1, 0, scenario);
    }
  }
  writeFileSync(file, JSON.stringify(course, null, 2) + '\n', 'utf8');
  console.log('patched python-foundations: 3 lessons (cards, cardIndex, explanations, l01 order)');
}

console.log('pilot rewrite complete');
