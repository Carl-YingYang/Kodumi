// Expands digital-writing-communication.json:
// - appends 8 interactive questions to each of the 9 existing lessons (-> 15 each)
// - adds 2 new units (m3, m4) with 4 new lessons each, 15 questions per lesson
// Existing questions are NOT modified or reordered.
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = new URL('../data/courses/digital-writing-communication.json', import.meta.url).pathname;
const COURSE = 'digital-writing-communication';
const TOPIC = 't-digital-writing';
const course = JSON.parse(readFileSync(FILE, 'utf8'));

// ---------------------------------------------------------------- helpers
const rot = (arr, k = 1) => arr.map((_, i) => arr[(i + k) % arr.length]);

function base(lid, mid, local, type, diff, xp, prompt, explanation, obj, extra = {}) {
  return {
    id: `${lid}-${local}`, courseId: COURSE, moduleId: mid, lessonId: lid, topicId: TOPIC,
    learningObjective: obj, type, difficulty: diff, prompt, explanation, xp, ...extra,
  };
}
// multiple_choice (exactly 4 answers, ids `${lid}-${local}-aK`)
function MC(lid, mid, local, obj, prompt, options, correct, why, diff = 2, xp = 12) {
  const answers = options.map((t, k) => ({ id: `${lid}-${local}-a${k}`, text: t }));
  return base(lid, mid, local, 'multiple_choice', diff, xp, prompt, why, obj,
    { answers, correctAnswerId: answers[correct].id });
}
// scenario_choice (3-4 answers, consequence per answer).
// Call sites embed the question at the end of the scenario; split it off so
// the UI gets a short prompt plus a distinct scenario card. Some call sites
// also carry a stray correct-index argument before `why` — accepted and
// cross-checked against the true/false flags.
function splitScenario(s) {
  const guarded = s.replace(/\b(Ms|Mr|Dr|Jr|Sr|St|a\.m|p\.m)\./g, (m) => m.replaceAll('.', '\u0001'));
  const parts = guarded.split(/(?<=[.?…!]["”')\u2019]|(?<=[.?…!]))\s+/).map((p) => p.replaceAll('\u0001', '.'));
  const prompt = parts[parts.length - 1];
  const scenario = parts.slice(0, -1).join(' ');
  if (!/[?…]$/.test(prompt) || !scenario) throw new Error(`cannot split scenario/prompt: ${s.slice(0, 70)}`);
  return { scenario, prompt };
}
function SC(lid, mid, local, obj, scenario, x1, x2, x3, x4, x5, x6) {
  let entries, why, diff, xp, role, stray;
  if (typeof x2 === 'number') { entries = x1; stray = x2; why = x3; diff = x4; xp = x5; role = x6; }
  else { entries = x1; why = x2; diff = x3; xp = x4; role = x5; }
  diff = diff ?? 2; xp = xp ?? 15;
  if (typeof entries[0] === 'string') {
    if (stray === undefined) throw new Error(`${lid}-${local}: string entries need a correct index`);
    entries = entries.map((t, k) => [t, k === stray]);
  }
  const correctIdx = entries.findIndex(e => e[1]);
  if (correctIdx < 0) throw new Error(`${lid}-${local}: no correct answer flagged`);
  if (stray !== undefined && stray !== correctIdx) throw new Error(`${lid}-${local}: stray idx ${stray} != flags idx ${correctIdx}`);
  const { scenario: scen, prompt } = splitScenario(scenario);
  const answers = entries.map(([t], k) => ({ id: `${lid}-${local}-a${k}`, text: t }));
  const consequences = {};
  entries.forEach(([t, ok], k) => {
    consequences[answers[k].id] = ok ? `Right — ${why}` : `Choosing "${t}" leads off track. ${why}`;
  });
  const extra = { scenario: scen, answers, correctAnswerId: answers[correctIdx].id, consequences };
  if (role) extra.role = role;
  return base(lid, mid, local, 'scenario_choice', diff, xp, prompt, why, obj, extra);
}
// match_pairs (3-4 pairs, right column rotated for display)
function MP(lid, mid, local, obj, prompt, pairs, why, diff = 1, xp = 10) {
  const left = pairs.map(([l], k) => ({ id: `${lid}-${local}-l${k}`, text: l }));
  const right = pairs.map(([, r], k) => ({ id: `${lid}-${local}-r${k}`, text: r }));
  return base(lid, mid, local, 'match_pairs', diff, xp, prompt, why, obj, {
    left, right: rot(right, 1),
    correctPairs: pairs.map((_, k) => ({ leftId: left[k].id, rightId: right[k].id })),
  });
}
// word_bank (one ___ blank, 4-5 chips)
function WB(lid, mid, local, obj, sentence, words, correct, why, diff = 1, xp = 10) {
  const bank = words.map((t, k) => ({ id: `${lid}-${local}-w${k}`, text: t }));
  return base(lid, mid, local, 'word_bank', diff, xp, 'Complete the sentence from the lesson.', why, obj, {
    sentence, bank, correctWordIds: [bank[correct].id],
  });
}
// true_false
function TF(lid, mid, local, obj, prompt, correct, why, diff = 1, xp = 10) {
  return base(lid, mid, local, 'true_false', diff, xp, prompt, why, obj, { correctAnswer: correct });
}
// picture_flashcard
function PF(lid, mid, local, obj, emoji, caption, scene, terms, correct, diff = 1, xp = 10) {
  const answers = terms.map((t, k) => ({ id: `${lid}-${local}-a${k}`, text: t }));
  return base(lid, mid, local, 'picture_flashcard', diff, xp, 'Which term matches the picture?',
    `${caption}: the picture stands for "${answers[correct].text}" — a term you will reuse in every digital-writing task.`,
    obj, { emoji, caption, scene, answers, correctAnswerId: answers[correct].id });
}
// order_steps (4-5 steps given in correct order; display rotated)
function OS(lid, mid, local, obj, prompt, stepsInOrder, why, diff = 2, xp = 15) {
  const ids = stepsInOrder.map((_, k) => `${lid}-${local}-s${k}`);
  const steps = rot(stepsInOrder.map((t, k) => ({ id: ids[k], text: t })), 1);
  return base(lid, mid, local, 'order_steps', diff, xp, prompt, why, obj, { steps, correctOrder: ids });
}
// sort_buckets (2 buckets, 4-6 items, >=2 per bucket)
// Variant 1: (obj, prompt, [labels], items[[text, bucketIdx]], why, diff?, xp?)
// Variant 2: (obj, labelA, labelB, items[[text, isBucketB(bool)]], why, diff?, xp?)
function SB(lid, mid, local, obj, x1, x2, x3, x4, x5, x6) {
  let prompt, labels, items, why, diff, xp;
  if (Array.isArray(x2)) { prompt = x1; labels = x2; items = x3; why = x4; diff = x5; xp = x6; }
  else { prompt = 'Tap each item, then its bucket.'; labels = [x1, x2]; items = x3; why = x4; diff = x5; xp = x6; }
  diff = diff ?? 2; xp = xp ?? 12;
  const buckets = labels.map((label, k) => ({ id: `${lid}-${local}-b${k}`, label }));
  return base(lid, mid, local, 'sort_buckets', diff, xp, prompt, why, obj, {
    buckets,
    items: items.map(([text, flag], k) => ({
      id: `${lid}-${local}-it${k}`, text,
      bucketId: buckets[typeof flag === 'number' ? flag : (flag ? 1 : 0)].id,
    })),
  });
}
// swipe_cards (5 cards; correct=true -> rightLabel side)
function SW(lid, mid, local, obj, leftLabel, rightLabel, cards, why, diff = 2, xp = 12) {
  return base(lid, mid, local, 'swipe_cards', diff, xp,
    'Swipe each statement to the side that fits it.', why, obj, {
    cards: cards.map(([text, ok], k) => ({ id: `${lid}-${local}-c${k}`, text, correct: ok })),
    leftLabel, rightLabel,
  });
}
// chat_reply (1-2 incoming bubbles, exactly 3 options, consequence per option)
function CR(lid, mid, local, obj, messages, options, why, diff = 2, xp = 15) {
  const opts = options.map(([t, ok], k) => ({ id: `${lid}-${local}-o${k}`, text: t }));
  const consequences = {};
  options.forEach(([t, ok], k) => {
    consequences[opts[k].id] = ok ? `Right — ${why}` : `That reply stalls the conversation. ${why}`;
  });
  return base(lid, mid, local, 'chat_reply', diff, xp, 'Tap the best reply.', why, obj, {
    messages, options: opts, correctAnswerId: opts[options.findIndex(o => o[1])].id, consequences,
  });
}
// spot_the_issue (4-5 chunks, 1-2 issues)
function SI(lid, mid, local, obj, prompt, chunks, why, diff = 2, xp = 15) {
  return base(lid, mid, local, 'spot_the_issue', diff, xp, prompt, why, obj, {
    chunks: chunks.map(([text, bad], k) => ({ id: `${lid}-${local}-k${k}`, text, isIssue: bad })),
  });
}
// visual_compare (2 options in one array, title+body required, palette colors)
function VC(lid, mid, local, obj, prompt, optionsArr, correct, why, diff = 2, xp = 15) {
  const options = optionsArr.map((o, k) => ({ id: `${lid}-${local}-o${k}`, label: o.label, spec: o.spec }));
  return base(lid, mid, local, 'visual_compare', diff, xp, prompt, why, obj,
    { options, correctAnswerId: options[correct].id });
}
// mini_challenge (1 per lesson max)
function XM(lid, mid, obj, prompt, starter, checks, sampleSolution, why, diff = 2, xp = 20) {
  return base(lid, mid, 'xm1', 'mini_challenge', diff, xp, prompt, why, obj, { starter, checks, sampleSolution });
}

// =====================================================================
// 1) APPENDS to the 9 existing lessons (ids i3..i10, positions 7..14)
// =====================================================================
const appends = {};

// ---------- dw-l01-know-your-audience ----------
{
  const lid = 'dw-l01-know-your-audience', m = 'm1';
  appends[lid] = [
    PF(lid, m, 'i3', 'Recognize an audience-shaped announcement.', '📢', 'Basketball clinic poster for teen readers', 'sky',
      ['announcement', 'invoice', 'recipe', 'budget'], 0),
    WB(lid, m, 'i4', 'Recall how audience shapes word choice.', 'Match your words to the ___ you are writing for.',
      ['reader', 'algorithm', 'template', 'trending'], 0, 'Writing for one real reader chooses your words and details for you.'),
    TF(lid, m, 'i5', 'Reject one-size-fits-all announcements.', 'The same announcement can work for teens and barangay officials without changes.',
      false, 'Different readers need different words, details and tone — same event, different writing.'),
    CR(lid, m, 'i6', 'Adapt a chat message to teen readers.',
      [{ from: 'Ana', text: 'Kuya, need ko po ng short post for the youth clinic. Babasahin ng mga grade 7 students.' }],
      [['Basketball Clinic 🏀 Saturday 9 a.m., covered court. Bring water and rubber shoes. Kitakits!', true],
       ['We are pleased to inform you that the sporting event shall commence at nine o\'clock.', false],
       ['yo come thru sat its gonna be lit 🤪 bring stuff', false]],
      'Teens read short, energetic lines with the what, when and what-to-bring up front.'),
    SW(lid, m, 'i7', 'Sort lines by the reader they serve.', 'For teen readers', 'For officials',
      [['Kitakits sa Saturday! 🏀', false], ['Respectfully submitted for your approval.', true],
       ['Bring rubber shoes and water!', false], ['Per Barangay Resolution 2024-12.', true],
       ['Same time, same place — see you!', false]],
      'Teen lines are short and energetic; official lines are plain, respectful and complete with details.'),
    SI(lid, m, 'i8', 'Spot the line that loses its reader.', 'Tap the part of this announcement that fits its readers badly.',
      [['Calling all residents of Barangay Malinis!', false],
       ['The basketball clinic happens this Saturday at 8 a.m.', false],
       ['Wear whatever, bring stuff, see you maybe!', true],
       ['For permits and questions, message Kagawad Rivas.', false]],
      '"Wear whatever, bring stuff" leaves readers guessing — audience-focused lines give the exact bring-list.'),
    SB(lid, m, 'i9', 'Sort details by the reader who needs them.', 'Tap each detail, then the reader it is written for.',
      ['Teen players', 'Barangay officials'],
      [['Free jersey for the first 30 sign-ups!', 0], ['Submit the permits to the Barangay Secretary by Friday.', 1],
       ['Kitakits sa covered court! 🏀', 0], ['Kindly be guided by the schedule below.', 1], ['Bring rubber shoes and water!', 0]],
      'Teens need the fun and the essentials; officials need formal requests, permits and dates.'),
    SC(lid, m, 'i10', 'Write one announcement that serves two readers.', 'Principal Santos posts one suspension notice for parents and students. Which line works for both?',
      [['Classes are suspended Monday, Oct 14. Students: no varsity practice. Parents: please keep them home.', true],
       ['Walang pasok bukas!!! Enjoy!!! 🎉', false],
       ['MEMORANDUM 2024-88 RE: SUSPENSION OF CLASSES PURSUANT TO MEMO CIRC. 11.', false]],
      'The best line leads with the news, then gives each reader their own action — students and parents both see themselves in it.'),
  ];
}

// ---------- dw-l02-purpose-and-clarity ----------
{
  const lid = 'dw-l02-purpose-and-clarity', m = 'm1';
  appends[lid] = [
    PF(lid, m, 'i3', 'Recognize a message whose purpose is a request.', '🙏', 'Borrowing notes with kind words', 'lavender',
      ['polite request', 'invoice', 'hashtag', 'resumé'], 0),
    WB(lid, m, 'i4', 'Recall where the main point belongs.', 'Lead with the ___ so busy readers get it fast.',
      ['point', 'greeting', 'apology', 'joke'], 0, 'Readers scan; the purpose must survive the first seconds, not hide behind warm-up words.'),
    TF(lid, m, 'i5', 'Reject multi-purpose messages.', 'A message can chase five purposes at once and still stay clear.',
      false, 'One message, one main point — extra purposes bury the one action the reader must take.'),
    CR(lid, m, 'i6', 'Lead a work chat reply with the answer.',
      [{ from: 'Sir Dave', text: 'Ana, pwede ba you check the design before 5 p.m.? Need final na today.' }],
      [['Got it po — I\'ll send my feedback by 4 p.m.', true], ['Umm maybe later po hehe', false], ['Why po sir? 🥺', false]],
      'The purpose-first reply confirms the ask, restates the deadline and commits to a time.'),
    SW(lid, m, 'i7', 'Separate purpose-first lines from warm-ups.', 'Leads with the point', 'Buries the point',
      [['Reserve now: two slots left for Saturday.', true], ['Hello po! How are you? Long time no chat!', false],
       ['Reminder: club dues ₱150 due Friday.', true], ['Hope this message finds you well and blessed!!!', false],
       ['Pay today to keep your slot.', true]],
      'Purpose-first lines put the news or action in sentence one; buried lines open with greetings and filler.'),
    SI(lid, m, 'i8', 'Spot the warm-up that buries the purpose.', 'Tap the line that delays the point of this message.',
      [['Hi Ms. Cruz, good afternoon po!', false],
       ['Good morning po! How are you? Hope you ate na!', true],
       ['We need the sound system on Friday, 8 a.m., for Buwan ng Wika.', false],
       ['May we borrow it? Thank you po!', false]],
      'The long how-are-you delays the request; one warm word is enough before the point.'),
    OS(lid, m, 'i9', 'Order a purpose-first reply.', 'Arrange this reply so the purpose lands first.',
      ['Lead with the answer: yes, you can borrow it', 'Add the one condition: return it Monday morning',
       'Give the detail: the sound system is in the faculty room', 'Close politely: message me when you get it'],
      'Answer first, then conditions and details, then the polite close — no reader has to hunt for the decision.'),
    SC(lid, m, 'i10', 'Open a seller reply with the purpose.', 'A buyer messages Ate Liza: "Still available po ba yung denim jacket?" Which reply leads with the purpose?',
      [['Yes po, available! ₱250 — meet-up sa terminal or ship today via GCash.', true],
       ['Hi po! Thanks for asking! How are you? Kamusta?', false],
       ['Jackets po? We have many kinds po, look around lang po.', false]],
      'The buyer asked one question; answer it in the first line, then add price and next steps.'),
  ];
}

// ---------- dw-l03-ideas-and-paragraphs ----------
{
  const lid = 'dw-l03-ideas-and-paragraphs', m = 'm1';
  appends[lid] = [
    PF(lid, m, 'i3', 'Recognize paragraph planning.', '📝', 'Announcement plan, one idea per block', 'yellow',
      ['outline', 'receipt', 'selfie', 'password'], 0),
    WB(lid, m, 'i4', 'Recall the one-idea-per-paragraph rule.', 'One paragraph carries one ___ so readers can scan it fast.',
      ['idea', 'hashtag', 'emoji', 'sender'], 0, 'Scannable paragraphs let phone readers find their fact without rereading everything.'),
    TF(lid, m, 'i5', 'Reject wall-of-text posts.', 'A wall of text with many mixed ideas is easier to read on phones.',
      false, 'Phone screens make long mixed paragraphs worse — one idea per paragraph is the phone-first rule.'),
    CR(lid, m, 'i6', 'Fix an overloaded draft in chat.',
      [{ from: 'Bea', text: 'Uy send mo na yung announcement draft for the feeding program, parang ang haba na po niya lol' }],
      [['Haha oo — I split it into 3 paragraphs: what, when, how to help. Sending!', true],
       ['Ito po as is, basahin mo na lang lahat.', false], ['Di ko pa tapos, wag kang OA.', false]],
      'Splitting one long block into what / when / how makes the draft scannable before anyone posts it.'),
    SW(lid, m, 'i7', 'Classify paragraphs as focused or mixed.', 'One idea', 'Mixed ideas',
      [['Venue: Barangay covered court.', false], ['Schedule, prizes, and the history of the fiesta, all in one paragraph.', true],
       ['Step 1: Wash the bottles.', false], ['Menu, budget, guests and decorations jammed together.', true],
       ['Deadline: Friday, 5 p.m.', false]],
      'Focused paragraphs hold a single fact or step; mixed paragraphs make readers untangle details.'),
    SI(lid, m, 'i8', 'Spot the overloaded paragraph.', 'Tap the paragraph that crams too many ideas together.',
      [['The barangay feeding program starts Monday.', false],
       ['Volunteers cook, serve and log attendance daily.', false],
       ['Also the budget meeting moved and please bring ID and the treasurer is new and the gym is being painted too.', true],
       ['Contact Kagawad Rivas to volunteer.', false]],
      'Four unrelated updates in one sentence is a wall of text — each idea needs its own paragraph.'),
    SB(lid, m, 'i9', 'Sort writing blocks by paragraph fitness.', 'Fits one paragraph', 'Needs splitting',
      [['How to register for the clinic.', false], ['The whole fiesta program with menu and budget.', true],
       ['One rule: bring your own bottle.', false], ['Schedule, prizes, sponsors and tryout dates.', true]],
      'A single instruction fits one paragraph; multi-topic blocks become clearer when split.'),
    SC(lid, m, 'i10', 'Diagnose the first fix for an overloaded draft.', 'Jerick drafted one long paragraph about the school fair covering six mixed topics. Best first fix?',
      [['Break it into short paragraphs with one idea each.', true], ['Delete half of the information to save space.', false],
       ['Make every sentence longer so it sounds complete.', false]],
      'Restructuring first shows what is actually missing; deleting or padding hides the real content problems.'),
  ];
}

// ---------- dw-l04-writing-headlines ----------
{
  const lid = 'dw-l04-writing-headlines', m = 'm1';
  appends[lid] = [
    PF(lid, m, 'i3', 'Recognize headline-adjacent captions.', '🖊️', 'Words that sell under the photo', 'coral',
      ['caption', 'receipt', 'invoice', 'password'], 0),
    WB(lid, m, 'i4', 'Recall the headline promise rule.', 'A specific headline makes a ___ readers can trust.',
      ['promise', 'vibe', 'rhyme', 'meme'], 0, 'Honest, specific headlines promise exactly what the post delivers, so trust survives the click.'),
    TF(lid, m, 'i5', 'Reject exaggeration in headlines.', 'A headline can promise anything as long as the post is fun.',
      false, 'Broken promises cost trust — the next honest headline from that writer gets ignored.'),
    CR(lid, m, 'i6', 'Fix a clickbait title with a friend.',
      [{ from: 'Mika', text: 'Post ko na ba? Title: "HUGE MEGA SALE OF THE CENTURY!!!" pero 2 items lang naman on sale 😅' }],
      [['Palitan natin: "2 Items on Sale: ₱99 Tumbler, ₱149 Tote" — honest, panindigan pa.', true],
       ['I-post mo na yan, hype is hype naman eh.', false], ['Palitan ng "SALE (see story)".', false]],
      'Specific and honest beats hyped and vague: the reader knows exactly what is on sale and at what price.'),
    SW(lid, m, 'i7', 'Sort honest headlines from clickbait.', 'Honest headline', 'Clickbait',
      [['₱99 Tumbler Sale This Friday.', false], ['You WON\'T BELIEVE item #3!!!', true],
       ['Free Vaccines at the Health Center, Saturday.', false], ['Doctors HATE this cheap remedy.', true],
       ['Barangay Clean-Up: Gloves at the Hall.', false]],
      'Honest headlines name the real event or price; clickbait teases, exaggerates or manipulates.'),
    SI(lid, m, 'i8', 'Spot the overpromising headline.', 'Tap the headline that breaks the promise rule.',
      [['"Learn to Code in ONE DAY!!!"', true], ['Our workshop runs six Saturdays, two hours each.', false],
       ['Certificates are given after all sessions.', false], ['Registration is free for residents.', false]],
      'One day is false advertising — the body says six Saturdays, so the headline promises what it cannot deliver.'),
    MP(lid, m, 'i9', 'Match headline styles to their effects.', 'Match each headline to the effect it has on readers.',
      [['"Free Vaccines, Saturday 8 a.m."', 'Informs clearly and earns trust'],
       ['"You won\'t BELIEVE this!!!"', 'Teases but breaks trust'],
       ['"Event"', 'Too vague to inform anyone']],
      'Specific headlines inform, hype headlines tease then disappoint, vague headlines get scrolled past.'),
    SC(lid, m, 'i10', 'Choose a headline that pulls honestly.', 'The health center needs residents at Saturday\'s free vaccine drive. Which headline gets them there honestly?',
      [['Free Anti-Flu Vaccines This Saturday, 8 a.m.', true], ['HEALTH SHOCK: You Need This NOW!!!', false],
       ['Announcement.', false]],
      'The honest headline carries the what, when and time — everything a reader needs to decide to come.'),
  ];
}

// ---------- dw-l05-professional-email ----------
{
  const lid = 'dw-l05-professional-email', m = 'm1';
  appends[lid] = [
    PF(lid, m, 'i3', 'Recognize the subject line\'s job.', '📌', 'The email line that sorts itself', 'mint',
      ['subject line', 'signature', 'attachment', 'emoji'], 0),
    WB(lid, m, 'i4', 'Recall why clear subject lines matter.', 'A clear subject line gets your email opened and ___.',
      ['answered', 'deleted', 'encrypted', 'forwarded'], 0, 'A specific subject tells the reader the email matters and what replying will take.'),
    TF(lid, m, 'i5', 'Reject buried requests in email.', 'The request belongs at the very end of a long email, after all the background.',
      false, 'Burying the request in pleasantries loses busy readers — state it early and clearly.'),
    CR(lid, m, 'i6', 'Turn a chat task into a clean email.',
      [{ from: 'Sir Paul', text: 'Ana, please email na lang yung attendees list sa youth council.' }],
      [['Done po, sending: subject "Attendees List — Youth Sports Clinic, May 20".', true],
       ['Sent na po!!! (blank email with just the file attached)', false],
       ['Forward ko po yung 14 messages natin haha', false]],
      'A named subject and clean body make the file findable later — the whole point of email.'),
    SW(lid, m, 'i7', 'Classify email parts as professional or broken.', 'Professional', 'Needs fixing',
      [['Subject: Dues Reminder — Grade 8 Advisers.', false], ['subject: (no subject)', true],
       ['Dear Mr. Lim, may we request…', false], ['eyy sir pde ask?? lol', true],
       ['Thank you for your time. — Ana Reyes', false]],
      'Professional emails name the topic in the subject, greet properly and sign off cleanly.'),
    SI(lid, m, 'i8', 'Spot the weak subject line.', 'Tap the part of this email that needs fixing before sending.',
      [['Subject: Question', true], ['Dear Ms. Aquino,', false],
       ['May we request 20 chairs for Friday\'s leadership seminar?', false],
       ['Thank you po! — Grade 8 Officers', false]],
      '"Question" could be anything; the subject should name the request so it gets found and answered.'),
    SB(lid, m, 'i9', 'Sort subject lines by usefulness.', 'Clear subject', 'Vague subject',
      [['Dues Reminder — Grade 8, due Friday.', false], ['Hi!!!', true], ['Form 137 Request — Jerick Cruz.', false],
       ['Question po', true], ['Practice moved to Thursday.', false]],
      'Clear subjects name the topic and often the deadline; vague subjects force readers to open and guess.'),
    OS(lid, m, 'i10', 'Order the parts of a request email.', 'Arrange this email from top to bottom.',
      ['Subject: Chairs Request — Leadership Seminar, Friday', 'Greeting: Dear Ms. Aquino,',
       'One-paragraph request: 20 chairs, needed Friday 7 a.m.', 'Sign-off: Thank you po! — Grade 8 Officers'],
      'Subject, greeting, specific request, sign-off: each part has a job, in that order.'),
  ];
}

// ---------- dw-l06-social-media-captions ----------
{
  const lid = 'dw-l06-social-media-captions', m = 'm2';
  appends[lid] = [
    PF(lid, m, 'i3', 'Recognize caption anatomy.', '🖊️', 'Halo-halo photo with price and CTA', 'coral',
      ['caption', 'invoice', 'memo', 'receipt'], 0),
    WB(lid, m, 'i4', 'Recall the hook\'s job.', 'The first line of a caption must ___ the scroll.',
      ['stop', 'soften', 'delete', 'price'], 0, 'Fast phone readers decide in a second — the hook stops the scroll, then details follow.'),
    TF(lid, m, 'i5', 'Reject the too-many-asks caption.', 'One caption can ask followers to like, share, follow, tag three friends and buy — all at once.',
      false, 'Too many asks compete; readers do none. One clear call to action wins.'),
    CR(lid, m, 'i6', 'Write a selling caption in chat.',
      [{ from: 'Ate Liza', text: 'Ano ilalagay ko sa caption? Pic ng fresh pandesal, ₱35, pickup sa bakery 6 a.m.' }],
      [['🥐 Fresh pandesal out at 6 a.m. — ₱35. Message PAN to reserve!', true],
       ['BUY MY PANDESAL NOW!!!! LIKE SHARE FOLLOW TAG 5 FRIENDS', false],
       ['pandesal 🥐🥐🥐 (that\'s it, that\'s the caption)', false]],
      'Hook, price and one action — the complete caption without the noise.'),
    SW(lid, m, 'i7', 'Sort strong captions from weak ones.', 'Strong caption', 'Weak caption',
      [['Fresh pandesal 6 a.m. — ₱35. DM to reserve!', false], ['caption', true],
       ['New drop: ukay jackets from ₱200.', false], ['hehe random post lang', true],
       ['Sundays are for halo-halo. Tag your halo-halo buddy!', false]],
      'Strong captions hook, inform and end with one ask; weak ones are empty, lazy or askless.'),
    SI(lid, m, 'i8', 'Spot the ask overload in a caption.', 'Tap the caption line that breaks the one-ask rule.',
      [['Fresh buko pie, baked daily 🥥', false], ['₱180 per box, pickup or delivery.', false],
       ['LIKE SHARE FOLLOW TAG 5 FRIENDS JOIN MY GIVEAWAY BUY NOW!!!', true],
       ['Message BUKO to order.', false]],
      'Five competing commands before the real ask — readers freeze and do nothing.'),
    MP(lid, m, 'i9', 'Match caption parts to their jobs.', 'Match each caption part to its job.',
      [['Hook', 'Stops the scroll'], ['Details', 'Price, size, pickup info'], ['Call to action', 'One clear next step']],
      'Every caption part has one job; when all three appear in order, the caption sells itself.'),
    VC(lid, m, 'i10', 'Judge caption posts like a scroller.', 'Which caption post survives a fast scroll?',
      [{ label: 'Post A', spec: { layout: 'poster', title: 'PANDESAL!!! BUY NOW LIKE SHARE FOLLOW!!!', body: 'Five asks, tiny text, price buried at the bottom', bg: '#d6a26b', fg: '#f7e08b', accent: '#e8833a', contrast: 'low' } },
       { label: 'Post B', spec: { layout: 'poster', title: 'Fresh pandesal, ₱35', body: 'Out 6 a.m. Message PAN to reserve.', bg: '#fff6e6', fg: '#1f1a2e', accent: '#9c2f3a', contrast: 'high' } }],
      1, 'High contrast, short lines and one ask get read; the cluttered post buries price and action.'),
  ];
}

// ---------- dw-l07-inclusive-accessible-writing ----------
{
  const lid = 'dw-l07-inclusive-accessible-writing', m = 'm2';
  appends[lid] = [
    PF(lid, m, 'i3', 'Recognize accessible announcements.', '📢', 'Announcement text everyone can read', 'sky',
      ['accessible announcement', 'private joke', 'meme dump', 'sticker'], 0),
    WB(lid, m, 'i4', 'Recall the screen-reader habit.', 'Add text so screen ___ users can read your post too.',
      ['readers', 'cameras', 'filters', 'stickers'], 0, 'Screen readers read text aloud — image-only posts leave these readers out entirely.'),
    TF(lid, m, 'i5', 'Recall readable-design basics.', 'Decorative fonts and low contrast make posts harder to read for many people.',
      true, 'Low contrast and fancy fonts slow down or exclude readers on small, bright or low-vision screens.'),
    CR(lid, m, 'i6', 'Make an image-only post accessible.',
      [{ from: 'Kuya Ron (SK)', text: 'Post ko sana yung sportsfest poster na image lang. Ok lang ba?' }],
      [['Add the details as caption text too — date, venue, registration. Mas maraming makakaabot.', true],
       ['Image lang ok na yan, they can zoom naman.', false], ['Post it as a story na lang, bawas effort.', false]],
      'Repeating key details as text serves screen-reader users, slow connections and anyone searching the post.'),
    SW(lid, m, 'i7', 'Sort accessible choices from excluding ones.', 'Accessible', 'Excludes readers',
      [['Caption repeats the poster\'s key details.', false], ['Tiny light-gray text on a white photo.', true],
       ['Short sentences with line breaks.', false], ['Important info only inside a meme.', true],
       ['One clear call to action.', false]],
      'Accessible posts repeat key info as text, keep contrast high and stay simple to scan.'),
    SI(lid, m, 'i8', 'Spot the info that only some can reach.', 'Tap the line that locks information away from some readers.',
      [['Sportsfest registration is open until Friday.', false],
       ['Register at the SK office or scan the QR code.', false],
       ['All other details are in the attached blurry photo 😜', true],
       ['Open to residents aged 15-21.', false]],
      'Hiding details inside a blurry image excludes screen-reader users and anyone the image fails to load for.'),
    SB(lid, m, 'i9', 'Sort posting choices by inclusivity.', 'Includes everyone', 'Excludes readers',
      [['Add alt text or caption text to images.', false], ['Wall of ALL-CAPS text with five fonts.', true],
       ['High-contrast colors on the poster.', false], ['Key info only as a voice note.', true]],
      'Text, contrast and structure include readers; noise and image-only formats exclude them.'),
    SC(lid, m, 'i10', 'Choose a format that serves every reader.', 'Lolo Ben, 68, reads the barangay Facebook page with large-text settings. Which post serves him and everyone else?',
      [['Short text post, high contrast, key facts first.', true], ['Long screenshot of a handwritten letter.', false],
       ['12-second voice note with no text.', false]],
      'Plain text posts adapt to large text and screen readers — screenshots and voice-only posts do not.'),
  ];
}

// ---------- dw-l08-editing-proofreading ----------
{
  const lid = 'dw-l08-editing-proofreading', m = 'm2';
  appends[lid] = [
    PF(lid, m, 'i3', 'Recognize the proofread step.', '✉️', 'Read the draft once more before sending', 'mint',
      ['proofread', 'forward', 'archive', 'encrypt'], 0),
    WB(lid, m, 'i4', 'Recall the read-aloud habit.', 'Reading your draft aloud exposes ___ your eyes skip.',
      ['errors', 'memes', 'emojis', 'followers'], 0, 'Eyes autocomplete; ears catch doubled words, missing names and clunky lines.'),
    TF(lid, m, 'i5', 'Separate editing from proofreading.', 'Editing and proofreading are the same pass, done together.',
      false, 'Editing fixes structure and clarity; proofreading fixes surface errors — two passes, two jobs.'),
    CR(lid, m, 'i6', 'React to a typo discovered late.',
      [{ from: 'Bea', text: 'wait may "Baranagy" typo sa caption ng poster ko 😭 2 mins before posting' }],
      [['Fix it na — one slow pass: name, date, time, price. Two minutes lang.', true],
       ['Post mo na, typos are cute naman.', false], ['Delete account na lol', false]],
      'Names and places are the costliest typos — a two-minute slow pass catches them in time.'),
    SW(lid, m, 'i7', 'Sort tasks into editing or proofreading.', 'Editing job', 'Proofreading job',
      [['Cut the second paragraph — it repeats.', false], ['Fix "recieve" to "receive".', true],
       ['Reorder: action facts first.', false], ['Add the missing colon after "Reminder".', true],
       ['Clarify who must register.', false]],
      'Editing reshapes structure and meaning; proofreading fixes spelling, punctuation and surface slips.'),
    SI(lid, m, 'i8', 'Spot the surface error before posting.', 'Tap the line with the error a proofread would catch.',
      [['Basketball clinic this Saturady, 8 a.m.', true], ['Bring rubber shoes and water.', false],
       ['Register with Kagawad Rivas.', false], ['Open to residents aged 13-17.', false]],
      '"Saturady" is a spelling slip — exactly the kind of error a slow, fresh proofread catches.'),
    SC(lid, m, 'i9', 'Choose the right final pass.', 'Ana finished the announcement at midnight. Posting in 10 minutes. Best last step?',
      [['Two-minute proofread: names, dates, numbers — then post.', true], ['Post now, edit the caption later.', false],
       ['Ask the group chat to post it for her.', false]],
      'Names, dates and numbers are the errors readers trust you least for — check them last, every time.'),
    MP(lid, m, 'i10', 'Match common errors to their fixes.', 'Match each error to the pass that fixes it.',
      [['"Baranagy"', 'Spelling fix: Barangay'], ['"8 p.m." on a morning flyer', 'Fact check against the source'],
       ['"pde po ba?" in a formal letter', 'Tone match for the audience']],
      'Different errors need different passes: spelling, facts and tone each get their own look.'),
  ];
}

// ---------- dw-l09-first-writing-project ----------
{
  const lid = 'dw-l09-first-writing-project', m = 'm2';
  appends[lid] = [
    PF(lid, m, 'i3', 'Recognize the planning artifact.', '📝', 'Plan the post before drafting', 'lavender',
      ['outline', 'screenshot', 'sticker', 'filter'], 0),
    WB(lid, m, 'i4', 'Recall how to treat first drafts.', 'A first draft is raw ___ you improve, not a final post.',
      ['material', 'drama', 'garbage', 'magic'], 0, 'Drafts exist to be edited — treating them as final is how sloppy posts go out.'),
    TF(lid, m, 'i5', 'Reject publish-first workflows.', 'Publishing without any review pass is a legitimate part of the writing workflow.',
      false, 'Every workflow needs at least one edit and one proofread before anything goes out.'),
    CR(lid, m, 'i6', 'Report your writing status like a pro.',
      [{ from: 'Sir Dave', text: 'Jerick, deadline ng announcement bukas. Asan na?' }],
      [['Draft done po. Editing tonight, proofread tomorrow morning, send by 9 a.m.', true],
       ['Wala pa po huhu 😭', false], ['Send ko na po yung draft as is, G na.', false]],
      'A status with the next steps and a send time earns trust; panic and rush-posting do not.'),
    SW(lid, m, 'i7', 'Sort publishing checks from skips.', 'Do before publishing', 'Skip',
      [['Proofread names, dates and numbers.', false], ['Read the draft aloud once.', false],
       ['Post instantly while the idea is hot, no review.', true], ['Check the call to action works.', false],
       ['Ask one target reader if it is clear.', false]],
      'Fast publishing skips the checks that protect readers — proofread, read aloud and test the ask.'),
    SI(lid, m, 'i8', 'Spot the workflow break.', 'Tap the step that breaks the writing workflow.',
      [['Draft: get everything down fast, no filtering.', false], ['Edit: reorder and cut.', false],
       ['Proofread: fix typos and check facts.', false], ['Publish, then never look at the post again.', true]],
      'Reviewing results after publishing is part of the loop — never-looking hides your own errors.'),
    OS(lid, m, 'i9', 'Order the writing workflow.', 'Arrange the workflow steps in order.',
      ['Plan: reader, purpose, action', 'Draft: get it down fast', 'Edit: structure and clarity',
       'Proofread: names, dates, numbers'],
      'Plan, draft, edit, proofread: each pass assumes the previous one is done.'),
    SC(lid, m, 'i10', 'Respond to weak results with review.', 'The clean-up announcement got only 5 sign-ups — the poster\'s date was wrong. First move?',
      [['Fix the date, repost, then review what else failed.', true], ['Blame the algorithm.', false],
       ['Delete everything and quit posting.', false]],
      'Fix the factual error first, then review the post against your workflow — results teach.'),
  ];
}

// =====================================================================
// 2) NEW UNITS
//    m3 Messaging That Works       -> dw-l10..dw-l13
//    m4 Communicating with Clarity -> dw-l14..dw-l17
// =====================================================================
const newLessons = [];

// ---------- dw-l10-chat-messages-that-work ----------
{
  const lid = 'dw-l10-chat-messages-that-work', m = 'm3';
  const q = [
    MC(lid, m, 'q1', 'Define front-loading the ask.', 'What does "front-load the ask" mean in chat?',
      ['Put your request in the first message', 'Wait three hours before replying', 'Send greetings only until they reply', 'Use long paragraphs to seem smart'],
      0, 'Chat readers scan — the ask in message one gets seen even if they read nothing else.', 1, 10),
    MC(lid, m, 'q2', 'Split multi-topic messages.', 'You have three topics for Jerick: dues, practice and a favor. Best move?',
      ['One giant paragraph with everything', 'Three short messages, one topic each', 'One message that just says "uis"', 'An 8-minute voice note'],
      1, 'One idea per message keeps each topic answerable — three short bubbles beat one mixed wall.', 2, 12),
    SC(lid, m, 'q3', 'Send a complete scheduling ask.', 'Ana needs next week\'s practice schedule from Coach Reyes. Which chat message works best?',
      [['Hi Coach! Pwede po send ng next week\'s practice schedule? Para ma-arrange ko yung rides. Salamat po!', true],
       ['hi po', false], ['COACH. SCHEDULE. NOW NA.', false]],
      0, 'Greeting, ask, reason, thanks — one complete bubble the coach can answer in seconds.', 1, 12),
    MP(lid, m, 'q4', 'Match chat problems to their fixes.', 'Match each chat problem to its fix.',
      [['"hi" alone, no topic', 'Send the question with the greeting'],
       ['Five topics in one bubble', 'One topic per message'],
       ['Left on read since morning', 'Reply, or say when you can reply']],
      'Complete messages, split topics and honest reply-times are the three core chat habits.', 1, 10),
    MC(lid, m, 'q5', 'Identify missing message details.', 'Your message says "meet tomorrow" with no time or place. What is missing?',
      ['A longer greeting', 'The who, when and where', 'More emojis', 'A forwarded meme'],
      1, 'A meeting message needs the place and time — otherwise every reader must ask back.', 2, 12),
    PF(lid, m, 'i1', 'Recognize chat replies as writing.', '💬', 'Reply that answers and moves on', 'sky',
      ['chat reply', 'invoice', 'hashtag', 'resumé'], 0),
    WB(lid, m, 'i2', 'Recall the no-waiting rule.', 'Send the ___ with your greeting so nobody waits twice.',
      ['question', 'typo', 'meme', 'sticker'], 0, 'Greeting-plus-question in one bubble saves a whole round trip of waiting.'),
    TF(lid, m, 'i3', 'Recall the honest-delay reply.', '"Sagutin kita mamaya, meeting pa ako" is a complete, kind reply.',
      true, 'Saying when you will reply respects the sender more than silence does.'),
    CR(lid, m, 'i4', 'Recover from a late reply gracefully.',
      [{ from: 'Ate Liza', text: 'Ana, bakit ka offline? Kelan mo ba maiaabot yung bayad kay Aling Nena?' }],
      [['Sorry po, late reply — maibibigay ko po bukas 10 a.m. Sa kanya mismo. Isusulat ko na din.', true],
       ['... (no reply, read receipts on)', false], ['hmm idk po', false]],
      'Acknowledge the delay, give a dated commitment and show the plan — trust restored in one line.', 2, 15),
    OS(lid, m, 'i5', 'Order a clear request message.', 'Arrange this chat request from greeting to close.',
      ['Greeting with a name: "Hi Jerick!"', 'The ask: "Pwede pa-copy ng notes?"', 'The deadline: "Before Thursday\'s quiz po"', 'Thanks: "Salamat! Coffee tayo next week"'],
      'Name, ask, deadline, thanks: four short lines, zero confusion.', 2, 15),
    SB(lid, m, 'i6', 'Sort chat lines by clarity.', 'Clear in chat', 'Creates confusion',
      [['"Practice moved to 4 p.m., court 2."', false], ['"uy"', true], ['"Meet tomorrow, I\'ll text the place."', true],
       ['"Dues ₱150 due Friday, pay to Ate Liza."', false]],
      'Clear lines carry the facts; confusing ones force follow-up questions.', 2, 12),
    SW(lid, m, 'i7', 'Classify chat habits as good or bad.', 'Good chat habit', 'Bad chat habit',
      [['Answer within the day or set a time.', false], ['Send "hello?" every five minutes.', true],
       ['Fix typos with a quick asterisk edit.', false], ['Send nine messages in a row instead of one.', true],
       ['Ask: "Free at 3 p.m. today?"', false]],
      'Good habits respect the reader\'s time; bad ones spend it.', 2, 12),
    SI(lid, m, 'i8', 'Spot the vague line in a message.', 'Tap the line that makes the reader anxious or confused.',
      [['Hi Ana! 🙌', false], ['I was wondering if maybe, possibly, you might be free…', true],
       ['Saturday 9 a.m., covered court, jersey fitting.', false], ['Confirm lang po if you can come. Thanks!', false]],
      'Hedging without content is noise — the facts line right after it is what a reader needs.', 2, 15),
    SC(lid, m, 'i9', 'Diagnose the anxious-making opener.', 'Jerick messaged "pde tayo talk?" then nothing for two hours. Ana is anxious. What went wrong?',
      [['The message teased a topic without the content.', true], ['Ana is just overreacting to nothing.', false],
       ['Chat is the wrong app for this friendship.', false]],
      '"Can we talk?" with no topic lets the reader imagine the worst — send the topic with the ask.', 2, 15),
    MP(lid, m, 'i10', 'Match tone slips to chat fixes.', 'Match each chat slip to its fix.',
      [['"hello po?" (no topic)', 'Add the question in the same message'],
       ['"SORRY PO LATE NA AKO!!!"', 'Drop the caps; one exclamation is enough'],
       ['"k" reply to a long plan', 'Reply with a real answer']],
      'Small repairs — content, volume, substance — keep chat kind and clear.', 2, 12),
  ];
  newLessons.push({
    id: lid, moduleId: m, title: 'Chat Messages That Work', subtitle: 'One idea per message, ask up front.',
    intro: {
      body: 'Chat is where most daily writing now happens: Messenger, group chats, Viber, SMS. Chat readers scan, so effective messages are short, one idea per bubble, with the request up front instead of hiding behind a plain "hi". This lesson trains the habits: send the question together with the greeting, split three topics into three messages, reply within the day or say when you can, and fix typos fast with a quick asterisk. You will also learn why vague openers like "pde tayo talk?" make people anxious, and how a complete message — greeting, ask, deadline, thanks — earns faster, kinder answers.',
      cards: [
        { text: 'Chat is scanned, not read: keep messages short and front-load the ask.', icon: 'chatbubbles' },
        { text: 'One message, one idea. Five topics in one bubble buries your question.', icon: 'list' },
        { text: '"Hi" alone makes readers wait. Send the question with the greeting.', icon: 'flash' },
        { text: 'Cannot answer yet? Say when: "Sagot ko mamaya, meeting pa ako."', icon: 'time' },
      ],
    },
    objectives: ['Send complete chat messages: greeting, ask, deadline, thanks', 'Split topics into one-idea messages', 'Reply on time or state when you will'],
    questions: q,
  });
}

// ---------- dw-l11-group-chat-announcements ----------
{
  const lid = 'dw-l11-group-chat-announcements', m = 'm3';
  const q = [
    MC(lid, m, 'q1', 'Recall what announcements lead with.', 'The first lines of a group announcement should carry…',
      ['A long greeting to all members', 'Who, what, when and where', 'Your feelings about the event', 'Only emojis to save space'],
      1, 'Group announcements live on facts: who, what, when, where — then the one action.', 1, 10),
    MC(lid, m, 'q2', 'Handle unverified forwards responsibly.', 'A classmate forwards "DEPED CANCELS CLASSES NATIONWIDE!!!" with no source. Best reply?',
      ['Forward it to three more groups to be safe', 'Believe it — it is in all caps', '"Saan po galing? Let\'s check the official page first."', 'Leave the group chat immediately'],
      2, 'Checking the source before sharing stops fake news; forwarding first spreads it.', 2, 12),
    SC(lid, m, 'q3', 'Announce a schedule change in a group.', 'You must announce the barangay clean-up move to Sunday in the 240-member residents\' GC. Which post?',
      [['📢 Clean-up drive moved to SUNDAY, 6 a.m., covered court. Same bring-list: gloves, tumbler. Reply your name to confirm.', true],
       ['Guys may change po sa schedule. Details to follow.', false], ['CLEAN UP SUNDAY!!! BE THERE!!!', false]],
      0, 'The good post leads with what, when and where, keeps the bring-list and ends with one action.', 2, 15, 'You are the SK secretary'),
    MP(lid, m, 'q4', 'Match group-chat items to their channels.', 'Match each item to where it belongs.',
      [['Announcement for everyone', 'Pinned post with facts'], ['Question for one person', 'Direct message, not the group'],
       ['Unverified claim', 'Check the source first']],
      'Right content, right channel: group for all, DM for one, source before any share.', 1, 10),
    MC(lid, m, 'q5', 'Explain why pinning works.', 'Why pin an announcement in a group chat?',
      ['It looks decorative', 'Pins delete old messages', 'It mutes the chat', 'New members and scrollers find the facts fast'],
      3, 'Pinned posts survive scroll — latecomers and new members get the facts without asking.', 2, 12),
    PF(lid, m, 'i1', 'Recognize group announcements.', '📢', 'One post the whole group reads', 'yellow',
      ['announcement', 'selfie', 'draft', 'password'], 0),
    WB(lid, m, 'i2', 'Recall the announcement essentials.', 'Announcements lead with what, when and ___ so nobody asks twice.',
      ['where', 'why', 'rhyme', 'hype'], 0, 'What, when, where: the three facts that prevent twenty follow-up questions.'),
    TF(lid, m, 'i3', 'Recall group-chat courtesy.', 'Replying to the whole group when your question is really for one person is considerate.',
      false, 'One-person questions belong in DMs — group replies bury everyone else in noise.'),
    CR(lid, m, 'i4', 'Correct a wrong announcement in the family GC.',
      [{ from: 'Tita Baby', text: 'Nak, mali yung date sa lumang reunion post? Kelan ba talaga?' }],
      [['Dec 28 po, Saturday, sa clubhouse — naka-pin na po. I-correct ko na din yung luma, Tita.', true],
       ['Tita basahin po ninyo ulit yung GC hehe', false], ['ask niyo po si Mama', false]],
      'Confirm the fact, point to the pinned post and fix the wrong one — no one is left guessing.', 2, 15),
    OS(lid, m, 'i5', 'Order announcement lines.', 'Arrange this announcement from first line to last.',
      ['What: Clean-up drive this Sunday', 'When and where: 6 a.m., covered court', 'What to bring: gloves and a tumbler', 'Action: reply your name to confirm'],
      'What, when/where, bring-list, action: the order readers need to act once.', 2, 15),
    SB(lid, m, 'i6', 'Sort items by group vs private.', 'Post in the group', 'Send privately',
      [['Schedule change affecting everyone.', false], ['Your payment screenshot to the treasurer.', true],
       ['Reminder: dues due Friday.', false], ['Personal issue with one member.', true]],
      'Group posts serve everyone; payments and personal matters go to one inbox.', 2, 12),
    SW(lid, m, 'i7', 'Classify group-chat behavior.', 'Healthy group chat', 'Unhealthy',
      [['Announcements pinned and dated.', false], ['Forwarding chain messages unchecked.', true],
       ['Questions tagged to the right person.', false], ['@everyone for every small thing.', true],
       ['Facts corrected openly when wrong.', false]],
      'Healthy groups pin facts, tag precisely and correct errors; unhealthy ones amplify noise.', 2, 12),
    SI(lid, m, 'i8', 'Spot the empty teaser line.', 'Tap the announcement line that carries no real information.',
      [['🚨 IMPORTANT!!! 🚨', false], ['Something big is happening Saturday — wait for details.', true],
       ['Sports fest registration: until Friday at the SK office.', false], ['Open to ages 15-21.', false]],
      'Teasers make readers wait; real announcements carry the facts in the first lines.', 2, 15),
    SC(lid, m, 'i9', 'Place facts where scrollers see them.', 'Your barangay GC has 240 members; most never scroll far. Where do key facts belong?',
      [['In the first two lines of the announcement.', true], ['In the ninth comment thread.', false],
       ['In a photo caption only.', false]],
      'The first two lines are the only guaranteed screen space — put facts there.', 2, 15),
    VC(lid, m, 'i10', 'Compare two announcement posters.', 'Which announcement poster works in a busy group?',
      [{ label: 'Poster A', spec: { layout: 'poster', title: 'ANNOUNCEMENT!!!', body: 'Many details, no date, low contrast, five fonts', bg: '#d6a26b', fg: '#f7e08b', accent: '#e8833a', contrast: 'low' } },
       { label: 'Poster B', spec: { layout: 'poster', title: 'Clean-Up Drive: Sunday 6 a.m.', body: 'Covered court. Bring gloves. Reply to confirm.', bg: '#fff6e6', fg: '#1f1a2e', accent: '#9c2f3a', contrast: 'high' } }],
      1, 'Poster B carries what, when, where and the action in high contrast — everything a group needs.'),
  ];
  newLessons.push({
    id: lid, moduleId: m, title: 'Group Chats and Announcements', subtitle: 'One post the whole group understands.',
    intro: {
      body: 'Group chats mix audiences: family, classmates, barangay members, the whole subdivision. An announcement that works in a group leads with what, when and where, keeps the action in one line, and gets pinned so latecomers find it. This lesson also covers the messy parts: replying to the right thread, keeping personal matters out of big groups, and the responsibility of forwarding — claims need a source before they spread, because unchecked forwards are how fake news travels. You will practice turning noisy group-chat habits into clear, respectful posts that even the quiet 200 members understand.',
      cards: [
        { text: 'In a group chat, write for the quiet members too: facts up top, clearly labeled.', icon: 'people' },
        { text: 'Announcements lead with what, when, where — then one action.', icon: 'megaphone' },
        { text: 'Forwarding unverified claims spreads fake news. Check first, then share.', icon: 'shield-checkmark' },
        { text: 'Noisy group? Mute it. Leaving a family GC has consequences. 😅', icon: 'time' },
      ],
    },
    objectives: ['Lead group announcements with what, when and where', 'Choose the right channel: group, DM or pin', 'Verify before forwarding anything'],
    questions: q,
  });
}

// ---------- dw-l12-workplace-messages ----------
{
  const lid = 'dw-l12-workplace-messages', m = 'm3';
  const q = [
    MC(lid, m, 'q1', 'Ask teachers with specificity and respect.', 'Best way to ask your teacher for an extension?',
      ['"Ma\'am please please please!!!"', 'No message — just submit late silently', 'State what, why and your proposed new date, with po', 'Ask the whole class to ask for you'],
      2, 'What, why, proposed date, po: respectful and answerable in one reply.', 1, 10),
    MC(lid, m, 'q2', 'Make follow-ups carry context.', '"Following up po" works best when it includes…',
      ['Three more pings that night', 'A guilt trip', 'A forwarded meme', 'The original request and a date'],
      3, 'Context (sent Tuesday, need by Friday) lets the reader act without re-reading the thread.', 2, 12),
    SC(lid, m, 'q3', 'Request an approval with a deadline.', 'You need Ms. Santos to approve the event menu. Which message gets the fastest yes?',
      [['Ms. Santos, po-wish ko lang po ma-approve… 🥺', false],
       ['Ms. Santos, may I request your approval on the final menu? Need it by Thursday 5 p.m. so printing stays on schedule. Two options attached — either works po. Salamat!', true],
       ['Ma\'am menu po namin is not yet final po, will update po soon po.', false]],
      1, 'The fast-yes message names the ask, the deadline, the reason and offers ready options.', 2, 15, 'You are the class treasurer'),
    MP(lid, m, 'q4', 'Match workplace message types.', 'Match each message to its type.',
      [['"Need the approval by Friday."', 'Specific ask with a deadline'], ['"Noted po, on it."', 'Clear acknowledgment'],
       ['"Blocked: waiting for the venue reply."', 'Honest status update']],
      'Asks carry deadlines, acknowledgments commit, status updates tell the truth fast.', 1, 10),
    MC(lid, m, 'q5', 'Recall the three-word status update.', 'Your status update to your team lead should say…',
      ['A 20-minute voice note', 'Only good news forever', 'Done, doing, or blocked — with the next step', 'Nothing until everything is perfect'],
      2, 'Done / doing / blocked plus the next step is a status a lead can act on in seconds.', 2, 12),
    PF(lid, m, 'i1', 'Recognize polite workplace asks.', '🙏', 'Polite ask with a deadline', 'lavender',
      ['polite request', 'meme', 'hashtag', 'logout'], 0),
    WB(lid, m, 'i2', 'Recall the easy-yes principle.', 'Propose a plan, not just a problem, so they can say ___.',
      ['yes', 'sorry', 'maybe', 'nothing'], 0, 'A ready-made plan turns your problem into their one-tap decision.'),
    TF(lid, m, 'i3', 'Reject the ping-spam follow-up.', 'Sending the same "pde po?" ping five times increases your chances of an answer.',
      false, 'Pings annoy; one kind follow-up with context and a deadline actually gets replies.'),
    CR(lid, m, 'i4', 'Give a status update your adviser loves.',
      [{ from: 'Ms. Santos (adviser)', text: 'Ana, how\'s the event program? Basta before Friday ha.' }],
      [['Program po: done layout, doing final menu, blocked sa sound rental — following up with them today. On track for Friday.', true],
       ['ok po', false], ['ma\'am wait lang po 🙏', false]],
      'Done / doing / blocked plus next step and the deadline — a complete status in two lines.', 2, 15),
    OS(lid, m, 'i5', 'Order a follow-up message.', 'Arrange this follow-up from restatement to close.',
      ['Restate the request in one line', 'Add the context: first sent last Tuesday', 'Make it easy: name the exact thing you need', 'Thank them and set the next check-in'],
      'Restate, contextualize, simplify, close: a follow-up that never feels like nagging.', 2, 15),
    SB(lid, m, 'i6', 'Sort messages by professionalism.', 'Professional message', 'Needs work',
      [['Good morning, Ms. Santos! May I request…', false], ['mam!! pde po?? asap pls!!!', true],
       ['Thank you po for the approval.', false], ['yung sinabi mo kasi eh', true]],
      'Professional messages greet, ask specifically and thank; the rest costs credibility.', 1, 12),
    SW(lid, m, 'i7', 'Sort asks by answerability.', 'Gets answered', 'Gets ignored',
      [['"Free at 2 p.m. today for 10 minutes?"', false], ['"uis" with no follow-up', true],
       ['"Need your approval on the menu by Thursday."', false], ['Voice note that rambles for 7 minutes.', true],
       ['"Here are two options — pick one."', false]],
      'Time-boxed, optioned and specific asks get answered; empty pings and rambles do not.', 2, 12),
    SI(lid, m, 'i8', 'Spot the vague ask at work.', 'Tap the line where the request disappears.',
      [['Hi Sir Dave, good afternoon po!', false], ['I need help with something po.', true],
       ['Can I get 30 minutes on Friday to plan the booth layout?', false], ['Thank you po!', false]],
      '"Something" is not an ask — the specific request beside it shows what the line should have said.', 2, 15),
    SC(lid, m, 'i9', 'Follow up on silence, professionally.', 'Sir Paul has not replied to your venue request for 3 days. Deadline is Friday. Best follow-up?',
      [['"Sir, following up po on the venue request sent Monday — need confirmation by Thursday to lock the rate. Salamat!"', true],
       ['"SIR!!! HELLO PO?!?!?"', false], ['Wait silently until Friday and hope.', false]],
      0, 'One message: context, the dated reason it matters, and the politeness that keeps doors open.', 2, 15),
    MP(lid, m, 'i10', 'Match workplace replies to their effect.', 'Match each reply to its effect.',
      [['"Noted po, will do by 5 p.m."', 'Commitment with a time'], ['"Hmm idk po"', 'Vague answer that stalls work'],
       ['"Blocked: no reply from supplier"', 'Status that asks for help']],
      'Commitments move work, vague answers stall it, honest blockers recruit help.', 2, 12),
  ];
  newLessons.push({
    id: lid, moduleId: m, title: 'Work and School Messages', subtitle: 'Polite, specific, easy to answer.',
    intro: {
      body: 'Messages to bosses, teachers and clients need a special blend: Filipino politeness (po, opo, salamat) plus business-grade specificity. This lesson shows how to ask for what you need with a deadline and a reason, how to propose options instead of open-ended questions, and how to follow up once, kindly, with context instead of five pings. You will also practice the three-word status update — done, doing, blocked — that team leads love, and learn why "polite but vague" is the most expensive message style in school and work. Politeness opens the door; specificity gets the yes.',
      cards: [
        { text: 'Polite and specific beat polite and vague. "Po" is not a substitute for details.', icon: 'briefcase' },
        { text: 'Ask with a deadline: what you need, by when, why it matters.', icon: 'time' },
        { text: 'Following up? One kind nudge with context, not five pings.', icon: 'repeat' },
        { text: 'Update in three words: done, doing, or blocked.', icon: 'checkmark-circle' },
      ],
    },
    objectives: ['Ask with what, when and why — plus po', 'Follow up once with context, never ping-spam', 'Report status as done, doing or blocked'],
    questions: q,
  });
}

// ---------- dw-l13-threads-and-longer-posts ----------
{
  const lid = 'dw-l13-threads-and-longer-posts', m = 'm3';
  const q = [
    MC(lid, m, 'q1', 'Define thread structure.', 'What makes a thread readable?',
      ['One giant block of text', 'Random emoji only', 'Hiding the point in post 9', 'One idea per numbered post'],
      3, 'Numbered posts with one idea each let readers stop, resume and finish.', 1, 10),
    MC(lid, m, 'q2', 'Recall the hook\'s job in long posts.', 'Your first line should…',
      ['Apologize for posting', 'Earn the tap on "see more"', 'List your hashtags first', 'Start with the ending'],
      1, 'The hook buys attention for everything after it — it is the most edited line in a thread.', 2, 12),
    SC(lid, m, 'q3', 'Plan a kwento thread.', 'Jerick wants to post a long kwento about a ₱300 Maginhawa food trip. Best structure?',
      [['Post 1: hook with the price and best pic; posts 2-4: one stop each; final post: budget tips and savings.', true],
       ['One 600-word paragraph with every detail.', false], ['Ten posts of only food emojis and "grabe".', false]],
      0, 'Hook, one idea per post, payoff at the end: the thread structure readers finish.', 2, 15),
    MP(lid, m, 'q4', 'Match thread parts to their jobs.', 'Match each thread part to its job.',
      [['Hook', 'Earns the tap'], ['Body posts', 'One idea each'], ['Final post', 'Lesson or call to action']],
      'Hook opens, bodies advance one idea each, the final post gives the takeaway or the ask.', 1, 10),
    MC(lid, m, 'q5', 'Recall skimmability techniques.', 'Best way to make a long post skimmable?',
      ['ALL CAPS everywhere', 'One 600-word paragraph', 'White text on yellow', 'Short paragraphs with line breaks'],
      3, 'Breaks and short paragraphs let thumb-scrollers catch every point.', 1, 12),
    PF(lid, m, 'i1', 'Recognize threads.', '🧵', 'Kwento told in numbered posts', 'coral',
      ['thread', 'invoice', 'receipt', 'logout'], 0),
    WB(lid, m, 'i2', 'Recall the one-idea-per-post rule.', 'Cut long stories into posts so each one carries one ___.',
      ['idea', 'ad', 'typo', 'hashtag'], 0, 'One idea per post keeps the thread scannable and quotable.'),
    TF(lid, m, 'i3', 'Recall where the call to action goes.', 'The call to action belongs in the middle of a thread, never at the end.',
      false, 'The ending is the payoff — that is where readers act on your lesson or your ask.'),
    CR(lid, m, 'i4', 'Help a friend structure a long post.',
      [{ from: 'Mika', text: 'Gusto ko i-post yung Palawan trip kwento, ang haba huhu. Help.' }],
      [['Gawin nating thread: post 1 hook + best pic, one highlight each, tips at the end. I-draft natin.', true],
       ['I-post mo na lahat as one caption, walang format.', false], ['I-spam mo na sa stories, wala nang kwento.', false]],
      'Splitting into hook, highlights and tips turns an overwhelming caption into a finished thread.', 2, 15),
    OS(lid, m, 'i5', 'Order a thread skeleton.', 'Arrange this Palawan thread from first post to last.',
      ['Hook: "₱1,500 · 3 days · Palawan"', 'Highlights: one stop per post', 'Budget breakdown post', 'Close: tips plus the call to action'],
      'Hook, highlights, breakdown, close: the thread delivers its promise in order.', 2, 15),
    SB(lid, m, 'i6', 'Sort posts by skimmability.', 'Skimmable', 'Wall of text',
      [['Two-line paragraphs with breaks.', false], ['One 400-word paragraph.', true],
       ['Bold labels like "WHERE TO EAT:".', false], ['Ten hashtags before the story.', true]],
      'Breaks and labels guide the eye; walls and hashtag walls hide it.', 2, 12),
    SW(lid, m, 'i7', 'Classify long-post choices.', 'Strong long post', 'Weak long post',
      [['Hook in line one.', false], ['Point revealed only at the very end.', true],
       ['Numbered thread, one idea per post.', false], ['No line breaks anywhere.', true],
       ['Clear ending with the next step.', false]],
      'Strong long posts hook, structure and end with purpose; weak ones delay and drown the reader.', 2, 12),
    SI(lid, m, 'i8', 'Spot the detour in a tutorial thread.', 'Tap the post that derails this tutorial thread.',
      [['Tutorial: palengke ordering online 🧵 1/', false],
       ['So anyway, before that, my whole childhood in detail…', true],
       ['Step 1: list your items in the vendor\'s form.', false],
       ['Step 2: pay, then screenshot the receipt.', false]],
      'Personal detours break a tutorial\'s promise — cut them or move them to their own kwento.', 2, 15),
    SC(lid, m, 'i9', 'Diagnose a thread with no payoff.', 'Your recap thread got replies asking "so what do we do?" What is missing?',
      ['More hashtags', 'A longer hook', 'A clear ending with the call to action', 'Deleting the thread'],
      2, 'Threads end with the point: the lesson, the tips or the ask readers can act on.', 2, 15),
    VC(lid, m, 'i10', 'Compare two thread openers.', 'Which thread opener earns the tap?',
      [{ label: 'Opener A', spec: { layout: 'poster', title: 'MY TRIP (a long story)', body: 'All details crammed, low contrast, no hook', bg: '#7a4b35', fg: '#f2dcb3', accent: '#a8704a', contrast: 'low' } },
       { label: 'Opener B', spec: { layout: 'poster', title: '₱1,500 · 3 days · Palawan', body: 'Hook + best photo. Tips at the end.', bg: '#fff6e6', fg: '#1f1a2e', accent: '#2f6f73', contrast: 'high' } }],
      1, 'Opener B promises a specific payoff in high contrast — that is what earns the tap.'),
  ];
  newLessons.push({
    id: lid, moduleId: m, title: 'Threads and Longer Posts', subtitle: 'Long writing, short steps.',
    intro: {
      body: 'Some stories will not fit in one caption. Recaps, tutorials and kwento threads need structure: a hook in the first line, one idea per numbered post, short paragraphs with line breaks, and an ending that carries the lesson or the call to action. This lesson turns long writing into skimmable posts — you will practice cutting a 400-word story into a five-post thread, ordering the posts so the payoff lands, and ending with a next step readers can act on. Long does not mean heavy; structured long writing gets read to the end.',
      cards: [
        { text: 'A thread is a post cut into numbered steps: one idea per post.', icon: 'layers' },
        { text: 'Hook first: the first line must earn the tap to "see more".', icon: 'flash' },
        { text: 'Line breaks are free. Walls of text are not skimmable on phones.', icon: 'grid' },
        { text: 'End with the point: the lesson or the call to action.', icon: 'flag' },
      ],
    },
    objectives: ['Structure threads: hook, one idea per post, payoff', 'Keep long posts skimmable with breaks and labels', 'End every thread with a next step'],
    questions: q,
  });
}

// ---------- dw-l14-tone-and-emoji ----------
{
  const lid = 'dw-l14-tone-and-emoji', m = 'm4';
  const q = [
    MC(lid, m, 'q1', 'Read caps as tone.', '"FINE." most often reads as…',
      ['Extra friendly', 'Professional', 'A typo', 'Angry or cold — caps reads as shouting'],
      3, 'Without voice, readers default to the loudest signal: caps and periods read as anger.', 1, 10),
    MC(lid, m, 'q2', 'Choose the teacher-appropriate tone.', 'Which message to your teacher reads best?',
      ['GOOD MORNING MA\'AM!!!!', 'gud am p0wh', 'yo', 'Good morning po! May I ask about the deadline?'],
      3, 'Warm, polite, complete: po plus a real question is the register teachers respond to.', 1, 10),
    SC(lid, m, 'q3', 'Nudge a teammate without anger.', 'Your teammate\'s poster part is two days late. Which chat message keeps the team warm?',
      [['YO WHERE IS MY PART??? 😡😡😡', false], ['Uy, poster part mo — anong status? Sabay tayo sa 4 p.m. check-in. Kaya pa?', true],
       ['Never mind, I will do it na lang myself!!!', false]],
      1, 'Name the task, ask the status, offer the sync point — firm on the work, warm on the person.', 2, 15, 'You are the team lead'),
    MP(lid, m, 'q4', 'Match tone signals to their readings.', 'Match each message to how it reads.',
      [['"OK FINE!!!"', 'Reads as shouting'], ['"Ok po 👍"', 'Neutral and warm'], ['"ok whatever"', 'Reads as sulky']],
      'Caps inflame, emoji-plus-po warms, trailing coldness sulks — readers hear all three.', 1, 10),
    MC(lid, m, 'q5', 'Explain why sarcasm misfires.', 'Why does sarcasm misfire in text?',
      ['It is always funny', 'Emoji translate it perfectly', 'Formal writing requires it', 'Readers cannot hear your tone'],
      3, 'Sarcasm lives in the voice; in text, the literal words are all that arrives.', 2, 12),
    PF(lid, m, 'i1', 'Recognize tone-carrying replies.', '💬', 'Short message, warm tone', 'mint',
      ['chat reply', 'password', 'invoice', 'filter'], 0),
    WB(lid, m, 'i2', 'Recall the caps rule.', 'All caps in chat reads as ___ to most readers.',
      ['shouting', 'excitement', 'grammar', 'politeness'], 0, 'Caps is volume in text form — save it for emergencies, not greetings.'),
    TF(lid, m, 'i3', 'Recall the po-plus-salamat habit.', 'Adding "po" and "salamat" keeps even two-word messages respectful.',
      true, 'Po and salamat are the cheapest warmth available in Taglish — use them even in short replies.'),
    CR(lid, m, 'i4', 'De-escalate an accusation with warmth.',
      [{ from: 'Kuya Ron', text: 'bro di ka na nagreply, galit ka ba?' }],
      [['Di po ako galit! Na-busy lang ako kanina. Naayos ko na yung poster, check mo 👍', true],
       ['wag ka namang OA', false], ['(read, no reply)', false]],
      'Deny with warmth, explain briefly and give proof of goodwill — one emoji beats one fight.', 2, 15),
    OS(lid, m, 'i5', 'Order the tone check before sending.', 'Arrange the tone check from first to last.',
      ['Reread as if you are the reader', 'Check caps and exclamation points', 'Soften blunt lines or add context', 'Confirm the ask is still clear'],
      "Reader's-eyes first, volume check, soften, then confirm the message still does its job.", 2, 15),
    SB(lid, m, 'i6', 'Sort replies by warmth.', 'Warm and clear', 'Cold or harsh',
      [['Salamat po! 👍', false], ['k.', true], ['Pasensya na po, 10 mins late ako.', false], ['whatever na lang', true]],
      'Warmth survives even short messages; bare periods and "whatever" chill them.', 1, 12),
    SW(lid, m, 'i7', 'Classify messages by tone safety.', 'Tone-safe', 'Tone-risky',
      [['Thanks po! I\'ll send it by 4 p.m. 😊', false], ['FINE. gawin mo.', true],
       ['Small delay lang po, sorry!', false], ['wow. galing. talaga.', true], ['Ok, noted po 👍', false]],
      'Tone-safe messages stay warm even under pressure; risky ones leak anger or sarcasm.', 2, 12),
    SI(lid, m, 'i8', 'Spot the tone explosion.', 'Tap the line whose tone does not match this friendly chat.',
      [['Hi Ate! Salamat sa tulong kahapon 🙏', false], ['Kung okay lang po, ulit tayo next week?', false],
       ['NEXT TIME MAGPARAMDAM KA HA!!!', true], ['Ingat po!', false]],
      'An all-caps burst breaks the chat\'s warmth — readers feel scolded, not reminded.', 2, 15),
    SC(lid, m, 'i9', 'Match the customer\'s heat with calm.', 'A buyer messages your shop: "Ang tagal naman ng order ko!!!" Best tone-matched reply?',
      [['Sorry po sa delay! Shipping today — tracking number follows in a bit. 🙏', true],
       ['Calm down po.', false], ['READ THE FAQ!!!!', false]],
      0, 'Apologize, commit to the fix, add the detail — calm text cools hot readers.', 2, 15),
    MP(lid, m, 'i10', 'Match formatting to its tone.', 'Match each formatting choice to its tone.',
      [['CAPS LOCK ON THE WHOLE MESSAGE', 'Shouting'], ['One well-placed emoji', 'Warmth and clarity'],
       ['"fine." lowercase with a period', 'Cold finality']],
      'Formatting is tone: volume, warmth and chill all arrive before the words are read.', 2, 12),
  ];
  newLessons.push({
    id: lid, moduleId: m, title: 'Tone and Emoji Online', subtitle: 'Your tone is read, not heard.',
    intro: {
      body: 'Text has no voice, so readers supply the tone themselves — often the wrong one. ALL CAPS and triple exclamation points read as shouting; a bare "k." reads as anger; one well-placed emoji can turn a blunt line warm. This lesson trains tone control: matching formality with po and full sentences for teachers and elders, keeping sarcasm out of chat where it misfires, and rereading a message as the recipient before sending. You will practice softening harsh lines, de-escalating with warmth, and choosing words that sound like you mean them — because online, your tone is your voiceprint.',
      cards: [
        { text: 'Readers hear your text in their own voice. Caps and !!! read as shouting.', icon: 'mic' },
        { text: 'One emoji can soften a blunt line: "Ok po 👍" beats "ok."', icon: 'thumbs-up' },
        { text: 'Match the register: po and full sentences for work and elders; shortcuts for close friends.', icon: 'swap-horizontal' },
        { text: 'Sarcasm rarely survives text. Say what you mean.', icon: 'alert-circle' },
      ],
    },
    objectives: ['Read caps, punctuation and emoji as tone signals', 'Match register: po for elders and work, casual for friends', 'De-escalate heated chats with warmth'],
    questions: q,
  });
}

// ---------- dw-l15-messages-that-get-answered ----------
{
  const lid = 'dw-l15-messages-that-get-answered', m = 'm4';
  const q = [
    MC(lid, m, 'q1', 'Recognize the fastest-answered ask.', 'Which ask gets answered fastest?',
      ['"hey"', '"When are you free, sometime, ever?"', '"No rush but urgent po"', '"Free Saturday 9 a.m. or 2 p.m. for practice?"'],
      3, 'Two exact options let the reader answer with one tap — the fastest ask there is.', 1, 10),
    MC(lid, m, 'q2', 'Diagnose the fake-deadline ask.', 'Why does "no rush but urgent" fail?',
      ['It is too polite', 'Urgent messages are banned', 'Rush is a typo', 'It gives no real deadline to act on'],
      3, 'Contradictory deadlines give readers nothing to schedule — pick a real date and say it.', 2, 12),
    SC(lid, m, 'q3', 'Get a yes/no from a busy official.', 'You need the SK chairperson\'s yes/no on the covered court for Saturday. Which message?',
      [['Good morning po! Court po for Saturday 9-11 a.m. for the youth clinic — ok po? Need confirmation by Wednesday for the permit. Salamat po!', true],
       ['@everyone court po saturday ha', false], ['Chair po? hello po?', false]],
      0, 'Named person, exact slot, yes/no question, dated deadline: a decision packaged for one tap.', 2, 15, 'You are the SK volunteer'),
    MP(lid, m, 'q4', 'Match vague asks to their upgrades.', 'Match each vague ask to its answerable upgrade.',
      [['"When ka free?"', 'Offer two exact times'], ['Three asks in one bubble', 'Split into separate messages'],
       ['"@everyone"', 'Tag only the one who decides']],
      'Exact options, one ask per message and the right tag make replies nearly effortless.', 1, 10),
    MC(lid, m, 'q5', 'Recognize a real deadline.', 'Best deadline wording?',
      ['"ASAP po"', '"Whenever you get to it"', '"By Thursday 5 p.m., so we can print Friday"', '"Sometime this month maybe"'],
      2, 'A dated deadline plus the reason it matters lets readers plan around your ask.', 2, 12),
    PF(lid, m, 'i1', 'Recognize answerable asks.', '🙏', 'A question easy to answer', 'yellow',
      ['polite request', 'selfie', 'archive', 'filter'], 0),
    WB(lid, m, 'i2', 'Recall the real-deadline rule.', 'Give a ___ deadline so readers can plan around your ask.',
      ['real', 'joking', 'moving', 'vague'], 0, 'Real deadlines create real schedules; vague ones create follow-up questions.'),
    TF(lid, m, 'i3', 'Reject open-ended scheduling.', 'Asking "when are you free?" with no options speeds up scheduling.',
      false, 'Open questions start a calendar negotiation — offering two slots ends it in one reply.'),
    CR(lid, m, 'i4', 'Turn a vague ping into a booked meeting.',
      [{ from: 'Jerick', text: 'ana kelan tayo magmemeet for the project??' }],
      [['Saturday po — 9 a.m. library or 2 p.m. online? Pick one and I\'ll book us.', true],
       ['idk po, ikaw bahala', false], ['when ka free ba talaga??', false]],
      'Two exact options plus who-books-it: the meeting is decided in one exchange.', 2, 15),
    OS(lid, m, 'i5', 'Order the perfect ask.', 'Arrange this ask from opening to close.',
      ['What you need in one line', 'Why it matters', 'The deadline, dated', 'Two options to make yes easy'],
      'What, why, when, options: four parts, one answerable message.', 2, 15),
    SB(lid, m, 'i6', 'Sort asks by answerability.', 'Answerable', 'Unanswerable',
      [['"Saturday 9 or 2?"', false], ['"idk sometime lol"', true], ['"Approve the menu by Thursday 5 p.m.?"', false],
       ['"baka?"', true]],
      'Answerable asks carry options and dates; unanswerable ones carry vibes.', 1, 12),
    SW(lid, m, 'i7', 'Classify questions by effort to answer.', 'Easy to answer', 'Hard to answer',
      [['"Room 204 or online? Pick one po."', false], ['"You know what I mean."', true],
       ['"Need 2 or 3? Either works."', false], ['"..."', true], ['"Yes or no po — can we use the court?"', false]],
      'Easy questions fit in one tap; hard ones require mind-reading or archaeology.', 2, 12),
    SI(lid, m, 'i8', 'Spot the buried multi-ask.', 'Tap every line where an ask hides or piles up.',
      [['Hi Ate Liza! 🙏', false], ['Can you help me po, thanks, also one more thing, and another thing', true],
       ['Also, can I borrow the cooler for Saturday?', true], ['Salamat po!', false]],
      'Two issues: the pile-up hides every ask, and the cooler sneaks in at the end — split them.', 2, 15),
    SC(lid, m, 'i9', 'Diagnose the misdirected group ask.', 'You sent a group message; three people replied "not me, ask Ana." What went wrong?',
      ['Ana is at fault', 'The group is too small', 'Chat apps are broken', 'The ask was not addressed to one decider'],
      3, 'Unaddressed asks scatter — name the one person who can decide and tag only them.', 2, 15),
    MP(lid, m, 'i10', 'Match weak asks to their repairs.', 'Match each weak ask to its repair.',
      [['"baka po? soon?"', 'Add a real date'], ['Wall of context before the ask', 'Lead with the ask'],
       ['"@everyone pls respond"', 'Tag the one decider']],
      'Dates, position and targeting: three repairs that turn pings into answers.', 2, 12),
  ];
  newLessons.push({
    id: lid, moduleId: m, title: 'Messages That Get Answered', subtitle: 'Make yes easy.',
    intro: {
      body: 'Unanswered messages are usually unclear messages. A question that gets answered names the thing you need, says why it matters, sets a dated deadline, and makes saying yes easy — offer two exact times instead of the open-ended "when ka free?", keep one ask per message, and tag the one person who can decide instead of @everyone. This lesson drills answerable asks: binary choices, real deadlines, and asks that fit in one screen. You will rewrite vague pings into messages busy people can answer in ten seconds, which is exactly how long a good ask should take to process.',
      cards: [
        { text: 'Unanswered usually means unclear. State what, why and by when.', icon: 'help-circle' },
        { text: 'Offer options: "Saturday 9 a.m. or 2 p.m.?" beats "when ka free?"', icon: 'options' },
        { text: 'One ask per message. Two asks split into two messages.', icon: 'funnel' },
        { text: 'Tag the person who can decide, not the whole group.', icon: 'person' },
      ],
    },
    objectives: ['Ask with two options and a dated deadline', 'Keep one ask per message', 'Tag the one decider, not the crowd'],
    questions: q,
  });
}

// ---------- dw-l16-hard-messages ----------
{
  const lid = 'dw-l16-hard-messages', m = 'm4';
  const q = [
    MC(lid, m, 'q1', 'Recognize a working apology.', 'Which apology actually works?',
      ['"Sorry po but you also…"', '"Sorry na nga eh!!!"', '"My bad lol"', '"Sorry po, ako ang may mali. I\'ll resend the correct file today."'],
      3, 'Own it, no "but", offer the dated fix: the three moves that restore trust.', 1, 10),
    MC(lid, m, 'q2', 'Build an effective complaint.', 'Complaint to a shop that shipped the wrong item should include…',
      ['ALL CAPS rage', 'A bad review posted first', 'Just "wrong item!!!"', 'Order number, photo, and what you want done'],
      3, 'Evidence plus a stated remedy gets a refund; rage gets ignored or blocked.', 1, 10),
    SC(lid, m, 'q3', 'Cancel a commitment kindly.', 'You must cancel the Saturday tutoring session you promised your Grade 5 tutee\'s mom. Which message?',
      [['Ma\'am, pasensya po — I need to cancel this Saturday\'s session for a family matter. Make-up ko po sa Sunday 10 a.m., same lesson plan po. Salamat sa pag-intindi!', true],
       ['Ma\'am cancel po tayo. Yun lang po.', false], ['(no message; just don\'t show up)', false]],
      0, 'Bad news first, honest reason, and the make-up plan that protects the learner.', 2, 15, 'You are the volunteer tutor'),
    MP(lid, m, 'q4', 'Match hard-message moves to their effects.', 'Match each move to its effect.',
      [['"Sorry po, but…"', 'The "but" erases the apology'], ['"Order #2214, photos attached, want a swap."', 'Complaint with evidence'],
       ['"Cancelling Saturday; here\'s why and the new date."', 'Bad news with a next step']],
      'Cut the "but", carry the evidence, land the next step — hard messages have recipes.', 1, 10),
    MC(lid, m, 'q5', 'Choose the channel switch.', 'Text keeps escalating in the group chat. Best move?',
      ['Type faster in caps', 'Pause, then offer a quick call', 'Leave them on read forever', 'Forward the fight to another group'],
      1, 'Text loops amplify; a five-minute call de-escalates what ten paragraphs cannot.', 2, 12),
    PF(lid, m, 'i1', 'Recognize sincere apologies.', '🙏', 'Sincere apology with a fix', 'lavender',
      ['polite request', 'meme', 'hashtag', 'archive'], 0),
    WB(lid, m, 'i2', 'Recall the complaint formula.', 'A complaint works best with facts, screenshots and one clear ___.',
      ['request', 'blame', 'insult', 'joke'], 0, 'Facts prove the problem; the request tells the shop exactly how to fix it.'),
    TF(lid, m, 'i3', 'Reject the fix-less apology.', '"Sorry na lang" with no fix is a complete apology.',
      false, 'An apology names the mistake and offers the repair — otherwise it is just noise.'),
    CR(lid, m, 'i4', 'Receive an honest apology with grace.',
      [{ from: 'Aling Nena (sari-sari store)', text: 'Nak, pasensya na — na-double charge yung GCash mo kahapon. Aminado po ako.' }],
      [['Walang problema po. Nakita ko na po — refund na lang po sa Wednesday. Salamat sa pag-amin!', true],
       ['ALING NENA NAMAN PO!!! SCAM!!!', false], ['(screenshot it to the whole barangay GC first)', false]],
      'Accept the apology, confirm the remedy and the date — grace keeps the suki relationship.', 2, 15),
    OS(lid, m, 'i5', 'Order a sincere apology.', 'Arrange this apology from opening to close.',
      ['Say it plainly: "I made a mistake."', 'Name the effect on them', 'No excuses and no "but"', 'Offer the fix and the date'],
      'Own, acknowledge, cut excuses, repair: the apology arc that rebuilds trust.', 2, 15),
    SB(lid, m, 'i6', 'Sort lines to send or not send.', 'Say it', 'Don\'t send it',
      [['"Sorry po, ako ang may mali. Fix ko today."', false], ['"Ang tanga tanga mo!!!"', true],
       ['"I understand po. Here\'s what happened…"', false], ['Their private message, screenshotted publicly.', true]],
      'Ownership and understanding de-escalate; insults and public screenshots burn bridges.', 2, 12),
    SW(lid, m, 'i7', 'Classify conflict moves by effect.', 'De-escalates', 'Escalates',
      [['"I hear you po — let\'s fix this first."', false], ['"Ikaw kasi ang may gawa nyan!"', true],
       ['"Tara, tawagan na lang natin."', false], ['Screencapping the argument for the GC.', true],
       ['"Sorry for my tone po. Here\'s my point…"', false]],
      'Moves that acknowledge and move channels calm things; blame and audience-building inflame.', 2, 12),
    SI(lid, m, 'i8', 'Spot the rage line in a complaint.', 'Tap the line that turns this complaint into an attack.',
      [['Hi! I ordered shirt size M (Order #2214).', false], ['The package arrived with size S instead.', false],
       ['YOUR SHOP IS A SCAM AND I HATE YOU!!!', true], ['May I swap it for the right size this week?', false]],
      'The rage line buries a valid request — evidence plus the swap ask was already enough.', 2, 15),
    SC(lid, m, 'i9', 'Open bad news correctly.', 'You must tell your group the event budget was denied. Best opening line?',
      [['Guess what!!! 🎉', false], ['Bad news first: our budget was denied. Here\'s plan B…', true],
       ['A long story about the meeting, budget at the end.', false]],
      1, 'Bad news in line one earns trust; the plan right after it earns momentum.', 2, 15),
    MP(lid, m, 'i10', 'Match hard-message repairs.', 'Match each repair to the hard message it fixes.',
      [['"Sorry po but ikaw kasi…"', 'Cut the "but"'], ['"Refund or replacement, whichever is faster."', 'State the remedy you want'],
       ['"Let\'s call na lang, 5 minutes."', 'Switch channels when text fails']],
      'Three repairs, three hard messages: apologies, complaints and escalating chats.', 2, 12),
  ];
  newLessons.push({
    id: lid, moduleId: m, title: 'Hard Messages Online', subtitle: 'Apologies, complaints, bad news.',
    intro: {
      body: 'Some messages are hard: apologies, complaints, cancellations, bad news. Online, these go wrong in predictable ways — the apology with a "but", the complaint that is all rage and no request, the cancellation buried in paragraph nine. This lesson gives you the moves: own the mistake with no excuses and offer the fix; complain with facts, screenshots and the remedy you want; deliver bad news in the first line, then the reason and the next step. And when a text fight keeps escalating, you will learn the pause-and-switch: cool down, then move the talk to a call.',
      cards: [
        { text: 'Apologize in three moves: own it, no "but", offer the fix.', icon: 'heart' },
        { text: 'Complain with facts and screenshots, and say what will make it right.', icon: 'clipboard' },
        { text: 'Bad news: say it in the first line, then the reason and the next step.', icon: 'alert-circle' },
        { text: 'Angry text loops fail. Pause, then switch to a call.', icon: 'chatbox' },
      ],
    },
    objectives: ['Apologize by owning the mistake and offering the fix', 'Complain with evidence and a stated remedy', 'Deliver bad news first, then the plan'],
    questions: q,
  });
}

// ---------- dw-l17-online-writing-habits ----------
{
  const lid = 'dw-l17-online-writing-habits', m = 'm4';
  const q = [
    MC(lid, m, 'q1', 'Recall the pre-send checklist.', 'What belongs in a pre-send checklist?',
      ['Font color only', 'Number of emojis', 'Names, dates, numbers, tone', 'Nothing — sending is fine as is'],
      2, 'Names, dates, numbers and tone: the four checks that catch the costliest errors.', 1, 10),
    MC(lid, m, 'q2', 'Apply the 24-hour rule.', 'You wrote an angry reply. Best habit?',
      ['Send immediately, exact words', 'Send it in all caps', 'Post it publicly first', 'Draft it, sleep on it, reread tomorrow'],
      3, 'The draft cools you down; tomorrow\'s reread decides what is actually worth sending.', 2, 12),
    SC(lid, m, 'q3', 'Run the full workflow on a real announcement.', 'Tomorrow you post the barangay sportsfest announcement — your biggest one yet. Which plan uses everything from this course?',
      [['Plan the reader and purpose, draft, edit the structure, proofread names/dates/numbers, then post with one clear action.', true],
       ['Draft it in the GC at midnight and post whatever lands.', false], ['Copy last year\'s post, change nothing, post.', false]],
      0, 'Plan, draft, edit, proofread, publish: the whole workflow, applied where it counts.', 3, 15, 'You are the SK writer'),
    MP(lid, m, 'q4', 'Match situations to their habits.', 'Match each situation to its habit.',
      [['Typos you repeat', 'Keep a personal typo list'], ['Reply drafted in anger', 'Wait before sending'],
       ['Question already answered in the GC', 'Search first, then ask']],
      'Habits catch what memory misses: lists, delays and searches.', 1, 10),
    MC(lid, m, 'q5', 'Explain double-checking numbers.', 'Why check numbers twice before posting?',
      ['Numbers look pretty', 'Apps autocorrect numbers', 'Numbers never matter', 'Wrong dates and prices are the most common costly errors'],
      3, 'A wrong date or price is a wrong promise — the error readers trust you least for.', 2, 12),
    PF(lid, m, 'i1', 'Recognize the pre-send artifact.', '📝', 'Checklist before hitting send', 'sky',
      ['outline', 'sticker', 'logout', 'filter'], 0),
    WB(lid, m, 'i2', 'Recall the cooling-off habit.', 'Angry draft? Save it and ___ it before sending tomorrow.',
      ['reread', 'delete', 'forward', 'shout'], 0, 'The overnight reread separates the worth-sending from the wish-you-hadn\'t.'),
    TF(lid, m, 'i3', 'Reject asking without searching.', 'Asking a question the group already answered yesterday is a good habit.',
      false, 'Scroll or search first — re-asking spends the group\'s patience you will need later.'),
    CR(lid, m, 'i4', 'Report your final workflow to your mentor.',
      [{ from: 'Sir Dave', text: 'Last task: sportsfest announcement bukas. Full workflow ha.' }],
      [['Yes po! Plan (reader/purpose) → draft → edit → proofread names, dates, numbers → send 8 a.m. with one CTA.', true],
       ['G po!!! (no plan, vibes-based)', false], ['Copy ko lang po yung luma, edit konti.', false]],
      'Name every pass in order and the send time — the workflow spoken out loud is the workflow done.', 2, 15),
    OS(lid, m, 'i5', 'Order the final workflow.', 'Arrange the full workflow one last time.',
      ['Plan: reader, purpose, action', 'Draft fast', 'Edit structure', 'Proofread facts, then send'],
      'The same four passes from your first project — now they are habits.', 2, 15),
    SB(lid, m, 'i6', 'Sort behaviors by habit quality.', 'Habit that keeps', 'Habit that breaks',
      [['Read the message aloud once.', false], ['Send first, check later.', true],
       ['Save recurring typos in a note.', false], ['Reply angry, apologize later.', true]],
      'Checking habits protect your credibility; send-first habits spend it.', 1, 12),
    SW(lid, m, 'i7', 'Classify writing habits as pro or amateur.', 'Pro habit', 'Amateur slip',
      [['Checking the date against the source twice.', false], ['Trusting memory for prices.', true],
       ['One CTA per announcement.', false], ['Sending while walking, no reread.', true],
       ['Personal typo list updated weekly.', false]],
      'Pros systematize checks; amateurs trust memory and momentum.', 2, 12),
    SI(lid, m, 'i8', 'Spot the final proofread catch.', 'Tap the line your final proofread should catch.',
      [['Final announcement: Sportsfest Saturday, 7 a.m., covered court.', false],
       ['Bring water and your team roster.', false],
       ['Register with Kuyaa Ron before Friday.', true],
       ['Open to all residents 15 and up.', false]],
      '"Kuyaa" is a doubled-letter typo in a person\'s name — exactly what the last pass is for.', 2, 15),
    SC(lid, m, 'i9', 'Budget your final minutes.', 'Ten minutes before posting your biggest announcement. Your last minutes go to…',
      ['Choosing a new profile photo', 'Adding ten more hashtags', 'A slow proofread of names, dates, numbers and tone', 'Rewriting everything from scratch'],
      2, 'Final minutes buy final checks — facts and tone, not decoration.', 2, 15),
    XM(lid, m, 'Apply the full workflow to a real barangay announcement.', 'Mini challenge: draft the sportsfest announcement, then run your review loop in writing.',
      'Reader and purpose: \nFirst line (date, place, what to bring): \nOne action to end with: \nProofread pass: \n',
      [
        { id: 'c1', label: 'Names reader and purpose', pattern: '^Reader and purpose:\\s*\\S+', regex: true, multiline: true },
        { id: 'c2', label: 'First line leads with the action facts (a date or time)', pattern: '^First line.*\\d', regex: true, multiline: true },
        { id: 'c3', label: 'Ends with one clear action', pattern: '^One action to end with:\\s*\\S+', regex: true, multiline: true },
        { id: 'c4', label: 'A proofread pass is written', pattern: '^Proofread pass:\\s*\\S+', regex: true, multiline: true },
      ],
      'Reader and purpose: Residents 15 and up; we want teams registered before Friday.\nFirst line: Sportsfest is this Saturday, 7 a.m. at the covered court — bring water and your team roster.\nOne action to end with: Message your team name to Kuya Ron to register.\nProofread pass: Re-checked the date (Saturday), the 7 a.m. time, the venue and Kuya Ron\'s name after a ten-minute break.',
      'The loop is reader and purpose, action facts first, one clear action, then a slow proofread of names, dates and times.', 3, 20),
  ];
  newLessons.push({
    id: lid, moduleId: m, title: 'Your Online Writing Habits', subtitle: 'Small habits, clean writing.',
    intro: {
      body: 'Skill becomes skill through habits. This capstone lesson locks in the routines that keep every send clean: a pre-send checklist of names, dates, numbers and tone; the 24-hour rule that saves angry replies from being sent; a personal notes file of your common typos and reusable lines; and searching the chat before asking what was already answered. You will apply the full workflow — plan, draft, edit, proofread, publish — to one real barangay announcement, then set your own three habits for the messages you write every day after this course ends.',
      cards: [
        { text: 'Pre-send ritual: read aloud, check names, dates and numbers, check tone.', icon: 'clipboard' },
        { text: 'Angry? Draft it, then wait 24 hours before sending.', icon: 'timer' },
        { text: 'Keep a typos-and-replies note: your personal editing shortcuts.', icon: 'pencil' },
        { text: 'Search or scroll before asking — answers may already exist.', icon: 'search' },
      ],
    },
    objectives: ['Run a pre-send checklist: names, dates, numbers, tone', 'Cool off angry drafts before sending', 'Apply the full workflow to one real announcement'],
    questions: q,
  });
}

// =====================================================================
// 3) APPLY: append to existing lessons, add lessons + modules
// =====================================================================
let appendedCount = 0;
for (const [lid, qs] of Object.entries(appends)) {
  const lesson = course.lessons.find(l => l.id === lid);
  if (!lesson) throw new Error(`missing lesson ${lid}`);
  const start = lesson.questions.length; // must be 7
  if (start !== 7) throw new Error(`${lid} expected 7 questions, found ${start}`);
  qs.forEach((q, k) => {
    const idx = start + k; // 7..14 -> i3..i10
    const expectedLocal = `i${idx - 4}`;
    if (!q.id.endsWith(`-${expectedLocal}`)) throw new Error(`${lid} position ${idx} wants ${expectedLocal}, got ${q.id}`);
  });
  lesson.questions.push(...qs);
  appendedCount += qs.length;
}

const newIds = new Set();
for (const lesson of newLessons) {
  if (newIds.has(lesson.id)) throw new Error(`dup lesson ${lesson.id}`);
  newIds.add(lesson.id);
  // appended positions 5..14 -> i1..i10 (xm1 allowed for mini_challenge)
  lesson.questions.forEach((q, idx) => {
    if (idx >= 5) {
      const expected = q.type === 'mini_challenge' ? 'xm1' : `i${idx - 4}`;
      if (!q.id.endsWith(`-${expected}`)) throw new Error(`${lesson.id} position ${idx} wants ${expected}, got ${q.id}`);
    }
  });
}
course.lessons.push(...newLessons);

course.modules.push(
  {
    id: 'm3',
    title: 'Messaging That Works',
    description: 'Level up your daily messages. Write chat replies that get answers, group announcements everyone understands, work and school asks that earn a yes, and threads people finish.',
    accent: 'blue',
    lessons: ['dw-l10-chat-messages-that-work', 'dw-l11-group-chat-announcements', 'dw-l12-workplace-messages', 'dw-l13-threads-and-longer-posts'],
    objectives: [
      'Write chat and group messages that are clear and kind',
      'Make work and school asks specific and answerable',
      'Build threads and longer posts people finish',
    ],
    exam: {
      questionCount: 10, durationMinutes: 10, passScore: 70, passBonusXp: 40,
      blueprint: [{ topicId: 't-digital-writing', count: 10 }],
    },
  },
  {
    id: 'm4',
    title: 'Communicating with Clarity Online',
    description: 'Finish strong. Control your tone with emoji and caps, write messages that get answered, handle apologies, complaints and bad news, and lock in habits that keep every send clean.',
    accent: 'mint',
    lessons: ['dw-l14-tone-and-emoji', 'dw-l15-messages-that-get-answered', 'dw-l16-hard-messages', 'dw-l17-online-writing-habits'],
    objectives: [
      'Keep your tone friendly and clear on any platform',
      'Handle apologies, complaints and bad news',
      'Lock in pre-send habits for every message',
    ],
    exam: {
      questionCount: 10, durationMinutes: 10, passScore: 70, passBonusXp: 40,
      blueprint: [{ topicId: 't-digital-writing', count: 10 }],
    },
  },
);

writeFileSync(FILE, JSON.stringify(course, null, 2) + '\n');
console.log(`appended ${appendedCount} questions to 9 lessons; added ${newLessons.length} lessons; modules now ${course.modules.length}`);
