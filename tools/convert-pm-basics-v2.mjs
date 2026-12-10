#!/usr/bin/env node
/**
 * One-time course conversion: project-management-basics -> contentVersion 2
 * (Duolingo-style lesson format).
 *
 * - Word-limit fixes for the 16 hard-limit violations (hand-rewritten).
 * - XP rescale to the documented per-type values so per-lesson XP stays on
 *   target with 8 exercises (mc 8, tf 6, wb 8, pairs/scen/steps/sort/visual 10,
 *   allocate 10, mini 12).
 * - Appends q6/q7/q8 to the 10 existing lessons (true_false / word_bank mix).
 * - Adds the third module m1..m3 pattern: m3 "Closing Well and Growing" with
 *   FOUR lessons (4 x 3 multiple_choice keeps the module exam's 10-question
 *   bank exam-legal), each lesson 8 exercises, module exam (10 q), and the
 *   course exam pool extended by the new lessons (blueprint stays 15).
 * - Marks contentVersion: 2.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const path = join(root, 'data', 'courses', 'project-management-basics.json');
const course = JSON.parse(readFileSync(path, 'utf8'));

// ---------------------------------------------------------------------------
// 1. Hard-limit rewrites (prompt <= 28w, answers <= 14w) - hand-edited.
// ---------------------------------------------------------------------------
const REWRITES = {
  'pm-l01-what-is-a-project-q1': { a2: 'Temporary work with a planned end and a unique result' },
  'pm-l02-goals-and-success-criteria-q1': { a1: 'The goal is the outcome; the criterion proves you reached it' },
  'pm-l02-goals-and-success-criteria-q2': { a3: 'Submit by Friday with a grade of 90 percent' },
  'pm-l02-goals-and-success-criteria-q3': { a0: 'Mural completed, council-approved and done by June 15' },
  'pm-l02-goals-and-success-criteria-q5': { a1: 'Shop live by the first, thirty paid orders, two-day shipping' },
  'pm-l03-scope-and-deliverables-q4': { a3: 'Say it is out of scope, then discuss cost and time first' },
  'pm-l03-scope-and-deliverables-q5': { a0: 'Extra work slips in without adjusting time, budget or people' },
  'pm-l05-breaking-work-into-tasks-q1': { a2: 'Small, clearly described, assignable to one person, easy to check' },
  'pm-l05-breaking-work-into-tasks-q4': { a1: 'Split it into outline, slides and rehearsing' },
  'pm-l05-breaking-work-into-tasks-q5': { a3: 'Too big or vague; break it into concrete steps' },
  'pm-l07-realistic-timeline-q5': {
    prompt: 'Your carinderia must reopen on the first. Rain delayed the exterior painting twice last month. What is the wisest schedule change?',
    a2: 'Add buffer days and do interior work before exterior',
  },
  'pm-l09-managing-risks-q5': {
    prompt: 'You list three renovation risks: rain delays, rising paint prices, a quitting painter. You can prepare for only one. Which first?',
  },
  'pm-l09-managing-risks-i1': { a1: 'Mark it likely and damaging, then reserve a covered backup spot' },
  'pm-l10-tracking-and-closing-q5': { a3: 'Hand over the report, settle expenses, thank volunteers, record lessons' },
  'pm-l04-stakeholders-responsibilities-q5': {
    prompt: 'Your group shares all work with no named owners. Days before the deadline, sections are missing. What is the best first move?',
  },
};
let fixes = 0;
for (const lesson of course.lessons) {
  for (const q of lesson.questions) {
    const r = REWRITES[q.id];
    if (!r) continue;
    if (r.prompt) { q.prompt = r.prompt; fixes += 1; }
    for (const [aid, text] of Object.entries(r)) {
      if (aid === 'prompt') continue;
      const a = (q.answers ?? []).find((x) => x.id.endsWith(`-${aid}`) || x.id === `${q.id}-${aid}`);
      if (a) { a.text = text; fixes += 1; }
    }
  }
}
console.log(`rewrites applied: ${fixes}`);

// ---------------------------------------------------------------------------
// 2. XP rescale (documented values; keeps per-lesson XP on target at 8 items).
// ---------------------------------------------------------------------------
const XP = {
  multiple_choice: 8, true_false: 6, word_bank: 8, match_pairs: 10,
  scenario_choice: 10, order_steps: 10, sort_buckets: 10, visual_compare: 10,
  allocate_budget: 10, mini_challenge: 12,
};
let xpChanged = 0;
for (const lesson of course.lessons) {
  for (const q of lesson.questions) {
    if (XP[q.type] !== undefined && q.xp !== XP[q.type]) { q.xp = XP[q.type]; xpChanged += 1; }
  }
}
console.log(`xp rescaled: ${xpChanged}`);

// ---------------------------------------------------------------------------
// 3. Appended q6/q7/q8 for the ten existing lessons.
// ---------------------------------------------------------------------------
const T = 't-project-management';
const lessonById = new Map(course.lessons.map((l) => [l.id, l]));

function tf(lessonId, n, prompt, correct, explanation, difficulty = 1) {
  return {
    id: `${lessonId}-q${n}`, courseId: 'project-management-basics', moduleId: '', lessonId,
    topicId: T, learningObjective: explanation, type: 'true_false', difficulty,
    prompt, explanation, xp: 6, correctAnswer: correct,
  };
}
function wb(lessonId, n, prompt, sentence, bankWords, correctIds, explanation, difficulty = 1) {
  return {
    id: `${lessonId}-q${n}`, courseId: 'project-management-basics', moduleId: '', lessonId,
    topicId: T, learningObjective: explanation, type: 'word_bank', difficulty,
    prompt, explanation, xp: 8,
    sentence,
    bank: bankWords.map((text, i) => ({ id: `${lessonId}-q${n}-w${i}`, text })),
    correctWordIds: correctIds.map((ci) => `${lessonId}-q${n}-w${ci}`),
  };
}

const APPEND = {
  // Lessons that already carry an appended iN/xm1 exercise from the v1
  // content get only TWO additions (q6, q7) so the v2 lesson lands at 8.
  'pm-l01-what-is-a-project': [
    tf('pm-l01-what-is-a-project', 6, 'Sweeping the street every Saturday is a project because it never ends.', false, 'Routine work repeats forever; a project has a planned end.'),
    wb('pm-l01-what-is-a-project', 7, 'Complete the sentence.', 'A project is ___ work with a planned end.',
      ['temporary', 'daily', 'optional', 'endless'], [0], 'A project is temporary work that produces a unique result.'),
    tf('pm-l01-what-is-a-project', 8, 'A finished project gives you an outcome you can point to.', true, 'Projects produce a unique, finished result.', 2),
  ],
  'pm-l02-goals-and-success-criteria': [
    tf('pm-l02-goals-and-success-criteria', 6, 'A success criterion should be answerable with a yes or a no.', true, 'Strong criteria are specific and observable.'),
    wb('pm-l02-goals-and-success-criteria', 7, 'Complete the sentence.', 'A goal states the ___ you want to reach.',
      ['outcome', 'budget', 'tools', 'deadline'], [0], 'A goal describes the outcome the project exists to achieve.'),
    wb('pm-l02-goals-and-success-criteria', 8, 'Complete the sentence.', 'Strong criteria are specific and ___.',
      ['observable', 'vague', 'flexible', 'hidden'], [0], 'Each check must be observable so anyone can verify it.', 2),
  ],
  'pm-l03-scope-and-deliverables': [
    tf('pm-l03-scope-and-deliverables', 6, 'A deliverable is a tangible result that falls inside the project scope.', true, 'Deliverables are the tangible results inside the boundary.'),
    wb('pm-l03-scope-and-deliverables', 7, 'Complete the sentence.', 'Writing down ___ protects the project from extra work.',
      ['exclusions', 'snacks', 'colors', 'names'], [0], 'Exclusions state what the project will not do.'),
    tf('pm-l03-scope-and-deliverables', 8, 'Adding small favors without adjusting time or budget keeps a project healthy.', false, 'That is scope creep; adjust time, money or people first.', 2),
  ],
  'pm-l04-stakeholders-responsibilities': [
    tf('pm-l04-stakeholders-responsibilities', 6, 'A stakeholder is anyone affected by the project or its result.', true, 'Stakeholders include everyone the project touches.'),
    wb('pm-l04-stakeholders-responsibilities', 7, 'Complete the sentence.', 'Every task needs one named ___ so nothing gets orphaned.',
      ['owner', 'fan', 'watcher', 'guest'], [0], 'A named owner makes responsibility visible.'),
    tf('pm-l04-stakeholders-responsibilities', 8, 'When everyone owns a task, no one owns it.', true, 'Shared ownership without names orphans work.', 2),
  ],
  'pm-l05-breaking-work-into-tasks': [
    tf('pm-l05-breaking-work-into-tasks', 6, 'A task with one clear action is easier to assign and check.', true, 'Small, concrete tasks are assignable and checkable.'),
    wb('pm-l05-breaking-work-into-tasks', 7, 'Complete the sentence.', 'A good task is small, clear and ___ to one person.',
      ['assignable', 'donated', 'borrowed', 'advertised'], [0], 'Each task lands with one named person.'),
  ],
  'pm-l06-milestones-dependencies': [
    tf('pm-l06-milestones-dependencies', 6, 'A milestone marks a finished stage you can check, like approved permits.', true, 'Milestones are checkable stage markers.'),
    wb('pm-l06-milestones-dependencies', 7, 'Complete the sentence.', 'A ___ task must finish before the next task can start.',
      ['dependent', 'friendly', 'optional', 'repeated'], [0], 'Dependencies sequence the work.'),
    tf('pm-l06-milestones-dependencies', 8, 'Dependencies help you see which delays will push other work.', true, 'A late dependent task pushes everything after it.', 2),
  ],
  'pm-l07-realistic-timeline': [
    tf('pm-l07-realistic-timeline', 6, 'Adding buffer days makes a schedule weak and unprofessional.', false, 'Buffers absorb honest surprises like rain delays.'),
    wb('pm-l07-realistic-timeline', 7, 'Complete the sentence.', 'Estimate each task honestly, then add ___ days for surprises.',
      ['buffer', 'bonus', 'holiday', 'zero'], [0], 'Buffers keep a realistic timeline honest.'),
    wb('pm-l07-realistic-timeline', 8, 'Complete the sentence.', 'Work that can move earlier protects the ___.',
      ['schedule', 'budget', 'menu', 'banner'], [0], 'Reordering independent work guards the end date.', 2),
  ],
  'pm-l08-team-communication': [
    tf('pm-l08-team-communication', 6, 'A short weekly check-in keeps a small team aligned without long meetings.', true, 'Short, regular updates beat rare long meetings.'),
    wb('pm-l08-team-communication', 7, 'Complete the sentence.', 'Share bad news ___ so the team can adjust the plan early.',
      ['early', 'never', 'quietly', 'yearly'], [0], 'Early bad news is cheap; late bad news is costly.'),
    tf('pm-l08-team-communication', 8, 'One group chat with clear updates is enough for a small project.', true, 'Small projects need one agreed channel, kept current.', 2),
  ],
  'pm-l09-managing-risks': [
    tf('pm-l09-managing-risks', 6, 'A risk is a possible problem you prepare for before it happens.', true, 'Risk response happens before the problem arrives.'),
    wb('pm-l09-managing-risks', 7, 'Complete the sentence.', 'Focus first on risks that are both likely and ___.',
      ['damaging', 'funny', 'distant', 'tiny'], [0], 'Likely plus damaging risks earn the first response.'),
  ],
  'pm-l10-tracking-and-closing': [
    tf('pm-l10-tracking-and-closing', 6, 'Tracking progress means comparing finished work against the plan.', true, 'Tracking checks real progress against the plan.'),
    wb('pm-l10-tracking-and-closing', 7, 'Complete the sentence.', 'At closing, record the ___ you learned for the next project.',
      ['lessons', 'receipts', 'jokes', 'posters'], [0], 'Lessons learned make the next project better.'),
  ],
};
let appended = 0;
for (const [lessonId, additions] of Object.entries(APPEND)) {
  const lesson = lessonById.get(lessonId);
  if (!lesson) throw new Error(`missing lesson ${lessonId}`);
  for (const q of additions) q.moduleId = lesson.moduleId;
  lesson.questions.push(...additions);
  appended += additions.length;
}
console.log(`appended: ${appended}`);

// ---------------------------------------------------------------------------
// 4. Third module: m3 with FOUR lessons (4 x 3 MC keeps the 10-question exam
//    bank exam-legal), full content, module exam, course exam unchanged.
// ---------------------------------------------------------------------------
const M3_ACCENT = 'mint';

function mc(lessonId, n, prompt, answers, correctIdx, explanation, learningObjective, difficulty = 1) {
  return {
    id: `${lessonId}-q${n}`, courseId: 'project-management-basics', moduleId: 'm3', lessonId,
    topicId: T, learningObjective, type: 'multiple_choice', difficulty,
    prompt, explanation, xp: 8,
    answers: answers.map((text, i) => ({ id: `${lessonId}-q${n}-a${i}`, text })),
    correctAnswerId: `${lessonId}-q${n}-a${correctIdx}`,
  };
}
function scen(lessonId, n, scenario, prompt, answers, correctIdx, consequences, explanation, learningObjective, difficulty = 2) {
  return {
    id: `${lessonId}-q${n}`, courseId: 'project-management-basics', moduleId: 'm3', lessonId,
    topicId: T, learningObjective, type: 'scenario_choice', difficulty,
    prompt, explanation, xp: 10, scenario,
    answers: answers.map((text, i) => ({ id: `${lessonId}-q${n}-a${i}`, text })),
    correctAnswerId: `${lessonId}-q${n}-a${correctIdx}`,
    consequences: Object.fromEntries(answers.map((_, i) => [`${lessonId}-q${n}-a${i}`, consequences[i]])),
  };
}
function pairs(lessonId, n, prompt, left, right, correctPairs, explanation, learningObjective, difficulty = 2) {
  return {
    id: `${lessonId}-q${n}`, courseId: 'project-management-basics', moduleId: 'm3', lessonId,
    topicId: T, learningObjective, type: 'match_pairs', difficulty,
    prompt, explanation, xp: 10,
    left: left.map((text, i) => ({ id: `${lessonId}-q${n}-l${i}`, text })),
    right: right.map((text, i) => ({ id: `${lessonId}-q${n}-r${i}`, text })),
    correctPairs: correctPairs.map(([li, ri]) => ({ leftId: `${lessonId}-q${n}-l${li}`, rightId: `${lessonId}-q${n}-r${ri}` })),
  };
}

const M3 = [
  {
    id: 'pm-l11-handover-and-turnover',
    title: 'Handing Over the Finished Work',
    subtitle: 'Turn deliverables over so the client can actually use them',
    objectives: ['Prepare deliverables and documents for a clean turnover', 'Lead a walkthrough the client can follow'],
    body: 'A project is not done when the work stops; it is done when the client can use the result without you standing beside them. Handing over well means collecting every deliverable, organizing the documents and walking the client through the result step by step. For a barangay mural, the turnover includes the finished wall, the paint leftovers for touch-ups and the maintenance tips. Set a short support window after turnover so small questions get answered without reopening the whole project. A clean handover protects your reputation and makes the client glad they chose you.',
    cards: [
      { text: 'A project is done when the client can use the result without you.', icon: 'checkmark-circle' },
      { text: 'Collect every deliverable and organize the documents before turnover.', icon: 'document-text' },
      { text: 'Walk the client through the result step by step.', icon: 'people' },
      { text: 'Offer a short support window for small questions after handover.', icon: 'time' },
    ],
    questions: [
      mc('pm-l11-handover-and-turnover', 1, 'When is a project truly done?',
        ['When the team stops working', 'When the client can use the result on their own', 'When the budget runs out', 'When the group chat goes quiet'],
        1, 'Turnover means the client can use the result without help.', 'Recognize the real finish line of a project.'),
      mc('pm-l11-handover-and-turnover', 2, 'What belongs in a mural turnover?',
        ['Only the finished wall', 'The finished wall, touch-up paint and care tips', 'A thank-you post only', 'The unpaid balance ledger'],
        1, 'A complete handover includes the result plus what keeps it working.', 'List what a clean turnover includes.', 2),
      mc('pm-l11-handover-and-turnover', 3, 'Why set a support window after handover?',
        ['To delay the final payment', 'So small questions get answered without reopening the project', 'To keep the team employed', 'To restart the plan weekly'],
        1, 'A short support window answers follow-ups while keeping the project closed.', 'Explain the purpose of a support window.', 2),
      scen('pm-l11-handover-and-turnover', 4, 'The client receives the renovated shop keys but does not know where the water shutoff is. Turnover day is ending.',
        'What is the best way to finish the handover?',
        ['Send the manual later if asked', 'Walk through key controls now and hand a one-page guide', 'Tell them to watch a video online', 'Leave your number and wish them luck'],
        1,
        ['The client gets stuck later and the project feels unfinished.', 'The client leaves confident and the handover feels complete.', 'The client feels abandoned right after paying.', 'Questions pile up over the next weeks.'],
        'A guided walkthrough with a short guide makes the handover stick.', 'Choose the handover move that serves the client.', 3),
      pairs('pm-l11-handover-and-turnover', 5, 'Match each handover item to what it does.',
        ['Deliverable', 'Maintenance tips', 'Support window', 'One-page guide'],
        ['The finished result itself', 'How to keep the result working', 'Where small questions go after turnover', 'The quick walkthrough the client keeps'],
        [[0, 0], [1, 1], [2, 2], [3, 3]],
        'Each handover piece has one job; together they make turnover clean.', 'Connect handover items to their purpose.', 2),
      tf('pm-l11-handover-and-turnover', 6, 'The project ends the moment the last task is checked off.', false, 'It ends when the client can use the result on their own.'),
      wb('pm-l11-handover-and-turnover', 7, 'Complete the sentence.', 'After turnover, a short ___ window answers small questions.',
        ['support', 'holiday', 'silent', 'trial'], [0], 'A support window keeps the project closed but helpful.'),
      tf('pm-l11-handover-and-turnover', 8, 'A clean handover makes the client glad they chose you.', true, 'Careful turnover protects your reputation.', 2),
    ],
  },
  {
    id: 'pm-l12-lessons-learned-review',
    title: 'Reviewing Lessons Learned',
    subtitle: 'Turn every finished project into a better next one',
    objectives: ['Run a simple review of what worked and what hurt', 'Record lessons so the next project starts smarter'],
    body: 'Every project teaches something, but only teams that stop to look keep the lesson. A review can be short: what worked, what hurt and what to try next time. Hold it while memories are fresh, ideally within a week of closing. Ask every helper, not only the leaders, because the person mixing paint often spots the problem first. Write the lessons down in one page and read that page before planning the next project. Teams that review grow faster; teams that skip it repeat the same mistakes in a nicer venue.',
    cards: [
      { text: 'A review asks three things: what worked, what hurt, what to try next.', icon: 'bulb' },
      { text: 'Hold the review within a week, while memories are fresh.', icon: 'time' },
      { text: 'Ask every helper, not only the leaders.', icon: 'people' },
      { text: 'Write the lessons on one page and read it before the next project.', icon: 'document-text' },
    ],
    questions: [
      mc('pm-l12-lessons-learned-review', 1, 'What three questions guide a simple project review?',
        ['Who paid, who ate, who left', 'What worked, what hurt, what to try next', 'When, where, how much', 'Who is to blame, when, why'],
        1, 'The three questions keep the review useful and blame-free.', 'Recall the three review questions.'),
      mc('pm-l12-lessons-learned-review', 2, 'When should the review happen?',
        ['Months later at the reunion', 'Within a week, while memories are fresh', 'Never - projects are over', 'Only if the client complains'],
        1, 'Fresh memories make lessons specific and honest.', 'Pick the right moment to review.', 2),
      mc('pm-l12-lessons-learned-review', 3, 'Who should the review hear from?',
        ['Only the project lead', 'Every helper, including the newest one', 'Only the client', 'Only whoever finished on time'],
        1, 'The person closest to the work often spots the real problem first.', 'Value input from every helper.', 2),
      scen('pm-l12-lessons-learned-review', 4, 'Your mural finished late because paint orders arrived slowly. The team wants to just move on and forget.',
        'What is the wisest move?',
        ['Skip the review to save time', 'Hold a short review and record the slow-supply lesson', 'Blame the painter publicly', 'Promise to be faster next time without notes'],
        1,
        ['The same delay repeats on the next project.', 'The next plan orders supplies earlier and avoids the delay.', 'Blame splits the team.', 'Promises without records fade fast.'],
        'Recording the lesson turns a delay into an improvement.', 'Choose the action that keeps lessons learned.', 3),
      pairs('pm-l12-lessons-learned-review', 5, 'Match each review habit to its benefit.',
        ['Three fixed questions', 'One-page notes', 'Every helper speaks', 'Read notes before the next plan'],
        ['Keeps the talk short and honest', 'Makes lessons easy to find later', 'Surfaces problems leaders never saw', 'Turns old lessons into new plans'],
        [[0, 0], [1, 1], [2, 2], [3, 3]],
        'Small habits make the review actually useful.', 'Connect review habits to their benefits.', 2),
      tf('pm-l12-lessons-learned-review', 6, 'A review exists to find who is to blame.', false, 'Reviews find improvements, not culprits.'),
      wb('pm-l12-lessons-learned-review', 7, 'Complete the sentence.', 'Write the lessons on one ___ and read it before planning.',
        ['page', 'banner', 'receipt', 'shirt'], [0], 'One page keeps lessons findable and readable.'),
      wb('pm-l12-lessons-learned-review', 8, 'Complete the sentence.', 'Teams that review grow ___ than teams that skip it.',
        ['faster', 'slower', 'louder', 'richer'], [0], 'Reviewing turns experience into improvement.', 2),
    ],
  },
  {
    id: 'pm-l13-wrap-up-documents',
    title: 'Wrap-Up Documents That Matter',
    subtitle: 'The short records that close a project properly',
    objectives: ['Prepare the short documents a proper closing needs', 'Keep records that settle questions later'],
    body: 'Closing a project leaves a small pile of paper that saves big arguments later. Three records matter most: the completion report stating what was delivered and when, the expense summary matching every peso spent against the budget, and the lessons page you already know. For barangay work, a short completion report handed to the council closes the loop officially. Keep everything in one folder, physical or digital, and name files clearly so anyone can find them next year. Good records turn a finished project into proof you can be trusted with the next one.',
    cards: [
      { text: 'Three records close a project: completion report, expense summary, lessons page.', icon: 'document-text' },
      { text: 'The completion report states what was delivered and when.', icon: 'checkmark-circle' },
      { text: 'The expense summary matches every peso against the budget.', icon: 'calculator' },
      { text: 'Keep all records in one clearly named folder.', icon: 'archive' },
    ],
    questions: [
      mc('pm-l13-wrap-up-documents', 1, 'Which record states what was delivered and when?',
        ['The expense summary', 'The completion report', 'The group chat', 'The snack log'],
        1, 'The completion report is the official story of the delivery.', 'Identify the completion report.'),
      mc('pm-l13-wrap-up-documents', 2, 'What does the expense summary prove?',
        ['Who ate the most snacks', 'That spending matched the approved budget', 'How tired the team was', 'The next project name'],
        1, 'Matching pesos to budget builds trust with funders.', 'Explain the purpose of the expense summary.', 2),
      mc('pm-l13-wrap-up-documents', 3, 'Why name files clearly and keep one folder?',
        ['To use more storage', 'So anyone can find a record next year', 'To impress the council with volume', 'Because paper is cheaper'],
        1, 'Findable records answer questions long after closing.', 'Recognize why organized records matter.', 2),
      scen('pm-l13-wrap-up-documents', 4, 'Two months after the mural turnover, the council asks how the budget was spent. Your receipts are scattered across three bags.',
        'What is the best next move?',
        ['Estimate from memory and hope', 'Collect the records into the project folder, then answer', 'Say the records are lost', 'Send screenshots one by one'],
        1,
        ['A guessed answer damages trust if numbers drift.', 'One organized folder answers the council quickly and completely.', 'Claiming loss looks worse than the truth.', 'Scattered files delay the answer and look messy.'],
        'Organized records settle money questions fast.', 'Choose the move that protects trust.', 3),
      pairs('pm-l13-wrap-up-documents', 5, 'Match each record to the question it settles.',
        ['Completion report', 'Expense summary', 'Lessons page', 'Named folder'],
        ['What was delivered, and when', 'Where every peso went', 'What the next project should do', 'Where everything can be found'],
        [[0, 0], [1, 1], [2, 2], [3, 3]],
        'Each document answers one kind of later question.', 'Match records to the questions they settle.', 2),
      tf('pm-l13-wrap-up-documents', 6, 'Wrap-up records only matter while the project is still fresh.', false, 'Records settle questions months or years later.'),
      wb('pm-l13-wrap-up-documents', 7, 'Complete the sentence.', 'The expense summary matches every peso against the ___.',
        ['budget', 'menu', 'mural', 'forecast'], [0], 'Spending is checked against the approved budget.'),
      tf('pm-l13-wrap-up-documents', 8, 'Good wrap-up records make people trust you with the next project.', true, 'Proof of careful closing earns the next chance.', 2),
    ],
  },
  {
    id: 'pm-l14-your-next-project',
    title: 'Taking On Your Next Project',
    subtitle: 'From one finished mural to a lifetime of finished work',
    objectives: ['Choose a next project that matches your new skills', 'Start the next project using the full toolkit'],
    body: 'One finished project changes how people see you, and how you see yourself. The next step is choosing work that stretches you without breaking you: a bit bigger than the last, never twice as big at once. Bring the whole toolkit you built in this course: define the goal and criteria, mark the scope, name the stakeholders, break the work into tasks, set a realistic timeline, communicate, manage risks and close with records and a review. Start small, finish completely and hand over clean. A string of small finished projects builds more trust than one giant abandoned plan.',
    cards: [
      { text: 'Pick a next project a bit bigger than the last, never twice as big.', icon: 'trending-up' },
      { text: 'Use the full toolkit: goal, scope, stakeholders, tasks, timeline.', icon: 'clipboard' },
      { text: 'Communicate, manage risks, then close with records and a review.', icon: 'checkmark-circle' },
      { text: 'A string of small finished projects builds more trust than one giant abandoned plan.', icon: 'star' },
    ],
    questions: [
      mc('pm-l14-your-next-project', 1, 'How big should your next project be?',
        ['Twice as big to show courage', 'A bit bigger than the last one', 'As small as possible forever', 'Whatever anyone asks'],
        1, 'Growing one step at a time keeps finishing within reach.', 'Choose a sensible next project size.'),
      mc('pm-l14-your-next-project', 2, 'What builds more trust over a year?',
        ['One giant abandoned plan', 'A string of small finished projects', 'Many exciting announcements', 'A long list of ideas'],
        1, 'Finished work, repeated, is what people rely on.', 'Compare finishing small versus starting big.', 2),
      mc('pm-l14-your-next-project', 3, 'What does starting the next project with your toolkit mean?',
        ['Skipping planning since you have experience', 'Running the same steps: goal, scope, tasks, timeline, close', 'Copy-pasting the last project exactly', 'Letting the client plan everything'],
        1, 'The toolkit repeats on every project; the content changes.', 'Apply the full toolkit to new work.', 2),
      scen('pm-l14-your-next-project', 4, 'After your mural success, the barangay asks you to run a three-week sports league with a budget. You have only led one-week activities.',
        'What is the wisest response?',
        ['Refuse forever - it is too big', 'Accept and scale the toolkit: define, scope, plan, review weekly', 'Accept and improvise week to week', 'Accept and ask for double the budget quietly'],
        1,
        ['Refusing forever wastes your growth.', 'Scaling the toolkit makes a bigger project manageable.', 'Improvising a three-week league invites chaos.', 'Quiet budget padding damages trust.'],
        'Scale the same toolkit instead of abandoning it.', 'Scale your planning for bigger work.', 3),
      pairs('pm-l14-your-next-project', 5, 'Match each project stage to its main question.',
        ['Goal and criteria', 'Scope', 'Timeline', 'Closing'],
        ['What outcome proves success?', 'What is in and what is out?', 'How long will honest work take?', 'How does the client take over?'],
        [[0, 0], [1, 1], [2, 2], [3, 3]],
        'Every stage answers one planning question.', 'Connect stages to their questions.', 2),
      tf('pm-l14-your-next-project', 6, 'The planning toolkit changes completely for every new project.', false, 'The toolkit repeats; the project content changes.'),
      wb('pm-l14-your-next-project', 7, 'Complete the sentence.', 'Start small, finish completely and hand over ___.',
        ['clean', 'early', 'quietly', 'cheaply'], [0], 'Clean handovers build your reputation.'),
      wb('pm-l14-your-next-project', 8, 'Complete the sentence.', 'One finished project changes how people ___ you.',
        ['see', 'pay', 'feed', 'name'], [0], 'Finished work changes how people trust you.', 2),
    ],
  },
];

const m3 = {
  id: 'm3',
  title: 'Closing Well and Growing',
  description: 'Turn finished work into trust: handover, lessons, records and your next project.',
  accent: M3_ACCENT,
  lessons: M3.map((l) => l.id),
  objectives: ['Hand over deliverables cleanly', 'Run a lessons-learned review', 'Keep closing records that settle later questions', 'Start the next project with the full toolkit'],
  exam: {
    questionCount: 10,
    durationMinutes: 10,
    passScore: 70,
    passBonusXp: 40,
    blueprint: [{ topicId: T, count: 10 }],
  },
};
for (const l of M3) {
  // Reorder so choice questions never run three in a row: mc, scen, mc, pairs,
  // mc, then the light tap-only types. (m3 exercises were authored in blocks.)
  const byLocal = new Map(l.questions.map((q) => [q.id.slice(l.id.length + 1), q]));
  const order = ['q1', 'q4', 'q2', 'q5', 'q3', 'q6', 'q7', 'q8'];
  const ordered = order.map((local) => byLocal.get(local)).filter(Boolean);
  // Renumber to positional ids (q1..q8) so the id convention holds after the
  // reorder; every child id (answers, bank chips, pairs) is remapped too.
  ordered.forEach((q, index) => {
    const newLocal = `q${index + 1}`;
    const oldId = q.id;
    const newId = `${l.id}-${newLocal}`;
    if (q.answers) {
      for (let k = 0; k < q.answers.length; k += 1) {
        const a = q.answers[k];
        const oldAid = a.id;
        a.id = `${newId}-a${k}`;
        if (q.correctAnswerId === oldAid) q.correctAnswerId = a.id;
        if (q.consequences && q.consequences[oldAid]) {
          q.consequences[a.id] = q.consequences[oldAid];
          delete q.consequences[oldAid];
        }
      }
    }
    if (q.bank) {
      for (let k = 0; k < q.bank.length; k += 1) {
        const oldBid = q.bank[k].id;
        q.bank[k].id = `${newId}-w${k}`;
        q.correctWordIds = q.correctWordIds.map((id) => (id === oldBid ? q.bank[k].id : id));
      }
    }
    if (q.left) {
      for (let k = 0; k < q.left.length; k += 1) {
        const oldLid = q.left[k].id;
        q.left[k].id = `${newId}-l${k}`;
        for (const p of q.correctPairs) if (p.leftId === oldLid) p.leftId = q.left[k].id;
      }
      for (let k = 0; k < q.right.length; k += 1) {
        const oldRid = q.right[k].id;
        q.right[k].id = `${newId}-r${k}`;
        for (const p of q.correctPairs) if (p.rightId === oldRid) p.rightId = q.right[k].id;
      }
    }
    q.id = newId;
  });
  for (const q of ordered) q.moduleId = 'm3';
  course.lessons.push({
    id: l.id, moduleId: 'm3', title: l.title, subtitle: l.subtitle,
    intro: { body: l.body, cards: l.cards }, objectives: l.objectives,
    questions: ordered,
  });
}
course.modules.push(m3);
course.contentVersion = 2;

writeFileSync(path, JSON.stringify(course, null, 2) + '\n', 'utf8');
console.log(`course now: ${course.lessons.length} lessons, ${course.modules.length} modules, contentVersion ${course.contentVersion}`);
const m3Legal = course.lessons.filter((l) => l.moduleId === 'm3').flatMap((l) => l.questions).filter((q) => q.type === 'multiple_choice').length;
console.log(`m3 exam-legal (multiple_choice) pool: ${m3Legal}`);
