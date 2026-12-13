#!/usr/bin/env node
/**
 * Expansion patch: banking-digital-payments
 * - Appends 8 interactive questions (i3..i10) to each of the 8 existing lessons.
 * - Adds 2 new units (m3 "Sending & Receiving Money", m4 "Bills, Shopping & Digital Habits")
 *   with 4 new lessons each (bp-l09..bp-l16, 15 questions each).
 * - Sets contentVersion: 2 (expanded content standard; the validator uses it to
 *   allow lesson-count growth) and scales the one existing xp:20 question to 15
 *   (v2 range 5-15; id and content untouched).
 * Existing questions are never modified, reordered or removed.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const courseId = 'banking-digital-payments';
const TOPIC = 't-banking';
const FILE = join(ROOT, 'data', 'courses', `${courseId}.json`);
const course = JSON.parse(readFileSync(FILE, 'utf8'));

const XP = { 1: 10, 2: 12, 3: 15 };
const seenIds = new Set();

function Q(l, m, id, o) {
  const { lo, d = 1, prompt, explanation, xp, ...rest } = o;
  const q = {
    id: `${l}-${id}`,
    courseId,
    moduleId: m,
    lessonId: l,
    topicId: TOPIC,
    learningObjective: lo,
    type: rest.type,
    difficulty: d,
    prompt,
    explanation,
    xp: xp ?? XP[d],
    ...rest,
  };
  if (seenIds.has(q.id)) throw new Error(`duplicate question id ${q.id}`);
  seenIds.add(q.id);
  return q;
}
/** multiple_choice: texts array + index of the correct answer. */
function MC(l, m, id, o, texts, correct) {
  const answers = texts.map((text, k) => ({ id: `${l}-${id}-a${k}`, text }));
  return Q(l, m, id, { ...o, type: 'multiple_choice', answers, correctAnswerId: answers[correct].id });
}
/** scenario_choice: opts = [{t, con}], correct = index. */
function SC(l, m, id, o, opts, correct) {
  const answers = opts.map((a, k) => ({ id: `${l}-${id}-a${k}`, text: a.t }));
  const consequences = {};
  opts.forEach((a, k) => { consequences[answers[k].id] = a.con; });
  return Q(l, m, id, { ...o, type: 'scenario_choice', answers, correctAnswerId: answers[correct].id, consequences });
}
/** chat_reply: 1-3 incoming messages, exactly 3 reply options with consequences. */
function CHAT(l, m, id, o, messages, opts, correct) {
  const options = opts.map((a, k) => ({ id: `${l}-${id}-o${k}`, text: a.t }));
  const consequences = {};
  opts.forEach((a, k) => { consequences[options[k].id] = a.con; });
  return Q(l, m, id, { ...o, type: 'chat_reply', messages: messages.map(([from, text]) => ({ from, text })), options, correctAnswerId: options[correct].id, consequences });
}
/** match_pairs: list of [leftTerm, rightDefinition]. */
function PAIRS(l, m, id, o, list) {
  const left = list.map(([text], k) => ({ id: `${l}-${id}-l${k}`, text }));
  const right = list.map(([, text], k) => ({ id: `${l}-${id}-r${k}`, text }));
  const correctPairs = list.map((_, k) => ({ leftId: left[k].id, rightId: right[k].id }));
  return Q(l, m, id, { ...o, prompt: o.prompt ?? 'Tap a card on the left, then its match on the right.', type: 'match_pairs', left, right, correctPairs });
}
/** word_bank: chips + index of the word that fills the single ___ blank. */
function WB(l, m, id, o, sentence, chips, correct) {
  const bank = chips.map((text, k) => ({ id: `${l}-${id}-w${k}`, text }));
  return Q(l, m, id, { ...o, prompt: o.prompt ?? 'Tap the word that completes the sentence.', type: 'word_bank', sentence, bank, correctWordIds: [bank[correct].id] });
}
/** picture_flashcard: emoji card + tap the matching term (emoji/caption/scene live in o). */
function PIC(l, m, id, o, texts, correct) {
  const answers = texts.map((text, k) => ({ id: `${l}-${id}-a${k}`, text }));
  return Q(l, m, id, { prompt: 'Which term matches the picture?', ...o, type: 'picture_flashcard', answers, correctAnswerId: answers[correct].id });
}
/** true_false: prompt carries the judged statement. */
function TF(l, m, id, o, statement, correctAnswer) {
  return Q(l, m, id, { ...o, prompt: o.prompt ?? statement, type: 'true_false', correctAnswer });
}
/** order_steps: steps listed in their correct order. */
function STEPS(l, m, id, o, texts) {
  const steps = texts.map((text, k) => ({ id: `${l}-${id}-s${k}`, text }));
  return Q(l, m, id, { ...o, prompt: o.prompt ?? 'Put the steps in the correct order.', type: 'order_steps', steps, correctOrder: steps.map((s) => s.id) });
}
/** sort_buckets: defs = [label], items = [text, bucketIndex]. */
function SORT(l, m, id, o, defs, items) {
  const buckets = defs.map((label, k) => ({ id: `${l}-${id}-b${k}`, label }));
  return Q(l, m, id, { ...o, prompt: o.prompt ?? 'Tap an item, then the bucket it belongs to.', type: 'sort_buckets', buckets, items: items.map(([text, b], k) => ({ id: `${l}-${id}-it${k}`, text, bucketId: buckets[b].id })) });
}
/** swipe_cards: 5-6 statements classified between two buttons. */
function SWIPE(l, m, id, o, leftLabel, rightLabel, cards) {
  return Q(l, m, id, { ...o, prompt: o.prompt ?? 'Swipe each statement to the side where it belongs.', type: 'swipe_cards', leftLabel, rightLabel, cards: cards.map(([text, correct], k) => ({ id: `${l}-${id}-c${k}`, text, correct })) });
}
/** spot_the_issue: chunks read as one short message; 1-2 are issues. */
function SPOT(l, m, id, o, chunks) {
  return Q(l, m, id, { ...o, prompt: o.prompt ?? 'Tap every part of this message that is a problem.', type: 'spot_the_issue', chunks: chunks.map(([text, isIssue], k) => ({ id: `${l}-${id}-k${k}`, text, isIssue })) });
}
/** allocate_budget: cats = [id,label,min,max], target = {id:[lo,hi]}. */
function BUDGET(l, m, id, o, total, tolerance, cats, target) {
  return Q(l, m, id, { ...o, type: 'allocate_budget', currencyLabel: '₱', total, tolerance, categories: cats.map(([cid, label, min, max]) => ({ id: cid, label, min, max })), target });
}

// ---------------------------------------------------------------------------
// 1) APPENDED questions for the 8 existing lessons (positions i3..i10)
// ---------------------------------------------------------------------------
const appends = {
  'bp-l01-what-is-a-bank': (L, M) => [
    TF(L, M, 'i3', { lo: 'Recall the core promise of a bank.', d: 1, explanation: 'Deposits are recorded under your name and returned when you ask - that is the bank\'s basic promise.' }, 'A bank keeps your deposited money safe and available for withdrawal whenever you ask.', true),
    PIC(L, M, 'i4', { lo: 'Name the place where savings are kept safe.', d: 1, explanation: 'The building in the picture is a bank, where deposits are kept safe under your name.', emoji: '🏦', caption: 'Where families keep savings safe', scene: 'mint' }, ['bank', 'bakery', 'bookstore'], 0),
    PAIRS(L, M, 'i5', { lo: 'Match bank services to what they do.', d: 2, explanation: 'Each service moves or protects your money in a different way - knowing them helps you pick the right one.' }, [
      ['Deposit', 'Bank holds your money under your name'],
      ['Withdrawal', 'You take cash out of your account'],
      ['Transfer', 'Money moves to another person\'s account'],
      ['Loan', 'Bank lends money you repay with interest'],
    ]),
    SORT(L, M, 'i6', { lo: 'Separate real bank jobs from things banks do not do.', d: 1, explanation: 'Banks keep deposits safe, move money and lend carefully - they do not run errands or make personal choices for you.' }, ['A bank\'s job', 'Not a bank\'s job'], [
      ['Keeps deposits safe', 0], ['Pays your billed utilities', 0], ['Lends to approved borrowers', 0],
      ['Chooses your school uniform', 1], ['Repairs your jeepney engine', 1], ['Picks your family\'s groceries', 1],
    ]),
    CHAT(L, M, 'i7', { lo: 'Explain why banks beat piggy banks for savings.', d: 2, prompt: 'Your classmate asks why saving in a bank beats a piggy bank at home.', explanation: 'A bank account is guarded against loss and theft, and savings can earn a little interest.', }, [
      ['Mika', 'Bakit magbank account kung meron naman akong alkansya?'],
    ], [
      { t: 'Sa bank, ligtas ang pera mo at pwede pang humaba ang kita sa interest.', con: 'Tama - banks protect deposits from loss and can pay small interest on savings.' },
      { t: 'Wala lang, trend lang ang bank.', con: 'Trends come and go; the real reasons are safety and record-keeping.' },
      { t: 'Mas mabilis mawala ang pera sa alkansya kaya ok lang.', con: 'Losing money quickly is exactly why banks exist - keep the reason clear.' },
    ], 0),
    SPOT(L, M, 'i8', { lo: 'Spot fake bank messages before they cost money.', d: 2, explanation: 'Real banks never collect PINs or OTPs through links. The link and the PIN request are the tells of a fake message.' }, [
      ['Your account was locked today!', false],
      ['Tap this link to unlock it now.', true],
      ['Enter your PIN and the OTP after.', true],
      ['Or visit any branch for help.', false],
    ]),
    SC(L, M, 'i9', { lo: 'Choose a safe place for money you need later.', d: 1, prompt: 'Ana has ₱1,000 she needs for school next month. Where should it stay?', explanation: 'A savings account keeps the money safe and payable on demand, unlike cash in a pocket or "doubler" offers.', scenario: 'Ana has ₱1,000 she needs for school next month. Where should it stay?' }, [
      { t: 'Deposit it into her savings account', con: 'Safe under her name, withdrawable anytime, and it may earn a little interest.' },
      { t: 'Keep it loose inside her pocket', con: 'One jeepney ride or one rain can end the plan - loose cash is easy to lose or spend.' },
      { t: 'Lend it online to someone promising double in a week', con: '"Doubler" offers are a classic scam; the ₱1,000 is most likely gone.' },
    ], 0),
    WB(L, M, 'i10', { lo: 'Define a bank in one sentence.', d: 1, explanation: 'A bank is a licensed business that keeps money safe and helps move it through payments and transfers.' }, 'A ___ keeps your money safe and helps move it where needed.', ['bank', 'bakery', 'barrier', 'budget'], 0),
  ],

  'bp-l02-basic-bank-accounts': (L, M) => [
    WB(L, M, 'i3', { lo: 'Identify which account fits money set aside.', d: 1, explanation: 'A savings account fits money you are setting aside; checking accounts are built for frequent spending.' }, 'A ___ account keeps the money you are setting aside for later.', ['savings', 'spending', 'fashion', 'fitness'], 0),
    PIC(L, M, 'i4', { lo: 'Name the card linked to a bank account.', d: 1, explanation: 'The card shown is a debit card - payments pull funds straight from your linked account.', emoji: '💳', caption: 'Everyday card linked to your account', scene: 'sky' }, ['debit card', 'diploma', 'library card'], 0),
    TF(L, M, 'i5', { lo: 'Recall what checking accounts are for.', d: 1, explanation: 'Checking accounts are built for frequent withdrawals, bills and payments, not for long-term saving.' }, 'A checking account is designed for frequent withdrawals and payments.', true),
    SC(L, M, 'i6', { lo: 'Pick the account type that matches a goal.', d: 2, prompt: 'Kuya Jun saves ₱200 every week for a bike. Which account fits best?', explanation: 'Money set aside for a goal belongs in savings; checking is for money that moves out often.', scenario: 'Kuya Jun saves ₱200 every week for a bike. Which account fits best?' }, [
      { t: 'Open a savings account for the bike fund', con: 'Savings keeps the goal money separate, harder to spend on impulse.' },
      { t: 'Open a checking account and swipe it often', con: 'Checking invites frequent spending - the bike money would trickle away.' },
      { t: 'Keep the cash in his jeans pocket', con: 'Pockets have no record, no protection and no interest - just risk.' },
    ], 0),
    PAIRS(L, M, 'i7', { lo: 'Match account terms to their meaning.', d: 2, explanation: 'These four words appear in every account opening - understanding them avoids surprises later.' }, [
      ['Savings account', 'For money you set aside to grow'],
      ['Checking account', 'For daily spending and payments'],
      ['Initial deposit', 'First money that opens the account'],
      ['Passbook', 'Booklet recording your transactions'],
    ]),
    SWIPE(L, M, 'i8', { lo: 'Classify account habits as good or bad.', d: 1, explanation: 'Good habits protect the account and its records; sharing or writing down PINs invites theft.' }, 'Bad habit', 'Good habit', [
      ['Compare fees before opening an account', true],
      ['Share your PIN with a close friend', false],
      ['Keep the passbook in a dry, safe place', true],
      ['Write your PIN on the back of your card', false],
      ['Review your balance every payday', true],
    ]),
    CHAT(L, M, 'i9', { lo: 'Respond correctly to a blocked ATM card.', d: 2, prompt: 'A friend\'s card was kept by the ATM after three wrong PINs. What should she do?', explanation: 'After a card capture, only the bank can retrieve or reissue the card - more guesses make it worse.', }, [
      ['Ben', 'Yung ATM kinain card ko after 3 wrong PINs! Anong gagawin ko?'],
    ], [
      { t: 'Go to the bank with a valid ID and ask for the card or a reissue.', con: 'Correct - the branch can retrieve captured cards or start a reissue safely.' },
      { t: 'Try three more PINs on the same machine.', con: 'More guesses can lock the card completely or trigger another capture.' },
      { t: 'Post the card photo online and ask for help.', con: 'Posting card photos exposes the number - a fraudster\'s favorite meal.' },
    ], 0),
    STEPS(L, M, 'i10', { lo: 'Sequence the steps of opening a savings account.', d: 2, explanation: 'A valid ID and an initial deposit are standard; keeping the records safe finishes the job.' }, [
      'Choose a bank and account type that fit you',
      'Prepare a valid ID and the initial deposit',
      'Fill out and sign the application forms',
      'Receive your passbook or card and receipt',
      'Store the records somewhere safe at home',
    ]),
  ],

  'bp-l03-fees-and-statements': (L, M) => [
    PIC(L, M, 'i3', { lo: 'Recognize a bank statement on sight.', d: 1, explanation: 'The paper shown is a bank statement - a summary of the money that entered and left your account.', emoji: '🧾', caption: 'Paper summarizing your account activity', scene: 'yellow' }, ['bank statement', 'movie ticket', 'bingo card'], 0),
    TF(L, M, 'i4', { lo: 'Explain why monthly statement checks matter.', d: 1, explanation: 'Wrong or unfamiliar charges are easiest to dispute while they are fresh - monthly checks catch them early.' }, 'Reading your statement monthly helps you spot wrong charges early.', true),
    SORT(L, M, 'i5', { lo: 'Separate avoidable fees from service costs.', d: 2, explanation: 'Penalties for breaking account rules can be avoided by following the rules; service fees pay for a transfer or a replacement.' }, ['Fee you can avoid', 'Fee tied to a service'], [
      ['Penalty for falling below the minimum balance', 0], ['Extra withdrawals past the free monthly count', 0], ['Dormancy penalty after years of no activity', 0],
      ['Remittance transfer fee for an instant send', 1], ['Card replacement fee after losing your card', 1], ['Interbank ATM fee at another bank\'s machine', 1],
    ]),
    PAIRS(L, M, 'i6', { lo: 'Match statement and fee vocabulary.', d: 2, explanation: 'These words decide how much your account really costs - read them every statement.' }, [
      ['Minimum balance', 'Amount you must keep to dodge penalties'],
      ['Dormant account', 'Account with no activity for a long time'],
      ['Service charge', 'Fee deducted for account upkeep'],
      ['Statement', 'Summary of deposits and withdrawals'],
    ]),
    SWIPE(L, M, 'i7', { lo: 'Classify statement habits as costly or smart.', d: 1, explanation: 'Mystery charges grow when ignored; asking and keeping balances healthy keeps money in the account.' }, 'Costly mistake', 'Money-smart move', [
      ['Checking your statement every month', true],
      ['Ignoring a small mystery charge twice', false],
      ['Keeping your balance above the minimum', true],
      ['Withdrawing ₱50 daily from other banks\' ATMs', false],
      ['Asking the bank about an unfamiliar fee', true],
    ]),
    CHAT(L, M, 'i8', { lo: 'React correctly to a low-balance warning.', d: 2, prompt: 'A bank SMS says the account fell below the minimum balance and a ₱300 penalty will be charged.', explanation: 'Topping up before the cut-off avoids the penalty; ignoring it guarantees the charge.', }, [
      ['BDO Alerts', 'Your balance is below the minimum. A ₱300 penalty applies at cut-off.'],
    ], [
      { t: 'Top up the account before the cut-off today.', con: 'Correct - restoring the minimum before cut-off avoids the ₱300 penalty.' },
      { t: 'Ignore it; penalties are small anyway.', con: '₱300 monthly is ₱3,600 a year - penalties compound into real money.' },
      { t: 'Reply to the SMS with your PIN to fix it.', con: 'Banks never ask for PINs by SMS - that reply hands your account away.' },
    ], 0),
    SPOT(L, M, 'i9', { lo: 'Find the fee mistakes hiding in a plan.', d: 2, explanation: 'Frequent small withdrawals from other banks\' ATMs stack fees fast, and ignored penalties only grow.' }, [
      ['I check my statement weekly.', false],
      ['I keep the minimum balance.', false],
      ['I withdraw ₱50 daily from another bank\'s ATM.', true],
      ['I ignore penalties until they pile up.', true],
      ['I ask about fees I do not understand.', false],
    ]),
    SC(L, M, 'i10', { lo: 'Handle an unfamiliar charge the right way.', d: 2, prompt: 'Liza sees a ₱150 service charge she does not recognize on her statement. Best move?', explanation: 'Check your own records first, then ask the bank - unrecognized charges are often reversible when questioned early.', scenario: 'Liza sees a ₱150 service charge she does not recognize on her statement. Best move?' }, [
      { t: 'Review past months, then ask the bank about the charge', con: 'Many mystery fees are reversible when questioned early with the statement at hand.' },
      { t: 'Assume every charge is normal and pay silently', con: 'Silence trains fees to stay; some charges are wrong and refundable.' },
      { t: 'Close the account immediately out of anger', con: 'Closing loses your savings history over a charge that a question might fix.' },
    ], 0),
  ],

  'bp-l04-debit-cards-everyday': (L, M) => [
    WB(L, M, 'i3', { lo: 'Define a debit card in one sentence.', d: 1, explanation: 'A debit card pays straight from your account - no borrowed money involved.' }, 'A ___ card takes payment money straight from your account.', ['debit', 'dance', 'dormant', 'dues'], 0),
    PIC(L, M, 'i4', { lo: 'Name the card used for everyday payments.', d: 1, explanation: 'The card shown is a debit card, used to pay directly from your linked bank account.', emoji: '💳', caption: 'Tap or swipe to pay from your account', scene: 'lavender' }, ['debit card', 'diploma', 'recipe card'], 0),
    TF(L, M, 'i5', { lo: 'Recall how debit payments move money.', d: 1, explanation: 'Debit means direct: the exact amount leaves your account the moment the payment is approved.' }, 'A debit card payment pulls funds directly from your linked account.', true),
    SC(L, M, 'i6', { lo: 'Handle a declined card calmly and safely.', d: 2, prompt: 'Your card is declined at the grocery counter. What is the best response?', explanation: 'A decline is usually a low balance or a machine hiccup - checking the balance and retrying once keeps you safe.', scenario: 'Your card is declined at the grocery counter. What is the best response?' }, [
      { t: 'Check your balance, then ask the cashier to retry', con: 'Calm and effective - most declines are balance or connection issues.' },
      { t: 'Say your PIN out loud so others can help', con: 'A spoken PIN is a stolen account waiting to happen.' },
      { t: 'Hand your card and PIN to a stranger offering help', con: 'Card plus PIN in another person\'s hands is how accounts get emptied.' },
    ], 0),
    PAIRS(L, M, 'i7', { lo: 'Match debit card vocabulary.', d: 2, explanation: 'Knowing these words turns card problems into quick, correct reactions.' }, [
      ['PIN', 'Secret code only you should know'],
      ['Skimming', 'Device that secretly copies card data'],
      ['Contactless', 'Paying by tapping the terminal'],
      ['Declined', 'Payment blocked, often low balance'],
    ]),
    CHAT(L, M, 'i8', { lo: 'Respond to an ATM card capture.', d: 2, prompt: 'A friend messages: "The ATM kept my card and did not return it!"', explanation: 'The bank hotline can block the card instantly so no one else can use it, then arrange retrieval or reissue.', }, [
      ['Josh', 'Yung ATM kinain yung card ko, hindi na bumalik!'],
    ], [
      { t: 'Call the bank hotline now to block and reissue the card.', con: 'Correct - blocking first stops anyone from using the captured card.' },
      { t: 'Wait a day; maybe the machine gives it back.', con: 'Waiting gives a skimmer or thief a full day with your card.' },
      { t: 'Ask a passerby to pry the slot open for you.', con: 'Forcing the slot can damage the machine and does not secure your account.' },
    ], 0),
    SWIPE(L, M, 'i9', { lo: 'Classify card habits as safe or risky.', d: 1, explanation: 'Shielding the keypad and checking the slot block the two classic attacks: shoulder surfing and skimming.' }, 'Risky', 'Safe', [
      ['Shield the keypad while typing your PIN', true],
      ['Let the cashier type your PIN for you', false],
      ['Wiggle-check the card slot before inserting', true],
      ['Save your PIN inside your phone notes', false],
      ['Use ATMs inside banks or guarded malls', true],
    ]),
    SPOT(L, M, 'i10', { lo: 'Spot unsafe steps in an ATM routine.', d: 2, explanation: 'Never let anyone type your PIN, and never share it after - those two steps hand over the whole account.' }, [
      ['Use the ATM inside the bank lobby.', false],
      ['Check that the card slot feels firm.', false],
      ['Accept a stranger\'s offer to type your PIN.', true],
      ['Count your cash and take the receipt.', false],
      ['Share your PIN with the helper afterwards.', true],
    ]),
  ],

  'bp-l05-ewallets-digital-payments': (L, M) => [
    WB(L, M, 'i3', { lo: 'Define an e-wallet in one sentence.', d: 1, explanation: 'An e-wallet stores real money inside an app, ready for sending, paying and cashing out.' }, 'An ___ stores money on your phone for fast payments.', ['e-wallet', 'eraser', 'elevator', 'engine'], 0),
    PIC(L, M, 'i4', { lo: 'Name the app-based way to hold money.', d: 1, explanation: 'The phone with a money app is an e-wallet - money stored digitally for fast sends and payments.', emoji: '📲', caption: 'Money that lives inside your phone', scene: 'mint' }, ['e-wallet', 'debit card', 'bank statement'], 0),
    TF(L, M, 'i5', { lo: 'Treat e-wallet balances as real money.', d: 1, explanation: 'Wallet balances are real pesos - spending them carelessly spends your actual cash.' }, 'An e-wallet balance is real money and should be guarded like cash in a wallet.', true),
    SC(L, M, 'i6', { lo: 'Confirm e-wallet payment before releasing goods.', d: 2, prompt: 'A buyer says she already sent ₱800 via e-wallet for your vegetables. What first?', explanation: 'Verify the money actually arrived before releasing goods; promises and screenshots can be faked.', scenario: 'A buyer says she already sent ₱800 via e-wallet for your vegetables. What first?' }, [
      { t: 'Open the app and confirm the ₱800 arrived', con: 'Correct - your own balance screen is the only proof that counts.' },
      { t: 'Hand over the vegetables on her promise', con: 'A promise is not a payment; you may never see the ₱800.' },
      { t: 'Share your MPIN so she can send it herself', con: 'Your MPIN is the key to your wallet - sharing it empties it.' },
    ], 0),
    SORT(L, M, 'i7', { lo: 'Separate smart e-wallet habits from risky ones.', d: 2, explanation: 'Verification and unique PINs protect the wallet; rushing sends and sharing codes drain it.' }, ['Smart habit', 'Risky habit'], [
      ['Set a unique MPIN no one else knows', 0], ['Check the recipient before every send', 0], ['Cash out only at accredited agents', 0],
      ['Send money without checking the number', 1], ['Post a screenshot showing your OTP', 1], ['Lend your phone with the wallet logged in', 1],
    ]),
    CHAT(L, M, 'i8', { lo: 'Confirm a paid order like a pro seller.', d: 1, prompt: 'A customer messages: "Bayad na po sa load - ₱100 sent, please confirm."', explanation: 'Sellers confirm after checking their own balance; OTPs are never part of any sale.', }, [
      ['Customer', 'Bayad na po ako ng ₱100 for the load, please confirm po.'],
    ], [
      { t: 'Check the app, then reply: "Received po, sending your load now ✅".', con: 'Correct - verify first, then confirm and deliver.' },
      { t: 'Reply "Sure po!" without opening the app.', con: 'Confirming blindly invites fake-payment losses.' },
      { t: 'Ask for her OTP to "complete" the payment.', con: 'No sale ever needs an OTP - that request is always a scam.' },
    ], 0),
    PAIRS(L, M, 'i9', { lo: 'Match e-wallet terms to their meaning.', d: 2, explanation: 'These four actions cover almost everything an e-wallet does in a day.' }, [
      ['E-wallet', 'Money stored inside a phone app'],
      ['Cash-in', 'Loading money into your wallet'],
      ['Cash-out', 'Converting wallet balance to cash'],
      ['MPIN', 'Secret code that opens your wallet'],
    ]),
    SWIPE(L, M, 'i10', { lo: 'Decide go or stop before sending money.', d: 1, explanation: 'Verified details and receipts make a send safe; rushed typing and shared codes make it a loss.' }, 'Stop', 'Go ahead', [
      ['Sending ₱500 to a saved, verified number', true],
      ['Sending to a number typed in a hurry', false],
      ['Screenshotting the receipt after paying', true],
      ['Sharing your MPIN with a caller claiming to be staff', false],
      ['Checking your balance before a big send', true],
    ]),
  ],

  'bp-l06-qr-payments-transfers': (L, M) => [
    PIC(L, M, 'i3', { lo: 'Name the scan-to-pay method.', d: 1, explanation: 'Scanning that square pattern is a QR payment - the app shows the recipient before you confirm.', emoji: '📲', caption: 'Scan to pay at the store', scene: 'sky' }, ['QR payment', 'bank statement', 'debit card'], 0),
    TF(L, M, 'i4', { lo: 'Build the habit of verifying QR recipients.', d: 1, explanation: 'The confirmation screen shows who receives the money - checking it stops wrong-number losses.' }, 'Always check the merchant or recipient name shown after scanning a QR code.', true),
    PAIRS(L, M, 'i5', { lo: 'Match QR and transfer vocabulary.', d: 2, explanation: 'QR codes carry payment details; the reference number is your proof and tracking key.' }, [
      ['QR code', 'Square pattern that stores payment details'],
      ['QR payment', 'Scan, confirm the name, then send'],
      ['Transfer', 'Money moved to another account or wallet'],
      ['Reference number', 'Code used to trace a transaction'],
    ]),
    SORT(L, M, 'i6', { lo: 'Sort QR-payment safety steps from mistakes.', d: 1, explanation: 'Checking names, amounts and receipts prevents losses; double-sending and random codes create them.' }, ['Do before sending', 'Never do this'], [
      ['Check the recipient name on screen', 0], ['Confirm the exact amount', 0], ['Screenshot the receipt', 0],
      ['Send twice because it feels slow', 1], ['Scan QR codes from random posters', 1], ['Share your OTP with a helper', 1],
    ]),
    CHAT(L, M, 'i7', { lo: 'Respond correctly to a wrong-number send.', d: 2, prompt: 'A friend panics: "I sent ₱350 to the wrong GCash number!"', explanation: 'Official support can trace and sometimes reverse a wrong send when you report fast with the reference number.', }, [
      ['Rina', 'Nakatesti ako ng padala, maling number ang natamaan! ₱350!!'],
    ], [
      { t: 'Report to the e-wallet support now with the reference number.', con: 'Correct - fast reporting plus the reference number gives the best recovery odds.' },
      { t: 'Send another ₱350 to "unlock" the return.', con: 'That is the classic recovery scam - each "unlock" costs more money.' },
      { t: 'Post the stranger\'s number online to shame them.', con: 'Public shaming is not a recovery process and can backfire legally.' },
    ], 0),
    SWIPE(L, M, 'i8', { lo: 'Separate QR myths from facts.', d: 2, explanation: 'QR sends are safe when confirmed; recalls require reports, not magic undo buttons.' }, 'Myth', 'Fact', [
      ['QR payments always send to the wrong person', false],
      ['The app shows the recipient name before you confirm', true],
      ['Sent money can be recalled instantly at will', false],
      ['A reference number helps trace a transfer', true],
      ['Support can refund you without any report', false],
    ]),
    SC(L, M, 'i9', { lo: 'Handle a changed recipient number safely.', d: 2, prompt: 'Your rent transfer to Mang Dan bounced - his old number is inactive. What now?', explanation: 'A number change must be confirmed through a known channel before money moves again.', scenario: 'Your rent transfer to Mang Dan bounced - his old number is inactive. What now?' }, [
      { t: 'Call Mang Dan on his known number to confirm', con: 'Correct - a confirmed number from the person himself is safe to pay.' },
      { t: 'Send to a similar number a stranger posted', con: 'One changed digit sends your rent to a stranger\'s wallet.' },
      { t: 'Skip this month\'s rent and explain later', con: 'Skipping breaks your agreement when one verified call would fix it.' },
    ], 0),
    SPOT(L, M, 'i10', { lo: 'Audit a stall\'s QR setup for problems.', d: 2, explanation: 'A worn QR taped over another code can carry a stranger\'s details - clean, current codes protect sales.' }, [
      ['I display my QR printed clearly.', false],
      ['I check the app name after each scan.', false],
      ['I tape a new QR over a crumpled old one.', true],
      ['I give a receipt for every paid sale.', false],
    ]),
  ],

  'bp-l07-safe-digital-transactions': (L, M) => [
    WB(L, M, 'i3', { lo: 'Recall the code that must never be shared.', d: 1, explanation: 'The OTP is a one-time key to your account - no legitimate bank or app will ever ask for it.' }, 'Never share your ___ because the bank will never ask for it.', ['OTP', 'address', 'birthday', 'email'], 0),
    PIC(L, M, 'i4', { lo: 'Name the protection that guards accounts.', d: 1, explanation: 'The shield stands for fraud protection - habits and settings that keep your money yours.', emoji: '🛡️', caption: 'Extra layers that keep accounts safe', scene: 'mint' }, ['fraud protection', 'monthly interest', 'minimum balance'], 0),
    TF(L, M, 'i5', { lo: 'Recall what bank staff never request.', d: 1, explanation: 'OTPs and MPINs are yours alone; staff verification never needs them.' }, 'Legitimate bank staff will never ask for your OTP or MPIN.', true),
    SC(L, M, 'i6', { lo: 'Refuse OTP requests over the phone.', d: 1, prompt: 'A caller says she is from your bank and needs your OTP to unlock a promo.', explanation: 'Banks never collect OTPs by call. Hanging up and calling the official hotline is the safe move.', scenario: 'A caller says she is from your bank and needs your OTP to unlock a promo.' }, [
      { t: 'Hang up and call the bank\'s official hotline yourself', con: 'Correct - verifying through the official number exposes the fake caller.' },
      { t: 'Read out the OTP to unlock the promo', con: 'The "promo" becomes an unauthorized withdrawal within seconds.' },
      { t: 'Send only half of the OTP by text', con: 'A partial OTP can still complete some verifications; partial sharing is still sharing.' },
    ], 0),
    CHAT(L, M, 'i7', { lo: 'Handle prize-message scams in chat.', d: 2, prompt: 'An unknown number sends you a "you won" message with a short link.', explanation: 'Urgency plus strange links is the scam pattern; reporting protects others too.', }, [
      ['Unknown number', 'You won ₱50,000! Claim within 2 hours: bit.ly/claim-now'],
    ], [
      { t: 'Ignore it and report the number to the official channel.', con: 'Correct - no real prize pressures you with a two-hour clock.' },
      { t: 'Tap the link fast before the deadline passes.', con: 'The link harvests logins and personal data, not prizes.' },
      { t: 'Forward it to ten friends to warn them.', con: 'Forwarding spreads the scam further instead of stopping it.' },
    ], 0),
    SPOT(L, M, 'i8', { lo: 'Spot unsafe steps in an online payment routine.', d: 2, explanation: 'Saving card details on every new site multiplies the places a leak can come from.' }, [
      ['I pay only on trusted sites.', false],
      ['I check for the padlock and correct spelling.', false],
      ['I save my card details on every new shop site.', true],
      ['I review my statement after online purchases.', false],
    ]),
    PAIRS(L, M, 'i9', { lo: 'Match security vocabulary.', d: 2, explanation: 'These four terms describe the tools that keep digital transactions yours alone.' }, [
      ['OTP', 'One-time code you never share'],
      ['Official hotline', 'Number printed at the back of your card'],
      ['Phishing', 'Fake messages that steal login details'],
      ['Two-factor', 'Extra verification step beyond a password'],
    ]),
    SWIPE(L, M, 'i10', { lo: 'Separate scam signals from safe practices.', d: 1, explanation: 'Urgency, links and OTP requests are scam signals; calling official numbers and reviewing statements are safe habits.' }, 'Scam signal', 'Safe practice', [
      ['"Act within one hour" urgent messages', false],
      ['Bank callers asking for your OTP', false],
      ['You call the official hotline yourself', true],
      ['Short links from unknown numbers', false],
      ['Statements reviewed every month', true],
    ]),
  ],

  'bp-l08-payment-scams-fraud': (L, M) => [
    WB(L, M, 'i3', { lo: 'Define a scammer in one sentence.', d: 1, explanation: 'A scammer wins trust with fake identities and urgency, then takes money or data.' }, 'A ___ pretends to be trustworthy in order to steal money or data.', ['scammer', 'janitor', 'dentist', 'plumber'], 0),
    PIC(L, M, 'i4', { lo: 'Name the person behind fake bank messages.', d: 1, explanation: 'The disguise stands for the scammer - someone impersonating banks or friends to steal money.', emoji: '🕵️', caption: 'Messages pretending to be your bank', scene: 'coral' }, ['scammer', 'cashier', 'teacher'], 0),
    TF(L, M, 'i5', { lo: 'Recall the pay-first-to-claim pattern.', d: 1, explanation: 'Real prizes never charge "release" fees upfront; pay-first deals are how scam cash-outs work.' }, 'If a "prize" asks you to send money first to release it, it is a scam.', true),
    SORT(L, M, 'i6', { lo: 'Sort scam signals from safe practices.', d: 1, explanation: 'Pressure, pay-first and strange links mark scams; verifying through official channels marks safety.' }, ['Scam signal', 'Safe practice'], [
      ['"You won! Pay a fee to claim"', 0], ['Short links from unknown numbers', 0], ['Pressure to act within minutes', 0],
      ['Verifying through the official hotline', 1], ['Downloading apps from official stores', 1], ['Keeping receipts of every payment', 1],
    ]),
    CHAT(L, M, 'i7', { lo: 'Respond to a prize-fee scam message.', d: 1, prompt: 'An SMS says you won a grocery package but must send a small delivery fee first.', explanation: 'Legit prizes never collect fees from winners; the small "fee" is the whole point of the message.', }, [
      ['Unknown number', 'Congrats! You are chosen for a ₱20,000 grocery package. Just send ₱300 delivery fee via e-wallet.'],
    ], [
      { t: 'Refuse and report the number as a scam.', con: 'Correct - no real prize ever charges the winner first.' },
      { t: 'Send the ₱300; it is small compared to ₱20,000.', con: 'The ₱300 was the goal; more "fees" will follow, never the package.' },
      { t: 'Send your OTP so they can verify your identity.', con: 'With your OTP, they empty your wallet - identity "verification" is account theft.' },
    ], 0),
    SPOT(L, M, 'i8', { lo: 'Spot the risky lines in a marketplace post.', d: 2, explanation: 'Deposits to personal accounts plus a one-day-old account signal a seller you cannot trace later.' }, [
      ['Brand new iPhone, half price!', false],
      ['Pay 50% deposit via bank transfer to my personal account.', true],
      ['I opened this selling account yesterday.', true],
      ['Meetup at the mall is available if you want.', false],
    ]),
    SC(L, M, 'i9', { lo: 'Handle an emergency-scam phone call.', d: 2, prompt: 'Lola gets a call: "Your grandson is detained - send ₱15,000 right now."', explanation: 'Real emergencies survive one verification call; urgency is the scammer\'s tool.', scenario: 'Lola gets a call: "Your grandson is detained - send ₱15,000 right now."' }, [
      { t: 'Call the grandson or his parents directly to verify', con: 'Correct - one direct call exposes the fake emergency.' },
      { t: 'Send the ₱15,000 through a remittance center at once', con: 'The money lands in the scammer\'s pocket, not at any station.' },
      { t: 'Send half now and the rest after "consultation"', con: 'Partial payment still pays the scam; demands will only grow.' },
    ], 0),
    SWIPE(L, M, 'i10', { lo: 'Judge messages as scam or legitimate.', d: 1, explanation: 'Official senders use known IDs and never push urgency; personal wallets and secrecy are red flags.' }, 'Likely scam', 'Likely legit', [
      ['Bank SMS from the official sender ID with no links', true],
      ['"Your account is blocked" SMS with a short link', false],
      ['Seller with years of reviews offering mall meetups', true],
      ['Seller demanding full payment to a new personal wallet', false],
      ['Caller urging secrecy and immediate action', false],
    ]),
  ],
};

// ---------------------------------------------------------------------------
// 2) NEW UNITS
// ---------------------------------------------------------------------------
function newLesson(id, moduleId, title, subtitle, objectives, body, cards) {
  return {
    id,
    moduleId,
    title,
    subtitle,
    objectives,
    intro: { body, cards },
    questions: [],
  };
}

const m3 = {
  id: 'm3',
  title: 'Sending & Receiving Money',
  description: 'Padala, remittances and transfers: compare channels and true costs, send with verified details, and claim money safely on the receiving side.',
  accent: 'lavender',
  lessons: ['bp-l09-remittance-basics', 'bp-l10-transfer-fees-and-rates', 'bp-l11-sending-money-safely', 'bp-l12-receiving-money-claiming'],
  objectives: [
    'Compare remittance channels by cost and speed',
    'Send transfers with verified, correct details',
    'Claim money safely and spot claiming scams',
  ],
  exam: {
    questionCount: 10,
    durationMinutes: 10,
    passScore: 70,
    passBonusXp: 40,
    blueprint: [{ topicId: TOPIC, count: 10 }],
  },
};

const m4 = {
  id: 'm4',
  title: 'Bills, Shopping & Digital Habits',
  description: 'Pay bills on time with proof, shop online without getting burned, tame subscriptions and auto-charges, and build habits that keep digital money organized.',
  accent: 'blue',
  lessons: ['bp-l13-paying-bills-online', 'bp-l14-online-shopping-payments', 'bp-l15-subscriptions-and-auto-charges', 'bp-l16-digital-money-habits'],
  objectives: [
    'Pay bills online with correct references and proof',
    'Choose safer payment methods when shopping online',
    'Manage subscriptions and build daily digital money habits',
  ],
  exam: {
    questionCount: 10,
    durationMinutes: 10,
    passScore: 70,
    passBonusXp: 40,
    blueprint: [{ topicId: TOPIC, count: 10 }],
  },
};

const newLessons = [
  // ------------------------------------------------------------- bp-l09
  newLesson('bp-l09-remittance-basics', 'm3',
    'Remittance Basics: How Padala Works',
    'One family, one send, one claim.',
    ['Explain what a remittance is and who is involved', 'Compare common padala channels', 'Claim remittances with the right requirements'],
    'A remittance is money sent home by a family member who works away, and millions of Filipino households budget around it every month. Money travels through remittance centers, bank transfers or e-wallet apps, and each channel trades off speed, fees and requirements. The sender pays, receives a reference or claim code, and the recipient claims the amount with a valid ID - or watches it land directly in a bank account or e-wallet. For example, an OFW mother in Dubai sends ₱3,000 through a remittance center; her daughter claims it the same day using the claim code and her school ID.',
    [
      { icon: 'swap-horizontal', text: 'A remittance is money sent home by a family member working away from home.' },
      { icon: 'cash', text: 'Channels: remittance centers, bank transfers and e-wallet apps each trade speed, fees and requirements.', example: '₱3,000 padala claimed same day with a code and ID' },
      { icon: 'person', text: 'The sender gets a claim code; the recipient claims with a valid ID or receives it digitally.' },
    ]),
  (L, M) => [
    MC(L, M, 'q1', { prompt: 'What is a remittance?', lo: 'Define what a remittance is.', d: 1, explanation: 'A remittance is money sent home by someone working away - the monthly lifeline for many families.' }, ['Money sent home by someone working away from home', 'A bank penalty for missed payments', 'Interest earned on savings', 'A fee for opening an account'], 0),
    MC(L, M, 'q2', { prompt: 'What does a recipient usually need to claim padala at a center?', lo: 'Recall what a recipient needs to claim padala.', d: 1, explanation: 'Centers match the claim code with a valid ID to make sure the right person gets paid.' }, ['The claim code plus a valid ID', 'A photo of the sender', 'Any classmate\'s ID', 'The sender\'s e-wallet PIN'], 0),
    TF(L, M, 'q3', { lo: 'Recognize remittances in family budgets.', d: 1, explanation: 'Remittances fund food, school and emergencies in millions of households, so treating them carefully matters.' }, 'Remittances are a regular part of many Filipino family budgets.', true),
    MC(L, M, 'q4', { prompt: 'What is the main advantage of an e-wallet transfer over a counter claim?', lo: 'Compare e-wallet transfers with counter claims.', d: 2, explanation: 'E-wallet transfers land directly on the phone, often within minutes, with no queue at a counter.' }, ['It arrives directly on the recipient\'s phone within minutes', 'It needs no phone or signal at all', 'It is always free at every hour', 'It allows sending bigger amounts only'], 0),
    TF(L, M, 'q5', { lo: 'Build the keep-your-proof habit.', d: 1, explanation: 'The receipt or reference number is your only tracing tool if something goes wrong mid-send.' }, 'Keep the receipt or reference number until the money is actually received.', true),
    WB(L, M, 'i1', { lo: 'Name the money sent home from work away.', d: 1, explanation: 'Remittance comes from "remit" - to send - and it is the formal word for padala.' }, 'A ___ is money sent home by a family member working away.', ['remittance', 'reminder', 'rectangle', 'reward'], 0),
    PAIRS(L, M, 'i2', { lo: 'Match remittance roles to their part.', d: 1, explanation: 'Every padala has a sender, a channel and a recipient - knowing the roles keeps claims smooth.' }, [
      ['Sender', 'The one who sends the money'],
      ['Recipient', 'The one who claims the money'],
      ['Remittance center', 'Office that sends or pays out padala'],
      ['Claim code', 'Code the recipient presents to collect'],
    ]),
    PIC(L, M, 'i3', { lo: 'Recognize remittance money.', d: 1, explanation: 'Money flying to a family stands for remittance - padala from a parent working away.', emoji: '💸', caption: 'Padala from an OFW parent', scene: 'yellow' }, ['remittance', 'minimum balance', 'dormancy fee'], 0),
    SC(L, M, 'i4', { lo: 'Choose a channel that fits the situation.', d: 2, prompt: 'Tita must send ₱5,000 today to a town with no bank but a remittance center nearby.', explanation: 'Match the channel to the recipient: no bank means a remittance center payout works best.', scenario: 'Tita must send ₱5,000 today to a town with no bank branch but with a remittance center nearby.' }, [
      { t: 'Send through the remittance center and share the claim code', con: 'Correct - the center pays out cash where no bank account exists.' },
      { t: 'Transfer to a bank account Tita does not have', con: 'Without an account, the money has nowhere to land.' },
      { t: 'Mail the cash inside an envelope', con: 'Mailed cash can be lost or stolen with no receipt to trace.' },
    ], 0),
    TF(L, M, 'i5', { lo: 'Compare fees across channels.', d: 1, explanation: 'Fees and rates differ by channel, amount and even time of day - comparing is worth it.' }, 'All remittance channels charge exactly the same fees everywhere.', false),
    SORT(L, M, 'i6', { lo: 'Order the sending and receiving checklist.', d: 1, explanation: 'Details and comparisons come before sending; receipts and confirmations come after.' }, ['Before sending', 'After sending'], [
      ['Verify the recipient\'s name and details', 0], ['Compare fees between channels', 0], ['Check the exchange rate for abroad sends', 0],
      ['Keep the receipt with the reference number', 1], ['Confirm the money arrived with the recipient', 1], ['Report problems using the reference number', 1],
    ]),
    CHAT(L, M, 'i7', { lo: 'Acknowledge padala like a responsible recipient.', d: 1, prompt: 'Your mother messages from abroad about a ₱3,000 remittance.', explanation: 'Good recipients confirm, claim with the right ID and report back - keeping the money trail complete.' }, [
      ['Nanay', 'Anak, padala ko ₱3,000 sa center. Claim code 4471.'],
    ], [
      { t: 'Salamat, Ma! I will claim it today with my valid ID.', con: 'Correct - confirms receipt, states the claim plan and the requirement.' },
      { t: 'Sige po. (Then never claims it.)', con: 'Unclaimed remittances sit in queues and can cost re-verification later.' },
      { t: 'Pa-claim mo na lang kay Aling Nora, wala akong ID eh.', con: 'Claiming needs your own valid ID - centers pay the named recipient.' },
    ], 0),
    STEPS(L, M, 'i8', { lo: 'Sequence claiming at a remittance center.', d: 2, explanation: 'Code first, ID always, and count the cash before leaving the counter.' }, [
      'Get the claim or reference code from the sender',
      'Bring your valid ID to the center',
      'Fill out and sign the claim form',
      'Count the money at the counter',
      'Keep the official payout receipt',
    ]),
    SWIPE(L, M, 'i9', { lo: 'Separate padala myths from facts.', d: 2, explanation: 'Padala needs no bank account, but it always needs proof of identity and a claim code.' }, 'Myth', 'Fact', [
      ['Padala always requires a bank account', false],
      ['A claim code plus valid ID is normally required', true],
      ['Any stranger can claim your remittance', false],
      ['E-wallet transfers can arrive within minutes', true],
      ['Remittance fees never differ between channels', false],
    ]),
    SPOT(L, M, 'i10', { lo: 'Spot the unsafe step in a claiming plan.', d: 2, explanation: 'Claim codes are for the counter, not for phone callers - sharing one hands over the money.' }, [
      ['Claim your ₱8,000 remittance at the center.', false],
      ['Bring your valid ID and the claim slip.', false],
      ['Give the claim code to the phone caller first.', true],
      ['Count the cash at the counter.', false],
    ]),
  ],

  // ------------------------------------------------------------- bp-l10
  newLesson('bp-l10-transfer-fees-and-rates', 'm3',
    'Transfer Fees and Exchange Rates',
    'The cheapest send is the true cost.',
    ['Compute the true cost of a transfer', 'Explain how exchange rates change received amounts', 'Compare two channels by total cost'],
    'A transfer\'s price is more than its fee. The fee is the flat charge for sending, but the exchange rate decides how many pesos foreign money becomes, and travel or cash-out costs add on top. Comparing channels therefore means asking one question: how much does the recipient actually get, at what total cost? For example, a "no fee" app that converts dollars at ₱52 can leave a family poorer than a ₱30-fee app converting at ₱57 - the rate difference ate the savings. Slow money is also costly when bills wait.',
    [
      { icon: 'calculator', text: 'The fee is the flat charge; the exchange rate decides how much foreign money becomes in pesos.' },
      { icon: 'trending-up', text: 'True cost = fee + rate difference + travel or cash-out costs.', example: '₱30 fee at ₱57 beats a free send at ₱52' },
      { icon: 'time', text: 'Speed matters too: money that arrives late can cost penalties on waiting bills.' },
    ]),
  (L, M) => [
    MC(L, M, 'q1', { prompt: 'A ₱1,000 send costs a ₱30 fee. What percentage is the fee?', lo: 'Compute a fee as a percentage.', d: 2, explanation: '₱30 on ₱1,000 is 30 ÷ 1000 = 3 out of every 100 pesos - a 3% fee.' }, ['3%', '13%', '30%', '0.3%'], 0),
    MC(L, M, 'q2', { prompt: 'Channel A: ₱15 fee plus a trip to cash out. Channel B: ₱45 fee, delivered. Which is truly cheaper?', lo: 'Weigh fee against travel cost.', d: 3, explanation: 'Total cost includes the recipient\'s time and fare - the ₱45 direct send may be the cheaper trip overall.', }, ['Compare fees together with travel and time, then decide', 'Always pick the lowest fee number', 'Fees are the only thing that matters', 'The pricier channel is always faster'], 0),
    TF(L, M, 'q3', { lo: 'Connect exchange rates to received amounts.', d: 1, explanation: 'The rate converts foreign money to pesos, so every move in the rate changes the family\'s budget.' }, 'The exchange rate changes how many pesos the recipient gets from money sent abroad.', true),
    MC(L, M, 'q4', { prompt: 'You send $100 at ₱56 per dollar with a ₱200 fee. How much arrives in pesos?', lo: 'Compute the amount a recipient receives.', d: 2, explanation: '$100 × ₱56 = ₱5,600; the ₱200 fee is deducted, so ₱5,400 arrives.' }, ['₱5,400', '₱5,600', '₱5,800', '₱5,200'], 0),
    TF(L, M, 'q5', { lo: 'Spot hidden costs in "free" offers.', d: 2, explanation: 'A worse rate is an invisible fee - always ask for the final peso amount.' }, 'A "no fee" transfer can still cost you through a worse exchange rate.', true),
    WB(L, M, 'i1', { lo: 'Name the rate that converts currencies.', d: 1, explanation: 'The exchange rate says how much one currency is worth in another - pesos per dollar here.' }, 'The ___ rate tells how much foreign money is worth in pesos.', ['exchange', 'expansion', 'exercise', 'exit'], 0),
    PAIRS(L, M, 'i2', { lo: 'Match transfer-cost vocabulary.', d: 2, explanation: 'Fee, rate, total cost and received amount - four numbers that decide a good send.' }, [
      ['Transfer fee', 'Flat cost of sending money'],
      ['Exchange rate', 'Price of one currency in another'],
      ['Total cost', 'Fee plus rate difference plus travel'],
      ['Received amount', 'What actually arrives to the recipient'],
    ]),
    PIC(L, M, 'i3', { lo: 'Recognize where fees are shown.', d: 1, explanation: 'The slip stands for the fee summary - always read it before confirming a send.', emoji: '🧾', caption: 'Fee shown before you confirm', scene: 'coral' }, ['transfer fee', 'tuition fee', 'membership fee'], 0),
    SC(L, M, 'i4', { lo: 'Compare two channels by received amount.', d: 3, prompt: 'Sending $200: App X is free at ₱55/$; App Y charges ₱30 but converts at ₱57/$.', explanation: 'X delivers ₱11,000; Y delivers ₱11,400 minus ₱30 = ₱11,370. Y wins by ₱370 despite the fee.', scenario: 'Sending $200: App X is free but converts at ₱55 per dollar; App Y charges a ₱30 fee but converts at ₱57 per dollar.' }, [
      { t: 'Choose App Y - the family receives ₱370 more', con: 'Correct: ₱11,370 versus ₱11,000. The better rate beat the bigger fee.' },
      { t: 'Choose App X because "free" is always cheapest', con: 'The rate gap quietly cost ₱400 - free was the pricier choice.' },
      { t: 'Flip a coin; both apps are identical', con: 'They differ by ₱370 - that is a real meal budget.' },
    ], 0),
    TF(L, M, 'i5', { lo: 'List what a fair comparison includes.', d: 1, explanation: 'Fee, rate and how the recipient receives it - all three decide the true cost.' }, 'Comparing channels means checking the fee, the rate, and how the recipient receives the money.', true),
    SORT(L, M, 'i6', { lo: 'Separate cost-creators from cost-savers.', d: 2, explanation: 'Bad rates, markups and travel add cost; comparing, timing and promos protect pesos.' }, ['Adds to your cost', 'Saves your pesos'], [
      ['A hidden mark-up in the rate', 0], ['Weekend rate markups', 0], ['Fares to reach a cash-out point', 0],
      ['Comparing two channels before sending', 1], ['Sending when the rate is stronger', 1], ['Using a limited free-fee promo', 1],
    ]),
    CHAT(L, M, 'i7', { lo: 'Evaluate a "zero fee" sales pitch.', d: 2, prompt: 'A friend quotes a broker offering zero fees - but at a weaker rate than banks.', explanation: 'Zero fee with a bad rate can still be the worst deal; ask for the final peso amount.' }, [
      ['Marco', 'Sabing zero fee daw yung broker, pero ₱52 ang rate, banks offer ₱56!'],
    ], [
      { t: 'Compute the peso difference at your amount before deciding.', con: 'Correct - the rate gap times your amount may dwarf the fee savings.' },
      { t: 'Take it; zero fee always means cheapest.', con: 'The ₱4-per-dollar gap is a hidden fee wearing a friendly label.' },
      { t: 'Send without asking the final peso total.', con: 'Never send blind - the final amount is the only number that matters.' },
    ], 0),
    STEPS(L, M, 'i8', { lo: 'Sequence a fair channel comparison.', d: 2, explanation: 'List fees, check rates, compute received pesos, add travel, then choose the better total.' }, [
      'List each channel\'s sending fee',
      'Check each channel\'s exchange rate',
      'Compute the pesos the recipient receives',
      'Add any travel or cash-out cost',
      'Choose the channel with the better total',
    ]),
    SWIPE(L, M, 'i9', { lo: 'Classify sending habits as costly or saving.', d: 1, explanation: 'Asking for totals and comparing protects pesos; ignoring rates and travel quietly drains them.' }, 'Loses pesos', 'Saves pesos', [
      ['Sending without comparing rates', false],
      ['Asking for the final peso amount', true],
      ['Chasing "free fee" with a bad rate', false],
      ['Timing the send when the rate improves', true],
      ['Ignoring pickup travel costs', false],
    ]),
    SPOT(L, M, 'i10', { lo: 'Find the flawed conclusion in a comparison.', d: 2, explanation: '"Free" is not a conclusion - the received amount decides the winner.' }, [
      ['App A: ₱15 fee, rate ₱56.', false],
      ['App B: ₱0 fee, rate ₱52.', false],
      ['I picked B because free is always cheapest.', true],
      ['I checked what my mother actually receives.', false],
    ]),
  ],

  // ------------------------------------------------------------- bp-l11
  newLesson('bp-l11-sending-money-safely', 'm3',
    'Sending Money Safely',
    'Check twice, send once.',
    ['Verify recipient details before sending', 'Use reference numbers when transfers fail', 'React fast to wrong or failed sends'],
    'Most digital losses come from rushing: one wrong digit sends pesos to a stranger. Safe sending follows a short ritual - confirm the recipient\'s name and number directly with that person, read the summary screen, send, then keep the reference number. If a transfer fails or goes to the wrong number, the reference number is the key evidence, and fast reporting to official support gives the best chance of recovery. For example, Ben checks the account name matches "Juan D." before sending rent, and when a transfer says "Processing", he waits and checks the status instead of sending twice.',
    [
      { icon: 'search', text: 'Confirm the recipient\'s name and number directly before sending - one wrong digit costs money.' },
      { icon: 'document-text', text: 'The reference number traces your transfer when something goes wrong.', example: 'Wrong send reported fast + reference number = best recovery odds' },
      { icon: 'shield-checkmark', text: 'Read the summary screen every time; never send while rushing.' },
    ]),
  (L, M) => [
    MC(L, M, 'q1', { prompt: 'Before sending ₱5,000 to a new number, what comes first?', lo: 'Verify new recipients before sending.', d: 1, explanation: 'A direct confirmation with the person himself is the only reliable check on a new number.' }, ['Confirm the name and number directly with the recipient', 'Send quickly before a promo ends', 'Ask a group chat if the number looks right', 'Send now and check the details later'], 0),
    MC(L, M, 'q2', { prompt: 'You sent ₱15,000 instead of ₱1,500 and it went through. First move?', lo: 'React correctly to a wrong-amount send.', d: 2, explanation: 'Support can act on recent sends; the reference number plus a fast report is your best shot.' }, ['Contact support immediately with the reference number', 'Send another amount to "balance" it', 'Delete the app so it never happened', 'Wait a week to see if it fixes itself'], 0),
    TF(L, M, 'q3', { lo: 'Value the reference number as evidence.', d: 1, explanation: 'No reference number means no trace - it is the handle support uses to find your money.' }, 'A reference number is your key evidence when a transfer goes wrong.', true),
    MC(L, M, 'q4', { prompt: 'The app shows "Processing" for your transfer. What is the best next step?', lo: 'Handle a stuck "Processing" status.', d: 2, explanation: 'Processing usually resolves in minutes; duplicate sends can double the amount.' }, ['Wait five minutes, then check using the reference number', 'Send the same amount again immediately', 'Uninstall and reinstall the app right away', 'Report your OTP to speed it up'], 0),
    TF(L, M, 'q5', { lo: 'Cost the seconds of checking.', d: 1, explanation: 'Checking takes seconds; reversing a wrong send can take days or never happen.' }, 'Double-checking the recipient name and number takes seconds and prevents costly mistakes.', true),
    WB(L, M, 'i1', { lo: 'Name the pre-send habit.', d: 1, explanation: 'Verifying means confirming details with the recipient - not guessing them.' }, 'Always ___ the recipient\'s name and number before sending.', ['verify', 'decorate', 'water', 'postpone'], 0),
    PAIRS(L, M, 'i2', { lo: 'Match safe-sending vocabulary.', d: 2, explanation: 'These four words cover the whole journey of one careful transfer.' }, [
      ['Verify', 'Confirm details with the recipient'],
      ['Reference number', 'Code that traces your transfer'],
      ['Wrong send', 'Money sent to an unintended number'],
      ['Official support', 'Channel that handles failed transfers'],
    ]),
    PIC(L, M, 'i3', { lo: 'Name the habit set that guards sends.', d: 1, explanation: 'The shield stands for safe transfer habits - verify, read, send, save proof.', emoji: '🛡️', caption: 'Checks that guard your transfer', scene: 'lavender' }, ['safe transfer habits', 'monthly interest', 'account closure'], 0),
    SC(L, M, 'i4', { lo: 'Refuse OTP requests during "failed" sends.', d: 2, prompt: 'A caller says your transfer failed and asks for your OTP to reprocess it.', explanation: 'Failed transfers are fixed in the app or via official hotlines - never through OTPs.', scenario: 'A caller says your transfer failed and asks for your OTP to reprocess it.' }, [
      { t: 'Hang up, then check the app or official hotline', con: 'Correct - the real status is visible in your own app, no OTP needed.' },
      { t: 'Read the OTP so the reprocessing starts', con: 'The OTP approves the caller\'s access, not your transfer.' },
      { t: 'Send a screenshot of the OTP as "proof"', con: 'A screenshot of an OTP is the same as reading it aloud.' },
    ], 0),
    TF(L, M, 'i5', { lo: 'Connect fast reporting to recovery odds.', d: 2, explanation: 'Funds are easiest to intercept before they are cashed out - report within minutes, not days.' }, 'Reporting a wrong send quickly gives the best chance of recovering the money.', true),
    SORT(L, M, 'i6', { lo: 'Sort confident sends from risky ones.', d: 2, explanation: 'Confidence comes from verified details and saved proof; rushing and memory-typing invite mistakes.' }, ['Send with confidence', 'Send and pray'], [
      ['The account name matches the recipient', 0], ['Your balance covers the amount', 0], ['You screenshot the receipt after sending', 0],
      ['You rush because a promo ends tonight', 1], ['You type the number from memory', 1], ['You skip the summary screen', 1],
    ]),
    CHAT(L, M, 'i7', { lo: 'Coach a friend through a delayed transfer.', d: 1, prompt: 'A friend messages that her app says "Completed" but the money has not arrived.', explanation: 'Completed usually posts in minutes; the reference number plus a short wait resolves most delays.' }, [
      ['Friend', 'Completed na daw pero wala pa sa account ko, three minutes na!'],
    ], [
      { t: 'Wait five more minutes, then check with the reference number.', con: 'Correct - posting delays are normal; the reference number confirms the status.' },
      { t: 'Send the same amount again right now.', con: 'A duplicate send turns one delay into two transfers.' },
      { t: 'Send your OTP so support can "trace" it.', con: 'Support never needs OTPs - that is a scam walking in.' },
    ], 0),
    STEPS(L, M, 'i8', { lo: 'Sequence the wrong-send response.', d: 2, explanation: 'Stop, capture proof, report officially, follow the case, then fix the habit that caused it.' }, [
      'Stop sending any more money',
      'Screenshot the receipt with the reference number',
      'Report to official support immediately',
      'Follow the case until it is resolved',
      'Update your pre-send checklist',
    ]),
    SWIPE(L, M, 'i9', { lo: 'Classify sending moments as risky or careful.', d: 1, explanation: 'Careful sends read, verify and save; risky sends rush, guess and skip screens.' }, 'Risky send', 'Careful send', [
      ['Sending while walking in a rush', false],
      ['Reading the summary screen aloud', true],
      ['Saving the reference number', true],
      ['Sending to a number from a comment section', false],
      ['Verifying a new number by calling', true],
    ]),
    SPOT(L, M, 'i10', { lo: 'Audit a send routine for gaps.', d: 2, explanation: 'Skipping the summary screen skips your last chance to catch a wrong detail.' }, [
      ['I check my balance first.', false],
      ['I confirm the recipient\'s name.', false],
      ['I skip the summary screen because I am busy.', true],
      ['I screenshot the receipt.', false],
    ]),
  ],

  // ------------------------------------------------------------- bp-l12
  newLesson('bp-l12-receiving-money-claiming', 'm3',
    'Receiving and Claiming Money',
    'The money is yours - claim it safely.',
    ['Claim remittances with the correct requirements', 'Recognize claiming scams before paying anything', 'Keep proofs when amounts go wrong'],
    'Receiving has its own discipline. Legit payouts ask for a valid ID and your claim code at the counter - never for fees paid in advance, and never codes shared over the phone. Count the cash before leaving, keep the official receipt, and if the amount does not match what the sender sent, present the sender\'s receipt and request a trace. E-wallet transfers skip the counter entirely and land in the app. For example, when a caller asks Liza for her claim code to "fix a failed claim", she refuses and claims in person instead.',
    [
      { icon: 'card', text: 'Claiming needs your valid ID plus the claim code - both stay with you.' },
      { icon: 'alert-circle', text: 'Any "release fee" before payout is a claiming scam.', example: 'Real centers collect nothing before handing the cash' },
      { icon: 'eye', text: 'Count the cash at the counter and keep the official receipt.' },
    ]),
  (L, M) => [
    MC(L, M, 'q1', { prompt: 'What do you normally need to claim padala at a remittance center?', lo: 'List what claiming normally requires.', d: 1, explanation: 'ID proves identity; the claim code proves this payout is yours.' }, ['A valid ID plus the claim or reference number', 'A selfie of the sender', 'Only a birth certificate', 'The sender\'s e-wallet PIN'], 0),
    MC(L, M, 'q2', { prompt: 'A text says your remittance is ready but asks a "processing fee" first. What is this?', lo: 'Recognize a claiming scam offer.', d: 2, explanation: 'Advance "processing fees" do not exist in real payouts - paying unlocks more demands.' }, ['It is a claiming scam; claim only at the center', 'Pay the small fee to get the money', 'Pay via e-wallet to receive double', 'Borrow money to pay the fee'], 0),
    TF(L, M, 'q3', { lo: 'Build the counter-check habit.', d: 1, explanation: 'Counting at the counter means mistakes are fixed while your claim slip is still in hand.' }, 'Count the money at the counter before leaving the remittance center.', true),
    MC(L, M, 'q4', { prompt: 'The center pays less than what your mother sent. What now?', lo: 'Handle a payout amount mismatch.', d: 2, explanation: 'The sender\'s receipt plus a trace request resolves mismatches; silence just accepts the loss.' }, ['Show the sender\'s receipt and request a trace', 'Accept the amount quietly', 'Shout at the counter staff', 'Leave and never claim the rest'], 0),
    TF(L, M, 'q5', { lo: 'Guard the claim code like cash.', d: 1, explanation: 'Whoever holds the claim code can act like the recipient - keep it between sender and claimer.' }, 'Share your claim code only with the sender, never with strangers.', true),
    WB(L, M, 'i1', { lo: 'Name the claiming requirement.', d: 1, explanation: 'A valid ID matches your face and name to the claim slip - no ID, no payout.' }, 'Bring a valid ___ when claiming money at a remittance center.', ['ID', 'umbrella', 'chair', 'toy'], 0),
    PAIRS(L, M, 'i2', { lo: 'Match claiming vocabulary.', d: 2, explanation: 'Claim slip, valid ID, payout counter - and the fake fee pattern to refuse.' }, [
      ['Claim slip', 'Proof you may collect the padala'],
      ['Valid ID', 'Confirms you are the recipient'],
      ['Payout counter', 'Where the cash is handed over'],
      ['Claiming scam', 'Fake fee requests before release'],
    ]),
    PIC(L, M, 'i3', { lo: 'Recognize claiming proof.', d: 1, explanation: 'The claim receipt is kept until the money is safely in hand - it is your tracing proof.', emoji: '🧾', caption: 'Proof you keep until money is claimed', scene: 'mint' }, ['claim receipt', 'boarding pass', 'warranty card'], 0),
    SC(L, M, 'i4', { lo: 'Refuse code requests by phone.', d: 2, prompt: 'A caller claims to be from the center: your claim code "failed" - give your ID number and code.', explanation: 'Centers fix failed claims at the counter with your ID, never by collecting codes over the phone.', scenario: 'A caller claims to be from the center: your claim code "failed" - give your ID number and code.' }, [
      { t: 'Refuse and claim at the center with your ID', con: 'Correct - counter staff verify identity face to face, not by phone.' },
      { t: 'Give the claim code to speed things up', con: 'With the code, the caller can claim the money first.' },
      { t: 'Give both the code and your ID details', con: 'Code plus ID details is a complete identity kit for the scammer.' },
    ], 0),
    TF(L, M, 'i5', { lo: 'Compare e-wallet receipts with counter claims.', d: 1, explanation: 'Digital transfers land directly in the app - no counter queue needed.' }, 'E-wallet transfers usually appear directly in the app without claiming at a counter.', true),
    SORT(L, M, 'i6', { lo: 'Separate safe claiming from scam alarms.', d: 1, explanation: 'ID, slip, counting and receipts are normal; advance fees and code demands are alarms.' }, ['Safe claiming', 'Scam alarm'], [
      ['ID and claim slip at the counter', 0], ['Counting the cash before leaving', 0], ['Keeping the receipt until confirmed', 0],
      ['Paying a "release fee" by e-wallet first', 1], ['Callers asking for your claim code', 1], ['Links claiming to "track your padala"', 1],
    ]),
    CHAT(L, M, 'i7', { lo: 'Answer a fee-before-claim message.', d: 1, prompt: 'An unknown number messages about a remittance ready for claim - with a fee.', explanation: 'Real payouts never collect fees by message; the correct reply states the normal process and ends it.' }, [
      ['Unknown number', 'Padala for Ana is ready. Send ₱150 verification fee to claim now.'],
    ], [
      { t: 'I will claim at the center with my ID - no fee is needed.', con: 'Correct - states the real process and refuses the fake fee.' },
      { t: 'Sending the ₱150 now po.', con: 'The "fee" was the goal; a bigger "customs charge" usually follows.' },
      { t: 'Sending my ID photo too so it is faster po.', con: 'ID photos in a scammer\'s hands become accounts and loans in your name.' },
    ], 0),
    STEPS(L, M, 'i8', { lo: 'Sequence the missing-remittance response.', d: 2, explanation: 'Recheck, get the sender\'s proof, trace at the center, then follow up until it is found.' }, [
      'Recheck the reference number for typos',
      'Ask the sender for their sending receipt',
      'Visit the center with your valid ID',
      'Request an official trace of the transfer',
      'Follow up until the money is found',
    ]),
    SWIPE(L, M, 'i9', { lo: 'Classify claiming moments as scam or normal.', d: 1, explanation: 'Normal claiming is free, in person and receipted; everything else is an alarm.' }, 'Scam', 'Normal', [
      ['Fee first, money later', false],
      ['Claim with ID and claim slip', true],
      ['A caller asks for your claim code', false],
      ['The counter issues an official receipt', true],
      ['A prize padala you never expected', false],
    ]),
    SPOT(L, M, 'i10', { lo: 'Spot the scam lines in a remittance text.', d: 2, explanation: 'Release fees and codes-by-reply are the two tells; the in-person instruction is the honest line.' }, [
      ['Your ₱10,000 padala is on hold!', false],
      ['Pay the ₱200 release fee now.', true],
      ['Send your claim code by reply.', true],
      ['Visit the center with your ID instead.', false],
    ]),
  ],

  // ------------------------------------------------------------- bp-l13
  newLesson('bp-l13-paying-bills-online', 'm4',
    'Paying Bills Online',
    'Right number, right date, right proof.',
    ['Pay bills before the due date', 'Use correct biller references when paying in apps', 'Keep payment proof for every bill'],
    'Online bill payment turns a queue into a few taps, but only when three details are right: the biller, the account or reference number on the bill, and the due date. Paying soon after the money arrives beats paying at the last minute, and every completed payment should end with a saved confirmation - a screenshot or receipt with a reference number that can settle any dispute. For example, Jun pays the electric bill from his e-wallet on payday, types the account number from the bill itself, and keeps the confirmation in one album.',
    [
      { icon: 'calendar', text: 'The due date is the last day to pay without a penalty or disconnection.' },
      { icon: 'search', text: 'Type the biller reference number from the bill itself - never from memory.', example: 'Wrong account number pays a stranger\'s bill' },
      { icon: 'document-text', text: 'Save every confirmation; the reference number settles disputes.' },
    ]),
  (L, M) => [
    MC(L, M, 'q1', { prompt: 'What is a bill\'s due date?', lo: 'Define a bill\'s due date.', d: 1, explanation: 'After the due date, penalties pile up and services can be cut - the date is a deadline, not a suggestion.' }, ['The last day to pay without penalty', 'The day the bill was printed', 'A random date on the bill', 'The day your salary arrives'], 0),
    MC(L, M, 'q2', { prompt: 'Paying your electric bill in an app needs which key detail?', lo: 'Identify the key detail for bill payment.', d: 1, explanation: 'The biller matches the amount by the account or reference number - it is the identity of your bill.' }, ['The billing account or reference number', 'Your grade level', 'The meter reader\'s name', 'The neighbor\'s bill total'], 0),
    TF(L, M, 'q3', { lo: 'Build the save-your-proof habit.', d: 1, explanation: 'The confirmation is the difference between "I paid" and "I can prove I paid".' }, 'Always save the payment confirmation or screenshot after paying a bill.', true),
    MC(L, M, 'q4', { prompt: 'You paid, but the bill still shows unpaid after posting time. What now?', lo: 'Handle a bill that still shows unpaid.', d: 2, explanation: 'Postings can take a while; the reference number is what support uses to find your payment.' }, ['Wait for posting, then report with your reference number', 'Pay the full amount again immediately', 'Ignore it because you paid already', 'Pay again in a different app at once'], 0),
    SC(L, M, 'q5', { lo: 'Order spending around bills.', d: 2, prompt: 'Your salary just arrived. A ₱2,000 bill is due tomorrow.', explanation: 'Money that arrives should cover due bills first - wants fit after essentials are safe.', scenario: 'Your salary just arrived. A ₱2,000 bill is due tomorrow.' }, [
      { t: 'Pay the due bill now, then budget the rest', con: 'Correct - the bill cannot grow penalties and the rest is yours to plan.' },
      { t: 'Spend on treats first; the bill can wait', con: 'Waiting risks the penalty line and a disconnection notice.' },
      { t: 'Skip the bill; salaries are for fun', con: 'Skipping bills costs reconnection fees and service cuts later.' },
    ], 0),
    WB(L, M, 'i1', { lo: 'Recall the date that avoids penalties.', d: 1, explanation: 'Due means deadline - paying before it avoids the penalty line on the next bill.' }, 'Paying before the ___ date avoids penalty fees.', ['due', 'blue', 'dew', 'new'], 0),
    PAIRS(L, M, 'i2', { lo: 'Match bill-payment vocabulary.', d: 2, explanation: 'Due date, reference number, penalty and disconnection - the four words of every billing cycle.' }, [
      ['Due date', 'Last day to pay without penalty'],
      ['Reference number', 'Code linking payment to the bill'],
      ['Penalty', 'Extra charge for late payment'],
      ['Disconnection notice', 'Warning before the service stops'],
    ]),
    PIC(L, M, 'i3', { lo: 'Recognize bill payment proof.', d: 1, explanation: 'The receipt is proof of payment - kept until the next bill shows it was credited.', emoji: '🧾', caption: 'Your proof that the bill was paid', scene: 'sky' }, ['payment receipt', 'shopping list', 'ID photo'], 0),
    SC(L, M, 'i4', { lo: 'Order essentials before wants.', d: 2, prompt: 'Salary arrived: ₱6,000. Rent is ₱2,000 due tomorrow; milk tea is ₱150 today.', explanation: 'Due essentials first, then planned wants - that order keeps services running and budgets calm.', scenario: 'Salary arrived: ₱6,000. Rent is ₱2,000 and due tomorrow; milk tea is ₱150 today.' }, [
      { t: 'Pay rent now, then plan the treats', con: 'Correct - the due bill is safe and the treat still fits later.' },
      { t: 'Milk tea first; rent can wait a week', con: 'Waiting past due adds penalty and risks disconnection.' },
      { t: 'Ignore rent this month entirely', con: 'Unpaid rent grows into an eviction conversation, not a small skip.' },
    ], 0),
    TF(L, M, 'i5', { lo: 'Value screenshots as dispute evidence.', d: 1, explanation: 'A dated screenshot with a reference number usually ends the argument in one message.' }, 'A screenshot of the confirmation can settle disputes if a payment goes missing.', true),
    SORT(L, M, 'i6', { lo: 'Sort bill basics from blunders.', d: 1, explanation: 'Due dates, references and confirmations are basics; guessing numbers and ignoring proof are blunders.' }, ['Bill basic', 'Bill blunder'], [
      ['Pay before the due date', 0], ['Keep the reference number', 0], ['Set a payday reminder for bills', 0],
      ['Pay through a stranger\'s link', 1], ['Guess the account number', 1], ['Delete confirmations instantly', 1],
    ]),
    CHAT(L, M, 'i7', { lo: 'Prove a payment professionally.', d: 2, prompt: 'Your landlady messages that your rent payment is not in her records.', explanation: 'Calm plus proof ends payment disputes: reference number, timestamp, screenshot.' }, [
      ['Landlady', 'Nak, bayad na? Wala pa sa record ko as of 5pm.'],
    ], [
      { t: 'Sent 2pm po - sending the confirmation screenshot and reference number.', con: 'Correct - calm, specific, and it hands her everything needed to verify.' },
      { t: 'Bayad na po!!! (and nothing else)', con: 'No proof means the dispute continues; tone alone convinces no one.' },
      { t: 'Baka sira na system nyo po.', con: 'Blaming her system without proof escalates instead of solving.' },
    ], 0),
    STEPS(L, M, 'i8', { lo: 'Sequence an in-app bill payment.', d: 2, explanation: 'Biller, reference, confirm, save - the four beats of every clean bill payment.' }, [
      'Open the bills payment menu in the app',
      'Choose the correct biller',
      'Enter the account or reference number from the bill',
      'Check the amount and confirm',
      'Save the receipt screenshot',
    ]),
    SWIPE(L, M, 'i9', { lo: 'Separate late-payment risks from on-time habits.', d: 1, explanation: 'Reminders and payday payments keep services on; cutoffs and penalties are what lateness costs.' }, 'Late-payment risk', 'On-time habit', [
      ['Reconnection fees after a cutoff', false],
      ['Payday reminders on the calendar', true],
      ['Penalties stacked on the next bill', false],
      ['Paying bills right after salary arrives', true],
      ['Arguing without a reference number', false],
    ]),
    SPOT(L, M, 'i10', { lo: 'Find the risky step in a bill routine.', d: 2, explanation: 'Account numbers come from the bill every time - memory-typing eventually pays the wrong account.' }, [
      ['I list due dates on my phone calendar.', false],
      ['I pay right after payday.', false],
      ['I type the account number from memory each time.', true],
      ['I save every confirmation screenshot.', false],
    ]),
  ],

  // ------------------------------------------------------------- bp-l14
  newLesson('bp-l14-online-shopping-payments', 'm4',
    'Online Shopping Payments',
    'Protected platforms, patient wallets.',
    ['Choose safer payment methods for online orders', 'Recognize pressure tactics used by fake sellers', 'Use platform protection when orders go wrong'],
    'Online shopping is safe when the payment stays inside the platform: cash on delivery keeps card details private, and platform payments hold money until the order is received, giving you buyer protection. Red flags push the other way - countdown pressure, prices too good to be true, and sellers who move chats to private transfers "to skip fees". Keep order screenshots and tracking numbers, inspect packages before paying the courier, and report problems within the platform\'s window. For example, Ana pays COD for a new seller but uses in-app payment for her regular store.',
    [
      { icon: 'cart', text: 'Cash on delivery keeps card details private; platform payments add buyer protection.' },
      { icon: 'alert-circle', text: 'Countdown pressure and too-good prices are classic fake-seller moves.', example: '"Last slot! Pay now!" is pressure, not a deal' },
      { icon: 'camera', text: 'Screenshot orders, keep tracking numbers, inspect before paying the courier.' },
    ]),
  (L, M) => [
    MC(L, M, 'q1', { prompt: 'Which payment keeps your bank details safest when buying from a new online seller?', lo: 'Choose the safest payment for a new seller.', d: 1, explanation: 'COD keeps your bank details out of a stranger\'s hands - you pay only when the package is in yours.' }, ['Cash on delivery', 'Bank transfer to a personal account', 'Sending card numbers by chat', 'Sharing your e-wallet login'], 0),
    MC(L, M, 'q2', { prompt: 'A shop shouts "50% off, pay now, last slot!" with a countdown. What is the smart read?', lo: 'Read urgency tactics correctly.', d: 1, explanation: 'Real shops restock; fake shops weaponize your fear of missing out.' }, ['Urgency pressure is a common scam signal', 'It is always a genuine last slot', 'Pay immediately to be safe', 'Borrow money to pay faster'], 0),
    TF(L, M, 'q3', { lo: 'Value platform protection.', d: 1, explanation: 'In-platform payments sit in protected channels that can refund disputes; private transfers cannot.' }, 'Buyer protection is stronger when you pay inside the official app or platform.', true),
    MC(L, M, 'q4', { prompt: 'Your package arrived broken and you paid inside the platform. First step?', lo: 'Use buyer protection correctly.', d: 2, explanation: 'Photos plus an in-window report trigger the platform\'s refund process; silence keeps the broken item.' }, ['Report within the platform\'s window with photos', 'Throw the box away at once', 'Rate five stars anyway', 'Resell the broken item'], 0),
    TF(L, M, 'q5', { lo: 'Keep order evidence.', d: 1, explanation: 'Screenshots and tracking numbers are the timeline a dispute reviewer will ask for.' }, 'Keeping order screenshots and tracking numbers helps if a dispute starts.', true),
    WB(L, M, 'i1', { lo: 'Define COD in one sentence.', d: 1, explanation: 'Cash on delivery flips the risk: your money moves only when the package does.' }, '___ on delivery means you pay only when the package arrives.', ['Cash', 'Card', 'Care', 'Click'], 0),
    PAIRS(L, M, 'i2', { lo: 'Match shopping-safety vocabulary.', d: 2, explanation: 'COD, protection, tracking and proof - the four tools of a safe online order.' }, [
      ['Cash on delivery', 'Pay at your doorstep on arrival'],
      ['Buyer protection', 'Platform help for order problems'],
      ['Tracking number', 'Code to follow your package'],
      ['Order screenshot', 'Proof of what you paid for'],
    ]),
    PIC(L, M, 'i3', { lo: 'Recognize the pay-on-arrival method.', d: 1, explanation: 'A package at the door with cash ready is cash on delivery in action.', emoji: '📦', caption: 'Pay only when it arrives', scene: 'yellow' }, ['cash on delivery', 'monthly subscription', 'down payment'], 0),
    SC(L, M, 'i4', { lo: 'Keep transactions inside protected platforms.', d: 2, prompt: 'A seller asks to move your chat off the platform and pay by direct transfer "to skip fees".', explanation: 'Off-platform payment deletes your buyer protection; the fee you "skip" is the refund you may need.', scenario: 'A seller asks to move your chat off the platform and pay by direct transfer "to skip fees".' }, [
      { t: 'Stay on the platform where buyer protection exists', con: 'Correct - protection only covers orders paid and tracked inside the app.' },
      { t: 'Move the chat and transfer directly', con: 'No tracking, no protection, no refund path if the item never ships.' },
      { t: 'Pay half off-platform as a compromise', con: 'Half outside is half unprotected - scammers accept halves too.' },
    ], 0),
    TF(L, M, 'i5', { lo: 'Reject risky card-sharing habits.', d: 1, explanation: 'A card photo leaks the full card number even if deleted later - deletion does not un-see.' }, 'Posting your full card photo in a comment is safe if you delete it later.', false),
    SORT(L, M, 'i6', { lo: 'Sort green flags from red flags.', d: 1, explanation: 'History, in-app payment and COD build confidence; impossible prices and dodging are exits.' }, ['Buy with confidence', 'Step away'], [
      ['A seller with a long review history', 0], ['Paying inside the official app', 0], ['Cash on delivery being offered', 0],
      ['Prices far below every other shop', 1], ['Countdown pressure with strange links', 1], ['A seller who refuses all proof and meetups', 1],
    ]),
    CHAT(L, M, 'i7', { lo: 'Refuse off-platform payment moves.', d: 1, prompt: 'A seller messages that the app is out of stock but a direct bank transfer is cheaper.', explanation: 'Out-of-stock on the app is a signal to reorder later - not to abandon protection.' }, [
      ['Seller', 'Ate, wala na sa app. Bank transfer nalang direct, mas mura pa!'],
    ], [
      { t: 'I will reorder in-app po so my order stays protected.', con: 'Correct - same item, real protection, no drama.' },
      { t: 'Sending half payment now po as deposit.', con: 'Deposits outside the platform are gifts if the seller disappears.' },
      { t: 'Ipadala ko na lang card details ko?', con: 'Card details sent by chat get copied, charged and resold.' },
    ], 0),
    STEPS(L, M, 'i8', { lo: 'Sequence a safe online order.', d: 2, explanation: 'Buy protected, choose safe payment, track, inspect, report on time - the full safe loop.' }, [
      'Buy inside the official app or platform',
      'Choose COD or a protected payment method',
      'Check the tracking number as it ships',
      'Inspect the package before paying the courier',
      'Report problems within the platform\'s window',
    ]),
    SWIPE(L, M, 'i9', { lo: 'Classify seller signals as red or green.', d: 1, explanation: 'Reviews, tracking and platforms are green; impossible prices and off-platform pushes are red.' }, 'Red flag', 'Green flag', [
      ['Prices too good to be true', false],
      ['Years of honest buyer reviews', true],
      ['Asking to pay outside the platform', false],
      ['A tracking number is provided', true],
      ['The seller dodges every question', false],
    ]),
    SPOT(L, M, 'i10', { lo: 'Audit a buying plan for weak steps.', d: 2, explanation: 'Deposits to personal wallets and unread return policies are the two weak links in this plan.' }, [
      ['I read reviews before buying.', false],
      ['I pay through the app.', false],
      ['I send a deposit to the seller\'s personal wallet.', true],
      ['I skip reading the return policy.', true],
      ['I check the tracking number daily.', false],
    ]),
  ],

  // ------------------------------------------------------------- bp-l15
  newLesson('bp-l15-subscriptions-and-auto-charges', 'm4',
    'Subscriptions and Auto-Charges',
    'Small charges, big yearly sums.',
    ['Explain how auto-renewing subscriptions charge you', 'Cancel subscriptions properly', 'Spot recurring charges in statements'],
    'A subscription is a service that charges you again every period until you cancel it. Free trials are designed to convert: the charge lands quietly if the trial is forgotten, and deleting an app does not cancel its billing. Small monthly amounts compound fast - ₱149 monthly is ₱1,788 a year. The fix is a routine: list your subscriptions, mark renewal dates one day before trials end, cancel what you barely use, and let monthly statements reveal anything that slipped through. For example, Mia cancels a forgotten music trial the day before renewal and saves ₱999.',
    [
      { icon: 'repeat', text: 'A subscription charges again every period until you officially cancel it.' },
      { icon: 'calendar', text: 'Deleting an app is not canceling - mark renewal dates one day before trials end.', example: '₱149 monthly becomes ₱1,788 a year' },
      { icon: 'stats-chart', text: 'Monthly statements reveal charges you forgot you agreed to.' },
    ]),
  (L, M) => [
    MC(L, M, 'q1', { prompt: 'What is an auto-renewing subscription?', lo: 'Define an auto-renewing subscription.', d: 1, explanation: 'Auto-renew means the charge repeats - monthly or yearly - until you cancel it officially.' }, ['A service that charges again each period until canceled', 'A one-time purchase', 'A government tax', 'A savings account type'], 0),
    MC(L, M, 'q2', { prompt: 'A forgotten trial charged ₱999 today. What should you do?', lo: 'React correctly to a forgotten-trial charge.', d: 2, explanation: 'Canceling stops next charges, and some platforms refund recent ones when asked quickly.' }, ['Cancel now and ask support about a refund', 'Subscribe to more apps', 'Ignore it and hope it stops', 'Delete the app without canceling'], 0),
    TF(L, M, 'q3', { lo: 'Bust the delete-equals-cancel myth.', d: 1, explanation: 'The store keeps billing even when the app is gone - cancellation lives in account settings.' }, 'Deleting an app always cancels its subscription.', false),
    MC(L, M, 'q4', { prompt: 'Where is the best place to check for recurring charges?', lo: 'Find where recurring charges appear.', d: 1, explanation: 'Bank and e-wallet statements list every merchant charge - the honest diary of your subscriptions.' }, ['The monthly bank or e-wallet statement', 'Your camera roll', 'The weather app', 'A friend\'s memory'], 0),
    TF(L, M, 'q5', { lo: 'Use reminders to beat trial conversions.', d: 1, explanation: 'A reminder one day before the trial ends gives you time to decide with a calm head.' }, 'Setting a calendar reminder one day before a trial ends can save you money.', true),
    WB(L, M, 'i1', { lo: 'Name the date to mark for trials.', d: 1, explanation: 'The renewal date is when the first real charge lands - mark the day before it.' }, 'Mark the ___ date one day before your free trial ends.', ['renewal', 'refusal', 'removal', 'return'], 0),
    PAIRS(L, M, 'i2', { lo: 'Match subscription vocabulary.', d: 2, explanation: 'Subscription, auto-renew, trial and cancellation - four words that decide recurring costs.' }, [
      ['Subscription', 'A recurring paid service'],
      ['Auto-renew', 'Charge that repeats until canceled'],
      ['Free trial', 'Limited period that converts to paid'],
      ['Cancellation', 'Official stop of future charges'],
    ]),
    PIC(L, M, 'i3', { lo: 'Recognize recurring charges.', d: 1, explanation: 'The phone with a repeating charge stands for a subscription - the bill that renews itself.', emoji: '📲', caption: 'Charges that repeat every month', scene: 'coral' }, ['subscription', 'savings deposit', 'remittance'], 0),
    SC(L, M, 'i4', { lo: 'Decide which subscriptions earn their cost.', d: 2, prompt: 'You pay ₱149 monthly for a music app but opened it twice since school started.', explanation: 'Pay for what you use; free alternatives cover occasional listening without the monthly leak.', scenario: 'You pay ₱149 monthly for a music app but have opened it only twice since school started.' }, [
      { t: 'Cancel it and use free alternatives for now', con: 'Correct - ₱1,788 a year for two uses is a leak, not a purchase.' },
      { t: 'Keep paying "just in case"', con: '"Just in case" costs ₱149 every month you do not use it.' },
      { t: 'Subscribe to a second app as backup', con: 'Two unused subscriptions double the leak instead of sealing it.' },
    ], 0),
    TF(L, M, 'i5', { lo: 'Compound small charges mentally.', d: 1, explanation: '₱149 × 12 = ₱1,788 - small monthly numbers are annual expenses in disguise.' }, 'Small monthly charges can quietly become a big yearly expense.', true),
    SORT(L, M, 'i6', { lo: 'Decide keep or cancel for each charge.', d: 2, explanation: 'Usage decides: daily tools and shared plans earn their cost; forgotten and duplicate apps do not.' }, ['Keep paying', 'Cancel it'], [
      ['An app you use daily for school', 0], ['A family plan actually shared at home', 0], ['Cloud backup holding family photos', 0],
      ['A duplicate streaming app with the same shows', 1], ['A forgotten trial about to convert', 1], ['An app you opened only once', 1],
    ]),
    CHAT(L, M, 'i7', { lo: 'Coach a friend through a mystery charge.', d: 1, prompt: 'A friend finds a ₱499 monthly charge she cannot remember.', explanation: 'Merchant name first, cancel in settings, statement check - the calm three-step.' }, [
      ['Friend', 'May ₱499 na charge every month, di ko maalala!'],
    ], [
      { t: 'Check the merchant name on the statement, then cancel it in the app store settings.', con: 'Correct - identify, cancel, verify. The charge stops and the leak closes.' },
      { t: 'Ignore it; maybe it will stop by itself.', con: 'Auto-renew never stops on its own - it bills until canceled.' },
      { t: 'Format your phone to remove the charges.', con: 'The billing lives in your account, not the phone - wiping changes nothing.' },
    ], 0),
    STEPS(L, M, 'i8', { lo: 'Sequence a proper in-app cancellation.', d: 2, explanation: 'Find it, cancel it, confirm it, verify it - four taps that stop months of charges.' }, [
      'Open your app store\'s subscriptions page',
      'Find the active subscription',
      'Choose cancel and follow the prompts',
      'Read the confirmation screen',
      'Check next month\'s statement',
    ]),
    SWIPE(L, M, 'i9', { lo: 'Classify subscription habits as leaks or saves.', d: 1, explanation: 'Reminders and statements keep money; unwatched trials and app-hoarding leak it.' }, 'Money leak', 'Money kept', [
      ['A trial ending without a reminder', false],
      ['A reminder set before the renewal date', true],
      ['Paying for three similar apps', false],
      ['Reviewing statements monthly', true],
      ['Subscribing during every sale', false],
    ]),
    SPOT(L, M, 'i10', { lo: 'Audit a subscription routine.', d: 2, explanation: 'Letting trials auto-convert is the expensive line - canceling takes one screen, not one afternoon.' }, [
      ['I list all my subscriptions.', false],
      ['I cancel apps I barely use.', false],
      ['I let trials auto-convert because canceling is tiring.', true],
      ['I check my statement monthly.', false],
    ]),
  ],

  // ------------------------------------------------------------- bp-l16
  newLesson('bp-l16-digital-money-habits', 'm4',
    'Everyday Digital Money Habits',
    'Small habits, safe money.',
    ['Build a routine of balance and statement checks', 'Protect PINs, devices and accounts', 'Respond fast when something goes wrong'],
    'Digital money stays safe through small repeated habits, not big one-time efforts. Check balances and statements every payday, keep a unique PIN for each app, build a money trail of receipts and screenshots in one album, and never write PINs where hands and eyes can find them. When something goes wrong - a stolen phone, a strange charge - speed matters: freeze the accounts first, change passwords from another device, then sort out the rest. For example, Ana reviews her e-wallet every Monday and reports a ₱2,000 unknown charge the same day she sees it.',
    [
      { icon: 'repeat', text: 'Small repeated habits - payday checks, unique PINs, saved receipts - guard digital money.' },
      { icon: 'lock-open', text: 'One unique PIN per app, never written down, changed the moment it is exposed.' },
      { icon: 'flash', text: 'When a phone or charge goes wrong, freeze accounts first, then fix everything else.', example: 'Stolen phone: hotline freeze beats social media posts' },
    ]),
  (L, M) => [
    MC(L, M, 'q1', { prompt: 'Which PIN habit keeps an account safest?', lo: 'Choose the safest PIN practice.', d: 1, explanation: 'A unique, unshared, unrecorded PIN is the cheapest security upgrade there is.' }, ['A unique PIN, never shared, changed when exposed', 'PIN 1234 for easy recall', 'The PIN written on the card', 'One PIN reused for every app'], 0),
    MC(L, M, 'q2', { prompt: 'Which routine catches money problems earliest?', lo: 'Pick the routine that catches problems early.', d: 2, explanation: 'Weekly or payday reviews catch wrong charges while they are still small and reversible.' }, ['A balance and statement check every payday', 'A yearly glance at the account', 'Checking only when the card fails', 'Relying only on app notifications'], 0),
    TF(L, M, 'q3', { lo: 'Value your money trail.', d: 1, explanation: 'Receipts and screenshots in one album are your evidence when a dispute needs proof.' }, 'Keeping small receipts and screenshots builds a useful money trail.', true),
    MC(L, M, 'q4', { prompt: 'You see a ₱2,000 charge you never made. What is the best first move?', lo: 'Respond fast to an unknown charge.', d: 2, explanation: 'Reporting immediately freezes the damage; waiting hands the thief more time.' }, ['Report to the bank or e-wallet and change your PIN', 'Wait to see if it reverses itself', 'Post your account number online for help', 'Ignore small charges as rounding errors'], 0),
    TF(L, M, 'q5', { lo: 'Bust the written-PIN backup myth.', d: 1, explanation: 'A written PIN turns any lost card or glance into a full account compromise.' }, 'Writing your PIN on your card is a safe backup.', false),
    WB(L, M, 'i1', { lo: 'Name the document to review every payday.', d: 1, explanation: 'The statement lists every movement in the account - the honest mirror of your habits.' }, 'Check your balance and ___ every payday to catch problems early.', ['statement', 'stationery', 'staircase', 'statue'], 0),
    PAIRS(L, M, 'i2', { lo: 'Match habit vocabulary.', d: 2, explanation: 'Freeze, trail, payday check, unique PIN - the four-word toolkit of digital money safety.' }, [
      ['Freeze', 'Blocking accounts after theft or loss'],
      ['Money trail', 'Records that prove what you paid'],
      ['Payday check', 'Routine review of your balances'],
      ['Unique PIN', 'Secret code used for one account only'],
    ]),
    PIC(L, M, 'i3', { lo: 'Name the habit set that guards money.', d: 1, explanation: 'The shield stands for security habits - the routines that keep digital money yours.', emoji: '🛡️', caption: 'Habits that guard digital money', scene: 'sky' }, ['security habits', 'savings goal', 'loan term'], 0),
    SC(L, M, 'i4', { lo: 'Handle an unknown charge correctly.', d: 2, prompt: 'You see a ₱2,000 charge you never made on your e-wallet statement.', explanation: 'Fast reporting plus a PIN change stops the next charge; waiting invites the next one.', scenario: 'You see a ₱2,000 charge you never made on your e-wallet statement.' }, [
      { t: 'Report it and change your PIN immediately', con: 'Correct - freeze the leak, then investigate with support.' },
      { t: 'Wait a week to see if it reverses', con: 'Unauthorized charges do not self-heal; they repeat.' },
      { t: 'Post your account number online for help', con: 'Public account details invite the next unauthorized charge.' },
    ], 0),
    TF(L, M, 'i5', { lo: 'Reinforce the payday-check habit.', d: 1, explanation: 'Habits attached to payday happen every payday - that regularity is what catches problems.' }, 'Digital money habits work best when they are small and repeated, like payday balance checks.', true),
    SORT(L, M, 'i6', { lo: 'Sort habits to build from habits to drop.', d: 1, explanation: 'Checks, unique PINs and trails protect; shared PINs, written codes and ignored charges expose.' }, ['Habit to build', 'Habit to drop'], [
      ['Balance check every payday', 0], ['A unique MPIN per wallet', 0], ['Receipts kept in one album', 0],
      ['The PIN taped inside the phone case', 1], ['The same password everywhere', 1], ['Ignoring unfamiliar charges', 1],
    ]),
    CHAT(L, M, 'i7', { lo: 'Coach a sibling away from writing PINs.', d: 1, prompt: 'Your younger sibling wants to save her PIN in phone notes "so I will not forget".', explanation: 'A memorable PIN in the head beats a recoverable PIN in the notes app anyone can open.' }, [
      ['Sibling', 'Ate, ilalagay ko PIN ko sa notes para matandaan ko.'],
    ], [
      { t: 'Choose a PIN you can remember without writing it down.', con: 'Correct - a remembered PIN cannot be found in a stolen phone.' },
      { t: 'Sige, safe naman ang notes app.', con: 'Notes apps open in one tap - the PIN travels with the phone.' },
      { t: 'I-post mo sa family group para may backup.', con: 'Group chats are not vaults - screenshots and forwards happen.' },
    ], 0),
    STEPS(L, M, 'i8', { lo: 'Sequence the stolen-phone response.', d: 2, explanation: 'Freeze first, then passwords, SIM, transactions and the new device - damage control in order.' }, [
      'Call the hotline to freeze your accounts',
      'Change passwords from another device',
      'Secure the SIM with your telco',
      'Review recent transactions for damage',
      'Re-secure your replacement device',
    ]),
    SWIPE(L, M, 'i9', { lo: 'Classify habits as drop or build.', d: 1, explanation: 'Build the boring habits - checks, screenshots, app locks; drop the shortcuts that leak accounts.' }, 'Habit to drop', 'Habit to build', [
      ['One PIN for all accounts', false],
      ['Payday balance checks', true],
      ['Receipts saved per payment', true],
      ['Sharing OTPs with callers', false],
      ['Turning on the app lock', true],
    ]),
    SPOT(L, M, 'i10', { lo: 'Find the unsafe lines in a routine.', d: 2, explanation: 'Birthday PINs are guessable and OTPs are never for texting - the rest of the routine is solid.' }, [
      ['I check my balance every Monday.', false],
      ['I keep receipts in one album.', false],
      ['I use my birthday as the PIN for all apps.', true],
      ['I review my statement monthly.', false],
      ['I text OTP codes to anyone who asks.', true],
    ]),
  ],
];

// ---------------------------------------------------------------------------

// 3) Assemble: append questions, add modules + lessons, v2 flags
// ---------------------------------------------------------------------------
// v2 flag: marks this course under the expanded content standard (validator
// allows lesson-count growth and enforces the 15-20 + mix rules we satisfy).
course.contentVersion = 2;

// Idempotent re-entry: strip everything a previous run of this script added,
// so the patch can be applied repeatedly without double-appending.
const MY_APPEND_RE = /^i([3-9]|1[0-9]|20)$/;
for (const l of course.lessons) {
  if (!appends[l.id]) continue;
  l.questions = l.questions.filter((q) => !MY_APPEND_RE.test(q.id.slice(l.id.length + 1)));
}
const MY_LESSON_IDS = new Set(newLessons.filter((x) => typeof x !== 'function').map((x) => x.id));
course.lessons = course.lessons.filter((l) => !MY_LESSON_IDS.has(l.id));
course.modules = course.modules.filter((m) => m.id !== 'm3' && m.id !== 'm4');

// One existing question sits at xp 20 (v2 range is 5-15). Scale it to 15;
// id, prompt, answers and all learning content stay untouched.
for (const lesson of course.lessons) {
  for (const q of lesson.questions) {
    if (q.xp > 15) {
      console.log(`scaling xp ${q.xp} -> 15 for existing question ${q.id} (v2 xp range 5-15)`);
      q.xp = 15;
    }
  }
}

const lessonsById = new Map(course.lessons.map((l) => [l.id, l]));
let appended = 0;
for (const [lessonId, make] of Object.entries(appends)) {
  const lesson = lessonsById.get(lessonId);
  if (!lesson) throw new Error(`missing lesson ${lessonId}`);
  if (lesson.questions.length !== 7) throw new Error(`${lessonId} expected 7 questions, found ${lesson.questions.length}`);
  const M = lesson.moduleId;
  for (const q of make(lessonId, M)) {
    if (q.lessonId !== lessonId || q.moduleId !== M) throw new Error(`parent mismatch in ${lessonId}`);
    lesson.questions.push(q);
    appended += 1;
  }
}

// Build new lessons: the array alternates lesson objects and builder functions.
const builtLessons = newLessons.filter((x) => typeof x !== 'function');
const builders = newLessons.filter((x) => typeof x === 'function');
if (builders.length !== builtLessons.length) throw new Error('lesson/builder count mismatch');
builders.forEach((make, i) => {
  const lesson = builtLessons[i];
  for (const q of make(lesson.id, lesson.moduleId)) {
    if (q.lessonId !== lesson.id || q.moduleId !== lesson.moduleId) throw new Error(`parent mismatch in ${lesson.id}`);
    lesson.questions.push(q);
    appended += 1;
  }
  course.lessons.push(lesson);
});
for (const mod of [m3, m4]) {
  course.modules.push(mod);
  for (const lid of mod.lessons) {
    const l = builtLessons.find((x) => x.id === lid);
    if (!l) throw new Error(`module ${mod.id} references missing lesson ${lid}`);
    if (l.moduleId !== mod.id) throw new Error(`lesson ${lid} moduleId mismatch`);
  }
}

// ---------------------------------------------------------------------------
// 4) Self-checks mirroring the validator, then write back
// ---------------------------------------------------------------------------
const CHOICE = new Set(['multiple_choice', 'predict_output', 'missing_code', 'correct_syntax', 'find_error']);
const INTERACTIVE = new Set(['scenario_choice', 'order_steps', 'allocate_budget', 'visual_compare', 'mini_challenge', 'match_pairs', 'sort_buckets', 'true_false', 'word_bank', 'chat_reply', 'swipe_cards', 'spot_the_issue', 'picture_flashcard']);
const ICONS = new Set('book school bulb options cash time pulse people pricetag cart chatbubbles briefcase calculator pie-chart wallet card stats-chart home business create image camera videocam document-text megaphone mic layers color-palette flash checkmark-circle help-circle information-circle star trophy flag map compass key lock-open rocket thumbs-up hand-left git-branch repeat swap-horizontal funnel list grid cloud globe shield-checkmark cube build hardware-chip code-slash terminal search speedometer trending-up trending-down alert-circle close-circle calendar person ribbon medal sparkles gift heart planet scale timer eye chatbox clipboard pencil location albums archive'.split(' '));
const wc = (s) => String(s ?? '').trim().split(/\s+/).filter(Boolean).length;
const problems = [];
for (const l of course.lessons) {
  const qs = l.questions;
  const types = qs.map((q) => q.type);
  const c = (t) => types.filter((x) => x === t).length;
  const tag = (msg) => problems.push(`${l.id}: ${msg}`);
  if (qs.length < 15 || qs.length > 20) tag(`question count ${qs.length}`);
  if (c('multiple_choice') > 3) tag(`${c('multiple_choice')} multiple_choice`);
  if (c('match_pairs') < 1) tag('no match_pairs');
  if (c('word_bank') < 1) tag('no word_bank');
  if (c('picture_flashcard') < 1) tag('no picture_flashcard');
  if (!['order_steps', 'sort_buckets', 'scenario_choice', 'true_false'].some((t) => c(t) >= 1)) tag('no 4-list type');
  let run = 0;
  for (const t of types) { run = CHOICE.has(t) ? run + 1 : 0; if (run > 2) tag('3 choice in a row'); }
  const inter = types.filter((t) => INTERACTIVE.has(t)).length;
  if (inter / qs.length < 0.4) tag(`interactive ${(100 * inter / qs.length).toFixed(0)}%`);
  if ((l.intro?.cards ?? []).length < 3 || l.intro.cards.length > 4) tag('card count');
  for (const card of l.intro.cards) {
    if (card.icon && !ICONS.has(card.icon)) tag(`bad icon ${card.icon}`);
    if (wc(card.text) > 28) tag(`card text ${wc(card.text)} words`);
    if (card.example && wc(card.example) > 14) tag(`card example ${wc(card.example)} words`);
  }
  if (!l.intro?.body || wc(l.intro.body) === 0) tag('empty intro body');
  qs.forEach((q, i) => {
    if (i < 5) {
      if (q.id !== `${l.id}-q${i + 1}`) tag(`first-5 id ${q.id}`);
      (q.answers ?? []).forEach((a, k) => { if (a.id !== `${l.id}-q${i + 1}-a${k}`) tag(`first-5 answer id ${a.id}`); });
    } else {
      const local = q.id.slice(l.id.length + 1);
      const ok = local === 'xm1' || /^i([1-9]|1[0-9]|20)$/.test(local) || (/^q([6-9]|1[0-9]|20)$/.test(local));
      if (!ok) tag(`appended id ${q.id}`);
    }
    if (![1, 2, 3].includes(q.difficulty)) tag(`${q.id} difficulty`);
    if (!(q.xp >= 5 && q.xp <= 15)) tag(`${q.id} xp ${q.xp}`);
    if (!q.learningObjective || !q.prompt || !q.explanation) tag(`${q.id} empty field`);
    if (wc(q.prompt) > 28) tag(`${q.id} prompt ${wc(q.prompt)}w`);
    if (wc(q.explanation) > 40) tag(`${q.id} expl ${wc(q.explanation)}w`);
    for (const a of q.answers ?? []) if (wc(a.text) > 14) tag(`${q.id} answer ${wc(a.text)}w`);
    for (const b of q.bank ?? []) if (wc(b.text) > 14) tag(`${q.id} bank ${wc(b.text)}w`);
    if (q.type === 'scenario_choice') {
      const ids = q.answers.map((a) => a.id);
      for (const id of ids) if (!q.consequences?.[id]) tag(`${q.id} missing consequence`);
    }
    if (q.type === 'chat_reply' && (q.options?.length !== 3)) tag(`${q.id} chat options`);
    if (q.type === 'match_pairs' && !(q.left.length >= 2 && q.left.length <= 4)) tag(`${q.id} pair count ${q.left.length}`);
    if (q.type === 'word_bank' && (q.sentence.match(/___/g) ?? []).length !== 1) tag(`${q.id} blanks`);
    if (q.type === 'sort_buckets') {
      const per = new Map();
      for (const it of q.items) per.set(it.bucketId, (per.get(it.bucketId) ?? 0) + 1);
      for (const [, n] of per) if (n < 2) tag(`${q.id} bucket with <2 items`);
    }
    if (q.type === 'swipe_cards' && !(q.cards.length >= 5 && q.cards.length <= 6)) tag(`${q.id} swipe cards`);
    if (q.type === 'order_steps' && !(q.steps.length >= 4 && q.steps.length <= 5)) tag(`${q.id} step count`);
    if (q.type === 'spot_the_issue') {
      const issues = q.chunks.filter((ch) => ch.isIssue).length;
      if (issues < 1 || issues === q.chunks.length) tag(`${q.id} issue count`);
    }
    if (q.type === 'picture_flashcard') {
      if ((q.emoji ?? '').length < 1) tag(`${q.id} emoji`);
      if (q.caption && wc(q.caption) > 8) tag(`${q.id} caption words`);
      if (wc(q.prompt) === 0) tag(`${q.id} empty prompt`);
    }
    if (q.type === 'allocate_budget') {
      if (!Number.isFinite(q.tolerance)) tag(`${q.id} tolerance`);
      let lo = 0; let hi = 0;
      for (const cat of q.categories) {
        const t = q.target[cat.id];
        if (!t) { tag(`${q.id} target missing`); continue; }
        lo += t[0]; hi += t[1];
      }
      if (lo > q.total + q.tolerance || hi < q.total - q.tolerance) tag(`${q.id} infeasible budget`);
    }
    if (q.type === 'visual_compare') {
      if (q.options.length !== 2) tag(`${q.id} visual options`);
      for (const o of q.options) {
        if (!o.spec?.title || !o.spec?.body) tag(`${q.id} visual spec title/body`);
      }
    }
  });
}
// Module exam feasibility: each module's exam-legal (non-interactive) pool must cover the blueprint.
for (const mod of course.modules) {
  const bank = mod.lessons.flatMap((lid) => course.lessons.find((l) => l.id === lid)?.questions ?? []);
  const legal = bank.filter((q) => !INTERACTIVE.has(q.type));
  for (const item of mod.exam.blueprint) {
    const have = legal.filter((q) => q.topicId === item.topicId).length;
    if (item.count > have) problems.push(`${mod.id}: blueprint wants ${item.count}, pool has ${have} exam-legal`);
  }
  if (mod.exam.questionCount > legal.length) problems.push(`${mod.id}: exam wants ${mod.exam.questionCount}, pool ${legal.length}`);
}
const courseBank = course.lessons.flatMap((l) => l.questions);
const courseLegal = courseBank.filter((q) => !INTERACTIVE.has(q.type));
if (course.courseExam.questionCount > courseLegal.length) problems.push('courseExam pool too small');

if (problems.length) {
  console.error('SELF-CHECK FAILED:');
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}

writeFileSync(FILE, JSON.stringify(course, null, 2) + '\n');
const typeCounts = {};
for (const q of courseBank) typeCounts[q.type] = (typeCounts[q.type] ?? 0) + 1;
console.log(`OK ${courseId}: +${appended} questions; modules=${course.modules.length} lessons=${course.lessons.length} totalQuestions=${courseBank.length}`);
console.log('Type mix:', JSON.stringify(typeCounts));
