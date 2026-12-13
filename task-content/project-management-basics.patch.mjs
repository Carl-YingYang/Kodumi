#!/usr/bin/env node
/**
 * Patch: project-management-basics (contentVersion 2 — strictest rules).
 *
 * 1. Appends game-variety questions to every existing lesson (ids continue the
 *    qN convention; first 5 questions of each lesson stay untouched).
 * 2. Adds module m4 "Real Projects, Real Tools" with 4 new lessons
 *    (pm-l15..pm-l18, 16 questions each).
 *
 * Guards (v2): prompt <=20w target/28w hard, answer <=10w/14w, explanation
 * <=30w/40w, xp 5-15, <=3 multiple_choice, <=2 consecutive choice types,
 * >=1 match_pairs, >=2 extra-set exercises, 15-20 exercises per lesson.
 * Pilot lessons (l01-l03): MC/TF prompts <=12w, scenario/chat prompts <=25w,
 * options <=10w, explanations <=25w, no same type twice in a row.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const path = new URL('../data/courses/project-management-basics.json', import.meta.url);
const course = JSON.parse(readFileSync(path, 'utf8'));

const COURSE = 'project-management-basics';
const TOPIC = 't-project-management';
const wc = (s) => String(s ?? '').trim().split(/\s+/).filter(Boolean).length;

// ---------------------------------------------------------------- helpers --
function base(qid, lesson, type, lo, prompt, explanation, xp, diff, cardIndex) {
  return {
    id: qid,
    courseId: COURSE,
    moduleId: lesson.moduleId,
    lessonId: lesson.id,
    topicId: TOPIC,
    learningObjective: lo,
    type,
    difficulty: diff,
    prompt,
    explanation,
    xp,
    cardIndex,
  };
}

const mk = (lesson) => {
  const L = lesson.id;
  const f = {
    mc(qid, lo, prompt, answers, correct, expl, o = {}) {
      return {
        ...base(qid, lesson, 'multiple_choice', lo, prompt, expl, o.xp ?? 8, o.diff ?? 1, o.ci ?? 0),
        answers: answers.map((text, k) => ({ id: `${qid}-a${k}`, text })),
        correctAnswerId: `${qid}-a${correct}`,
      };
    },
    tf(qid, lo, prompt, correctAnswer, expl, o = {}) {
      return {
        ...base(qid, lesson, 'true_false', lo, prompt, expl, o.xp ?? 8, o.diff ?? 1, o.ci ?? 1),
        correctAnswer,
      };
    },
    pairs(qid, lo, prompt, lefts, rights, expl, o = {}) {
      return {
        ...base(qid, lesson, 'match_pairs', lo, prompt, expl, o.xp ?? 10, o.diff ?? 2, o.ci ?? 0),
        left: lefts.map((text, k) => ({ id: `${qid}-l${k + 1}`, text })),
        right: rights.map((text, k) => ({ id: `${qid}-r${k + 1}`, text })),
        correctPairs: lefts.map((_, k) => ({ leftId: `${qid}-l${k + 1}`, rightId: `${qid}-r${k + 1}` })),
      };
    },
    bank(qid, lo, sentence, bank, correctIdx, expl, o = {}) {
      return {
        ...base(qid, lesson, 'word_bank', lo, o.prompt ?? 'Fill the blank.', expl, o.xp ?? 8, o.diff ?? 1, o.ci ?? 1),
        sentence,
        bank: bank.map((text, k) => ({ id: `${qid}-w${k + 1}`, text })),
        correctWordIds: [`${qid}-w${correctIdx + 1}`],
      };
    },
    flash(qid, lo, emoji, caption, scene, answers, correct, expl, o = {}) {
      return {
        ...base(qid, lesson, 'picture_flashcard', lo, 'Which term matches the picture?', expl, o.xp ?? 8, o.diff ?? 1, o.ci ?? 0),
        emoji,
        caption,
        scene,
        answers: answers.map((text, k) => ({ id: `${qid}-a${k}`, text })),
        correctAnswerId: `${qid}-a${correct}`,
      };
    },
    sort(qid, lo, prompt, buckets, items, expl, o = {}) {
      const b = buckets.map((label, k) => ({ id: `${qid}-b${k + 1}`, label }));
      return {
        ...base(qid, lesson, 'sort_buckets', lo, prompt, expl, o.xp ?? 10, o.diff ?? 2, o.ci ?? 2),
        buckets: b,
        items: items.map(([text, bk], k) => ({ id: `${qid}-i${k + 1}`, text, bucketId: b[bk].id })),
      };
    },
    steps(qid, lo, prompt, texts, expl, o = {}) {
      return {
        ...base(qid, lesson, 'order_steps', lo, prompt, expl, o.xp ?? 10, o.diff ?? 2, o.ci ?? 3),
        steps: texts.map((text, k) => ({ id: `${qid}-s${k + 1}`, text })),
        correctOrder: texts.map((_, k) => `${qid}-s${k + 1}`),
      };
    },
    scen(qid, lo, scenario, role, answers, correct, cons, expl, o = {}) {
      return {
        ...base(qid, lesson, 'scenario_choice', lo, scenario, expl, o.xp ?? 10, o.diff ?? 2, o.ci ?? 2),
        scenario,
        role,
        answers: answers.map((text, k) => ({ id: `${qid}-a${k}`, text })),
        correctAnswerId: `${qid}-a${correct}`,
        consequences: Object.fromEntries(answers.map((_, k) => [`${qid}-a${k}`, cons[k]])),
      };
    },
    chat(qid, lo, prompt, messages, options, correct, cons, expl, o = {}) {
      return {
        ...base(qid, lesson, 'chat_reply', lo, prompt, expl, o.xp ?? 10, o.diff ?? 2, o.ci ?? 2),
        messages,
        options: options.map((text, k) => ({ id: `${qid}-o${k + 1}`, text })),
        correctAnswerId: `${qid}-o${correct + 1}`,
        consequences: Object.fromEntries(options.map((_, k) => [`${qid}-o${k + 1}`, cons[k]])),
      };
    },
    swipe(qid, lo, prompt, leftLabel, rightLabel, cards, expl, o = {}) {
      return {
        ...base(qid, lesson, 'swipe_cards', lo, prompt, expl, o.xp ?? 10, o.diff ?? 1, o.ci ?? 2),
        leftLabel,
        rightLabel,
        cards: cards.map(([text, correct], k) => ({ id: `${qid}-c${k + 1}`, text, correct })),
      };
    },
    spot(qid, lo, prompt, chunks, expl, o = {}) {
      return {
        ...base(qid, lesson, 'spot_the_issue', lo, prompt, expl, o.xp ?? 10, o.diff ?? 2, o.ci ?? 3),
        chunks: chunks.map(([text, isIssue], k) => ({ id: `${qid}-ch${k + 1}`, text, isIssue })),
      };
    },
  };
  return f;
};

const byId = new Map(course.lessons.map((l) => [l.id, l]));

// ------------------------------------------------------------- appends ----
// Every lesson gains: >=1 picture_flashcard (new game type) + a varied mix.
const APPENDS = {
  'pm-l01-what-is-a-project': (q) => [
    q.flash('q12', 'Recognize a one-time job from its picture.', '📅✅', 'One-time work, clear end', 'sky',
      ['Project', 'Routine', 'Hobby', 'Wish'], 0,
      'A project starts, finishes and leaves one result behind.'),
    q.tf('q13', 'Tell routines from projects.', 'A routine, like Saturday sweeping, eventually ends.', false,
      'Routines repeat forever; projects are built to finish.', { xp: 6 }),
    q.bank('q14', 'Classify repeating work.', 'Sweeping the street every Saturday is a ___, not a project.',
      ['routine', 'deliverable', 'milestone', 'stakeholder'], 0,
      'Repeating work is a routine; a project ends.', { xp: 6 }),
    q.pairs('q15', 'Match each project phase to its meaning.', 'Match each part to its meaning.',
      ['Start', 'Deadline', 'Result'],
      ['When work begins', 'When it must stop', 'What you can point to'],
      'Start, deadline, result - the three checkpoints of one-time work.', { xp: 6 }),
    q.scen('q16', 'Scope a tiny real project.', 'Lola asks you to handle repainting her small store.',
      'You lead the job',
      ['Set start date, budget and finish look first', 'Start painting tomorrow, decide later', 'Ask cousin Kiko to decide everything'],
      0,
      ['Clear frame first: dates, money, definition of done.', 'Painting before planning eats the budget fast.', 'Delegating is fine - after the frame exists.'],
      'Even a tiny job needs start, budget and a finish line.', { xp: 6 }),
  ],

  'pm-l02-goals-and-success-criteria': (q) => [
    q.flash('q12', 'Picture a countable goal.', '🎯', 'Sell 50 cups by Friday', 'coral',
      ['Goal', 'Vague wish', 'Risk', 'Deliverable'], 0,
      'A goal has a number and a date you can check.'),
    q.sort('q13', 'Separate checkable criteria from wishes.', 'Success check or vague wish?',
      ['Checkable', 'Vague'],
      [['20 paid orders in one month', 0], ['Make the shop famous', 1], ['Zero wrong items shipped', 0], ['Customers love us', 1]],
      'Checks answer yes or no; wishes cannot be graded.', { xp: 6 }),
    q.tf('q14', 'Reject uncheckable wording.', "'More customers soon' is a success criterion.", false,
      'It has no number and no date, so nobody can check it.', { xp: 6 }),
    q.bank('q15', 'Define a specific goal.', 'A goal is specific when it has a number and a ___.',
      ['date', 'color', 'font', 'reason'], 0,
      'Number plus date makes a goal checkable.', { xp: 6 }),
    q.chat('q16', 'Prove success to a supporter.', "Tita investor: 'How will I know your booth succeeded?'",
      [{ from: 'Tita Baby', text: 'Anak, how will I know your booth succeeded?' }],
      ['50 cups by Sunday, zero refunds', 'We will feel successful', 'If many people compliment us'],
      0,
      ['One number, one date - she can check it herself.', 'Feelings cannot be counted or reported.', 'Compliments are nice, but they are not criteria.'],
      'Give a supporter criteria, not vibes.', { xp: 6 }),
  ],

  'pm-l03-scope-and-deliverables': (q) => [
    q.flash('q12', 'Spot a deliverable.', '🖼️✅', 'Printed menu, handed over', 'mint',
      ['Deliverable', 'Activity', 'Milestone', 'Risk'], 0,
      'A deliverable is a finished thing you hand over.'),
    q.tf('q13', 'Tell outputs from actions.', 'Buying paint is a deliverable.', false,
      'Buying paint is an activity; the painted wall is the deliverable.', { xp: 6 }),
    q.steps('q14', 'Order how scope gets set.', 'Order the scope-setting moves.',
      ['List included work', 'List exclusions', 'Get client approval', 'Start the work'],
      'Include, exclude, approve - then the work begins.', { xp: 6 }),
    q.pairs('q15', 'Name the four scope words.', 'Match each word to its meaning.',
      ['Scope', 'Deliverable', 'Exclusion', 'Creep'],
      ['Boundary of the work', 'Tangible result', 'Work you will not do', 'Slow growth of extras'],
      'Four words that keep extra work from eating the budget.', { xp: 6 }),
    q.scen('q16', 'Handle a freebie request.', "The captain adds: paint the waiting shed too - 'paint is there anyway!'",
      'You coordinate the repaint',
      ['Shed is excluded - offer it as a priced job', 'Accept free since paint is spare', 'Accept and delay everything'],
      0,
      ['Exclusions protect the budget; price the extra honestly.', 'Spare paint still hides labor time and cost.', 'Delaying agreed work damages trust first.'],
      'Extras get priced as their own decision, not absorbed silently.', { xp: 6 }),
  ],

  'pm-l04-stakeholders-responsibilities': (q) => [
    q.flash('q9', 'Spot stakeholders in a scene.', '🧑‍🌾🏘️', 'Captain approves; residents benefit', 'yellow',
      ['Stakeholders', 'Deliverables', 'Milestones', 'Budgets'], 0,
      'Anyone who affects or is affected by the project is a stakeholder.'),
    q.pairs('q10', 'Connect each stakeholder to their stake.', 'Match each person to their stake.',
      ['Barangay captain', 'Residents', 'Paint supplier', 'Volunteers'],
      ['Permits and approval', 'A cleaner street', 'Payment on time', 'Clear assignments'],
      'Every stakeholder holds a different stake - plan for each.', { xp: 10, ci: 1 }),
    q.tf('q11', 'Widen the stakeholder lens.', 'Only the project leader is a stakeholder.', false,
      'Helpers, clients, neighbors and suppliers all hold stakes.', { xp: 8 }),
    q.bank('q12', 'Explain single ownership.', 'Every task needs one clear ___ so nobody waits.',
      ['owner', 'deadline', 'budget', 'deliverable'], 0,
      'A named owner answers questions fast and unblocks work.', { xp: 8, ci: 1 }),
    q.sort('q13', 'Sort stakeholder roles.', 'Who does what?',
      ['Approves', 'Does the work', 'Benefits'],
      [['Captain signs the permit', 0], ['Volunteers sweep the street', 1], ['Students enjoy the new court', 2], ['Treasurer releases the funds', 0], ['You paint the mural', 1], ['Tindahan sells more snacks', 2]],
      'Approvers, doers and beneficiaries hold different roles.', { xp: 10, ci: 2 }),
    q.scen('q14', 'Fix unclear leadership.', 'Two kuyas both believe they lead the booth committee.',
      'You are the coordinator',
      ['Name one leader, one deputy, write it down', 'Let them settle it themselves', 'Remove both from the team'],
      0,
      ['One owner per role ends the tug-of-war.', 'Team fights cost deadlines and morale.', 'Cutting helpers loses two pairs of hands.'],
      'Shared leadership without names doubles the work.', { xp: 10 }),
    q.chat('q15', 'Answer a sponsor politely.', "Tita sponsor: 'Can you also guard the gate on Saturday?'",
      [{ from: 'Tita Remy', text: 'Pwede pa kayo mag-guard ng gate Saturday?' }],
      ['Check our task list first, then confirm', 'Yes po! (no checking)', 'No po. We are busy.'],
      0,
      ['Checking the list keeps promises realistic.', 'Overcommitting breaks two promises at once.', 'A flat no closes future support.'],
      'Confirm commitments against the plan, then answer.', { xp: 10 }),
    q.swipe('q16', 'Tell named from shared duties.', 'Named owner or shared task?', 'Shared', 'Named',
      [['Mika paints the gate', true], ['Everyone brings materials', false], ['Marco buys brushes Tuesday', true], ['The team handles permits', false], ['Ana collects all receipts', true]],
      'Named duties get owners; shared duties get lost.', { xp: 10 }),
  ],

  'pm-l05-breaking-work-into-tasks': (q) => [
    q.flash('q9', 'Picture task breakdown.', '✂️📝', 'Big job cut into small tasks', 'mint',
      ['Task breakdown', 'Scope creep', 'Handover', 'Buffer'], 0,
      'Breakdown cuts big deliverables into one-sitting tasks.'),
    q.steps('q10', 'Order the breakdown flow.', 'Order the breakdown.',
      ['Write the deliverable', 'Split it into stages', 'Cut stages into one-sitting tasks', 'Name an owner per task'],
      'Deliverable, stages, sitting-sized tasks, owners.', { xp: 10 }),
    q.tf('q11', 'Judge task readiness.', "'Prepare the fair' is a task ready to assign.", false,
      'It has no single action - split it until each part is checkable.', { xp: 8 }),
    q.bank('q12', 'Define sitting-sized.', 'A task is small enough when one person finishes it in one ___.',
      ['sitting', 'semester', 'meeting', 'glance'], 0,
      'One focused sitting keeps tasks assignable and checkable.', { xp: 8, ci: 1 }),
    q.pairs('q13', 'Cut big goals into first tasks.', 'Match each big goal to its first small task.',
      ['Launch online shop', 'Repaint the store', 'Run cleanup day', 'Publish school paper'],
      ['List the first 20 products', 'Buy paint and brushes', 'Assign street sections', 'Write the lead article'],
      'Every big goal starts with one concrete, checkable task.', { xp: 10 }),
    q.sort('q14', 'Sort tasks by readiness.', 'Ready to assign or needs splitting?',
      ['Ready', 'Too big'],
      [['Print 50 waivers', 0], ['Organize the program', 1], ['Text the 12 volunteers', 0], ['Handle booth setup', 1]],
      'One action plus one owner means ready; vague verbs need splitting.', { xp: 10 }),
    q.scen('q15', 'Split a stuck deliverable.', "Deliverable: 'sports fest opening program'. Task list: 'do the program'.",
      'You lead the committee',
      ['Split: script, layout, print, review', "Assign 'do the program' to Ana", 'Move the deadline instead'],
      0,
      ['Four small tasks get owners and dates today.', 'Ana inherits a vague blob - it will stall.', 'Moving deadlines hides the real problem.'],
      'Stalling tasks are usually just un-split tasks.', { xp: 10 }),
    q.swipe('q16', 'Rate task sizes fast.', 'Too big or assignable?', 'Too big', 'Assignable',
      [['Buy 20 snacks today', true], ['Plan the whole fair', false], ['Type the attendee list', true], ['Fix the venue', false], ['Print 30 certificates', true]],
      'Assignable = one person, one sitting, one check.', { xp: 10 }),
  ],

  'pm-l06-milestones-dependencies': (q) => [
    q.flash('q9', 'Spot a milestone.', '🚩', 'Venue booked - checkpoint reached', 'coral',
      ['Milestone', 'Dependency', 'Task', 'Budget'], 0,
      'A milestone is a checkable moment, not work with hours.'),
    q.pairs('q10', 'Map schedule words to examples.', 'Match each word to its example.',
      ['Milestone', 'Dependency', 'Task', 'Deliverable'],
      ['Venue booked', 'Programs wait for speakers', 'Set up the chairs', 'Printed programs'],
      'Moments get flags; waits get arrows; work gets bars.', { xp: 10 }),
    q.tf('q11', 'Recall milestone size.', 'A milestone takes a full workday.', false,
      'A milestone is a moment with no duration - you check it, then move on.', { xp: 8 }),
    q.bank('q12', 'Link a dependency.', 'Program printing cannot start until the speaker list is ___.',
      ['final', 'printed', 'long', 'colored'], 0,
      'Printing names that keep changing wastes money and time.', { xp: 8, ci: 1 }),
    q.steps('q13', 'Order a dependency chain.', 'Order the chain.',
      ['Confirm the speaker list', 'Send names to the printer', 'Print the programs', 'Flag: programs ready'],
      'Each step waits for the one before it.', { xp: 10 }),
    q.sort('q14', 'Sort milestones from tasks.', 'Milestone or task?',
      ['Milestone', 'Task'],
      [['Draft approved', 0], ['Buy tarpaulin', 1], ['Budget signed', 0], ['Text the caterer', 1]],
      'If you can only check it, it is a milestone; if it takes hours, it is a task.', { xp: 10 }),
    q.scen('q15', 'Schedule around a wait.', 'Programs need the final speaker list; speakers confirm Thursday; event is Saturday; printing takes one day.',
      'You build the schedule',
      ['Print Friday, after confirmation', 'Print Monday with guessed names', 'Drop printed programs entirely'],
      0,
      ['One day of printing fits between confirm and event.', 'Guessed names mean reprinting and wasted pesos.', 'Attendees still expect a program to read.'],
      'Schedule dependent work right after its wait ends.', { xp: 10 }),
    q.chat('q16', 'Defend the checkpoints.', "Teammate: 'Milestones are decorations, skip them!'",
      [{ from: 'Kuya Raffy', text: 'Milestones? Decoration lang yan, skip!' }],
      ['They are checkpoints that catch slips early', 'Tama, cut them all', 'We will add them at the end'],
      0,
      ['Checkpoints turn silent delays into visible ones.', 'Cutting flags hides slippage until the deadline.', 'Review at the end finds damage too late.'],
      'Milestones exist to catch slips while fixes are cheap.', { xp: 10 }),
  ],

  'pm-l07-realistic-timeline': (q) => [
    q.flash('q9', 'Picture a dated plan.', '📅⏰', 'Tasks on dates, buffer included', 'sky',
      ['Timeline', 'Budget', 'Scope', 'Deliverable'], 0,
      'A timeline places ordered tasks onto real calendar dates.'),
    q.steps('q10', 'Order the timeline build.', 'Order the timeline build.',
      ['List tasks in order', 'Estimate each honestly', 'Place dates on the calendar', 'Add buffer before the public deadline'],
      'Order, honest hours, dates, then buffer.', { xp: 10 }),
    q.tf('q11', 'Place the buffer well.', 'Buffer time sits right before the public deadline.', true,
      'Finishing early protects the date everyone sees.', { xp: 8 }),
    q.bank('q12', 'Explain buffer purpose.', 'Finish by the twelfth so the fifteenth announcement has ___.',
      ['buffer', 'funds', 'designs', 'venue'], 0,
      'Spare days absorb honest surprises before the public date.', { xp: 8, ci: 1 }),
    q.pairs('q13', 'Match scheduling terms.', 'Match each term to its example.',
      ['Buffer', 'Estimate', 'Public deadline', 'Availability'],
      ['Two spare days before launch', 'Painting takes one afternoon', 'Fair opens Saturday', 'Exams week means fewer hours'],
      'Honest estimates plus buffer plus real calendars.', { xp: 10 }),
    q.sort('q14', 'Rate estimates.', 'Honest estimate or wishful?',
      ['Honest', 'Wishful'],
      [['Layout: 2 hours with my laptop', 0], ['Painting: 10 minutes, kaya yan', 1], ['Printing: 1 day at the shop', 0], ['Everything in one night', 1]],
      'Estimates reflect real speed and real calendars.', { xp: 10 }),
    q.scen('q15', 'Replan around exams.', 'Prep week overlaps exam week; three helpers are unavailable.',
      'You own the timeline',
      ['Move heavy tasks after exams, add buffer', 'Keep dates and hope', 'Schedule everything during exams anyway'],
      0,
      ['Timelines respect real availability first.', 'Hoping is not a scheduling method.', 'Studying and building both collapse.'],
      'Build the timeline around who can actually work.', { xp: 10 }),
    q.swipe('q16', 'Audit a schedule fast.', 'Breaks the timeline or keeps it honest?', 'Breaks it', 'Keeps it honest',
      [['Ignoring exams week', true], ['Two buffer days', false], ['A 10-minute paint job guess', true], ['Checking the calendar first', false], ['Hiding buffer inside every task', true]],
      'Hidden padding and skipped calendars break timelines.', { xp: 10 }),
  ],

  'pm-l08-team-communication': (q) => [
    q.flash('q9', 'Picture the weekly ritual.', '💬📋', 'Ten-minute weekly check-in', 'lavender',
      ['Check-in', 'Handover', 'Milestone', 'Procurement'], 0,
      'A check-in is a short, regular review of status and blockers.'),
    q.pairs('q10', 'Pair situations with habits.', 'Match each situation to its habit.',
      ['Task finished', 'Blocked since Monday', 'New idea mid-week', 'Possible duplicate buy'],
      ['Mark status visible', 'Flag it today', 'Share at the check-in', 'Update the group board'],
      'Visible status stops duplicate work and stale plans.', { xp: 10 }),
    q.tf('q11', 'Time the bad news.', 'Bad news should wait for the monthly meeting.', false,
      'Early bad news is cheap; late bad news is costly.', { xp: 8 }),
    q.bank('q12', 'Close loops properly.', 'End every discussion with a clear ___ and owner.',
      ['commitment', 'vote', 'joke', 'break'], 0,
      'Who does what, by when - or it stays a chat bubble.', { xp: 8, ci: 1 }),
    q.steps('q13', 'Order a check-in.', 'Order the ten-minute check-in.',
      ['Review each task status', 'Flag the blockers', 'Agree the next steps', 'Write owners and dates'],
      'Status, blockers, next steps, written commitments.', { xp: 10 }),
    q.sort('q14', 'Sort team habits.', 'Helps the team or hurts it?',
      ['Helps', 'Hurts'],
      [['Ten-minute weekly check-in', 0], ['Assuming others will ask', 1], ['One agreed update channel', 0], ['Hiding slips until deadline', 1]],
      'Visible, early, agreed communication keeps small teams aligned.', { xp: 10 }),
    q.scen('q15', 'Escalate a slip early.', "You realize Thursday you cannot finish the banner due Saturday.",
      'You own the banner',
      ['Tell the lead today and propose a swap', 'Stay quiet and hope', 'Post apologies on Saturday morning'],
      0,
      ['Two days of slack beats zero.', 'Silence turns a small slip into a failure.', 'Saturday apologies help nobody.'],
      'Raise slips the day you spot them, with a fix attached.', { xp: 10 }),
    q.chat('q16', 'Coach an early confession.', "Mika posts at 11pm: 'I haven't started the tickets 😅'",
      [{ from: 'Mika', text: "Guyss hindi ko pa nasimulan tickets 😭 sorry" }],
      ['Thanks for the early flag - swap tasks with Ana?', 'Why are you like this??', 'Leave it on read'],
      0,
      ['Reward honesty with a fix, not a scolding.', 'Shaming teaches the team to hide next time.', 'Ignoring leaves tickets undone.'],
      'Early confessions deserve solutions, not punishments.', { xp: 10 }),
  ],

  'pm-l09-managing-risks': (q) => [
    q.flash('q9', 'Picture risk planning.', '☔🌧️', 'Plan for rain before it falls', 'sky',
      ['Risk', 'Problem', 'Deliverable', 'Milestone'], 0,
      'A risk has not happened yet - you prepare for it early.'),
    q.pairs('q10', 'Pair risks with responses.', 'Match each risk to its response.',
      ['Outdoor event, rainy season', 'Paint price rising', 'Only one printer in town', 'Volunteers may back out'],
      ['Reserve a covered backup', 'Buy early at today\u2019s price', 'Get a second quote now', 'Recruit two extras'],
      'Likely, damaging risks earn a prepared response.', { xp: 10 }),
    q.tf('q11', 'Separate risk from problem.', 'A torn tent this morning is a risk.', false,
      'It already happened - that makes it a problem to fix today.', { xp: 8 }),
    q.bank('q12', 'Rank risks properly.', 'Rank risks by how ___ and how damaging they are.',
      ['likely', 'funny', 'rare', 'late'], 0,
      'Likelihood plus damage decides which risks get responses first.', { xp: 8, ci: 1 }),
    q.sort('q13', 'Sort risks from problems.', 'Risk or problem?',
      ['Risk', 'Problem'],
      [['Rain forecast for Saturday', 0], ['Tarp tore this morning', 1], ['Supplier may raise prices', 0], ['Paint ran out yesterday', 1]],
      'Not yet = risk; already happened = problem.', { xp: 10 }),
    q.scen('q14', 'Respond to the top risk.', 'Fundraiser polos: one printer in town quotes next-week delivery; your deadline is 5 days.',
      'You run the fundraiser',
      ['Order today and line up a backup shop', 'Wait - maybe the quote improves', 'Blame the printer if it is late'],
      0,
      ['Act early and keep a plan B alive.', 'Waiting burns your 5-day margin.', 'Blame does not deliver polos.'],
      'Top risks get action plus a backup, not wishes.', { xp: 10 }),
    q.chat('q15', 'Defend risk planning.', "Teammate: 'Risk planning is paranoia. Let's just start!'",
      [{ from: 'Kuya Raffy', text: 'Paranoia yan! Simulan na lang natin!' }],
      ['Five minutes of listing saves peso-losses later', 'Tama, skip it', 'Risks are for leaders only'],
      0,
      ['Cheap preparation beats expensive surprises.', 'Skipping the list invites the surprises back.', 'Everyone spots risks, not just leaders.'],
      'Risk lists are the cheapest insurance a small team buys.', { xp: 10 }),
    q.spot('q16', 'Audit a weak risk plan.', 'Tap the holes in this risk plan.',
      [['Plan: outdoor barangay event', false], ['Backup venue reserved', false], ['Rain response: hope it does not rain', true], ['No list of who brings what', true]],
      'Hoping is not a response; unclear owners are holes.', { xp: 10 }),
  ],

  'pm-l10-tracking-and-closing': (q) => [
    q.flash('q9', 'Picture weekly tracking.', '📊✅', 'Plan vs done, weekly', 'mint',
      ['Tracking', 'Scope creep', 'Handover', 'Procurement'], 0,
      'Tracking compares finished work and spent pesos against the plan.'),
    q.steps('q10', 'Order the weekly review.', 'Order the weekly review.',
      ['List tasks done', 'Compare against the plan', 'Note money spent', 'Adjust the next week'],
      'Done, compared, counted, adjusted - every week.', { xp: 10 }),
    q.tf('q11', 'Time tracking right.', 'Tracking happens only at the end of the project.', false,
      'Weekly checks catch gaps while fixes are still cheap.', { xp: 8 }),
    q.bank('q12', 'Track the pesos too.', 'Compare money ___ against the budget weekly.',
      ['spent', 'planned', 'earned', 'saved'], 0,
      'Spent versus planned shows leaks while they are small.', { xp: 8, ci: 1 }),
    q.pairs('q13', 'Turn signals into actions.', 'Match each signal to its action.',
      ['Volunteers short', 'Half the budget spent at 80% of time', 'Milestone missed', 'Ticket sales low'],
      ['Recruit now', 'Recheck the costs', 'Reschedule dependents', 'Push promotion this week'],
      'Tracking only pays off when signals get same-week actions.', { xp: 10 }),
    q.sort('q14', 'Sort tracking from closing.', 'Tracking move or closing move?',
      ['Tracking', 'Closing'],
      [['Compare plan vs actual', 0], ['Return borrowed tools', 1], ['Update the budget sheet', 0], ['Hand deliverables to the client', 1]],
      'Tracking runs weekly; closing happens once, deliberately.', { xp: 10 }),
    q.scen('q15', 'React to a lagging week.', 'Week 3 of 6: only 2 of 10 tasks are done.',
      'You run the review',
      ['Find out why, replan this week', 'Add 5 more tasks', 'Wait - momentum comes later'],
      0,
      ['A replan now can still save the date.', 'Adding load to a lagging plan sinks it.', 'Momentum needs a plan, not waiting.'],
      'Lag discovered early is replanned, not ignored.', { xp: 10 }),
    q.chat('q16', 'Keep the money visible.', "Treasurer: 'Budget sheet is boring. Skip this week?'",
      [{ from: 'Jun', text: 'Boring yang sheet na yan. Skip muna?' }],
      ['One skipped week hides leaks - 5 minutes lang', 'Sure, skip it', 'Compute everything at closing'],
      0,
      ['Small leaks surface while they are still small.', 'Skipped weeks stack surprises.', 'Closing math without weekly math is guesswork.'],
      'Weekly peso checks keep the budget honest.', { xp: 10 }),
  ],

  'pm-l11-handover-and-turnover': (q) => [
    q.flash('q9', 'Picture a clean turnover.', '🔑📦', 'Keys, files and tips handed over', 'yellow',
      ['Handover', 'Kickoff', 'Risk list', 'Timeline'], 0,
      'Handover means the client can use the result without you.'),
    q.pairs('q10', 'Pair turnover items with purposes.', 'Match each item to its purpose.',
      ['Paint leftovers', 'Maintenance tips', 'Support window', 'Completion report'],
      ['Future touch-ups', 'Keeps the result working', 'Small fixes after turnover', 'Official record of delivery'],
      'Turnover includes what the result needs to survive.', { xp: 10 }),
    q.tf('q11', 'Define the support window.', 'A support window means you fix small issues after turnover.', true,
      'A short window keeps the project closed but helpful.', { xp: 8 }),
    q.bank('q12', 'Include the care guide.', 'Turnover includes the finished work and ___ tips.',
      ['maintenance', 'fashion', 'cooking', 'random'], 0,
      'Care tips keep the result useful after you leave.', { xp: 8, ci: 1 }),
    q.steps('q13', 'Order the turnover.', 'Order the turnover.',
      ['List all deliverables', 'Walk the client through each', 'Hand over maintenance tips', 'Agree on the support window'],
      'List, walk through, care tips, support terms.', { xp: 10 }),
    q.sort('q14', 'Sort handover from planning.', 'Handover item or planning item?',
      ['Handover', 'Planning'],
      [['Keys to the new stall', 0], ['Task list for next week', 1], ['Files folder for the client', 0], ['Budget draft', 1]],
      'Handover passes results; planning prepares work.', { xp: 10 }),
    q.scen('q15', 'Honor the window.', 'Three days after turnover the client calls: a sticker is peeling. You promised a 2-week support window.',
      'You led the project',
      ['Fix it free within the window', 'Quote it as a new project', 'Ignore the call'],
      0,
      ['The window exists for exactly this moment.', 'Billing small fixes burns goodwill.', 'Ignoring calls kills referrals.'],
      'Honor the window - it protects your reputation.', { xp: 10 }),
    q.swipe('q16', 'Audit a turnover.', 'Hurts the turnover or makes it clean?', 'Hurts it', 'Makes it clean',
      [['Skipping the walkthrough', true], ['A labeled files folder', false], ['No written maintenance tips', true], ['Paint leftovers included', false], ['Ghosting after payment', true]],
      'Clean turnovers hand over results, records and care.', { xp: 10 }),
  ],

  'pm-l12-lessons-learned-review': (q) => [
    q.flash('q9', 'Picture the review ritual.', '📝💬', 'Worked? Hurt? Try next?', 'lavender',
      ['Lessons learned', 'Budget', 'Stakeholders', 'Timeline'], 0,
      'A review asks what worked, what hurt and what to try next.'),
    q.steps('q10', 'Order the review.', 'Order the review.',
      ['Close the project', 'Ask every helper', 'Write worked and hurt', 'Read the page before planning next'],
      'Close, hear everyone, write one page, reread it next time.', { xp: 10 }),
    q.tf('q11', 'Pick the right moment.', 'Hold the review while memories are fresh.', true,
      'Within a week, helpers still remember what really happened.', { xp: 8 }),
    q.bank('q12', 'Keep lessons readable.', 'Write the lessons on one ___ so people actually read it.',
      ['page', 'novel', 'wall', 'slideshow'], 0,
      'One page gets reread; ten pages get forgotten.', { xp: 8, ci: 1 }),
    q.pairs('q13', 'Pair habits with benefits.', 'Match each habit to its benefit.',
      ['Review within a week', 'Ask every helper', 'One-page write-up', 'No blame questions'],
      ['Memories still fresh', 'The paint mixer spots real issues', 'Easy to reread later', 'People speak honestly'],
      'Fast, inclusive, short and blame-free - the review recipe.', { xp: 10 }),
    q.sort('q14', 'Sort review from blame.', 'Review question or blame question?',
      ['Review', 'Blame'],
      [['What slowed the painting?', 0], ['Who messed up the tent?', 1], ['What will we try next time?', 0], ['Whose fault is the budget?', 1]],
      'Reviews hunt improvements; blame hunts scapegoats.', { xp: 10 }),
    q.scen('q15', 'Phrase the right question.', 'The budget ran over by ₱400. Which review question fits?',
      'You facilitate the review',
      ['Which estimate was off, and why?', 'Who forgot the receipts?', 'Nothing - just move on'],
      0,
      ['Estimates are fixable next project.', 'Receipt-shaming teaches hiding.', 'Moving on repeats the ₱400 loss.'],
      'Ask about causes and next tries, never culprits.', { xp: 10 }),
    q.chat('q16', 'Defend the review.', "Teammate: 'Reviews waste time - we already finished!'",
      [{ from: 'Kuya Raffy', text: 'Tapos na! Review pa ba? Sayang oras.' }],
      ['The page saves the next project - 20 minutes lang', 'Fine, skip it', 'Reviews are for big projects only'],
      0,
      ['20 minutes now buys a smarter next start.', 'Skipping repeats old mistakes.', 'Small projects teach the sharpest lessons.'],
      'The review is how one project pays the next one.', { xp: 10 }),
  ],

  'pm-l13-wrap-up-documents': (q) => [
    q.flash('q9', 'Name the money record.', '🧾', 'Every peso matched to budget', 'mint',
      ['Expense summary', 'Completion report', 'Lessons page', 'Invitation'], 0,
      'The expense summary matches every peso against the plan.'),
    q.pairs('q10', 'Pair records with questions.', 'Match each record to the question it settles.',
      ['Completion report', 'Expense summary', 'Lessons page', 'Photo album'],
      ['What was delivered, when?', 'Where did the pesos go?', 'What do we do better?', 'What did it look like?'],
      'Good records settle arguments months later.', { xp: 10 }),
    q.tf('q11', 'Keep small receipts.', 'Keep receipts even for small purchases.', true,
      'Small receipts complete the expense summary and protect trust.', { xp: 8 }),
    q.bank('q12', 'Audit against the plan.', 'Match every peso spent against the ___.',
      ['budget', 'weather', 'attendance', 'menu'], 0,
      'The budget is the yardstick the expense summary uses.', { xp: 8, ci: 1 }),
    q.steps('q13', 'Order closing documents.', 'Order the closing paperwork.',
      ['Collect all receipts', 'Fill the expense summary', 'Write the completion report', 'Save everything in one folder'],
      'Receipts, summary, report, one folder.', { xp: 10 }),
    q.sort('q14', 'Sort documents from extras.', 'Closing document or celebration item?',
      ['Document', 'Celebration'],
      [['Expense summary', 0], ['Thank-you cake', 1], ['Completion report', 0], ['Bunting flags', 1]],
      'Records settle questions; celebrations reward the team.', { xp: 10 }),
    q.scen('q15', 'Answer months later.', 'Six months on, the council asks: what did the cleanup cost? You kept the expense summary.',
      'You closed that project',
      ['Send the one-page summary same day', 'Reconstruct it from memory', 'Say the records got lost'],
      0,
      ['One folder, one answer, full trust.', 'Memory math invites doubt.', 'Lost records end future invitations.'],
      'Wrap-up records exist for the questions that come later.', { xp: 10 }),
    q.spot('q16', 'Audit the records folder.', 'Tap what will cause trouble later.',
      [['completion-report.pdf', false], ['expense-summary-final-v2.xlsx', false], ['scan1.jpg, scan2.jpg - unnamed', true], ['receipts loose in a bag', true]],
      'Unnamed files and loose receipts cannot settle questions.', { xp: 10 }),
  ],

  'pm-l14-your-next-project': (q) => [
    q.flash('q9', 'Picture the next step.', '🚀', 'One notch bigger, full toolkit', 'coral',
      ['Next project', 'Giant leap', 'Long break', 'Other people\u2019s job'], 0,
      'The next project stretches you one notch, not twice as far.'),
    q.pairs('q10', 'Reuse the toolkit.', 'Match each tool to its next-project job.',
      ['Goal and criteria', 'Task breakdown', 'Risk list', 'Lessons page'],
      ['Say what done means', 'Make work assignable', 'Prepare responses early', 'Avoid old mistakes'],
      'The toolkit repeats; only the project content changes.', { xp: 10 }),
    q.tf('q11', 'Size the next step.', 'Your next project should be twice as big as your last.', false,
      'One notch bigger stretches skills without breaking them.', { xp: 8 }),
    q.bank('q12', 'Recall the growth rule.', 'Grow one notch bigger, not ___ as big.',
      ['twice', 'thrice', 'half', 'slightly'], 0,
      'Doubling at once doubles the ways it can fail.', { xp: 8, ci: 1 }),
    q.steps('q13', 'Order the next start.', 'Order your next project start.',
      ['Read your lessons page', 'Pick a one-notch bigger goal', 'Run the toolkit steps', 'Close with records'],
      'Lessons first, sensible size, toolkit, clean close.', { xp: 10 }),
    q.sort('q14', 'Sort trust builders.', 'Grows trust or risks burnout?',
      ['Grows trust', 'Risks burnout'],
      [['Finish a small real project', 0], ['Promise a huge half-planned gig', 1], ['Hand over cleanly', 0], ['Skip planning to start fast', 1]],
      'Finished, well-closed work builds reputation.', { xp: 10 }),
    q.scen('q15', 'Choose the next gig.', 'Last project: a 1-day booth with 3 helpers. Which next project fits?',
      'You are choosing',
      ['A 2-day fair booth with 5 helpers', 'A 3-day town bazaar, solo', 'No more projects ever'],
      0,
      ['One notch up: a bit bigger, never double.', 'Solo triple-size work breaks anyone.', 'Quitting wastes the toolkit you built.'],
      'Sensible growth keeps quality and energy.', { xp: 10 }),
    q.chat('q16', 'Push back kindly.', "Friend: 'Coach says take the huge festival gig - say yes na!'",
      [{ from: 'Bianca', text: 'Sabi ni coach, yes na agad sa festival!' }],
      ['Not yet - one notch bigger first', 'Yes, jump in!', 'Never take any risk at all'],
      0,
      ['Growth is a ladder, not a cliff.', 'Overreach now, disappoint everyone later.', 'Total caution also stalls growth.'],
      'Say yes to projects one notch above your last.', { xp: 10 }),
  ],
};

// ------------------------------------------------------------- new module --
const M4 = {
  id: 'm4',
  title: 'Real Projects, Real Tools',
  description: 'Execution skills for your next project: budgets, schedules, suppliers and leading your team day to day.',
  accent: 'blue',
  lessons: ['pm-l15-project-budgets', 'pm-l16-reading-a-schedule', 'pm-l17-suppliers-and-quotes', 'pm-l18-leading-the-team'],
  objectives: [
    'Estimate and track a small project budget',
    'Read a schedule chart: bars, flags and dependencies',
    'Handle suppliers: quotes, deliveries and payments',
    'Lead a small team with clear, kind routines',
  ],
  exam: {
    questionCount: 10,
    durationMinutes: 10,
    passScore: 70,
    passBonusXp: 40,
    blueprint: [{ topicId: TOPIC, count: 10 }],
  },
};

// ---- lesson content for m4 ------------------------------------------------
const L15_STUB = { id: 'pm-l15-project-budgets', moduleId: 'm4' };
const L15 = {
  id: 'pm-l15-project-budgets',
  title: 'Simple Project Budgets',
  subtitle: 'Pesos with a plan before the work starts.',
  body: 'A project budget lists what the work will cost before any money moves. Start from the task list: every task that needs materials or services gets a cost line, priced by asking suppliers or checking recent receipts. Add the lines together, then add a small buffer, usually about ten percent, for honest surprises like price hikes or one more trip to the hardware store. During the project, record every purchase with a receipt and compare the running total against the budget weekly. When a cost rises, the buffer absorbs it first, and the team hears about it before the money runs out, not after.',
  cards: [
    { text: 'A project budget prices every task before money moves.', icon: 'calculator' },
    { text: 'Buffer: about ten percent spare for honest surprises.', icon: 'shield-checkmark' },
    { text: 'Record every purchase with a receipt, then compare weekly.', icon: 'document-text', example: 'Paint ₱1,200 + brushes ₱350 + buffer ₱155.' },
    { text: 'When a cost rises, the buffer absorbs it first.', icon: 'trending-up' },
  ],
  objectives: ['Estimate a small project budget line by line', 'Track spending against the plan and use the buffer wisely'],
  questions: (q) => [
    q.mc('q1', 'Define a project budget.', 'What does a project budget list?',
      ['Costs before money moves', 'Tasks after the deadline', 'Team names and ages', 'Rain forecasts'], 0,
      'A budget prices tasks up front so spending follows the plan.', { xp: 8, ci: 0 }),
    q.tf('q2', 'Place the buffer inside the total.', 'The buffer is part of the budget.', true,
      'Buffer is planned spare money inside the total, not secret extra cash.', { xp: 8, ci: 1 }),
    q.pairs('q3', 'Name the budget terms.', 'Match each budget term.',
      ['Budget', 'Cost line', 'Buffer', 'Receipt'],
      ['Total pesos you may spend', 'One task\u2019s priced materials', 'Spare pesos for surprises', 'Proof of a purchase'],
      'Four terms that keep project money traceable.', { xp: 10, ci: 0 }),
    q.bank('q4', 'Recall the buffer share.', 'Add about ___ percent buffer for honest surprises.',
      ['ten', 'fifty', 'zero', 'negative'], 0,
      'Ten percent absorbs small hikes without breaking the total.', { xp: 8, ci: 1 }),
    q.mc('q5', 'List real budget lines.', 'Which belongs on a repaint budget?',
      ['Paint, brushes, buffer', 'Team birthdays', 'New phones for fun', 'Movie tickets'], 0,
      'Budget lines come from task needs: materials plus a spare slice.', { xp: 8, ci: 0 }),
    q.flash('q6', 'Recognize spending proof.', '🧾', 'Every peso has proof', 'mint',
      ['Receipt', 'Invitation', 'Recipe', 'Permit'], 0,
      'Receipts make every peso traceable.', { xp: 8, ci: 2 }),
    q.scen('q7', 'Compare quotes beyond price.', 'Repainting your carinderia: quote A ₱2,800 with receipts and a list; quote B ₱2,200, no receipt, no list.',
      'You manage the budget',
      ['Take A: priced, with receipts', 'Take B: cheaper is smarter', 'Split the job between both quotes'], 0,
      ['Traceable costs keep the buffer honest.', 'No receipts means no proof where pesos went.', 'Two suppliers double the confusion.'],
      'A quote without records hides its real cost.', { xp: 10, ci: 2 }),
    {
      ...base('', L15_STUB, 'allocate_budget', 'Split a small repaint budget.', 'Split ₱3,000 for the repaint.',
      'Paint carries most weight; tools and buffer complete the plan.', 12, 2, 0),
      id: 'PLACEHOLDER-Q8', currencyLabel: '₱', total: 3000, tolerance: 100,
      categories: [
        { id: 'cat1', label: 'Paint', min: 1000, max: 2000 },
        { id: 'cat2', label: 'Tools', min: 200, max: 700 },
        { id: 'cat3', label: 'Buffer', min: 200, max: 1000 },
      ],
      target: { cat1: [1300, 1700], cat2: [350, 550], cat3: [400, 900] },
    },
    q.tf('q9', 'Use the buffer first.', 'When paint prices rise, the buffer absorbs it first.', true,
      'Buffer exists for honest surprises - then the team hears about it.', { xp: 8, ci: 3 }),
    q.sort('q10', 'Sort planned from leaked.', 'Planned spend or leaked peso?',
      ['Planned', 'Leaked'],
      [['Paint per the quote', 0], ['Milk tea while shopping', 1], ['Brushes from the list', 0], ['Snacks kasi sale', 1], ['Quoted delivery fee', 0]],
      'Listed lines spend; unplanned cravings leak.', { xp: 10, ci: 2 }),
    q.steps('q11', 'Order the budget build.', 'Order the budget build.',
      ['List the task materials', 'Price each line', 'Add a ten percent buffer', 'Set the total'], 
      'Materials, prices, buffer, total - before any buying.', { xp: 10, ci: 0 }),
    q.chat('q12', 'Keep spending traceable.', "Treasurer Jun: 'Buy na lang, receipt na lang later!'",
      [{ from: 'Jun', text: 'Bili na tayo, resibo na lang later!' }],
      ['Price it first, buy with a receipt', 'Go - receipts are optional', 'Use my money, skip records'], 0,
      ['Priced, receipted buying keeps trust.', 'Optional receipts hide leaks.', 'Untracked personal money ends arguments badly.'],
      'No receipt, no trace; no price, no plan.', { xp: 10, ci: 2 }),
    q.swipe('q13', 'Catch leaks in real time.', 'Leaked peso or planned peso?', 'Leaked', 'Planned',
      [['Paint from the quote', false], ['Milk tea run mid-errand', true], ['Brushes on the list, on sale', false], ["New shirt 'for luck'", true], ['Delivery fee, quoted', false]],
      'If it was priced before buying, it is planned.', { xp: 10, ci: 2 }),
    q.spot('q14', 'Audit a budget draft.', 'Tap what breaks this budget.',
      [['Paint ₱1,400, quoted', false], ['Buffer ₱300, set aside', false], ['Misc: whatever it takes', true], ['No receipts to be kept', true]], 
      "'Whatever it takes' and no receipts break budgets.", { xp: 10, ci: 3 }),
    q.bank('q15', 'Compare weekly.', 'Compare your running total against the ___ every week.',
      ['budget', 'weather', 'attendance', 'menu'], 0,
      'Weekly comparison catches leaks while they are small.', { xp: 8, ci: 2 }),
    q.scen('q16', 'Respond to a cost surprise.', 'Week 2: paint prices rose 20 percent. Paint line ₱1,400; buffer ₱300.',
      'You own the budget',
      ['Use the buffer and tell the team today', 'Hide it and hope prices fall', 'Cancel the whole repaint'], 0,
      ['The buffer does its job; the team stays informed.', 'Hidden surprises grow into budget collapses.', 'Canceling wastes the work already done.'],
      'Surprises go through the buffer, loudly not silently.', { xp: 12, ci: 1 }),
  ],
};

const L16 = {
  id: 'pm-l16-reading-a-schedule',
  title: 'Reading a Simple Schedule',
  subtitle: 'Bars, flags and arrows on real dates.',
  body: 'A schedule chart turns your task list into bars on a calendar. Each bar is one task, and its length shows the days it needs. A flag marks a milestone, a moment with no duration, while an arrow between bars shows a dependency: printing cannot start until the design is approved. Bars sharing the same dates run in parallel, which is where small teams gain time. Reading the chart weekly answers three questions fast: what is running now, what is waiting, and what slips if a bar grows longer.',
  cards: [
    { text: 'Each bar is one task with its dates.', icon: 'stats-chart' },
    { text: 'A flag marks a milestone; an arrow marks a wait.', icon: 'flag', example: 'Design approved, then printing.' },
    { text: 'Bars sharing dates run in parallel.', icon: 'swap-horizontal' },
    { text: 'Read the chart weekly: now, waiting, what slips.', icon: 'calendar' },
  ],
  objectives: ['Read bars, milestones and dependencies on a schedule chart', 'Predict what slips when a task grows longer'],
  questions: (q) => [
    q.mc('q1', 'Read what a bar means.', 'What does one bar on a schedule show?',
      ['One task and its dates', "One teammate's salary", 'The whole project grade', 'The weather next week'], 0,
      'A bar is a task stretched across the days it needs.', { xp: 8, ci: 0 }),
    q.tf('q2', 'Recall milestone marks.', 'Milestones get long bars on the chart.', false,
      'A milestone is a moment, not work - it takes a flag, not days.', { xp: 8, ci: 1 }),
    q.pairs('q3', 'Name the chart parts.', 'Match each chart part.',
      ['Bar', 'Flag', 'Arrow', 'Buffer'],
      ['A task with dates', 'A zero-day checkpoint', 'A wait between tasks', 'Spare days before a deadline'],
      'Bars, flags, arrows and buffer - the four chart marks.', { xp: 10, ci: 0 }),
    q.bank('q4', 'Trace a dependency.', 'Printing waits until the design is ___.',
      ['approved', 'printed', 'trending', 'delicious'], 0,
      'Approvals are the waits arrows usually draw.', { xp: 8, ci: 1 }),
    q.mc('q5', 'Spot the dependency.', 'Printing cannot start before design approval. On the chart this is…',
      ['An arrow between bars', 'A longer bar', 'A bigger flag', 'A second calendar'], 0,
      'Dependencies are drawn as arrows: this waits for that.', { xp: 8, ci: 1 }),
    q.flash('q6', 'Recognize the chart.', '📊🗓️', 'Bars, flags, arrows over dates', 'sky',
      ['Schedule chart', 'Recipe card', 'Score sheet', 'Packing list'], 0,
      'Bars over dates are the signature of a schedule chart.', { xp: 8, ci: 0 }),
    q.scen('q7', 'Predict the slip.', 'The painting bar grew three days. Which work moves?',
      'You read the chart',
      ['Only tasks that depend on painting', 'The whole project ends', 'Nothing - bars are decorative'], 0,
      ['Dependents slide; parallel work continues.', 'One bar rarely ends a project.', 'Decorative charts waste their lesson.'],
      'Slips travel along the arrows, not everywhere.', { xp: 10, ci: 1 }),
    q.steps('q8', 'Order building a chart.', 'Order building the chart.',
      ['List the tasks', 'Order them by dependencies', 'Give each a dated bar', 'Mark milestones with flags'],
      'List, order, date, flag.', { xp: 10, ci: 0 }),
    q.tf('q9', 'Read parallel work.', 'Two bars on the same dates run in parallel.', true,
      'Same dates means side by side - the small team\u2019s speed hack.', { xp: 8, ci: 2 }),
    q.sort('q10', 'Sort parallel from waiting.', 'Runs now or waits?',
      ['Runs now', 'Waits'],
      [['Design while copywriting runs', 0], ['Printing after approval', 1], ['Buying brushes anytime', 0], ['Programs after final names', 1]],
      'No arrow: run it in parallel. Arrow: it waits.', { xp: 10, ci: 2 }),
    q.spot('q11', 'Audit the schedule.', 'Tap the schedule mistakes.',
      [['Cleanup: Saturday, all helpers', false], ['Waiver printing: Saturday, needs permit first', true], ['Volunteer texts: Friday', false], ['No buffer before the event', true]],
      'Same-day dependencies and zero buffer break schedules.', { xp: 10, ci: 3 }),
    q.chat('q12', 'Defend the chart.', "Kuya Raffy: 'Charts are extra work - kaya na sa-isip!'",
      [{ from: 'Kuya Raffy', text: 'Extra work yan! Kaya na sa-isip yan.' }],
      ['One glance shows who waits on whom', 'Tama, burn the chart', 'Charts are for CEOs only'], 0,
      ['Charts turn memory into one glance.', 'Mental charts evaporate by Wednesday.', 'Small teams need them most.'],
      'The chart is cheaper than one forgotten dependency.', { xp: 10, ci: 2 }),
    q.swipe('q13', 'Audit schedule health.', 'Healthy schedule or fragile schedule?', 'Fragile', 'Healthy',
      [['Buffer day before launch day', false], ['Every task packed on deadline day', true], ['Two tasks running in parallel', false], ['Printing one day before the event', true], ['Milestones flagged', false]],
      'Buffer, parallel bars and flags hold schedules together.', { xp: 10, ci: 2 }),
    q.mc('q14', 'Find the movable task.', 'Which task can move without moving the event date?',
      ['One nothing depends on', 'The venue booking', 'The final rehearsal', 'Permit signing day'], 0,
      'Tasks without dependents can slide; critical ones drag the date.', { xp: 8, ci: 1 }),
    q.bank('q15', 'Find the critical chain.', 'The longest chain of dependent bars sets the ___.',
      ['end date', 'menu', 'budget', 'theme'], 0,
      'The longest dependent chain is the project\u2019s spine.', { xp: 8, ci: 1 }),
    q.scen('q16', 'Replan a slipped milestone.', 'The venue booking milestone slipped one week; everything depends on it.',
      'You own the schedule',
      ['Move dependent bars, warn the team today', 'Move nothing and hope it fits', 'Delete the milestone flag only'], 0,
      ['Dependents shift together, loudly and early.', 'Hoping welds the slip into the deadline.', 'Deleting the flag hides the slip.'],
      'When the spine moves, the chart moves with it.', { xp: 12, ci: 1 }),
  ],
};

const L17 = {
  id: 'pm-l17-suppliers-and-quotes',
  title: 'Working with Suppliers',
  subtitle: 'Quotes, deliveries and polite follow-ups.',
  body: 'Suppliers turn your task list into materials, and treating them professionally gets you better prices and fewer surprises. Ask two or three suppliers for a written quote with the same details: items, quantities, price and delivery date. Compare quotes on the total, not the sticker price, because delivery fees and small extras hide in the fine print. Confirm the delivery date in writing, since your schedule depends on it. Keep every receipt, pay on the agreed terms, and send a short thank-you message. Suppliers remember easy customers, and your next project starts with better prices.',
  cards: [
    { text: 'Get 2-3 written quotes with the same details.', icon: 'document-text' },
    { text: 'Compare totals, not sticker prices.', icon: 'calculator', example: '₱95 + ₱40 delivery beats ₱100 free.' },
    { text: 'Confirm delivery dates in writing.', icon: 'calendar' },
    { text: 'Pay on terms, keep receipts, say thanks.', icon: 'thumbs-up' },
  ],
  objectives: ['Compare supplier quotes on totals, not sticker prices', 'Manage deliveries and payments so the schedule holds'],
  questions: (q) => [
    q.mc('q1', 'Recall the quote count.', 'How many quotes should you ask for?',
      ['Two or three', 'Only one', 'Ten, always', 'None - trust kuya'], 0,
      'Two or three quotes reveal a fair price range.', { xp: 8, ci: 0 }),
    q.tf('q2', 'Compare on totals.', 'Compare quotes on the total, not the sticker price.', true,
      'Delivery fees and extras hide in the total.', { xp: 8, ci: 1 }),
    q.pairs('q3', 'Name the supplier terms.', 'Match each supplier term.',
      ['Quote', 'Delivery date', 'Receipt', 'Terms'],
      ['Written price for listed items', 'When materials arrive', 'Proof you paid', 'When payment is due'],
      'Quote, date, receipt, terms - the professional four.', { xp: 10, ci: 0 }),
    q.bank('q4', 'Ask comparably.', 'Ask every supplier for the ___ details to compare fairly.',
      ['same', 'newer', 'secret', 'longer'], 0,
      'Identical lists make quotes comparable.', { xp: 8, ci: 0 }),
    q.mc('q5', 'Compute the real total.', 'Quote A: ₱95 each plus ₱40 delivery. Quote B: ₱100 each, free delivery. For 20 pieces?',
      ['A: ₱1,940 total', 'B: sticker looks smaller', 'Both, always', 'Neither: renegotiate'], 0,
      'A: 20 x ₱95 + ₱40 = ₱1,940. Totals beat sticker prices.', { xp: 10, ci: 1, diff: 2 }),
    q.flash('q6', 'Picture the promise.', '🚚📅', 'Materials promised on a date', 'yellow',
      ['Delivery date', 'Birthday', 'Exam day', 'Payday'], 0,
      'Your schedule rides on the promised delivery date.', { xp: 8, ci: 1 }),
    q.scen('q7', 'Nail down the date.', "The printer quotes a price but says 'bahala na' on pickup time. Your event is Saturday.",
      'You manage printing',
      ['Ask for a written pickup date', 'Accept and hope', 'Print at midnight yourself'], 0,
      ['A written date can be planned around.', 'Bahala na is not a schedule.', 'Midnight DIY printing risks quality.'],
      'Dates live in writing, not in vibes.', { xp: 10, ci: 1 }),
    q.steps('q8', 'Order the sourcing flow.', 'Order the sourcing steps.',
      ['List items and quantities', 'Send the same list to 3 suppliers', 'Compare totals and dates', 'Confirm in writing, keep the quote'],
      'One list, three quotes, total comparison, written confirm.', { xp: 10, ci: 0 }),
    q.tf('q9', 'Build supplier goodwill.', 'A supplier who remembers you gives faster quotes next time.', true,
      'Easy customers - clear lists, on-time payment - get priority service.', { xp: 8, ci: 2 }),
    q.sort('q10', 'Sort professional moves.', 'Professional move or risky move?',
      ['Professional', 'Risky'],
      [['Written quote request', 0], ["Verbal 'text na lang' price", 1], ['Receipt for every payment', 0], ['Cash with no record', 1]],
      'Paper trails protect both sides.', { xp: 10, ci: 2 }),
    q.spot('q11', 'Audit supplier habits.', 'Tap what invites trouble.',
      [['List sent to 3 suppliers', false], ['Quotes compared on totals', false], ["Delivery date: 'whenever po'", true], ['Payment: cash, no receipt', true]],
      "Vague dates and unrecorded cash invite disputes.", { xp: 10, ci: 3 }),
    q.chat('q12', 'Follow up politely.', "Nanay Nora: 'Anak, the lumber quote is 3 days late. Follow up?'",
      [{ from: 'Nanay Nora', text: 'Anak, 3 days na walang quote yung lumber.' }],
      ['Polite message: confirm the date today, please', 'Angry post on their page', 'Wait forever in silence'], 0,
      ['Polite pressure keeps the deal alive.', 'Public anger burns the bridge.', 'Silence never produces a quote.'],
      'A short, polite nudge is the professional move.', { xp: 10, ci: 2 }),
    q.swipe('q13', 'Read supplier signals.', 'Red flag or green flag?', 'Red flag', 'Green flag',
      [['Refuses to write the price', true], ['Sends an itemized written quote', false], ['Price changes every text', true], ['Confirms delivery in writing', false], ['No official receipt', true]],
      'Written, itemized, consistent suppliers are keepers.', { xp: 10, ci: 2 }),
    q.bank('q14', 'Keep the trail.', 'Keep every ___ so every peso is traceable.',
      ['receipt', 'story', 'meme', 'coupon'], 0,
      'Receipts close the loop from quote to payment.', { xp: 8, ci: 2 }),
    q.mc('q15', 'Earn better deals.', 'What builds better prices on your next project?',
      ['Paying on time, easy lists', 'Haggling with insults', 'Losing receipts', 'Last-minute orders'], 0,
      'Suppliers reward reliable, easy customers first.', { xp: 8, ci: 3 }),
    q.scen('q16', 'Handle a bad delivery.', 'Delivery arrived: 2 of 10 chairs arrived cracked.',
      'You receive deliveries',
      ['Photo, note it on the receipt, ask replacement', 'Accept everything silently', 'Refuse the whole delivery and shout'], 0,
      ['Evidence plus a note gets replacements fast.', 'Silent acceptance pays for damage.', 'Shouting loses the supplier entirely.'],
      'Document delivery problems immediately and calmly.', { xp: 12, ci: 1 }),
  ],
};

const L18 = {
  id: 'pm-l18-leading-the-team',
  title: 'Leading Your Team Day to Day',
  subtitle: 'Delegation, motivation and honest talks.',
  body: 'Leading a small project team is mostly clarity plus kindness. Delegate by handing each person a task that fits their skill, with its deadline and what done looks like: own the tickets table, 50 printed by Friday. Motivation is not endless pizza; people stay when their work is visible, thanked and trusted. When conflict appears, usually over workload or credit, talk in private early and restate the shared goal. Praise publicly, correct privately, and end every week by recognizing one specific contribution. A leader who models honest updates makes it safe for everyone else to be honest too.',
  cards: [
    { text: 'Delegate: task plus deadline plus what done looks like.', icon: 'people', example: 'Own tickets: 50 by Friday.' },
    { text: 'Praise publicly, correct privately.', icon: 'thumbs-up' },
    { text: 'People stay when work is visible, thanked, trusted.', icon: 'heart' },
    { text: 'Fix conflict early, in private, on the shared goal.', icon: 'chatbubbles' },
  ],
  objectives: ['Delegate tasks with clear expectations', 'Handle team conflict and motivation day to day'],
  questions: (q) => [
    q.mc('q1', 'Delegate clearly.', 'What makes delegation clear?',
      ['Task, deadline, definition of done', 'A pep talk only', 'Silence until deadline', 'Three people per task'], 0,
      'Name the task, the date and what done looks like.', { xp: 8, ci: 0 }),
    q.tf('q2', 'Choose the praise rule.', 'Praise publicly, correct privately.', true,
      'Public scolding shames; private correction teaches.', { xp: 8, ci: 1 }),
    q.pairs('q3', 'Name the leadership moves.', 'Match each leadership move.',
      ['Delegate', 'Motivate', 'Correct', 'Recognize'],
      ['Hand a task with a deadline', 'Make work visible and thanked', 'Fix in private, early', 'Name one specific weekly win'],
      'Four moves that keep a small team moving.', { xp: 10, ci: 0 }),
    q.bank('q4', 'Recognize specifically.', 'End each week by recognizing one ___ contribution.',
      ['specific', 'random', 'expensive', 'quiet'], 0,
      'Specific recognition tells people what to repeat.', { xp: 8, ci: 2 }),
    q.mc('q5', 'Handle credit conflict.', 'Two members argue over credit for the tarpaulin design. First move?',
      ['Talk privately, restate the shared goal', 'Post about it in the group chat', 'Pick a winner by loudest voice', 'Ignore it until after the event'], 0,
      'Private, early, goal-first talks cool conflicts.', { xp: 10, ci: 2 }),
    q.flash('q6', 'Picture visible work.', '🙌📋', 'One name per task, posted', 'coral',
      ['Task board', 'Menu board', 'Yearbook', 'Recipe box'], 0,
      'A posted task board makes work visible and owned.', { xp: 8, ci: 0 }),
    q.scen('q7', 'Give credit precisely.', 'Ana finished the banner alone; two helpers claimed it too. Morale is slipping.',
      'You lead the check-in',
      ['Credit Ana by name at check-in', 'Credit the whole team vaguely', 'Credit no one, avoid drama'], 0,
      ['Named credit teaches what excellence looks like.', 'Vague credit rewards the claimers too.', 'Silence tells Ana effort is invisible.'],
      'Specific public credit is the cheapest motivation.', { xp: 10, ci: 2 }),
    q.steps('q8', 'Order the delegation.', 'Order the delegation.',
      ["Match the task to the person's skill", 'State deadline and definition of done', 'Check in without hovering', 'Recognize the result'],
      'Match, state, trust, recognize.', { xp: 10, ci: 0 }),
    q.tf('q9', 'Model honesty.', 'A leader who hides bad news teaches the team to hide it too.', true,
      'Honesty models honesty - updates flow both ways.', { xp: 8, ci: 1 }),
    q.sort('q10', 'Rate leader moves.', 'Leader move or leader miss?',
      ['Move', 'Miss'],
      [["'Own the tickets table, 50 by Friday'", 0], ['Doing everything yourself', 1], ['Thanking the paint mixer by name', 0], ['Correcting Ana in front of everyone', 1]],
      'Clear delegation and named thanks are moves; the rest are misses.', { xp: 10, ci: 2 }),
    q.spot('q11', 'Audit team habits.', 'Tap what hurts the team.',
      [['Each task has one named owner', false], ['Deadlines written on the board', false], ['Only the leader may give updates', true], ['Complaints saved for after the event', true]],
      'Update gatekeeping and stored complaints corrode teams.', { xp: 10, ci: 3 }),
    q.chat('q12', 'Rescue a stuck teammate.', "Mika messages at 2am: 'I can't do the layout. I'm sorry. 😭'",
      [{ from: 'Mika', text: "Hindi ko kaya yung layout. Sorry po 😭" }],
      ['Call tomorrow, split the task with Raffy', "'Ano ba yan, useless!'", 'Leave it on read'], 0,
      ['Support plus task-splitting rescues both.', 'Insults guarantee silence next time.', 'Read receipts are not leadership.'],
      'Distress messages need support and a smaller task.', { xp: 10, ci: 2 }),
    q.swipe('q13', 'Rate team habits.', 'Builds the team or breaks the team?', 'Breaks it', 'Builds it',
      [['Specific weekly recognition', false], ['Hovering over every step', true], ['Private correction', false], ["Vague 'someone do this'", true], ['Trusting the owner to deliver', false]],
      'Trust, recognition and privacy build; hovering breaks.', { xp: 10, ci: 2 }),
    q.bank('q14', 'Keep deadlines yours.', 'Delegate the task, never the ___ for it.',
      ['deadline', 'blame', 'pizza', 'theme'], 0,
      'Leaders keep the date; owners keep the work.', { xp: 8, ci: 0 }),
    q.mc('q15', 'Pick lasting motivation.', 'Which motivation lasts longest?',
      ['Visible, thanked, trusted work', 'Endless free pizza', 'Fear of the leader', 'Vague promises of fame'], 0,
      'Recognition and trust outlast snacks and fear.', { xp: 8, ci: 3 }),
    q.scen('q16', 'Handle a quiet dropout.', 'Week 3: one helper stopped showing up without a word.',
      'You lead the team',
      ['Private talk: what happened, reset tasks', 'Call them out in the group chat', 'Silently delete their tasks'], 0,
      ['A private talk finds causes and rebuilds plans.', 'Public callouts create enemies, not helpers.', 'Silent deletion hides a team problem.'],
      'Absences get private conversations, not public trials.', { xp: 12, ci: 2 }),
  ],
};

// --------------------------------------------------------- apply appends ---
const newQuestionsByLesson = {};
let guardFails = [];
function checkLimits(lessonId, q, isPilot, isV2course) {
  if (q.lessonId !== lessonId) guardFails.push(`${lessonId}/${q.id}: lessonId mismatch`);
  const pw = wc(q.prompt);
  const ew = wc(q.explanation);
  if (pw > 28) guardFails.push(`${lessonId}/${q.id}: prompt ${pw} words (hard 28)`);
  if (pw > 20) guardFails.push(`${lessonId}/${q.id}: prompt ${pw} words (target 20)`);
  if (ew > 40) guardFails.push(`${lessonId}/${q.id}: explanation ${ew} words (hard 40)`);
  if (ew > 30) guardFails.push(`${lessonId}/${q.id}: explanation ${ew} words (target 30)`);
  const texts = q.type === 'true_false' ? [] : q.type === 'word_bank' ? (q.bank ?? []).map((b) => b.text) : (q.answers ?? []).map((a) => a.text);
  for (const t of texts) {
    if (wc(t) > 14) guardFails.push(`${lessonId}/${q.id}: answer ${wc(t)} words (hard 14)`);
    if (wc(t) > 10) guardFails.push(`${lessonId}/${q.id}: answer ${wc(t)} words (target 10)`);
  }
  if (q.type === 'picture_flashcard' && q.caption && wc(q.caption) > 8) guardFails.push(`${lessonId}/${q.id}: caption >8 words`);
  if (isPilot) {
    if ((q.type === 'multiple_choice' || q.type === 'true_false') && pw > 12) guardFails.push(`${lessonId}/${q.id}: pilot MC/TF prompt ${pw} words (max 12)`);
    if ((q.type === 'scenario_choice' || q.type === 'chat_reply') && pw > 25) guardFails.push(`${lessonId}/${q.id}: pilot scenario/chat prompt ${pw} words (max 25)`);
    if (q.type === 'multiple_choice') for (const a of q.answers) if (wc(a.text) > 10) guardFails.push(`${lessonId}/${q.id}: pilot option ${wc(a.text)} words (max 10)`);
    if (ew > 25) guardFails.push(`${lessonId}/${q.id}: pilot explanation ${ew} words (max 25)`);
    if (q.xp < 5 || q.xp > 15) guardFails.push(`${lessonId}/${q.id}: xp out of 5-15`);
  } else if (isV2course && (q.xp < 5 || q.xp > 15)) guardFails.push(`${lessonId}/${q.id}: xp out of 5-15`);
}

for (const [lessonId, builder] of Object.entries(APPENDS)) {
  const lesson = byId.get(lessonId);
  if (!lesson) throw new Error(`unknown lesson ${lessonId}`);
  const isPilot = ['pm-l01-what-is-a-project', 'pm-l02-goals-and-success-criteria', 'pm-l03-scope-and-deliverables'].includes(lessonId);
  const q = mk(lesson);
  const existing = lesson.questions;
  const existingLocal = new Set(existing.map((x) => x.id.slice(lessonId.length + 1)));
  const startN = existing.length + 1; // continue numbering past existing qN/iN/xm1
  const built = builder(q).map((question) => {
    let n = startN;
    let local;
    do { local = `q${n}`; n += 1; } while (existingLocal.has(local));
    existingLocal.add(local);
    return { ...question, id: `${lessonId}-${local}` };
  });
  built.forEach((question) => checkLimits(lessonId, question, isPilot, true));
  newQuestionsByLesson[lessonId] = built;
}

// ------------------------------------------------------- build m4 lessons --
const m4Defs = [L15, L16, L17, L18];
const m4LessonsFinal = m4Defs.map((def) => {
  const lesson = { id: def.id, moduleId: 'm4', title: def.title, subtitle: def.subtitle, intro: { body: def.body, cards: def.cards }, objectives: def.objectives, questions: [] };
  const q = mk(lesson);
  const qs = def.questions(q);
  const localIds = qs.map((_, k) => `q${k + 1}`);
  lesson.questions = qs.map((question, k) => {
    const fixed = `${def.id}-${localIds[k]}`;
    const old = question.id; // builders used '' / 'PLACEHOLDER-Q8' style ids
    let json = JSON.stringify(question);
    if (old) json = json.split(`"${old}`).join(`"${fixed}`);
    const out = JSON.parse(json);
    out.id = fixed;
    // re-anchor allocate_budget category/target ids
    if (out.type === 'allocate_budget') {
      out.categories = out.categories.map((c, ci2) => ({ ...c, id: `${fixed}-cat${ci2 + 1}` }));
      const t = {};
      out.categories.forEach((c, ci2) => { t[`${fixed}-cat${ci2 + 1}`] = Object.values(out.target)[ci2]; });
      out.target = t;
    }
    return out;
  });
  lesson.questions.forEach((question) => checkLimits(def.id, question, false, true));
  return lesson;
});

// ------------------------------------------------------------- guards ------
const CHOICE = new Set(['multiple_choice', 'predict_output', 'missing_code', 'correct_syntax', 'find_error']);
const EXTRA = new Set(['true_false', 'word_bank', 'scenario_choice', 'order_steps', 'sort_buckets', 'visual_compare', 'allocate_budget', 'mini_challenge']);
const PILOT_SET = new Set(['pm-l01-what-is-a-project', 'pm-l02-goals-and-success-criteria', 'pm-l03-scope-and-deliverables']);
const allIds = new Set(course.lessons.flatMap((l) => l.questions.map((x) => x.id)));

function auditLesson(lesson) {
  const qs = lesson.questions;
  if (qs.length < 15 || qs.length > 20) guardFails.push(`${lesson.id}: ${qs.length} exercises (need 15-20)`);
  const mc = qs.filter((x) => x.type === 'multiple_choice').length;
  if (mc > 3) guardFails.push(`${lesson.id}: ${mc} multiple_choice`);
  if (!qs.some((x) => x.type === 'match_pairs')) guardFails.push(`${lesson.id}: no match_pairs`);
  if (qs.filter((x) => EXTRA.has(x.type)).length < 2) guardFails.push(`${lesson.id}: fewer than 2 extra-set exercises`);
  let run = 0;
  for (const x of qs) {
    run = CHOICE.has(x.type) ? run + 1 : 0;
    if (run > 2) guardFails.push(`${lesson.id}: >2 choice in a row`);
  }
  for (const x of qs) {
    if (x.type === 'sort_buckets') {
      const counts = new Map();
      for (const item of x.items) counts.set(item.bucketId, (counts.get(item.bucketId) ?? 0) + 1);
      for (const [bid, n] of counts) if (n < 2) guardFails.push(`${lesson.id}: sort bucket ${bid} has ${n} item(s)`);
    }
    if (x.type === 'allocate_budget') {
      const sumLo = Object.values(x.target).reduce((s, r) => s + r[0], 0);
      const sumHi = Object.values(x.target).reduce((s, r) => s + r[1], 0);
      const tol = x.tolerance ?? 0;
      if (sumLo > x.total + tol || sumHi < x.total - tol) guardFails.push(`${lesson.id}: allocate_budget infeasible`);
    }
  }
  if (PILOT_SET.has(lesson.id)) {
    for (let i = 1; i < qs.length; i += 1) {
      if (qs[i].type === qs[i - 1].type) guardFails.push(`${lesson.id}: same type twice in a row (${qs[i].type})`);
    }
  }
  const interactive = qs.filter((x) => ['scenario_choice', 'order_steps', 'allocate_budget', 'visual_compare', 'mini_challenge', 'match_pairs', 'sort_buckets', 'true_false', 'word_bank', 'chat_reply', 'swipe_cards', 'spot_the_issue', 'picture_flashcard'].includes(x.type)).length;
  if (interactive / qs.length < 0.4) guardFails.push(`${lesson.id}: interactive share < 40%`);
}

for (const lesson of course.lessons) {
  const add = newQuestionsByLesson[lesson.id] ?? [];
  for (const question of add) {
    if (allIds.has(question.id)) guardFails.push(`duplicate id ${question.id}`);
    allIds.add(question.id);
  }
  lesson.questions = [...lesson.questions, ...add];
  auditLesson(lesson);
}
for (const lesson of m4LessonsFinal) {
  for (const question of lesson.questions) {
    if (allIds.has(question.id)) guardFails.push(`duplicate id ${question.id}`);
    allIds.add(question.id);
  }
  auditLesson(lesson);
}
course.modules.push(M4);
course.lessons.push(...m4LessonsFinal);

if (guardFails.length) {
  console.error('GUARD FAILURES:');
  for (const f of guardFails) console.error(' -', f);
  process.exit(1);
}

writeFileSync(path, JSON.stringify(course, null, 2) + '\n', 'utf8');
console.log(`project-management-basics patched: ${course.lessons.length} lessons, ${allIds.size} questions, modules: ${course.modules.map((m) => m.id).join(',')}`);
