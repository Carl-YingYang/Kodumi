// Patch: expand customer-service-sales course
// - Adds modules m3 + m4 with 4 new lessons each (cs-l09..cs-l16)
// - Appends 9 new questions to each of the 8 existing lessons (7 -> 16)
// - New lessons carry 15 questions each (q1..q5 + i1..i10)
// Existing questions are never modified or reordered.
import fs from 'fs';

const FILE = '/home/z/Kodumi/data/courses/customer-service-sales.json';
const COURSE_ID = 'customer-service-sales';
const TOPIC = 't-customer-service';
const course = JSON.parse(fs.readFileSync(FILE, 'utf8'));

// Idempotency guard: never apply twice on top of an already-patched file.
if (course.modules.some((m) => m.id === 'm3' || m.id === 'm4')) {
  throw new Error('course already patched (m3/m4 present) — restore the original file before re-running');
}
for (const l of course.lessons) {
  if (l.questions.length !== 7) throw new Error(`${l.id} has ${l.questions.length} questions; expected the original 7`);
}

// ---------------------------------------------------------------------------
// Builders
// ---------------------------------------------------------------------------
const base = (qid, lesson, o) => ({
  id: qid,
  courseId: COURSE_ID,
  moduleId: lesson.moduleId,
  lessonId: lesson.id,
  topicId: TOPIC,
  learningObjective: o.lo,
  type: o.t,
  difficulty: o.diff ?? 1,
  prompt: o.prompt,
  explanation: o.exp,
  xp: o.xp ?? 10,
});

function build(s, qid, lesson) {
  const B = base(qid, lesson, s);
  switch (s.t) {
    case 'multiple_choice': {
      const answers = s.answers.map((text, k) => ({ id: `${qid}-a${k}`, text }));
      return { ...B, answers, correctAnswerId: answers[s.correct].id };
    }
    case 'scenario_choice': {
      const answers = s.answers.map((text, k) => ({ id: `${qid}-a${k}`, text }));
      const consequences = {};
      answers.forEach((a, k) => {
        consequences[a.id] = k === s.correct
          ? `Right on — ${s.exp}`
          : `Choosing "${a.text}" sends you the wrong way. ${s.exp}`;
      });
      return { ...B, scenario: s.scenario, answers, correctAnswerId: answers[s.correct].id, consequences };
    }
    case 'match_pairs': {
      const left = s.pairs.map((p, k) => ({ id: `${qid}-l${k}`, text: p[0] }));
      const right = s.pairs.map((p, k) => ({ id: `${qid}-r${k}`, text: p[1] }));
      const correctPairs = s.pairs.map((p, k) => ({ leftId: left[k].id, rightId: right[k].id }));
      const q = { ...B, left, right, correctPairs };
      if (s.mcAnswers) {
        q.answers = s.mcAnswers.map((text, k) => ({ id: `${qid}-a${k}`, text }));
        q.correctAnswerId = q.answers[s.mcCorrect].id;
      }
      return q;
    }
    case 'word_bank': {
      const bank = s.chips.map((text, k) => ({ id: `${qid}-b${k}`, text }));
      return { ...B, sentence: s.sentence, bank, correctWordIds: [bank[s.correct].id] };
    }
    case 'true_false':
      return { ...B, correctAnswer: s.correctAnswer };
    case 'picture_flashcard': {
      const answers = s.answers.map((text, k) => ({ id: `${qid}-a${k}`, text }));
      return { ...B, emoji: s.emoji, caption: s.caption, scene: s.scene, answers, correctAnswerId: answers[s.correct].id };
    }
    case 'order_steps': {
      const ids = s.steps.map((_, k) => `${qid}-s${k}`);
      // display steps rotated so the stored order is not the answer order
      const rot = ids.length > 2 ? 1 : 0;
      const steps = s.steps.map((text, k) => ({ id: ids[(k + rot) % ids.length], text }));
      return { ...B, steps, correctOrder: ids };
    }
    case 'sort_buckets': {
      const buckets = s.buckets.map((text, k) => ({ id: `${qid}-b${k}`, label: text }));
      const items = s.items.map(([text, bk], k) => ({ id: `${qid}-t${k}`, text, bucketId: buckets[bk].id }));
      return { ...B, buckets, items };
    }
    case 'swipe_cards': {
      const cards = s.cards.map(([text, correct], k) => ({ id: `${qid}-c${k}`, text, correct }));
      return { ...B, leftLabel: s.leftLabel, rightLabel: s.rightLabel, cards };
    }
    case 'chat_reply': {
      const options = s.options.map((text, k) => ({ id: `${qid}-o${k}`, text }));
      const consequences = {};
      options.forEach((o, k) => {
        consequences[o.id] = k === s.correct
          ? `Right on — ${s.exp}`
          : `"${o.text}" would backfire. ${s.exp}`;
      });
      return { ...B, messages: s.messages, options, correctAnswerId: options[s.correct].id, consequences };
    }
    case 'spot_the_issue': {
      const chunks = s.chunks.map(([text, isIssue], k) => ({ id: `${qid}-c${k}`, text, isIssue }));
      return { ...B, chunks };
    }
    case 'allocate_budget':
      return { ...B, currencyLabel: '₱', total: s.total, tolerance: s.tolerance, categories: s.categories, target: s.target };
    case 'mini_challenge':
      return { ...B, starter: s.starter, checks: s.checks, sampleSolution: s.sample };
    default:
      throw new Error(`unknown type ${s.t}`);
  }
}

const TYPE_DEFAULTS = {
  multiple_choice: { xp: 10, diff: 1 },
  scenario_choice: { xp: 12, diff: 2 },
  match_pairs: { xp: 12, diff: 2 },
  word_bank: { xp: 10, diff: 1 },
  true_false: { xp: 10, diff: 1 },
  picture_flashcard: { xp: 10, diff: 1 },
  order_steps: { xp: 15, diff: 2 },
  sort_buckets: { xp: 12, diff: 2 },
  swipe_cards: { xp: 12, diff: 1 },
  chat_reply: { xp: 12, diff: 2 },
  spot_the_issue: { xp: 12, diff: 2 },
  allocate_budget: { xp: 15, diff: 2 },
  mini_challenge: { xp: 20, diff: 2 },
};

const make = (s, qid, lesson) => {
  const d = TYPE_DEFAULTS[s.t] ?? { xp: 10, diff: 1 };
  return build({ ...d, ...s }, qid, lesson);
};

// Shorthand descriptors (concise authoring form)
const mc = (lo, prompt, answers, correct, exp, o = {}) => ({ t: 'multiple_choice', lo, prompt, answers, correct, exp, ...o });
const scen = (lo, prompt, scenario, answers, correct, exp, o = {}) => ({ t: 'scenario_choice', lo, prompt, scenario, answers, correct, exp, ...o });
const pairs = (lo, prompt, pairsList, exp, o = {}) => ({ t: 'match_pairs', lo, prompt, pairs: pairsList, exp, ...o });
const wb = (lo, sentence, chips, correct, exp, o = {}) => ({ t: 'word_bank', lo, prompt: o.prompt ?? 'Complete the sentence.', sentence, chips, correct, exp, ...o });
const tf = (lo, prompt, correctAnswer, exp, o = {}) => ({ t: 'true_false', lo, prompt, correctAnswer, exp, ...o });
const pf = (lo, emoji, caption, scene, answers, correct, exp, o = {}) => ({ t: 'picture_flashcard', lo, prompt: 'Which term matches the picture?', emoji, caption, scene, answers, correct, exp, ...o });
const os = (lo, prompt, steps, exp, o = {}) => ({ t: 'order_steps', lo, prompt, steps, exp, ...o });
const sb = (lo, prompt, bucketsOrLeft, itemsOrRight, itemsOrExp, maybeExp, o = {}) => {
  if (typeof bucketsOrLeft === 'string') {
    return { t: 'sort_buckets', lo, prompt, buckets: [bucketsOrLeft, itemsOrRight], items: itemsOrExp.map(([text, b]) => [text, b ? 1 : 0]), exp: maybeExp, ...o };
  }
  return { t: 'sort_buckets', lo, prompt, buckets: bucketsOrLeft, items: itemsOrRight, exp: itemsOrExp, ...o };
};
const sw = (lo, prompt, leftLabel, rightLabel, cards, exp, o = {}) => ({ t: 'swipe_cards', lo, prompt, leftLabel, rightLabel, cards, exp, ...o });
const cr = (lo, prompt, messages, options, correct, exp, o = {}) => ({ t: 'chat_reply', lo, prompt, messages, options, correct, exp, ...o });
const si = (lo, prompt, chunks, exp, o = {}) => ({ t: 'spot_the_issue', lo, prompt, chunks, exp, ...o });
const bud = (lo, prompt, total, tolerance, categories, target, exp, o = {}) => ({ t: 'allocate_budget', lo, prompt, total, tolerance, categories, target, exp, ...o });
const minich = (lo, prompt, starter, checks, sample, exp, o = {}) => ({ t: 'mini_challenge', lo, prompt, starter, checks, sample, exp, ...o });

// ---------------------------------------------------------------------------
// 1. Append 9 questions to each existing lesson (i3..i11)
// ---------------------------------------------------------------------------
const APPENDS = {
  'cs-l01-good-customer-service': [
    pf('Recognize the service role in a picture.', '🎧', 'The face of good service', 'mint',
      ['support agent', 'delivery rider', 'refund slip', 'checkout counter'], 0,
      'A support agent listens and solves — the human face of good service.'),
    wb('Explain the suki habit.', 'Good service meets the need and leaves the customer feeling ___.',
      ['respected', 'rushed', 'ignored', 'lucky'], 0,
      'Respect is the feeling that turns one purchase into a habit.'),
    tf('Judge a statement about service and repeat business.', 'Two stores can sell the same item, yet the one with warmer service wins repeat customers.', true,
      'When products match, the feeling customers walk away with decides who they return to.'),
    scen('Apply good service under pressure at the counter.', 'It is the lunch rush and the queue is growing. What does good service look like right now?',
      'It is the lunch rush and the queue is growing. What does good service look like right now? Take a moment and commit to the choice that best answers it — this is the What Good Customer Service Looks Like lesson.',
      ['Acknowledge waiting customers, then serve in order with a short apology for the wait',
        'Serve your friends and relatives in the queue first',
        'Rush through orders and toss the change without a word',
        'Close the counter early since it is too busy'], 0,
      'Good service under pressure means people feel seen and served fairly, not just processed fast.'),
    sb('Sort service habits by their effect.', 'Sort each habit: does it build trust or erode it?',
      ['Builds trust', 'Erodes trust'],
      [['Greet each person at the door', 0], ['Admit an item is out of stock honestly', 0], ['Keep the counter clean and tidy', 0],
        ['Blame the customer for the mistake', 1], ['Promise a restock date you cannot meet', 1], ['Scroll your phone while they wait', 1]],
      'Trust is built in small honest habits and lost in small careless ones.'),
    cr('Reply professionally to a simple inquiry.', 'Reply to Marites with the message that serves her best.',
      [{ from: 'Marites Santos', text: 'Hi po, open po ba kayo this Sunday?' }],
      ['Hi Marites! Yes po, we are open 8 AM to 7 PM this Sunday. See you! 😊',
        'Yes.',
        'Maybe. Just come and see.'], 0,
      'A warm reply with complete details answers the question and invites the visit.'),
    sw('Classify service moments.', 'Swipe each line: good service or poor service?', 'Poor service', 'Good service',
      [['Greet the customer within seconds', true], ['Answer your phone mid-transaction', false],
        ['Confirm the order before packing it', true], ['Argue about whose mistake it was', false],
        ['Thank the customer for waiting', true], ['Serve whoever shouts the loudest first', false]],
      'Good service is attention and fairness; poor service is distraction and self-interest.'),
    si('Spot the service breaks in a transcript.', 'Tap the lines where good service breaks down.',
      [['Customer walks in; owner keeps counting stock without looking up', true],
        ['"Good afternoon! How can I help you today?"', false],
        ['Customer asks the price; owner says "Nakalagay na yan, basahin mo."', true],
        ['Owner packs the order and mentions the weekend promo', false],
        ['Owner says "Salamat po, balik kayo!" with a smile', false]],
      'Ignoring people and making them work for basic answers are service breaks; warmth bookends the visit.'),
    pairs('Match situations to good service responses.', 'Match each situation to the response that serves it best.',
      [['A queue is building at lunchtime', 'Acknowledge the wait and serve in order'],
        ['The item they want is out of stock', 'Apologize, give a restock date, offer an alternative'],
        ['A customer looks unsure at the shelf', 'Ask one open question to find their need']],
      'Each situation calls for attention first, then honest information, then action.'),
  ],
  'cs-l02-understanding-customer-needs': [
    pf('Recognize where needs are revealed.', '💬', 'Chat reveals the real need', 'sky',
      ['chat reply', 'delivery', 'refund', 'review'], 0,
      'Buyers describe real needs in their own words in chat — read carefully.'),
    wb('Recall the needs-discovery question.', 'Ask about the ___ before recommending any product.',
      ['situation', 'price', 'discount', 'brand'], 0,
      'The situation behind a request tells you the need the product must serve.'),
    tf('Judge whether requests reveal needs.', 'A stated request always shows the customer\u2019s real need.', false,
      'Requests name products; the real need — the problem or moment — is often hidden behind them.'),
    scen('Practice clarifying a vague request.', 'A student asks for "the cheapest pen you have." What is the best response?',
      'A student asks for "the cheapest pen you have." What is the best response? Take a moment and commit to the choice that best answers it — this is the Understanding Customer Needs lesson.',
      ['Ask what it is for, then suggest the pen that fits — exam or signing',
        'Hand over the cheapest pen without a word',
        'Push the most expensive pen in the store',
        'Say all pens are the same anyway'], 0,
      'One clarifying question turns a price request into a need you can actually satisfy.'),
    os('Sequence the vague-request flow.', 'Arrange the steps from vague request to the right product.',
      ['Invite them to describe the problem or moment', 'Ask when and how they will use it', 'Summarize the need in their words', 'Offer two options that fit the need'],
      'Describe, ask, confirm, then match — that is how a vague request becomes the right product.'),
    cr('Uncover the need behind an online request.', 'Reply to this buyer with the message that finds the real need.',
      [{ from: 'Joshua', text: 'pabili po ng maliit na bag, pang-gym sana' }],
      ['Pang-gym po? Ano po usually dinadala n\u2019yo para ma-recommend ko yung sakto?',
        'Wala po kaming maliit na bag.',
        'Ito po yung pinaka-mahal namin, sure best quality!'], 0,
      'Asking what they carry finds the need behind "maliit" and leads to a bag that truly fits.'),
    sw('Classify customer signals.', 'Swipe each signal: wants help deciding or just wants speed?', 'Just wants speed', 'Wants help deciding',
      [['Asks which brand lasts longer', true], ['Has the exact amount ready and points at the item', false],
        ['Compares two items out loud', true], ['Says "Ito lang po, bayad na."', false],
        ['Asks if it suits a gift', true], ['Grabs a restock of their usual brand', false]],
      'Help-deciders need questions and guidance; speed-buyers need a fast, smooth counter.'),
    si('Spot the needs-discovery breaks.', 'Tap the lines where the seller misses the customer\u2019s need.',
      [['Buyer: I need a gift for my mother\u2019s birthday, budget around \u20b1300.', false],
        ['Seller: Then get this one — it is the most expensive we carry.', true],
        ['Seller: Does she like tea or coffee?', false],
        ['Seller: Great — this tea set is \u20b1280 and comes gift-wrapped.', false]],
      'Jumping to the priciest item ignores both the budget and the person; asking about her uncovers the real need.'),
    pairs('Match requests to clarifying questions.', 'Match each request to the question that uncovers its need.',
      [['"I need a phone"', 'What do you use it for most?'],
        ['"School shoes po"', 'Does the school require all-black?'],
        ['"Rice for the house"', 'How many will it feed this week?']],
      'The right question turns a product request into a need you can match.'),
  ],
  'cs-l03-active-listening-questions': [
    pf('Recognize the listening role.', '🎧', 'Hear the customer out first', 'lavender',
      ['support agent', 'angry customer', 'checkout', 'delivery'], 0,
      'A support agent listens fully before answering — that is active listening.'),
    wb('Recall the restatement habit.', 'Repeat the customer\u2019s words to ___ that you understood.',
      ['confirm', 'guess', 'skip', 'rush'], 0,
      'Restating confirms understanding and shows the customer they were heard.'),
    tf('Judge interrupting as a listening habit.', 'Interrupting with your solution saves time and shows expertise.', false,
      'Interrupting cuts off information and makes customers feel unheard; let them finish first.'),
    scen('Apply listening under the urge to answer.', 'A customer is mid-sentence explaining a confusing request, and you already know the answer. What do you do?',
      'A customer is mid-sentence explaining a confusing request, and you already know the answer. What do you do? Take a moment and commit to the choice that best answers it — this is the Active Listening and Asking Better Questions lesson.',
      ['Let them finish, restate their point, then give your answer',
        'Interrupt immediately with the solution to save time',
        'Nod politely while restocking the shelf behind them',
        'Answer a phone call and let them keep talking'], 0,
      'Active listening means full attention first — then a restatement that proves you heard them.'),
    sb('Sort questions by type.', 'Sort each question: open or closed?',
      ['Open question', 'Closed question'],
      [['How will you use it?', 0], ['What problems did the old one have?', 0], ['Which color do you prefer?', 0],
        ['Is this a gift?', 1], ['Do you want the red one?', 1]],
      'Open questions invite stories and needs; closed questions confirm specific details.'),
    cr('Confirm understanding in chat.', 'The buyer\u2019s message is long and confusing. Which reply shows active listening?',
      [{ from: 'Bea', text: 'nagorder ako ng medium kaso ang sikip po, baka kailangan ko ng malaki, hindi ko lang alam kung large or xl huhu' }],
      ['Hi Bea! To confirm: the Medium is too tight, so you want a bigger size — Large or XL? Do you prefer a looser fit?',
        'Ok po.',
        'Dapat po kasi nag-size chart kayo muna bago umorder.'], 0,
      'Restating the problem and asking one clear question is active listening in chat form.'),
    sw('Classify listening habits.', 'Swipe each line: listening habit or listening blocker?', 'Listening blocker', 'Listening habit',
      [['Nod and restate the key words', true], ['Compose your reply while they are still talking', false],
        ['Let a silence last a beat before answering', true], ['Interrupt the moment you think you know', false],
        ['Jot notes for orders and names', true], ['Change the subject to your promos', false]],
      'Habits that center the customer build understanding; blockers center you.'),
    si('Spot the listening failures.', 'Tap the lines where the seller fails to listen.',
      [['Customer: I need something light for commuting.', false],
        ['Seller: So you want the heaviest bag we have?', true],
        ['Customer: No — light. Easy to carry daily.', false],
        ['Seller: Understood — this slim sling weighs under half a kilo.', false]],
      'Hearing "light" as "heavy" is a listening break; the restatement at the end repairs it.'),
    pairs('Match moments to listening moves.', 'Match each moment to the listening move that fits it.',
      [['The customer speaks fast and jumbled', 'Ask one question at a time'],
        ['The customer goes quiet', 'Give a friendly prompt, not pressure'],
        ['The customer repeats their point', 'Restate it to confirm you got it']],
      'Different moments call for different listening moves — all of them keep attention on the customer.'),
  ],
  'cs-l04-communicating-professionally': [
    pf('Recognize professional communication.', '💬', 'Polite words, any channel', 'mint',
      ['chat reply', 'refund', 'review', 'delivery'], 0,
      'The same polite, clear tone carries across chat, calls and face-to-face.'),
    wb('Complete the professional reply rule.', 'Professional replies stay calm, clear and ___.',
      ['polite', 'funny', 'blunt', 'cold'], 0,
      'Calm, clear and polite is the professional baseline in every channel.'),
    tf('Judge ALL CAPS in messages.', 'Using ALL CAPS makes your message clearer and friendlier.', false,
      'ALL CAPS reads as shouting and turns a simple message into a confrontation.'),
    scen('Handle a repeated question gracefully.', 'A customer asks the same delivery question for the third time on Viber, and you have answered twice. What is the professional move?',
      'A customer asks the same delivery question for the third time on Viber, and you have answered twice. What is the professional move? Take a moment and commit to the choice that best answers it — this is the Communicating Professionally lesson.',
      ['Answer patiently once more, restating it clearly and kindly',
        'Reply "As I already said twice..." with a sigh',
        'Ignore the message until tomorrow',
        'Send a laughing meme instead of an answer'], 0,
      'Professionalism means patience on repetition — restate clearly as if it were the first time.'),
    sb('Sort chat replies by professionalism.', 'Sort each chat line: professional or unprofessional?',
      ['Professional', 'Unprofessional'],
      [['Good afternoon! How may I help you?', 0], ['Hi po! Available pa po ito 😊', 0], ['Thank you for waiting, Ma\u2019am.', 0],
        ['Walang bayad, walang reply.', 1], ['K.', 1], ['Basta, as stated na yan.', 1]],
      'Professional chat is warm, complete and respectful — even when the answer is no.'),
    cr('De-escalate with a professional message.', 'The buyer is upset about a late delivery. Which reply is professional?',
      [{ from: 'Ms. Torres', text: 'Bakit po hindi pa dumarating yung parcel ko?? Nakabili na ako kahapon pa!' }],
      ['I\u2019m sorry for the worry, Ms. Torres. Your parcel is out for delivery and arrives today before 5 PM — I\u2019m tracking it now.',
        'Delivered naman po yan sa system namin, wait lang.',
        'Ma\u2019am kahapon lang po ninyo inorder, may patience po tayo.'], 0,
      'Acknowledge the feeling, give real information, and commit to a time — professionally.'),
    sw('Classify message quality.', 'Swipe each line: clear message or confusing message?', 'Confusing message', 'Clear message',
      [['Ships out today, cut-off 5 PM', true], ['Baka mamaya, abangan n\u2019yo na lang', false],
        ['Refund arrives in 1-3 banking days', true], ['Malay ko, tanong mo sa rider', false],
        ['We are open 8 AM to 7 PM daily', true], ['Depende po sa rider bhe', false]],
      'Clear messages carry times, numbers and next steps; confusing ones push work onto the customer.'),
    si('Spot the unprofessional lines.', 'Tap the lines that break professional communication.',
      [['Hi Mr. Cruz, this is Bea from KV Store.', false],
        ['Your parcel arrives tomorrow between 9 AM and 12 NN.', false],
        ['If nobody is home we will just leave it with anyone.', true],
        ['Reply STOP to stop these updates.', false]],
      'Handing a parcel to "anyone" is careless and unprofessional — arrange a safe handover instead.'),
    pairs('Match channels to best practice.', 'Match each channel to its professional best practice.',
      [['Phone call', 'Smile — it carries in your voice'],
        ['Chat or SMS', 'Reply fast, keep it short and clear'],
        ['Face-to-face', 'Eye contact and a warm greeting']],
      'Every channel has its own polish, and the goal is the same: the customer feels respected.'),
  ],
  'cs-l05-explaining-products-honestly': [
    pf('Connect honesty to reputation.', '⭐', 'Honest words earn stars', 'yellow',
      ['review', 'refund', 'checkout', 'delivery'], 0,
      'Honest explanations are what five-star reviews are made of.'),
    wb('Complete the honest explanation rule.', 'Explain what the product can do and its ___ honestly.',
      ['limits', 'jokes', 'rumors', 'slogans'], 0,
      'Honest selling means stating the limits that matter to the customer\u2019s need.'),
    tf('Judge overselling as a strategy.', 'Overselling features the product lacks can win one sale but lose the suki.', true,
      'Exaggeration may close today\u2019s sale, but it burns the trust that brings tomorrow\u2019s.'),
    scen('Explain honestly when the item falls short.', 'A customer asks if your budget umbrella can survive a storm like the branded one. It is a light local unit. What do you say?',
      'A customer asks if your budget umbrella can survive a storm like the branded one. It is a light local unit. What do you say? Take a moment and commit to the choice that best answers it — this is the Explaining Products and Services Honestly lesson.',
      ['Say it is lighter and budget-friendly, best for drizzle, not storm-grade',
        'Claim it survives any typhoon so they buy it',
        'Hide the brand name so they cannot compare',
        'Say "imported po" even though it is from Divisoria'], 0,
      'State the true strengths and limits honestly — the right customer for it will still buy.'),
    sb('Sort claims by honesty.', 'Sort each claim: honest description or overclaim?',
      ['Honest description', 'Overclaim'],
      [['Battery lasts up to 2 days with normal use', 0], ['May be a scratch on the side; price already adjusted', 0], ['Fits a 14-inch laptop; check the sleeve size', 0],
        ['The best phone in the universe', 1], ['Brand new po, hindi pa nagagamit', 1], ['Never breaks — guaranteed forever', 1]],
      'Honest claims are specific and checkable; overclaims are absolute and impossible.'),
    cr('Answer the originality question honestly.', 'The buyer asks: "original po ba ito?" — it is a compatible case, not original. Which reply is honest?',
      [{ from: 'Dondi', text: 'original po ba ito? ilagay ko sana sa iPhone ko' }],
      ['Hi! This is a quality compatible case, not original Apple — original costs around \u20b11,500. This one is \u20b1180 and fits the same model. 😊',
        'Original po! Sure na sure po yan.',
        'Yes po, original quality daw po sabi ng supplier.'], 0,
      'Name it truthfully and let the honest trade-off — price versus brand — be their informed choice.'),
    sw('Classify product descriptions.', 'Swipe each line: fair description or misleading?', 'Misleading', 'Fair description',
      [['Pre-owned, small stain shown in photo 3', true], ['Runs small; check the measurements before ordering', true],
        ['Photos borrowed from an internet shop', false], ['Nagle-leak po pero malakas pa naman', false],
        ['Freebie included while supplies last', true], ['Guaranteed original, walang pekeng peke (unknown source)', false]],
      'Fair descriptions show reality — photos, flaws and honest sourcing included.'),
    si('Spot the dishonest listing lines.', 'Tap the lines where the listing misleads the buyer.',
      [['Title: Cotton T-shirt, pre-loved, size L.', false],
        ['Photo 2 shows a faint mark near the hem.', false],
        ['Description: 100% brand new, no flaws, premium quality.', true],
        ['Price \u20b1120; meet-up at the mall or ship nationwide.', false]],
      'Calling a pre-loved shirt brand new and flawless is the misleading line — the rest is honest selling.'),
    pairs('Match facts to honest phrasing.', 'Match each product fact to the honest way to say it.',
      [['Used for two months', 'Pre-owned, in good condition'],
        ['Has a scratch on the lid', 'Shown in photo 2; price already adjusted'],
        ['Not the original brand', 'Compatible replacement, quality tested']],
      'Honest phrasing is specific and calm — it sells without lying.'),
  ],
  'cs-l06-handling-complaints': [
    pf('Recognize the complaint moment.', '😤', 'Stay calm and listen', 'coral',
      ['angry customer', 'support agent', 'refund', 'checkout'], 0,
      'An upset customer needs your calm and your ears before anything else.'),
    wb('Recall the first move in a complaint.', 'First ___ the complaint, then fix the problem.',
      ['acknowledge', 'deny', 'argue', 'delay'], 0,
      'Acknowledgment tells the customer they were heard — the gateway to any fix.'),
    tf('Judge complaints as opportunities.', 'A complaint is a chance to fix things before the customer leaves for good.', true,
      'Handled well, a complaint saves the relationship; ignored, it is a goodbye.'),
    scen('Respond to a leaking-sauce complaint.', 'A buyer says the fishball sauce container leaked over everything else in the bag. What is the best response?',
      'A buyer says the fishball sauce container leaked over everything else in the bag. What is the best response? Take a moment and commit to the choice that best answers it — this is the Handling Complaints lesson.',
      ['Apologize, replace the damaged items, pack sauce separately next time',
        'Say "Dapat kasi sinabi n\u2019yo noon na extra plastic"',
        'Blame the rider for the rough ride',
        'Offer nothing since the sauce was only \u20b110'], 0,
      'Acknowledge, make it right, and fix the process — that turns a complaint into trust.'),
    sb('Sort complaint responses.', 'Sort each line: do say this or don\u2019t say this?', 'Don\u2019t say this', 'Do say this',
      [['"I\u2019m sorry this happened."', true], ['"Let me make this right."', true], ['"Thank you for telling me."', true],
        ['"That\u2019s not our problem."', false], ['"You should have checked it yourself."', false], ['"Calm down first."', false]],
      'Do-phrases own the problem; don\u2019t-phrases blame the customer and inflame it.'),
    cr('Handle a missing-item complaint in chat.', 'Which reply best handles this complaint?',
      [{ from: 'Karla', text: 'Yung order ko po kulang! 2 yung bayad ko pero 1 lang dumating 😡' }],
      ['I\u2019m so sorry po, Karla — that\u2019s on us. Checking the packing list now; I\u2019ll ship the missing piece today and update you within the hour.',
        'Check n\u2019yo po muna yung picture bago kayo umorder.',
        'Ganyan talaga minsan sa courier, wala po akong magagawa.'], 0,
      'Own it, verify, and give a concrete next step with a time — that is complaint handling done right.'),
    sw('Classify complaint handling moves.', 'Swipe each move: helps fix it or makes it worse?', 'Makes it worse', 'Helps fix it',
      [['Ask what outcome they want', true], ['Quote the policy before listening', false],
        ['Apologize for the experience', true], ['Say "courier\u2019s fault, not ours"', false],
        ['Offer a replacement or refund option', true], ['Ignore them until they stop messaging', false]],
      'Moves that put the customer\u2019s outcome first fix complaints; self-protecting moves deepen them.'),
    si('Spot the complaint-handling breaks.', 'Tap the lines where the seller mishandles the complaint.',
      [['Customer: The rice cooker stopped working after two days!', false],
        ['Seller: Did you drop it? Baka po sira na talaga bago pa nabili.', true],
        ['Customer: No! It just stopped working.', false],
        ['Seller: I\u2019m sorry — bring it tomorrow and we\u2019ll replace it under warranty.', false]],
      'Opening with blame is the break; the apology-and-replace close is how it should end.'),
    pf('Recognize the fair-fix moment.', '💵', 'Fair fixes rebuild trust', 'mint',
      ['refund', 'delivery', 'review', 'checkout'], 0,
      'A fair refund or replacement is the visible sign that you took the complaint seriously.'),
  ],
  'cs-l07-resolving-problems-fairly': [
    pf('Recognize the fair remedy.', '💵', 'Split the loss fairly', 'sky',
      ['refund', 'checkout', 'review', 'delivery'], 0,
      'A fair remedy fixes the problem without punishing either side.'),
    wb('Complete the fair-fix principle.', 'A fair fix solves the problem and ___ the relationship.',
      ['protects', 'tests', 'ignores', 'prices'], 0,
      'Fairness is measured not just in pesos but in whether the relationship survives.'),
    tf('Judge fairness by cost alone.', 'The cheapest fix for you is always the fair fix.', false,
      'The cheapest fix often shifts the whole loss onto the customer — that is cheap, not fair.'),
    scen('Resolve a wrong-item delivery across cities.', 'You shipped the wrong item to a buyer in another city. It costs \u20b1250. What is the fair resolution?',
      'You shipped the wrong item to a buyer in another city. It costs \u20b1250. What is the fair resolution? Take a moment and commit to the choice that best answers it — this is the Resolving Customer Problems Fairly lesson.',
      ['Ship the correct item at your cost and let them keep or return the wrong one cheaply',
        'Demand they mail it back at their own cost before any replacement',
        'Refund only half and call it even',
        'Tell them to just reorder and pay again'], 0,
      'The party that caused the loss carries it — your error, your shipping, their choice on returns.'),
    sb('Sort remedies by fairness.', 'Sort each remedy: fair or unfair?', 'Unfair remedy', 'Fair remedy',
      [['Full refund for a defective item', true], ['Replace the wrong order and add goodwill', true], ['Cover return shipping for your own packing error', true],
        ['Store credit that expires before they can use it', false], ['Refund only after public threats', false], ['Read the no-returns policy as the whole answer', false]],
      'Fair remedies restore the customer fully; unfair ones protect the seller at the customer\u2019s expense.'),
    cr('Fix a paid-for-wrong-item order in chat.', 'The buyer paid for item B but received two of item A. Which reply is fair?',
      [{ from: 'Paolo', text: 'Boss, item B po binayaran ko pero dalawang item A ang dumating!' }],
      ['Sorry po, Paolo — packing error namin yan. Book a courier pickup tomorrow at our cost and B arrives the day after. Keep one A with our thanks.',
        'Basta po delivered na yan sa system, tapos na.',
        'Ikaw po yung nag-select nun sa checkout eh.'], 0,
      'Own the error, arrange the swap at your cost, and make the buyer whole — fairness in action.'),
    sw('Classify customer asks.', 'Swipe each ask: reasonable or too much?', 'Too much', 'Reasonable',
      [['Refund for an item that arrived broken', true], ['Free items for life after one mistake', false],
        ['You cover return shipping for your packing error', true], ['A brand-new unit for a two-year-old item', false],
        ['A replacement within the warranty period', true], ['Cash compensation bigger than the order itself', false]],
      'Reasonable asks restore the loss; excessive asks profit from it — know the difference.'),
    si('Spot the unfair resolution.', 'Tap the lines where the resolution stops being fair.',
      [['Buyer: The mug arrived cracked.', false],
        ['Seller: Sorry! Send a photo so we can confirm.', false],
        ['Buyer sends a clear photo of the crack.', false],
        ['Seller: Policy says broken-on-arrival is not refundable, sorry po.', true],
        ['Seller: But we can send a replacement mug this week.', false]],
      'Refusing a refund for broken-on-arrival is the unfair line; the offered replacement is the fair path.'),
    pairs('Match problems to fair fixes.', 'Match each problem to the fair fix.',
      [['Rider lost the parcel', 'Refund or reship at your cost'],
        ['Customer chose the wrong size', 'Swap with shipping split fairly'],
        ['Item broke in three days under warranty', 'Replace free under warranty']],
      'The fix matches the cause: seller-caused losses land on the seller; shared causes are split.'),
  ],
  'cs-l08-followup-and-loyalty': [
    pf('Connect follow-up to reviews.', '⭐', 'Thank buyers who review', 'yellow',
      ['review', 'refund', 'checkout', 'delivery'], 0,
      'A personal thank-you after a review deepens the relationship it came from.'),
    wb('Complete the follow-up principle.', 'A short thank-you message keeps the ___ alive after the sale.',
      ['relationship', 'discount', 'invoice', 'algorithm'], 0,
      'Follow-up keeps the relationship warm after the transaction cools.'),
    tf('Judge follow-up frequency.', 'Following up once after delivery is enough; contact every day to stay top of mind.', false,
      'One thoughtful check-in builds loyalty; daily messages read as spam and push sukis away.'),
    scen('Follow up without pestering.', 'A repair customer has not returned in a month. What is the right follow-up?',
      'A repair customer has not returned in a month. What is the right follow-up? Take a moment and commit to the choice that best answers it — this is the Following Up and Building Loyalty lesson.',
      ['Send one short, friendly check-in with a useful reminder',
        'Message a promo blast every single day',
        'Call them at 10 PM to remind them',
        'Say they clearly did not value your work'], 0,
      'A useful, low-pressure check-in serves them; spam and guilt serve only you.'),
    sb('Sort loyalty habits.', 'Sort each habit: loyalty builder or loyalty killer?', 'Loyalty killer', 'Loyalty builder',
      [['Remember their usual order', true], ['Thank them after every visit', true], ['Give the suki discount you promised', true],
        ['Charge new customers less than your sukis', false], ['Forget the repair they waited a week for', false], ['Push a hard sell in every chat', false]],
      'Builders make sukis feel known and valued; killers make them feel used.'),
    cr('Send the post-delivery message.', 'The buyer just received a laptop bag. Which message builds loyalty?',
      [{ from: 'Ate Joy', text: '(parcel marked delivered)' }],
      ['Hi Ate Joy! Received na po ang bag? If anything feels off, message us anytime. Enjoy! 😊 — KV Bags',
        'Rate 5 stars po please!! Need ko na po ngayon!!',
        'Ok.', ], 0,
      'A warm check-in with an open door invites trust; pressure for ratings invites regret.'),
    sw('Classify follow-up messages.', 'Swipe each follow-up: good or bad?', 'Bad follow-up', 'Good follow-up',
      [['Check in one day after delivery', true], ['Ask for a review politely', true],
        ['Message daily with the same promo', false], ['Demand a five-star rating', false],
        ['Offer help if something is wrong', true], ['Add them to a group chat without asking', false]],
      'Good follow-ups serve the customer; bad ones serve the seller\u2019s ego or metrics.'),
    si('Spot the follow-up that kills loyalty.', 'Tap the line that turns this follow-up sour.',
      [['Hi Mang Ben, this is Liza from Liza\u2019s Ukay.', false],
        ['The jacket you bought last week — is it holding up well?', false],
        ['If you don\u2019t buy again this week I\u2019ll remove your discount.', true],
        ['New arrivals every Saturday; reply NEW for a first peek.', false]],
      'Threatening a suki\u2019s discount converts goodwill into resentment — the loyalty-killer line.'),
    pairs('Match follow-up moments to the right move.', 'Match each moment to the follow-up move that fits it.',
      [['Day after delivery', 'Confirm it arrived; invite questions'],
        ['One week after a repair', 'Ask if everything still works'],
        ['They left a good review', 'Thank them personally'],
        ['Silent for months', 'Reach out with something useful, not spam']],
      'Each moment has its own move — all of them give before they ask.'),
  ],
};

// ---------------------------------------------------------------------------
// 2. New lessons content (15 questions each)
// ---------------------------------------------------------------------------
const NEW_LESSONS = [
  {
    id: 'cs-l09-opening-the-sale', moduleId: 'm3',
    title: 'Opening the Sale Right', subtitle: 'First minutes set the mood.',
    objectives: [
      'Approach and greet customers with timing that feels helpful, not pushy',
      'Read buying signals and open conversations with questions that invite answers',
    ],
    body: 'The first minute of a sale decides its mood. A customer walking into your ukay stall or sari-sari store is deciding whether to relax or brace themselves. A warm greeting, a moment of space and one well-timed open question tell them you are there to help, not to pounce. Watch for signals: someone comparing two items, checking a price tag, or glancing around for help is inviting a conversation. Someone quietly browsing wants room first. Pressure at the door — following, nagging, hard-selling — sends people straight out, while a helpful presence draws them in. Opening well is not about talking first; it is about making the customer feel in control of their own visit, with you as a ready guide.',
    cards: [
      { text: 'A warm greeting, a moment of space and one well-timed open question set the sale\u2019s mood.', icon: 'hand-left', visual: { kind: 'steps', steps: [{ label: 'Greet warmly' }, { label: 'Give space' }, { label: 'Watch signals' }, { label: 'Offer help' }] } },
      { text: 'Signals invite you in: comparing items, checking tags or looking around for help.', icon: 'eye' },
      { text: 'Pressure at the door sends people out; a helpful presence draws them in.', icon: 'alert-circle' },
    ],
    first: [
      mc('Choose the best first move for a browsing customer.', 'A customer walks in and starts browsing quietly. What is the best first move?',
        ['Greet warmly, let them browse, offer help when they look up',
          'Follow them shelf to shelf as they move',
          'Ask "Ano po ang bibilhin n\u2019yo?" the second they enter',
          'Ignore them completely until they ask'], 0,
        'A warm greeting with space respects their visit and keeps you ready to help.'),
      mc('Pick the opening line that invites conversation.', 'Which opening line invites a buying conversation best?',
        ['"Good morning! Looking for anything in particular, or just having a look?"',
          '"Ano po?"',
          '"Sir, bili na po kayo ng isa."',
          '"Welcome. Prices are on the tags."'], 0,
        'An open question starts a conversation; commands and grunts end one.'),
      scen('Read the buying signal and approach well.', 'In your ukay stall, a customer picks up a jacket, checks the tag and turns it over in her hands. How do you approach?',
        'In your ukay stall, a customer picks up a jacket, checks the tag and turns it over in her hands. How do you approach? Take a moment and commit to the choice that best answers it — this is the Opening the Sale Right lesson.',
        ['Walk over with one helpful comment about that jacket',
          'Grab it from her hands and start pitching three more items',
          'Stand five steps away, staring at her silently',
          'Tell her it is expensive before she even asks'], 0,
        'Checking a tag is a buying signal — approach with one useful comment, not pressure.'),
      mc('Explain why early pressure kills sales.', 'Why does hard pressure at the door hurt the sale?',
        ['It makes customers retreat before any trust can form',
          'It saves time for both sides',
          'It always doubles the sale size',
          'Customers enjoy fast, loud sellers'], 0,
        'Trust opens wallets; pressure closes doors before trust can form.'),
      pairs('Match signals to the right response.', 'Match each customer signal to the response that fits it.',
        [['Picks one item and compares prices', 'Offer a quick fact, then give space'],
          ['Walks straight to one shelf', 'Ask what brings them in today'],
          ['Looks around, seems lost', 'Guide them to the right section']],
        'Signals tell you whether to inform, ask or guide — the response follows the signal.',
        { mcAnswers: ['Offer a quick fact, then give space', 'Follow them to every shelf', 'Quote prices from across the room', 'Wait for them to leave'], mcCorrect: 0 }),
    ],
    appended: [
      wb('Complete the opening principle.', 'A good opening greets first and ___ later.',
        ['sells', 'argues', 'discounts', 'lectures'], 0,
        'Greet first, sell later — the greeting earns permission for the sale.'),
      pf('Recognize the helping role at the counter.', '🎧', 'A helper, not a shadow', 'mint',
        ['support agent', 'angry customer', 'refund', 'review'], 0,
        'The good opener is a visible helper nearby, never a shadow following the customer.'),
      tf('Judge the "just looking" response.', 'Customers who say "I\u2019m just looking" should be left with an open invitation to ask.', true,
        'Honor the space, leave an invitation — many "just looking" visits end in purchases.'),
      sb('Sort opening moves.', 'Sort each move: good opening or bad opening?', 'Bad opening', 'Good opening',
        [['Greet within ten seconds of arrival', true], ['Smile and give them room to browse', true], ['Mention today\u2019s promo in one line', true],
          ['Follow them item by item', false], ['Open with "Magkano bibilhin mo?"', false], ['Comment on what they can afford', false]],
        'Good openings welcome and inform; bad ones chase and judge.'),
      os('Sequence the opening flow.', 'Arrange the opening steps in order.',
        ['Greet warmly as they enter', 'Give them space to browse', 'Watch for buying signals', 'Offer help with an open question'],
        'Greet, release, observe, then engage — the natural rhythm of a good opening.'),
      cr('Greet a new online buyer well.', 'A new buyer opens chat with "hi po, may stock kayo nito?" Which reply opens the sale best?',
        [{ from: 'New Buyer', text: 'hi po, may stock kayo nito?' }],
        ['Hi po! Yes, available 😊 What size are you looking for?',
          'available',
          'May stock pero magmamadali ka dapat, isang piece na lang.'], 0,
        'Confirm stock and ask one open question — that is how online conversations open into sales.'),
      sw('Classify opening behavior.', 'Swipe each line: invites the sale or blocks the sale?', 'Blocks the sale', 'Invites the sale',
        [['Warm greeting with eye contact', true], ['One useful product fact', true], ['An open question about their plans', true],
          ['Following the customer too closely', false], ['Commenting on their budget', false], ['Arguing with their first choice', false]],
        'Openings that respect and inform invite the sale; ones that crowd and judge block it.'),
      si('Spot the opening mistakes.', 'Tap the lines where the opening goes wrong.',
        [['Customer enters the ukay stall and starts browsing.', false],
          ['Seller: Good afternoon! Welcome po.', false],
          ['Seller: Sir, mukhang wala kayong pera. Cheap rack na lang po yun.', true],
          ['Seller: New jackets are on that rack — shout if you need sizes.', false]],
        'Judging a customer\u2019s wallet is the killing line; the rest is a textbook warm opening.'),
      pairs('Match customer types to opening moves.', 'Match each customer to the opening move that serves them.',
        [['In a hurry, one item in mind', 'Point directly and keep it quick'],
          ['Browsing happily with a friend', 'Greet both, then give them space'],
          ['Standing confused at the shelf', 'Ask what they are trying to find']],
        'Read the customer first; the opening move follows the customer, not the script.'),
      minich('Write an opening for a walk-in customer.', 'Mini challenge: a customer just walked into your phone accessories stall. Write the opening — greeting, open question and a line that gives them space.',
        'Greeting: \nOpen question: \nGive-space line: \n',
        [
          { id: 'c1', label: 'Every line is filled in', pattern: '^[A-Z][a-zA-Z\\s-]+:\\s*\\S+', regex: true, multiline: true },
          { id: 'c2', label: 'The open question is an actual question', pattern: '^Open question:.*\\?', regex: true, multiline: true },
          { id: 'c3', label: 'No hard-sell pressure in the give-space line', pattern: '^(?!.*(bili na|buy now))Give-space line:\\s*\\S+', regex: true, multiline: true },
        ],
        'Greeting: Good afternoon po! Welcome to my stall.\nOpen question: Are you looking for a charger, a case, or just exploring today?\nGive-space line: Take your time po — I\u2019m right here if you need sizes or suggestions.',
        'A strong opening greets, asks one open question and hands control back to the customer.'),
    ],
  },
  {
    id: 'cs-l10-presenting-benefits', moduleId: 'm3',
    title: 'Presenting Benefits, Not Just Features', subtitle: 'Sell what it does for them.',
    objectives: [
      'Translate product features into benefits that fit the customer\u2019s stated need',
      'Demonstrate products honestly, including their limits',
    ],
    body: 'Features describe a product; benefits describe the customer\u2019s life with it. "5000 mAh battery" is a spec; "you can commute all day without hunting for an outlet" is a reason to buy. Customers do not buy specs — they buy easier mornings, drier children, safer trips. The craft is connecting the two: recall the need they described, name the feature that answers it, then translate it into their benefit in one line. Demonstrate when you can — let them feel the zipper, lift the bag, press the button. Honest limits belong in the pitch too: what it does, and what it does not. A benefit that matches their own words is twice as convincing as any memorized speech.',
    cards: [
      { text: 'Features describe the product; benefits describe the customer\u2019s life with it.', icon: 'bulb', visual: { kind: 'compare', beforeLabel: 'Feature', afterLabel: 'Benefit', beforeNote: '5000 mAh battery', afterNote: 'Commute all day, no outlet hunting' } },
      { text: 'Recall their words, name the matching feature, translate it into one clear benefit.', icon: 'chatbubbles' },
      { text: 'Demonstrate what you claim and state honest limits — what it does and does not do.', icon: 'camera' },
    ],
    first: [
      mc('Tell benefit lines from feature lines.', 'Which line presents a benefit, not a feature?',
        ['"You can stream the whole trip without a power bank"',
          '"It has a 5000 mAh battery"',
          '"It weighs 180 grams"',
          '"It comes in three colors"'], 0,
        'Benefits describe the customer\u2019s experience; features describe the object.'),
      mc('Explain why matching benefits to needs persuades.', 'Why lead with the benefit that matches the customer\u2019s stated need?',
        ['It shows you listened and ties the product to their problem',
          'It hides the price until the end',
          'It impresses them with technical jargon',
          'It speeds up the checkout line'], 0,
        'A benefit drawn from their own words proves you listened and makes the product theirs.'),
      scen('Present the product that fits the family need.', 'A parent with two schoolkids needs an umbrella that survives rain and fits a school bag. Which pitch fits?',
        'A parent with two schoolkids needs an umbrella that survives rain and fits a school bag. Which pitch fits? Take a moment and commit to the choice that best answers it — this is the Presenting Benefits lesson.',
        ['"It folds to palm size so both kids can slip it in a bag, and the ribs held up in last week\u2019s storm."',
          'Recite the factory specifications sheet from memory',
          'Compare it to the competitor by insulting the competitor',
          'Point them to the priciest model on the rack'], 0,
        'The winning pitch translates two features into the two benefits this family asked for.'),
      mc('Choose the demonstration that fits the customer.', 'A customer says "I need something my lola can use." Which demonstration fits?',
        ['Show the one-button open and its light weight in her hands',
          'Recite the supplier\u2019s full spec sheet',
          'Show her the most expensive unit instead',
          'Open five different products all at once'], 0,
        'Demonstrate the benefit the customer named — ease for lola, in lola\u2019s hands.'),
      pairs('Translate features into benefits.', 'Match each feature to the benefit it delivers.',
        [['Waterproof 1000D fabric', 'Your things stay dry in sudden rain'],
          ['Auto-open button', 'Open it with one hand while holding your bag'],
          ['Sleeve fits 14-inch laptops', 'No need to buy a separate bag for work']],
        'Every benefit is a feature wearing the customer\u2019s shoes.',
        { mcAnswers: ['Your things stay dry in sudden rain', 'It costs more to make', 'It is imported from abroad', 'It looks modern'], mcCorrect: 0 }),
    ],
    appended: [
      wb('Define the benefit bridge.', 'A ___ shows the product solving the customer\u2019s own problem.',
        ['benefit', 'discount', 'receipt', 'slogan'], 0,
        'A benefit connects the product to the customer\u2019s own problem and moment.'),
      pf('Recognize the matching moment.', '🛒', 'Match the cart to the need', 'mint',
        ['checkout', 'refund', 'angry customer', 'delivery'], 0,
        'A cart matched to a real need checks out happy — that is benefit selling.'),
      tf('Judge spec-reciting as presentation.', 'Listing every spec you memorized is the best way to present a product.', false,
        'Specs inform, but benefits persuade; lead with the customer\u2019s life, not the datasheet.'),
      sb('Sort lines by presentation type.', 'Sort each line: feature or benefit?', 'Feature', 'Benefit',
        [['"100% cotton"', false], ['"Breathes well in humid weather"', true], ['"Fits two 1.5L bottles"', false],
          ['"One market trip carries everything"', true], ['"Zippered side pocket"', false], ['"Coins stay safe in a jeepney crowd"', true]],
        'Features are what it has; benefits are what it does for the buyer\u2019s day.'),
      os('Sequence the benefit-first pitch.', 'Arrange the benefit-first presentation steps.',
        ['Recall the need they described', 'Name the feature that answers it', 'Translate it into their benefit', 'Let them try it themselves'],
        'Their words, the matching feature, their benefit, then their hands — the persuasion sequence.'),
      cr('Answer a "where is it good for?" question.', 'The buyer asks: "san po maganda gamitin to?" Which reply presents a benefit?',
        [{ from: 'Rhea', text: 'san po maganda gamitin to?' }],
        ['Great for overnight trips po — it keeps drinks cold for 12 hours, so you skip buying ice. 😊',
          'Everywhere po.',
          'Basta maganda po yan, sikat sa TikTok.'], 0,
        'Name the moment, deliver the benefit — that is how you answer "where is it good for?"'),
      sw('Classify sales talk.', 'Swipe each line: benefit talk or spec talk?', 'Spec talk', 'Benefit talk',
        [['"Saves you two jeep rides per week"', true], ['"Made of 600D polyester"', false],
          ['"Charges your phone three times on one fill"', true], ['"Output: 5V 2A"', false],
          ['"No more queues at the load station"', true], ['"Capacity: 10,000 mAh"', false]],
        'Benefit talk paints the customer\u2019s day; spec talk lists the object\u2019s parts.'),
      si('Spot the pitch that breaks trust.', 'Tap the line where the pitch overclaims.',
        [['Customer: I need a bag for my laptop and notebooks.', false],
          ['Seller: This one fits a 14-inch laptop with a padded sleeve.', false],
          ['Seller: It is also bulletproof, waterproof and fireproof.', true],
          ['Seller: Try the zipper right here — smooth, right?', false]],
        'Impossible claims are the trust-breaker; the honest fit and the demo sell better.'),
      pairs('Match needs to demonstrations.', 'Match each customer worry to the demonstration that answers it.',
        [['Worried about rain', 'Sprinkle water on the fabric'],
          ['Hands are always full', 'Show the one-hand open'],
          ['Carries heavy loads daily', 'Show the reinforced straps up close']],
        'The demo proves the exact benefit the customer doubts — show, don\u2019t insist.'),
      minich('Write a benefit line from a feature.', 'Mini challenge: a commuting student eyes your 10,000 mAh power bank. Turn the feature into a benefit for their day.',
        'Feature: 10,000 mAh\nBenefit for their day: \n',
        [
          { id: 'c1', label: 'The benefit line is filled in', pattern: '^Benefit for their day:\\s*\\S+', regex: true, multiline: true },
          { id: 'c2', label: 'No raw spec numbers in the benefit line', pattern: '^(?!.*mAh)Benefit for their day:.*\\S+', regex: true, multiline: true },
          { id: 'c3', label: 'It speaks to their day, not the object', pattern: '^(?=.*(?:day|ride|trip|commute|school|home))Benefit for their day:.*\\S+', regex: true, multiline: true },
        ],
        'Feature: 10,000 mAh\nBenefit for their day: Charge your phone three times on one fill, so the ride home never goes dark.',
        'A benefit line names the customer\u2019s day and shows the product improving it — no specs needed.'),
    ],
  },
  {
    id: 'cs-l11-handling-objections', moduleId: 'm3',
    title: 'Handling Objections and Hesitation', subtitle: 'A doubt is a question in disguise.',
    objectives: [
      'Respond to objections by listening, clarifying and answering with proof',
      'Keep the door open for customers who are not ready today',
    ],
    body: 'An objection is interest wearing armor. "Ang mahal naman" usually means "convince me it is worth it." Customers who raise doubts are engaged; the ones who walk away silently are the lost sales. Handle objections in order: listen fully without interrupting, acknowledge the concern honestly, clarify what is really behind it — price, timing, trust — then answer with proof, not volume: a warranty, a demonstration, a suki\u2019s experience. Feel-felt-found works wonders: "I understand the feeling; other customers felt the same; they found it lasted the whole year." Never panic-discount at the first hesitation — it teaches customers to push. And when the answer is "not today," leave the door open politely; that door is next month\u2019s sale.',
    cards: [
      { text: 'An objection is interest wearing armor; "ang mahal" usually means "show me the value."', icon: 'help-circle' },
      { text: 'Listen fully, acknowledge, clarify the real concern, then answer with proof.', icon: 'list', visual: { kind: 'steps', steps: [{ label: 'Listen fully' }, { label: 'Acknowledge' }, { label: 'Clarify' }, { label: 'Answer with proof' }] } },
      { text: 'Feel-felt-found: understand the feeling, share a suki\u2019s story, show what they found.', icon: 'thumbs-up' },
      { text: 'Never panic-discount at the first hesitation; leave the door open instead.', icon: 'repeat' },
    ],
    first: [
      mc('Read what "too expensive" really means.', 'A customer says "Ang mahal naman." What does that most often mean?',
        ['They want a reason the price is worth it',
          'They will never buy anything here',
          'They want you to feel bad',
          'The item is defective'], 0,
        'Price talk is value talk: they are asking you to justify the number.'),
      mc('Choose the first move on an objection.', 'What is the first move when you hear an objection?',
        ['Acknowledge it and ask which part worries them',
          'Drop the price immediately',
          'Repeat the pitch louder',
          'Ignore it and keep talking'], 0,
        'Acknowledge, then clarify — you cannot answer an objection you have not located.'),
      scen('Respond to an ukay quality doubt.', 'An ukay customer says "Mukhang luma ito eh." Which response turns the doubt into a sale?',
        'An ukay customer says "Mukhang luma ito eh." Which response turns the doubt into a sale? Take a moment and commit to the choice that best answers it — this is the Handling Objections lesson.',
        ['"Good eye — it\u2019s pre-loved, that\u2019s why it\u2019s \u20b1150. The zipper is original and the fabric is still thick. Want to check the seams?"',
          '"Hindi po luma yan!! Bago po yan!!"',
          '"Kung ayaw mo, huwag mong bilhin."',
          'Silently move the jacket out of sight'], 0,
        'Agree with the truth, reframe it as the value, then offer proof they can check.'),
      mc('Keep the door open after a "not today".', 'Which response respects a "not today" and keeps the door open?',
        ['"No problem — want me to set one aside until Saturday?"',
          '"Sige, wala ka nang ibang makikita dito."',
          'Follow them to the door still selling',
          'Delete their number from your buyer list'], 0,
        'A low-pressure offer keeps the relationship; chasing and sulking end it.'),
      pairs('Decode objections into real concerns.', 'Match each objection to the concern hiding behind it.',
        [['"Ang mahal naman"', 'Needs help seeing the value'],
          ['"Matagal pa ba ang shipping?"', 'Needs it by a certain date'],
          ['"Baka hindi original ito"', 'Needs proof of authenticity'],
          ['"Isip-isip muna ako"', 'Needs to check budget or compare']],
        'Each objection hides a specific concern; answer the concern, not the words.',
        { mcAnswers: ['Needs help seeing the value', 'Wants free delivery forever', 'Is testing your patience', 'Already decided to leave'], mcCorrect: 0 }),
    ],
    appended: [
      wb('Recall the objection sequence.', 'Hear the whole objection before you ___ it.',
        ['answer', 'price', 'cancel', 'forget'], 0,
        'Half-heard objections get half-right answers — listen to the end first.'),
      pf('Recognize doubt handling online.', '💬', 'Doubts arrive in chat first', 'coral',
        ['chat reply', 'checkout', 'delivery', 'review'], 0,
        'Online buyers voice doubts in chat; your reply is your objection handling.'),
      tf('Judge the instant discount reflex.', 'Cutting your price at the first hesitation teaches customers to always push.', true,
        'Panic discounts train buyers to negotiate everything and devalue your goods.'),
      sb('Sort objection responses.', 'Sort each move: answer this way or avoid this?', 'Avoid this', 'Answer this way',
        [['Ask which part worries them', true], ['Show the warranty or test result', true], ['Tell a suki\u2019s honest experience', true],
          ['Call the objection stupid', false], ['Cut the price before you listen', false], ['Argue until they give up', false]],
        'Good answers locate and prove; bad answers dismiss and discount.'),
      os('Sequence the objection response.', 'Arrange the objection-handling steps in order.',
        ['Listen without interrupting', 'Acknowledge the concern', 'Clarify what is behind it', 'Answer with proof', 'Invite a small next step'],
        'Listen, acknowledge, clarify, prove, invite — the five beats of objection handling.'),
      cr('Handle a discount request in chat.', 'The buyer says: "ok po ito pero mahal, 150 nalang?" Which reply handles the objection best?',
        [{ from: 'MJ', text: 'ok po ito pero mahal, 150 nalang?' }],
        ['Hi! It\u2019s handmade po, that\u2019s why it\u2019s \u20b1190. I can do \u20b1170 if you take two — fair po sa inyo yun? 😊',
          'Hindi po pwede. Wag na kayo magtanong.',
        'Ok po, 100 nalang, para lang po mabenta.'], 0,
        'Explain the price with a real reason, then offer a fair structure — never panic-drop it.'),
      sw('Classify objection answers.', 'Swipe each move: earns the yes or loses the sale?', 'Loses the sale', 'Earns the yes',
        [['A feel-felt-found story', true], ['Proof like a warranty or demo', true], ['Asking before answering', true],
          ['An instant panic discount', false], ['Sighing at the question', false], ['Criticizing the other store', false]],
        'Proof and respect earn yeses; panic and disdain lose sales.'),
      si('Spot the objection-handling break.', 'Tap the line where objection handling goes wrong.',
        [['Customer: Last seller said this brand lasts five years.', false],
          ['Seller: I can\u2019t promise five years, but here is the 6-month warranty.', false],
          ['Seller: That seller is a liar, don\u2019t shop there.', true],
          ['Seller: The strap is double-stitched — I carry one daily.', false]],
        'Attacking a competitor is the break; honesty plus proof is the winning path.'),
      pairs('Match hesitations to helpful proof.', 'Match each hesitation to the proof that answers it.',
        [['"Will it last?"', 'Show the warranty card'],
          ['"Is it easy to use?"', 'Let them try it once'],
          ['"Is it safe for kids?"', 'Show the age label and materials']],
        'Match the doubt\u2019s shape: durability, usability, safety — each has its own proof.'),
      minich('Write a feel-felt-found reply.', 'Mini challenge: a customer says "Ang mahal po." Write your feel-felt-found reply.',
        'Feel: \nFelt: \nFound: \n',
        [
          { id: 'c1', label: 'Every line is filled in', pattern: '^[A-Z][a-zA-Z\\s-]+:\\s*\\S+', regex: true, multiline: true },
          { id: 'c2', label: 'The Found line states what they discovered', pattern: '^Found:\\s*\\S+', regex: true, multiline: true },
          { id: 'c3', label: 'No panic discount in the Found line', pattern: '^(?!.*(discount|tawad|bawasan))Found:\\s*\\S+', regex: true, multiline: true },
        ],
        'Feel: I understand — budgets are tight this month.\nFelt: Many of our sukis felt the same before trying it.\nFound: They found it lasted a full school year, so one buy replaced three cheap ones.',
        'Feel-felt-found answers price doubts with empathy and evidence, never with panic.'),
    ],
  },
  {
    id: 'cs-l12-closing-the-sale', moduleId: 'm3',
    title: 'Closing the Sale with Confidence', subtitle: 'Ask for the yes, then make it easy.',
    objectives: [
      'Recognize buying signals and ask gentle closing questions',
      'Close checkout honestly with clear totals and fitting add-ons',
    ],
    body: 'Closing is simply asking for the yes once the customer is ready — then making it easy. Read the signals: questions about payment, warranty, delivery time, or holding two options mean the decision is near. Use gentle closes: the alternative close ("blue or black?"), the summary close ("so that\u2019s the bag, the cover and the strap — shall I bag them?"). One honest add-on that fits the purchase is good service; sneaking extras into the bill is not. Repeat the order, state the total clearly and confirm the payment method. If they say no or not today, thank them warmly anyway — a graceful exit keeps the door open, and pressure at the counter can undo twenty minutes of good selling.',
    cards: [
      { text: 'Payment, warranty and delivery questions are buying signals: the decision is near.', icon: 'trending-up', visual: { kind: 'steps', steps: [{ label: 'Notice signal' }, { label: 'Answer last question' }, { label: 'Ask closing question' }, { label: 'Confirm total' }] } },
      { text: 'Gentle closes: offer two good options or summarize the order and ask.', icon: 'swap-horizontal' },
      { text: 'One honest add-on that fits is service; sneaking extras into the bill is not.', icon: 'checkmark-circle' },
      { text: 'A graceful "not today" keeps next month\u2019s sale alive.', icon: 'thumbs-up' },
    ],
    first: [
      mc('Spot the buying signal.', 'Which line is a buying signal that it is time to close?',
        ['"How do I pay for this?"',
          '"I\u2019m just looking around."',
          '"How much does the competitor sell it for?"',
          '"Maybe next month pa."'], 0,
        'Payment questions mean the decision is made — close gently and make it easy.'),
      mc('Recognize a gentle closing question.', 'Which is a gentle closing question?',
        ['"Will you take the blue one or the black one?"',
          '"Bibili ka ba o hindi?"',
          '"Sigurado ka na talaga? Sigurado?"',
          '"Kailangan mo nang bayaran ngayon ngayon din."'], 0,
        'The alternative close offers two good options — deciding feels easier than deciding whether.'),
      scen('Offer an honest add-on at checkout.', 'A customer is buying a school bag for \u20b1480. Which add-on offer is honest and fitting?',
        'A customer is buying a school bag for \u20b1480. Which add-on offer is honest and fitting? Take a moment and commit to the choice that best answers it — this is the Closing the Sale lesson.',
        ['"For \u20b160 more, this rain cover fits that bag exactly — want one?"',
          'Add a keychain, a repair kit and a lace to the bill silently',
          '"This bag is useless without our \u20b1500 protection plan."',
          'Stay silent and judge them for not buying more'], 0,
        'An add-on that fits the purchase, priced clearly and asked politely, is service — not pressure.'),
      mc('Make checkout part of good service.', 'The sale is closing. What makes checkout part of good service?',
        ['Repeat the order, state the total clearly, confirm the payment method',
          'Rush them silently through the counter',
          'Chat on your phone while they pay',
          'Round up the total without asking'], 0,
        'A clear, unhurried checkout is the last impression — repeat, total, confirm.'),
      pairs('Match signals to closing moves.', 'Match each buying signal to the closing move that fits it.',
        [['Asks about the warranty', 'Answer, then ask which color they prefer'],
          ['Holds two options, one in each hand', 'Offer the alternative close'],
          ['Checks their wallet for cash', 'State the total and payment options'],
          ['Asks when it can be delivered', 'Confirm the date, then ask to reserve it']],
        'Each signal says the decision is near; each close makes saying yes simple.',
        { mcAnswers: ['Offer the alternative close', 'Start pitching a different product', 'Tell them to think harder', 'Raise the price to hurry them'], mcCorrect: 0 }),
    ],
    appended: [
      wb('Define the closing ask.', 'Closing means asking for the ___ politely and clearly.',
        ['yes', 'discount', 'complaint', 'receipt'], 0,
        'Closing is a clear, polite ask for the yes — nothing sneaky about it.'),
      pf('Recognize the checkout moment.', '🛒', 'Checkout should feel easy', 'mint',
        ['checkout', 'refund', 'review', 'delivery'], 0,
        'An easy, honest checkout is the close done right — clear total, simple payment.'),
      tf('Judge post-sale attention.', 'A closed sale is the end of service; you can relax and ignore the customer.', false,
        'The close is the start of the relationship — hand over, thank, and stay attentive.'),
      sb('Sort closing behavior.', 'Sort each move: good close or bad close?', 'Bad close', 'Good close',
        [['Offer two good options', true], ['Summarize what fits their need', true], ['Make payment simple', true],
          ['Pressure with fake scarcity', false], ['Rush them at the counter', false], ['Sneak extras into the bill', false]],
        'Good closes help the decision; bad closes trap, rush or cheat it.'),
      os('Sequence from signal to handover.', 'Arrange the closing steps in order.',
        ['Notice the buying signal', 'Answer their last question', 'Ask a simple closing question', 'Confirm order, total and payment', 'Thank them and hand over'],
        'Signal, answer, ask, confirm, thank — the five steps from maybe to done.'),
      cr('Close an online sale cleanly.', 'The buyer says: "sige po kunin ko na, paano magbayad?" Which reply closes cleanly?',
        [{ from: 'Aileen', text: 'sige po kunin ko na, paano magbayad?' }],
        ['Salamat po! GCash or COD po. Total is \u20b1480 with shipping — send your address and I\u2019ll book the rider today. 😊',
          'Abay ka lang po, tinatapos ko pa yung iba.',
          'Deposit muna po ng \u20b1500 bago ko pa-book.'], 0,
        'A clean close states payment options, the exact total and the next step — one message.'),
      sw('Classify closing tactics.', 'Swipe each tactic: closes well or closes badly?', 'Closes badly', 'Closes well',
        [['An alternative question with two good options', true], ['Confirming the total before payment', true], ['One honest add-on that fits', true],
          ['Fake "last stock" pressure', false], ['Sneaky extra charges at the counter', false], ['Guilt-tripping a maybe', false]],
        'Well-closes make the yes easy and honest; badly-closes trick or trap the buyer.'),
      si('Spot the dishonest close.', 'Tap the line where the checkout turns dishonest.',
        [['Customer: I\u2019ll take the black umbrella.', false],
          ['Seller: Great choice — that\u2019s \u20b1199.', false],
          ['Seller: I added a keychain and a repair kit, so \u20b1380 po.', true],
          ['Seller: Sorry! Removed — \u20b1199. GCash or cash?', false]],
        'Extras added without consent is the dishonest close; owning the correction restores it.'),
      pairs('Match situations to closes.', 'Match each closing situation to the close that fits it.',
        [['Torn between two items', 'Alternative close: pick between the two'],
          ['Lists several items they like', 'Summary close: recap and ask what to bag'],
          ['Hesitant about timing', 'Low-risk close: set it aside for Saturday']],
        'The situation picks the close — choice, recap or low-risk reservation.'),
      minich('Write an honest add-on offer.', 'Mini challenge: the customer just chose a school bag. Write one honest add-on offer.',
        'What they bought: \nFitting add-on and price: \nHonest reason it helps: \n',
        [
          { id: 'c1', label: 'Every line is filled in', pattern: '^[A-Z][a-zA-Z\\s-]+:\\s*\\S+', regex: true, multiline: true },
          { id: 'c2', label: 'The add-on line includes a price', pattern: '^Fitting add-on and price:.*\\d', regex: true, multiline: true },
          { id: 'c3', label: 'No pressure words in the reason', pattern: '^(?!.*(kailangan talaga|required|useless))Honest reason it helps:\\s*\\S+', regex: true, multiline: true },
        ],
        'What they bought: Black school bag, \u20b1480\nFitting add-on and price: Rain cover, \u20b160\nHonest reason it helps: It zips over this exact bag, so notebooks stay dry on rainy walks.',
        'An honest add-on fits the purchase, states its price and gives a real reason — then leaves the choice to them.'),
    ],
  },
  {
    id: 'cs-l13-calming-upset-customers', moduleId: 'm4',
    title: 'Calming Upset Customers', subtitle: 'Calm is contagious.',
    objectives: [
      'De-escalate angry customers with calm voice, empathy and patience',
      'Replace trigger phrases with calming, solution-focused language',
    ],
    body: 'When a customer boils over, your calm is the tool. Anger is almost never personal — it is frustration with a problem that landed on your counter. Let them speak fully; interruption pours fuel on the fire. Lower your voice instead of matching theirs, acknowledge the feeling before the facts ("I understand this ruined your afternoon"), then ask questions to pin the problem down. Some phrases escalate instantly: "Calm down," "That\u2019s our policy," "You should have checked." Others cool things down: "I\u2019m sorry this happened," "Let me see what I can do," "Thank you for telling me." De-escalation is a sequence, not a slogan: listen, acknowledge, apologize for the experience, understand, then offer next steps with a time.',
    cards: [
      { text: 'Anger is frustration landing on your counter, not a personal attack on you.', icon: 'pulse', visual: { kind: 'steps', steps: [{ label: 'Listen fully' }, { label: 'Acknowledge' }, { label: 'Apologize' }, { label: 'Offer next steps' }] } },
      { text: '"Calm down," "that\u2019s our policy" and blame escalate; empathy and next steps cool things down.', icon: 'alert-circle' },
      { text: 'Offer next steps with a time: "I\u2019ll check now and reply within the hour."', icon: 'time' },
    ],
    first: [
      mc('Choose the physical de-escalation move.', 'An angry customer raises their voice at your counter. Your first move?',
        ['Lower your own voice and slow your pace',
          'Match their volume so you are heard',
          'Call security immediately',
          'Walk away to the back room'], 0,
        'Calm is contagious: a slower, softer voice pulls the temperature down.'),
      mc('Spot the phrase that escalates fastest.', 'Which phrase escalates the situation fastest?',
        ['"Calm down! You\u2019re overreacting!"',
          '"I understand this is frustrating."',
          '"Let me see what I can do."',
          '"Thank you for telling me."'], 0,
        'Telling an angry person to calm down says their feeling is wrong — it pours fuel on the fire.'),
      scen('De-escalate a load delay at the counter.', 'A customer is furious: the e-load they paid for an hour ago has not arrived. What do you do first?',
        'A customer is furious: the e-load they paid for an hour ago has not arrived. What do you do first? Take a moment and commit to the choice that best answers it — this is the Calming Upset Customers lesson.',
        ['Let them finish, acknowledge the delay, check the status live and give a time',
          'Explain the loading system\u2019s policy first',
          'Tell them to calm down, it is only one hour',
          'Blame the telco and do nothing else'], 0,
        'Listen, acknowledge, verify with live information, commit to a time — de-escalation in order.'),
      mc('Explain why policy-first answers backfire.', 'Why should you not open with "That\u2019s our policy"?',
        ['It shuts down listening and sounds like a wall',
          'Customers love knowing policies early',
          'It is legally required as a greeting',
          'It shortens every conversation'], 0,
        'Policy-first answers the question nobody asked and blocks the empathy the customer needs.'),
      pairs('Match angry lines to calming responses.', 'Match each angry line to the response that calms it.',
        [['"Ang tagal n\u2019yo po!!"', '"I\u2019m sorry for the wait — you\u2019re next in line now."'],
          ['"Sira ito!!"', '"Let me check it right here with you."'],
          ['"Laging ganito kayo!"', '"You\u2019re right to expect better — let\u2019s fix today\u2019s problem first."']],
        'Each calming response acknowledges first and acts second — never argues the feeling.',
        { mcAnswers: ['"Let me check it right here with you."', '"Calm down na po."', '"Read the sign, ma\u2019am."', '"Ganyan talaga yan eh."'], mcCorrect: 0 }),
    ],
    appended: [
      wb('Recall the de-escalation order.', 'Let them finish, then ___ the feeling before the facts.',
        ['acknowledge', 'audit', 'price', 'ignore'], 0,
        'Feelings first, facts second — acknowledged customers can finally hear solutions.'),
      pf('Recognize the de-escalation moment.', '😤', 'Stay calm when they boil', 'coral',
        ['angry customer', 'support agent', 'checkout', 'review'], 0,
        'The angry customer is the moment your calm matters most — listen, acknowledge, act.'),
      tf('Judge volume matching in conflict.', 'Matching an angry customer\u2019s volume helps you win the argument.', false,
        'Matching volume escalates; you win de-escalation by lowering yours, not by winning arguments.'),
      sb('Sort de-escalation moves.', 'Sort each move: de-escalates or escalates?', 'Escalates', 'De-escalates',
        [['Lower your voice and slow down', true], ['Listen without interrupting', true], ['Say "I understand"', true],
          ['Say "Calm down"', false], ['Quote policy before listening', false], ['Blame another department', false]],
        'De-escalators center the customer\u2019s feeling and the fix; escalators defend and dismiss.'),
      os('Sequence the de-escalation steps.', 'Arrange the de-escalation steps in order.',
        ['Let them speak fully', 'Acknowledge the feeling', 'Apologize for the experience', 'Ask questions to pin the problem', 'Offer next steps with a time'],
        'Full airtime, feeling acknowledged, experience apologized for, problem pinned, steps timed.'),
      cr('Reply to an all-caps rage message.', 'The buyer messages in full caps: "WHERE IS MY ORDER?! 5 DAYS NA!!" Which reply de-escalates?',
        [{ from: 'Rico', text: 'WHERE IS MY ORDER?! 5 DAYS NA!!' }],
        ['I\u2019m sorry po for the wait — that\u2019s frustrating. Tracking it now: the rider scanned it in Quezon City this morning. I\u2019ll message you within the hour with an exact time. 🙏',
          'STOP SHOUTING PO.',
          'Delivered naman po yan sa system namin, wait lang.'], 0,
        'Acknowledge the frustration, give live tracking facts, commit to a time — no matching caps.'),
      sw('Classify conflict phrases.', 'Swipe each phrase: calms the storm or feeds the fire?', 'Feeds the fire', 'Calms the storm',
        [['A slow, steady voice', true], ['Naming the feeling: "that\u2019s frustrating"', true], ['Moving to a quieter spot', true],
          ['Rolling your eyes', false], ['"Listen to me first!"', false], ['Arguing about who is right', false]],
        'Storm-calming tools are patient and feeling-first; fire-feeders defend their ego.'),
      si('Spot the escalation slip.', 'Tap the line where the seller escalates instead of calming.',
        [['Customer slams the item on the counter and starts shouting.', false],
          ['Seller: Ma\u2019am, I can see this ruined your afternoon. Tell me what happened.', false],
          ['Seller: But before anything else, please read this policy sign.', true],
          ['Seller: Here\u2019s what I can do in the next ten minutes.', false]],
        'Policy before empathy is the escalation slip; feeling-first then action is the calm path.'),
      pairs('Match heated moments to calm moves.', 'Match each heated moment to the move that calms it.',
        [['Shouting at the counter', 'Lower your voice; invite them to sit'],
          ['Spamming angry emojis in chat', 'Reply with one clear plan and a time'],
          ['Threatens a bad review', 'Fix the issue first, then invite them to update it']],
        'Each calm move replaces heat with structure: seating, a plan, a fair path to a better review.'),
      minich('Rewrite a trigger phrase.', 'Mini challenge: rewrite this trigger phrase into a calming one.',
        'Trigger phrase: Calm down, it\u2019s just a small thing.\nCalming rewrite: \n',
        [
          { id: 'c1', label: 'The rewrite is filled in', pattern: '^Calming rewrite:\\s*\\S+', regex: true, multiline: true },
          { id: 'c2', label: 'No "calm down" in the rewrite', pattern: '^(?!.*[Cc]alm down)Calming rewrite:\\s*\\S+', regex: true, multiline: true },
          { id: 'c3', label: 'It acknowledges the feeling', pattern: '^(?=.*(?:sorry|understand|frustrat))Calming rewrite:\\s*\\S+', regex: true, multiline: true },
        ],
        'Trigger phrase: Calm down, it\u2019s just a small thing.\nCalming rewrite: I understand this feels bigger than small — I\u2019m sorry it happened. Let\u2019s sort it out right now.',
        'Calming rewrites acknowledge the feeling and move to action — they never police the emotion.'),
    ],
  },
  {
    id: 'cs-l14-service-recovery', moduleId: 'm4',
    title: 'Service Recovery That Wins Them Back', subtitle: 'A fixed failure builds more trust.',
    objectives: [
      'Recover from service failures by owning, fixing and making up fairly',
      'Use a goodwill budget to turn failures into loyalty',
    ],
    body: 'Mistakes will happen — the wrong shirt ships, the cake runs late, the parcel cracks in transit. What separates shops that grow from shops that fade is recovery. Own the failure out loud before the customer even complains; silence turns a small miss into a betrayal. Apologize sincerely, fix it as fast as possible, and make up fairly for the trouble — a replacement, a credit, a refund of the fee. Handle it brilliantly and something surprising happens: the service recovery paradox — customers who watched you fix a failure well often become more loyal than those who never had a problem. Keep a small goodwill budget ready, empower yourself to use it, and follow up after the fix to confirm it held.',
    cards: [
      { text: 'Own the failure out loud before the customer complains; silence breeds betrayal.', icon: 'shield-checkmark', visual: { kind: 'steps', steps: [{ label: 'Own it' }, { label: 'Apologize' }, { label: 'Fix fast' }, { label: 'Make up fairly' }] } },
      { text: 'The service recovery paradox: fix a failure brilliantly and loyalty can grow.', icon: 'repeat' },
      { text: 'Keep a small goodwill budget ready and use it for fair, fast make-ups.', icon: 'wallet' },
      { text: 'Follow up after the fix to confirm it held and thank them again.', icon: 'clipboard' },
    ],
    first: [
      mc('Define the service recovery paradox.', 'What is the service recovery paradox?',
        ['Customers can end up more loyal after a failure is fixed brilliantly',
          'Failures never affect customer loyalty',
          'Refunds always double your sales',
          'Complaints should be quietly deleted'], 0,
        'A brilliant recovery proves you can be trusted when things go wrong — sometimes more than a flawless day.'),
      mc('Choose the first move on a self-discovered error.', 'You shipped the wrong shirt color and you noticed it first. First move?',
        ['Contact the buyer first, own the mistake, propose the fix',
          'Wait and hope they do not notice',
          'Quietly edit the listing photo',
          'Blame the packer publicly'], 0,
        'Owning it before they discover it turns an error into proof of integrity.'),
      scen('Recover a late birthday cake.', 'A birthday cake promised for 3 PM pickup will be ready at 4 PM, and the party starts at 3:30. Best recovery?',
        'A birthday cake promised for 3 PM pickup will be ready at 4 PM, and the party starts at 3:30. Best recovery? Take a moment and commit to the choice that best answers it — this is the Service Recovery lesson.',
        ['Call before 3 PM, apologize, discount the cake, add free candles and priority next order',
          'Let them arrive and discover the wait themselves',
          'Say the oven is to blame and shrug',
          'Refund only the cost of the candles'], 0,
        'Warn early, apologize sincerely, fix what you can, make up fairly — recovery in four moves.'),
      mc('Explain the goodwill budget.', 'Why keep a small goodwill budget ready for failures?',
        ['Instant fixes stop small failures from growing into lost customers',
          'Budgets are for marketing only',
          'Customers never notice delays anyway',
          'It hides complaints from the owner'], 0,
        'A ready goodwill budget lets you fix things on the spot, before resentment sets in.'),
      pairs('Match failures to recovery moves.', 'Match each failure to the recovery move that fits it.',
        [['Wrong item shipped', 'Reship the correct item; cover the courier'],
          ['Delivered two hours late', 'Apologize plus a small credit on the next order'],
          ['Item arrived damaged', 'Replace first, ask questions later'],
          ['Forgot their suki freebie', 'Add it now with a thank-you note']],
        'The recovery matches the failure: restore the item, respect the time, honor the promise.',
        { mcAnswers: ['Reship the correct item; cover the courier', 'Wait for them to complain first', 'Blame the courier out loud', 'Offer a discount that expires tomorrow'], mcCorrect: 0 }),
    ],
    appended: [
      wb('Recall the recovery order.', 'Own the mistake first; ___ comes before explanations.',
        ['apology', 'pricing', 'margin', 'policy'], 0,
        'The apology comes before the explanation — reasons ring hollow until the owning is done.'),
      pf('Recognize the recovery gesture.', '💵', 'Fair fixes win them back', 'lavender',
        ['refund', 'delivery', 'review', 'checkout'], 0,
        'A fair make-up — refund, credit, replacement — is recovery made visible.'),
      tf('Judge recovery\u2019s loyalty effect.', 'A small failure handled well can build more loyalty than a flawless transaction.', true,
        'That is the recovery paradox: watching you fix things proves you are safe to trust.'),
      sb('Sort recovery moves.', 'Sort each move: recovery win or recovery miss?', 'Recovery miss', 'Recovery win',
        [['Contact them before they complain', true], ['Compensate fairly and fast', true], ['Follow up a day after the fix', true],
          ['Delete their angry comment', false], ['Make them chase you for updates', false], ['Blame the courier out loud', false]],
        'Wins move first and own everything; misses hide, stall and shift blame.'),
      os('Sequence the recovery flow.', 'Arrange the service recovery steps in order.',
        ['Own the failure out loud', 'Apologize sincerely', 'Fix it as fast as possible', 'Make up fairly for the trouble', 'Follow up to confirm it held'],
        'Own, apologize, fix, make up, follow up — the recovery arc that rebuilds trust.'),
      cr('Break the bad news yourself in chat.', 'You packed the navy shirt instead of the black one — you noticed before the buyer did. Which message recovers best?',
        [{ from: 'Ate Kim', text: '(no complaint yet — parcel in transit)' }],
        ['Hi Ate Kim! I\u2019m sorry — I packed navy instead of black. The correct one ships today, rider on us. Keep or return the navy, your choice. 🙏',
          'Wait for it po, baka tama naman pala yan.',
          'Check mo muna yung order confirmation mo bago magreklamo.'], 0,
        'Confessing first, fixing fast and offering choice is recovery before the wound opens.'),
      sw('Classify recovery behavior.', 'Swipe each behavior: owns it or deflects it?', 'Deflects it', 'Owns it',
        [['Apologize for the experience', true], ['Fix it within the day when possible', true], ['Offer a fair make-up', true],
          ['"Hindi po sa amin yan."', false], ['Silence until they give up', false], ['Refund only after threats', false]],
        'Owning behaviors act first and absorb the loss; deflecting ones stall and blame.'),
      si('Spot the recovery sour note.', 'Tap the line that ruins an otherwise good recovery.',
        [['Seller notices the parcel went to the old address.', false],
          ['Seller messages the buyer the same hour with a plan.', false],
          ['Seller: I rerouted it; new delivery is tomorrow before noon.', false],
          ['Seller: For the trouble, \u20b150 credit on your next order.', false],
          ['Seller: Anyway, address mo kasi ang mali eh.', true]],
        'One blame line at the end can undo four good recovery moves — end clean or not at all.'),
      bud('Allocate a recovery goodwill budget.', 'Allocate the \u20b1250 recovery budget: reship fast, credit fairly, add a personal touch.',
        250, 20,
        [
          { id: 'reship', label: 'Priority reship of the correct item', min: 100, max: 180 },
          { id: 'credit', label: 'Small credit on their next order', min: 50, max: 120 },
          { id: 'note', label: 'Handwritten thank-you note and freebie', min: 20, max: 60 },
        ],
        { reship: [140, 170], credit: [60, 90], note: [20, 40] },
        'Fix the core failure first, add a fair gesture, keep a personal touch — recovery inside budget.'),
      minich('Write a recovery message for a late cake.', 'Mini challenge: the birthday cake is running late. Write the recovery message.',
        'Apology: \nWhat happens next: \nMake-up gesture: \n',
        [
          { id: 'c1', label: 'Every line is filled in', pattern: '^[A-Z][a-zA-Z\\s-]+:\\s*\\S+', regex: true, multiline: true },
          { id: 'c2', label: 'The apology says sorry', pattern: '^Apology:.*\\b[Ss]orry\\b', regex: true, multiline: true },
          { id: 'c3', label: 'The gesture is concrete (includes a number)', pattern: '^(?=.*\\d)Make-up gesture:.*\\S+', regex: true, multiline: true },
        ],
        'Apology: I\u2019m truly sorry — your cake left late and your party waited.\nWhat happens next: It arrives by 3 PM today, and I\u2019ll message you the moment it is on the way.\nMake-up gesture: Delivery fee refunded plus \u20b1100 off your next celebration order.',
        'Recovery messages own the failure, commit to a concrete next step and make up in pesos and gestures.'),
    ],
  },
  {
    id: 'cs-l15-serving-customers-online', moduleId: 'm4',
    title: 'Serving Customers Online', subtitle: 'Your replies are your storefront.',
    objectives: [
      'Reply to online buyers fast, honestly and completely',
      'Manage listings, photos, shipping updates and reviews to build trust',
    ],
    body: 'Online, your reply is your smile, your counter and your storefront. Buyers cannot touch the item, so trust is built in chat: real photos of the exact item, flaws shown honestly, answers within minutes, exact shipping dates. "Still available?" deserves more than "yes" — add stock, price and ship time. When buyers ask for proof, send it happily; a short video of the actual item closes sales faster than any caption. Update buyers before they ask when couriers slip, and never argue in comments — every silent or snappy reply is public. From inquiry to delivery: greet, confirm the item, state total and payment, send tracking proof, then follow up after delivery. Treat chat like a counter and the sales follow.',
    cards: [
      { text: 'Online, your reply is your smile, your counter and your storefront.', icon: 'chatbox', visual: { kind: 'steps', steps: [{ label: 'Reply fast' }, { label: 'Confirm item' }, { label: 'State total' }, { label: 'Send tracking' }] } },
      { text: 'Real photos of the exact item — flaws shown honestly — build the trust buyers need.', icon: 'camera' },
      { text: 'Update buyers before they ask when couriers slip, and never argue in public comments.', icon: 'megaphone' },
    ],
    first: [
      mc('Answer "Still available?" completely.', 'A buyer messages "Still available?" What is the best reply?',
        ['"Yes po! Ships today if you order before 3 PM. 😊"',
          '"read"',
          '"Depende."',
          '"Obviously yes, nasa listing naman po."'], 0,
        'Stock plus ship time turns a maybe into an order — one complete, warm reply.'),
      mc('Choose the honest photo habit.', 'Which photo habit sells honestly online?',
        ['Real photos of your actual item, flaws included',
          'Bright borrowed photos from other shops',
          'Only the most flattering angle with heavy filters',
          'Screenshots of another seller\u2019s page'], 0,
        'Real photos set expectations that deliveries can actually meet — that is trust.'),
      scen('Handle a proof-of-item request.', 'A buyer asks for a video of the actual item before paying. Best response?',
        'A buyer asks for a video of the actual item before paying. Best response? Take a moment and commit to the choice that best answers it — this is the Serving Customers Online lesson.',
        ['Send a short real clip of the item, mention any flaw, thank them for being careful',
          'Send the supplier\u2019s stock video instead',
          'Get annoyed that they distrust you',
          'Send a photo of a random similar bag'], 0,
        'Proof given happily closes sales and builds trust; annoyance and fakes close the chat.'),
      mc('Handle a courier delay proactively.', 'The courier delayed your parcels by two days. Best online practice?',
        ['Message affected buyers first with the new ETA and options',
          'Wait for them to discover and complain',
          'Post a vague sad story on your page',
          'Delete their questions from comments'], 0,
        'Proactive updates with a new ETA keep trust alive while the parcel catches up.'),
      pairs('Match online moments to best practice.', 'Match each online moment to the best practice.',
        [['"Still available?" chat', 'Answer fast with stock and ship time'],
          ['Item has a small flaw', 'Photograph it and say so in the listing'],
          ['Courier delay', 'Update the buyer before they ask'],
          ['Five-star review arrives', 'Thank them personally within a day']],
        'Each moment is a trust checkpoint: speed, honesty, proactivity, gratitude.',
        { mcAnswers: ['Answer fast with stock and ship time', 'Reply only after 3 days', 'Delete the flaw question', 'Argue in the comments'], mcCorrect: 0 }),
    ],
    appended: [
      wb('Complete the online storefront rule.', 'Online, your ___ replaces your smile at the counter.',
        ['reply tone', 'logo', 'price', 'meme'], 0,
        'Buyers read your tone the way walk-ins read your face — keep it warm and clear.'),
      pf('Recognize the online counter.', '💬', 'Replies are your storefront', 'sky',
        ['chat reply', 'refund', 'checkout', 'review'], 0,
        'Online, chat is the counter: fast, complete and warm replies are your storefront.'),
      tf('Judge reply speed online.', 'Answering chat within minutes can double your chances of closing an online sale.', true,
        'Online buyers compare shops in parallel — the fastest complete answer usually wins the order.'),
      sb('Sort online trust signals.', 'Sort each signal: trust builder or trust breaker online?', 'Trust breaker', 'Trust builder',
        [['Real photos of the exact item', true], ['Fast, polite replies', true], ['Honest shipping dates', true],
          ['Borrowed photos from other shops', false], ['Ignoring questions about flaws', false], ['Arguing in the comments', false]],
        'Builders prove and respond; breakers fake and vanish.'),
      os('Sequence the online sale flow.', 'Arrange the steps from inquiry to shipped.',
        ['Reply fast and greet', 'Confirm the exact item and stock', 'State total, payment and ship date', 'Send proof of booking', 'Follow up after delivery'],
        'Greet, confirm, total, prove, follow up — the online counter from hello to delivered.'),
      cr('Answer the legitimacy doubt.', 'The buyer asks: "boss legit po ba ito? baka scam." Which reply builds trust?',
        [{ from: 'Nica', text: 'boss legit po ba ito? baka scam' }],
        ['Legit po! Real photos po yun, and COD is available so you pay only when it arrives. Check our 200+ reviews. 😊',
          'Kapal naman po nun, scammer ba ako??',
          'Edi don po kayo sa "legit" na alam n\u2019yo.'], 0,
        'Answer the doubt with verifiable proof — COD, real photos, reviews — never with insult.'),
      sw('Classify online selling behavior.', 'Swipe each behavior: sells with trust or scares buyers?', 'Scares buyers', 'Sells with trust',
        [['Answer within minutes', true], ['Show the flaw up front', true], ['Give exact ship dates', true],
          ['One-word replies', false], ['Ghosting after payment', false], ['Deleting critical comments', false]],
        'Trust sellers respond, disclose and deliver; scare tactics are silence and spin.'),
      si('Spot the online service failure.', 'Tap the line where the online service fails.',
        [['Buyer: Is this the exact bag in the photo?', false],
          ['Seller: Yes po — actual item, photo taken today.', false],
          ['Seller: Small scratch near the zipper, shown in photo 3.', false],
          ['Buyer paid; seller goes quiet for four days.', true]],
        'Honest listing then four days of silence — the trust built up front evaporates after payment.'),
      scen('Handle a missing tracking number.', 'A buyer paid two days ago and messages that they never got a tracking number. Best response?',
        'A buyer paid two days ago and messages that they never got a tracking number. Best response? Take a moment and commit to the choice that best answers it — this is the Serving Customers Online lesson.',
        ['Apologize, send the tracking number within the hour, add a note that the parcel is on schedule',
          'Say "wait ka lang kahit isang week"',
          'Say you have no idea where the parcel is',
          'Refuse: "shipped na po, tapos na usapan"'], 0,
        'Fast, honest, specific — the tracking number plus a schedule reassures more than any excuse.'),
      minich('Write a trust-building reply to "Still available?".', 'Mini challenge: write the reply to "Still available?" that builds trust.',
        'Greeting: \nStock answer: \nShip promise with date: \n',
        [
          { id: 'c1', label: 'Every line is filled in', pattern: '^[A-Z][a-zA-Z\\s-]+:\\s*\\S+', regex: true, multiline: true },
          { id: 'c2', label: 'The stock answer is specific', pattern: '^Stock answer:\\s*\\S+', regex: true, multiline: true },
          { id: 'c3', label: 'The ship promise names a time', pattern: '^Ship promise with date:.*\\b(?:today|tomorrow|PM|AM|ngayon|bukas)\\b', regex: true, multiline: true },
        ],
        'Greeting: Hi! Thanks for messaging KV Gadgets.\nStock answer: Yes po — 2 units left, both tested working.\nShip promise with date: Order before 3 PM and it ships today with tracking.',
        'A trust-building reply greets, answers stock specifically and promises a dated ship-out.'),
    ],
  },
  {
    id: 'cs-l16-building-suki-loyalty', moduleId: 'm4',
    title: 'Turning Buyers into Sukis', subtitle: 'Repeat customers are earned.',
    objectives: [
      'Build suki relationships through remembered preferences and consistent fairness',
      'Follow up and invite referrals to grow repeat sales',
    ],
    body: 'A suki is not a customer who came once — it is a relationship that works well enough to repeat. Sukis are earned in small, consistent moves: greeting Aling Rosa by name, setting aside her usual five kilos, keeping the promised discount without being asked twice, telling her first when her favorite oil restocks. Consistency beats grand gestures; one raffle cannot replace months of remembered preferences. Reward fairly and transparently — same rules for everyone, spoken clearly, honored always. Follow up after purchases, invite referrals warmly, and treat the friend of a suki like a suki in waiting. Repeat customers spend more, haggle less and forgive more — they are the cheapest sales you will ever make, so earn them daily.',
    cards: [
      { text: 'A suki is a relationship that works well enough to repeat, not one lucky sale.', icon: 'heart', visual: { kind: 'steps', steps: [{ label: 'Serve well' }, { label: 'Remember them' }, { label: 'Follow up' }, { label: 'Reward fairly' }] } },
      { text: 'Small consistent moves — their name, their usual, their restock alert — earn years of loyalty.', icon: 'gift' },
      { text: 'Reward fairly and transparently: same rules for everyone, spoken clearly, honored always.', icon: 'scale' },
    ],
    first: [
      mc('Define what makes a suki.', 'What makes someone a suki rather than just a customer?',
        ['Repeated trust — they return because the relationship works',
          'They bought once at a big discount',
          'They follow your page and like posts',
          'They haggle the hardest every visit'], 0,
        'Suki status is a pattern of trust, not a single transaction or a following.'),
      mc('Pick the strongest loyalty habit.', 'Which habit most builds suki loyalty?',
        ['Remembering their usual order and preferences',
          'The biggest sale posters on the street',
          'A full renovation of the store',
          'A one-time grand raffle'], 0,
        'Being known — their usual, their name, their brand — is what regulars come back for.'),
      scen('Serve a quiet suki visit well.', 'Your weekly rice suki arrives but browses quietly today. What do you do?',
        'Your weekly rice suki arrives but browses quietly today. What do you do? Take a moment and commit to the choice that best answers it — this is the Turning Buyers into Sukis lesson.',
        ['Greet them by name, mention the fresh rice, ask if you should set the usual aside',
          'Ignore them — regulars do not need attention',
          'Hard-sell your new items immediately',
          'Charge them more today since they can afford it'], 0,
        'Sukis are served with recognition and their usual — attention, not ambush.'),
      mc('Design an honest loyalty discount.', 'How should a loyalty discount be done honestly?',
        ['Same rule for everyone, stated clearly, honored once promised',
          'Secret deals for whoever asks loudest',
          'Discounts that expire before anyone can use them',
          'Bigger discounts only for strangers'], 0,
        'Transparent, consistent rewards build trust; secret or expiring deals build suspicion.'),
      pairs('Match loyalty habits to their effect.', 'Match each loyalty habit to the effect it creates.',
        [['Greet them by name', 'They feel seen, not processed'],
          ['Keep the promised suki discount', 'They trust the deal is real'],
          ['Remember their usual order', 'Visits get faster and warmer'],
          ['Alert them when favorites restock', 'They feel prioritized']],
        'Every habit lands as a feeling — seen, trusted, known, prioritized — and feelings return.',
        { mcAnswers: ['They feel seen, not processed', 'They feel scammed and leave', 'They forget your store exists', 'They demand bigger discounts'], mcCorrect: 0 }),
    ],
    appended: [
      wb('Complete the suki principle.', 'A suki returns because the relationship works, not because of one ___.',
        ['discount', 'accident', 'poster', 'rival'], 0,
        'Relationships retain; discounts merely rent attention until a cheaper rival appears.'),
      pf('Connect sukis to reviews.', '⭐', 'Sukis leave the best reviews', 'yellow',
        ['review', 'refund', 'checkout', 'delivery'], 0,
        'Sukis review generously because loyalty was earned in a hundred small moments.'),
      tf('Judge consistency against grand gestures.', 'Consistency over months beats one grand gesture for building suki loyalty.', true,
        'A raffle is a spark; remembered names and kept promises are the fuel that keeps sukis returning.'),
      sb('Sort suki habits.', 'Sort each habit: suki builder or suki breaker?', 'Suki breaker', 'Suki builder',
        [['Thank them after each visit', true], ['Set aside their usual item', true], ['Honor the promised discount', true],
          ['Give strangers better deals', false], ['Forget what they ordered last time', false], ['Chat on your phone while they wait', false]],
        'Builders recognize and honor; breakers compare, forget and distract.'),
      os('Sequence the first-buy-to-suki path.', 'Arrange the steps from first purchase to loyal suki.',
        ['Serve the first sale well', 'Remember their name and preferences', 'Follow up once after the purchase', 'Reward consistency fairly', 'Invite them to refer friends'],
        'Serve, remember, follow up, reward, refer — the ladder from stranger to suki.'),
      cr('Respond to a suki\u2019s discount ask.', 'Your suki asks: "Ate, may suki discount pa rin ba ako this week?" Which reply builds loyalty?',
        [{ from: 'Aling Rosa', text: 'Ate, may suki discount pa rin ba ako this week?' }],
        ['Of course po — your 5% suki discount is ready, same as always. Fresh rice arrived today too. 😊',
          'Discount? Wala na, mahal na ang gas eh.',
          'Depende po kung hindi kayo nagre-reklamo.'], 0,
        'Confirm the promised reward warmly and add a useful extra — that is suki treatment.'),
      sw('Classify loyalty moves.', 'Swipe each move: keeps them coming or sends them away?', 'Sends them away', 'Keeps them coming',
        [['Remember their usual', true], ['Fair, consistent pricing', true], ['Small thank-you extras', true],
          ['Suki discount only if they ask twice', false], ['Treating them like strangers', false], ['Price surprises at the counter', false]],
        'Loyalty keeps through recognition and fairness; surprise and strangers\u2019 treatment send sukis away.'),
      si('Spot the suki trust break.', 'Tap the line that breaks the suki\u2019s trust.',
        [['Aling Rosa arrives for her weekly rice and oil.', false],
          ['Seller: Good morning po, Aling Rosa! Rice came in fresh today.', false],
          ['Seller: Same 5 kilos and the oil brand you like?', false],
          ['Seller: I set one aside beside the counter.', false],
          ['Seller: That\u2019s \u20b110 more than last week, no explanation.', true]],
        'A silent price surprise is the trust break; the warm recognition around it could not save it.'),
      pairs('Match loyalty moments to moves.', 'Match each loyalty moment to the move that grows it.',
        [['Their favorite is back in stock', 'Message them first'],
          ['They refer a friend', 'Thank them and serve the friend well'],
          ['They skip a month', 'Reach out warmly, no guilt trip']],
        'Loyalty grows when you move first: alerts, gratitude for referrals, gentle check-ins.'),
      minich('Write a suki thank-you note.', 'Mini challenge: write a thank-you note to your weekly suki that invites a referral.',
        'Thank-you line: \nPersonal touch: \nReferral invite: \n',
        [
          { id: 'c1', label: 'Every line is filled in', pattern: '^[A-Z][a-zA-Z\\s-]+:\\s*\\S+', regex: true, multiline: true },
          { id: 'c2', label: 'The personal touch shows you remember them', pattern: '^(?=.*(?:usual|favorite|like|prefer|every|your))Personal touch:\\s*\\S+', regex: true, multiline: true },
          { id: 'c3', label: 'The referral invite is an actual question', pattern: '^Referral invite:.*\\?', regex: true, multiline: true },
        ],
        'Thank-you line: Salamat po, Aling Rosa — see you next Saturday!\nPersonal touch: Your usual 5 kilos of rice is set aside, and the oil you like just restocked.\nReferral invite: If you have a friend who needs a reliable rice supply, may I take care of them too?',
        'Suki notes thank warmly, prove you remember, and open the door to the people they know.'),
    ],
  },
];

// ---------------------------------------------------------------------------
// 3. Apply: append to existing lessons
// ---------------------------------------------------------------------------
for (const [lessonId, specs] of Object.entries(APPENDS)) {
  const lesson = course.lessons.find((l) => l.id === lessonId);
  if (!lesson) throw new Error(`lesson not found: ${lessonId}`);
  for (const s of specs) {
    const i = lesson.questions.length;
    if (lesson.questions.some((q) => q.id === `${lesson.id}-xm1`) && s.t === 'mini_challenge') {
      throw new Error(`${lessonId} already has a mini_challenge`);
    }
    const qid = s.t === 'mini_challenge' ? `${lesson.id}-xm1` : `${lesson.id}-i${i - 4}`;
    lesson.questions.push(make(s, qid, lesson));
  }
}

// ---------------------------------------------------------------------------
// 4. Apply: new modules + new lessons
// ---------------------------------------------------------------------------
const examDef = () => ({
  questionCount: 10,
  durationMinutes: 10,
  passScore: 70,
  passBonusXp: 40,
  blueprint: [{ topicId: TOPIC, count: 10 }],
});

const mod3 = {
  id: 'm3',
  title: 'Selling with Confidence',
  description: 'Take the sale from hello to yes: open conversations naturally, present benefits that fit real needs, answer doubts honestly and close with confidence at the checkout.',
  accent: 'mint',
  lessons: [],
  objectives: [
    'Open sales conversations that feel helpful, not pushy',
    'Translate features into benefits that fit the customer\u2019s need',
    'Handle objections and close the sale with confidence',
  ],
  exam: examDef(),
};
const mod4 = {
  id: 'm4',
  title: 'Recovery, Online Service and Growth',
  description: 'Keep customers for life: calm angry buyers, recover from service failures, serve buyers well in online chats and turn one-time buyers into loyal sukis.',
  accent: 'lavender',
  lessons: [],
  objectives: [
    'Calm upset customers and de-escalate conflict',
    'Recover from service failures in ways that rebuild trust',
    'Serve customers professionally online and grow a loyal suki base',
  ],
  exam: examDef(),
};

for (const def of NEW_LESSONS) {
  const lesson = {
    id: def.id,
    moduleId: def.moduleId,
    title: def.title,
    subtitle: def.subtitle,
    intro: { body: def.body, cards: def.cards },
    objectives: def.objectives,
    questions: [],
  };
  // First five: q1..q5 (mc, mc, scenario, mc, match_pairs with mcAnswers)
  const firstSpecs = def.first.map((s, k) => ({ ...s, slot: `q${k + 1}` }));
  for (const s of firstSpecs) {
    lesson.questions.push(make(s, `${lesson.id}-${s.slot}`, lesson));
  }
  // Appended i1..i10
  def.appended.forEach((s, k) => {
    const i = 5 + k;
    const qid = s.t === 'mini_challenge' ? `${lesson.id}-xm1` : `${lesson.id}-i${i - 4}`;
    lesson.questions.push(make(s, qid, lesson));
  });
  (def.moduleId === 'm3' ? mod3 : mod4).lessons.push(lesson.id);
  course.lessons.push(lesson);
}

// Insert modules in order
course.modules.push(mod3, mod4);

// Sanity checks before writing
for (const l of course.lessons) {
  if (l.questions.length < 15 || l.questions.length > 20) throw new Error(`${l.id}: ${l.questions.length} questions`);
  const counts = {};
  l.questions.forEach((q) => { counts[q.type] = (counts[q.type] || 0) + 1; });
  if ((counts.multiple_choice ?? 0) > 3) throw new Error(`${l.id}: too many multiple_choice`);
  const need = ['match_pairs', 'word_bank', 'picture_flashcard'];
  for (const t of need) if (!counts[t]) throw new Error(`${l.id}: missing ${t}`);
  const group = ['order_steps', 'sort_buckets', 'scenario_choice', 'true_false'];
  if (!group.some((t) => counts[t])) throw new Error(`${l.id}: missing order/sort/scenario/tf`);
  for (const q of l.questions) {
    if (!Number.isFinite(q.xp) || q.xp < 10 || q.xp > 20) throw new Error(`${q.id}: xp ${q.xp}`);
    if (![1, 2, 3].includes(q.difficulty)) throw new Error(`${q.id}: difficulty`);
  }
}
for (const mod of [mod3, mod4]) {
  const bank = mod.lessons.flatMap((lid) => course.lessons.find((l) => l.id === lid).questions);
  const legal = bank.filter((q) => !['scenario_choice', 'order_steps', 'allocate_budget', 'mini_challenge', 'match_pairs', 'sort_buckets', 'true_false', 'word_bank', 'chat_reply', 'swipe_cards', 'spot_the_issue', 'picture_flashcard'].includes(q.type));
  if (legal.length < 10) throw new Error(`${mod.id}: exam pool only ${legal.length}`);
}
// regex compile check
for (const l of course.lessons) for (const q of l.questions) {
  if (q.type === 'mini_challenge') for (const c of q.checks) { if (c.regex) new RegExp(c.pattern, c.multiline ? 'm' : ''); }
}

fs.writeFileSync(FILE, JSON.stringify(course, null, 2) + '\n');
console.log('OK: lessons =', course.lessons.length, 'modules =', course.modules.map((m) => m.id).join(','));
for (const l of course.lessons) console.log(l.id, l.questions.length);
