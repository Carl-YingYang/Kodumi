
// ------------------------------------------------- new unit m3 (l11..l14) --
function newLesson(def, qs) {
  const l = { id: def.id, moduleId: def.moduleId, title: def.title, subtitle: def.subtitle, intro: { body: def.body, cards: def.cards }, objectives: def.objectives, questions: [] };
  for (const fn of qs) fn(l);
  course.lessons.push(l);
}

newLesson({
  id: 'fl-l11-contracts-and-agreements', moduleId: 'm3',
  title: 'Simple Contracts and Agreements',
  subtitle: 'Write the deal before the work',
  body: 'Most freelance disputes come from two people remembering the deal differently. The fix is boring and powerful: write it down. A simple agreement lists the deliverables, the price, the deadline, the revision rounds, and how payment happens — five lines is enough, sent in chat or as a one-page form. A 30–50% deposit before starting filters out non-serious clients and protects your time. If a client refuses any written terms, summarize the deal in chat and keep the screenshots: "5 posts, 2 revisions, ₱2,500, due four days after delivery — confirm?" When both sides reply "confirmed", the project starts on solid ground.',
  cards: [
    { text: 'Write the deal: deliverables, price, deadline, revision rounds, payment terms.', icon: 'document-text', visual: { kind: 'steps', steps: [{ label: 'Write the scope' }, { label: 'Ask for deposit' }, { label: 'Get confirmation' }, { label: 'Start the work' }] } },
    { text: 'A 30–50% deposit proves commitment and protects your time.', icon: 'cash' },
    { text: 'Chat summaries count: "5 posts, 2 revisions, ₱2,500 — confirm?"', icon: 'chatbubbles' },
    { text: 'Written terms protect BOTH sides — frame it that way and clients agree.', icon: 'shield-checkmark' },
  ],
  objectives: ['Start projects with written scope and payment terms', 'Use deposits to filter and protect'],
}, [
  mc('Why should the agreement be written down?', [
    'So both sides remember the same deal',
    'So the paper looks busy and official',
    'To scare the client into silence',
    'Contracts are pure decoration',
  ], 0, 'State the purpose of written agreements.', 'Written terms are the single source of truth when memories disagree.'),
  mp('Match each agreement clause to what it sets.', [
    ['Scope clause', 'What work is included'],
    ['Payment terms', 'Amount, method, and dates'],
    ['Revision clause', 'How many edit rounds'],
    ['Deposit', 'Money paid before starting'],
  ], 'Connect contract clauses to protections.', 'Scope fences the work, terms schedule the money, revisions bound the edits, deposits secure the start.'),
  mc('Which agreement line prevents the most disputes?', [
    'Five posts, two revisions, ₱2,500, due four days after delivery',
    'Trust me, we are friends naman',
    'Whatever happens, happens',
    'Price negotiable forever, dates flexible',
  ], 0, 'Recognize a dispute-proof term.', 'Numbers, counts, and dates leave nothing to argue about later.'),
  tf('A 30–50% deposit before starting is a normal freelance protection.', true, 'Normalize asking for deposits.', 'Deposits are standard practice — serious clients expect them.'),
  mc('A client refuses any written agreement form. What is your safest move?', [
    'Summarize the deal in chat and keep the screenshots',
    'Start with no record at all',
    'Demand a signed barangay ceremony',
    'Pay the client first as a gesture',
  ], 0, 'Protect yourself without a formal contract.', 'A confirmed chat summary with screenshots is a usable record of the deal.'),
  pf('📝', 'The deal, written before work starts', 'yellow', ['Written agreement', 'Handshake only', 'Oral rumor', 'Blank paper'], 0, 'Recognize a written agreement.', 'The pen before the shovel: written terms come first, work follows.'),
  wb('A deposit proves the client is ___ to start.', ['committed', 'confused', 'curious', 'careless'], 0, 'Explain what a deposit signals.', 'Deposits separate serious buyers from time-wasters.'),
  sc('The client agrees on chat but refuses to sign any form. How does Mia still protect the deal?', [
    'Send a chat summary — scope, price, deadline — and ask "confirm?"',
    'Rely on the verbal promise only',
    'Start and hope for the best',
    'Post the deal publicly for witnesses',
  ], 0, 'Secure a deal without a formal form.', 'A confirmed chat summary is a lightweight contract anyone can re-read.'),
  sb('Sort each item: belongs in the agreement, or skip it?', ['In the agreement', 'Skip it'], [
    ['Deliverables list', 0],
    ['The client\'s birthday', 1],
    ['Payment terms and deposit', 0],
    ['Your family tree', 1],
    ['Revision rounds', 0],
  ], 'Draft a minimal agreement.', 'Work, money, and edits belong in writing; trivia does not.'),
  os('Order the protected project kickoff.', ['Send scope and price in writing', 'Ask for the deposit', 'Receive deposit and confirmation', 'Begin the work'], 'Sequence a safe start.', 'Terms first, deposit second, confirmation third, work last — never reordered.'),
  cr('Client', 'Wag na natin isulat, best friends na tayo diba?', 'Reply while keeping the deal safe.', [
    'Written scope protects BOTH of us — here is a five-line summary to confirm',
    'Sure, who needs writing between friends',
    'Fine, I will work without any terms',
  ], 0, 'Reframe written terms as mutual protection.', 'Friendship and contracts are not enemies — writing keeps both alive.'),
  sw('Risky start', 'Protected start', 'Swipe each start: risky or protected?', [
    ['Scope confirmed in writing', true],
    ['Verbal "sure na yan" only', false],
    ['Deposit received first', true],
    ['Works on pure hope', false],
    ['Revision limits stated', true],
    ['Unlimited edits promised', false],
  ], 'Audit project kickoff habits.', 'Protected starts write, collect, and limit; risky starts hope.'),
  si('Nico reviews his kickoff. Tap the missing protection.', [
    ['Scope: five posts, two revisions', false],
    ['₱1,250 deposit received', false],
    ['Deadline "around next week, I think"', true],
    ['Payment method: GCash noted', false],
  ], 'Spot the vague kickoff term.', 'An unfixed deadline is an open door for "urgent" chaos later.'),
  tf('Chat messages can serve as a simple agreement record.', true, 'Value chat records as evidence.', 'Confirmed chat summaries with screenshots are enforceable enough for small projects.'),
  mp('Match each money term to its moment.', [
    ['Contract', 'The full written deal'],
    ['Deposit', 'Paid before work starts'],
    ['Scope', 'The included work list'],
    ['Balance', 'Payment after delivery'],
  ], 'Order the money terms across a project.', 'Contract frames, deposit starts, scope bounds, balance finishes.'),
  sc('Mid-project the client says: "Wala naman tayong kontrata, eh." What is your reply?', [
    'Our confirmed chat says the scope and price — here is the screenshot',
    'You are right, everything is free now',
    'Fine, I will work forever unpaid',
    'Delete all the files in protest',
  ], 0, 'Use your written record in a dispute.', 'The confirmed summary turns "walang kontrata" into a checkable agreement.'),
]);

newLesson({
  id: 'fl-l12-time-and-deadlines', moduleId: 'm3',
  title: 'Managing Your Time and Deadlines',
  subtitle: 'Buffers turn chaos into schedule',
  body: 'Freelancers sell output, but what they really manage is time. Two habits keep deadlines safe: time-blocking and buffer days. Block your best focus hours for deep work — two hours of real editing beats six distracted ones. Then leave one buffer day before every deadline so a surprise becomes an inconvenience, not a disaster. The killer habit is overcommitting: saying yes to four rush jobs and delivering all of them late. When two projects collide, renegotiate one deadline honestly and today — clients forgive a heads-up on Tuesday, not silence on Friday. Rhea blocks 9–12 and 2–4 for edits, keeps Thursday as buffer, and her clients never chase her.',
  cards: [
    { text: 'Block your best focus hours for deep work — protect them like client meetings.', icon: 'timer', visual: { kind: 'steps', steps: [{ label: 'Break into tasks' }, { label: 'Block focus hours' }, { label: 'Keep a buffer day' }, { label: 'Send updates' }] } },
    { text: 'One buffer day before every deadline absorbs every surprise.', icon: 'calendar' },
    { text: 'Never say yes to more rush jobs than your week can hold.', icon: 'alert-circle' },
    { text: 'Renegotiate deadlines honestly and early — Tuesday, not Friday.', icon: 'chatbubbles' },
  ],
  objectives: ['Plan work with time blocks and buffer days', 'Renegotiate deadlines honestly and early'],
}, [
  mc('Why add buffer time before deadlines?', [
    'So surprises stop becoming disasters',
    'Because buffers waste days impressively',
    'Clients love waiting longer',
    'Deadlines are only suggestions',
  ], 0, 'Explain the purpose of buffers.', 'A buffer day absorbs the printer failure, the sick morning, the extra revision request.'),
  mp('Match each time term to its meaning.', [
    ['Deadline', 'The promised finish date'],
    ['Buffer', 'Extra time for surprises'],
    ['Overcommit', 'Taking more than you can do'],
    ['Priority', 'What must be done first'],
  ], 'Connect time-management vocabulary.', 'Deadlines promise, buffers protect, priorities direct, overcommitment destroys.'),
  mc('Two clients, both due Friday, and you can only do one well. Best move?', [
    'Renegotiate one deadline honestly today',
    'Deliver both late and silent',
    'Do both badly and hope',
    'Ghost the smaller client',
  ], 0, 'Resolve deadline collisions honestly.', 'An early renegotiation keeps both clients; silent lateness loses both.', 2),
  tf('Saying yes to every rush job protects your reputation.', false, 'Refute the yes-to-everything habit.', 'Every broken yes costs more trust than the polite no would have.'),
  mc('You have 20 freelance hours beside school this week. What can you honestly promise?', [
    'One project with clear daily blocks',
    'Five full projects at once',
    '24/7 availability to everyone',
    'No schedule, vibes-based delivery',
  ], 0, 'Match commitments to real capacity.', 'One well-planned project beats five broken promises.'),
  pf('📅', 'The date you promised to deliver', 'sky', ['Deadline', 'Suggestion', 'Memory', 'Myth'], 0, 'Recognize what a deadline is.', 'A deadline is a promise with a date — buffers and blocks are how you keep it.'),
  wb('Block your best ___ hours for deep work.', ['focus', 'fiesta', 'faucet', 'fortune'], 0, 'Recall the deep-work habit.', 'Focus hours are where quality comes from; protect them first.'),
  sc('At 9 p.m. a client demands delivery by tomorrow morning, but the work needs six hours.', 'What is the honest reply?', [
    'I can deliver tomorrow 3 p.m. — or a partial draft tonight at 9 a.m.',
    'Sure!! then fail silently',
    'Ignore the message until morning',
    'Refuse rudely and block them',
  ], 0, 'Negotiate an impossible rush.', 'Offer real options — a realistic time or a partial delivery — instead of a promise you cannot keep.'),
  sb('Sort each habit: protects the deadline or kills it?', ['Protects deadline', 'Kills deadline'], [
    ['Daily two-hour work block', 0],
    ['Netflix until 2 a.m.', 1],
    ['Buffer day kept free', 0],
    ['Four rush jobs accepted at once', 1],
    ['Notifications off while working', 0],
  ], 'Audit deadline habits.', 'Blocks, buffers, and focus protect; nightlife and overbooking kill.'),
  os('Order the project-week plan.', ['Break work into daily tasks', 'Block focus hours per day', 'Leave one buffer day', 'Send progress updates'], 'Sequence weekly planning.', 'Tasks, blocks, buffer, updates — the loop that makes deadlines boring.'),
  cr('Client', 'Pwede bukas na lang talaga? Kasi madami akong i-interviewhin mamaya eh.', 'Reply with realistic options.', [
    'Tomorrow 3 p.m. is safe for full quality — I can send a partial draft at 9 a.m.',
    'Sure!! then disappear',
    'No. Never. Blocked.',
  ], 0, 'Offer options instead of false promises.', 'A real alternative keeps the client moving without wrecking your quality.'),
  sw('Deadline risk', 'Deadline safe', 'Swipe each habit: risk or safe?', [
    ['Buffer day kept free', true],
    ['Every hour double-booked', false],
    ['Progress updates on time', true],
    ['Promises made while exhausted', false],
    ['One big task per focus block', true],
    ['Starts the night before', false],
  ], 'Reinforce safe scheduling.', 'Safe schedulers protect hours and buffers; risky schedulers promise from exhaustion.'),
  si('Rhea reviews her Friday plan. Tap the decision that will break it.', [
    ['Blocks 9–12 and 2–4 for edits', false],
    ['Keeps Thursday as buffer', false],
    ['Accepts three extra rush jobs Wednesday night', true],
    ['Updates the client on Wednesday', false],
  ], 'Spot the overcommitment.', 'Nighttime yeses are how full weeks turn into broken promises.'),
  tf('A to-do list kept only in your head is enough for client work.', false, 'Reject memory-based planning.', 'Written plans survive stress; mental ones collapse exactly when busy.'),
  mp('Match each tool to what it buys you.', [
    ['Time block', 'Reserved focused hours'],
    ['Buffer day', 'Space for the unexpected'],
    ['Renegotiation', 'An honest deadline change'],
    ['Overcommitment', 'Promising beyond capacity'],
  ], 'Review the time toolkit.', 'Blocks buy focus, buffers buy calm, renegotiation buys trust, overcommitment buys chaos.'),
  sc('You feel busy all day but produce little. What is the first fix?', [
    'Track where your hours actually go for three days',
    'Buy three productivity apps immediately',
    'Blame the clients for everything',
    'Work 24 hours straight once',
  ], 0, 'Diagnose time leaks before fixing.', 'You cannot fix a leak you have not located — measure first.'),
]);

newLesson({
  id: 'fl-l13-money-records-and-tax', moduleId: 'm3',
  title: 'Keeping Money Records',
  subtitle: 'Income, expenses, and the tax slice',
  body: 'Freelance money arrives in bursts — ₱2,500 today, nothing for two weeks — which is exactly why records matter. List every payment as it lands, list every cost of working (platform fees, internet load, Canva, transport), and the difference is your real profit. Then set aside a slice for tax the day money arrives, not in a panic later: many freelancers move 10% of every payment to a separate wallet they pretend does not exist. Mia\'s month: ₱12,000 in, ₱2,000 costs, ₱10,000 profit, ₱1,000 already parked for tax. Separate accounts keep business money from quietly becoming milk tea, and monthly lists turn tax season into fifteen minutes.',
  cards: [
    { text: 'List every payment and every working cost — the difference is your real profit.', icon: 'calculator', visual: { kind: 'steps', steps: [{ label: 'List income' }, { label: 'List costs' }, { label: 'Compute profit' }, { label: 'Park tax slice' }] } },
    { text: 'Move a tax slice (like 10%) to a separate wallet the day payment lands.', icon: 'shield-checkmark' },
    { text: 'Keep business money in its own account — it stops accidental spending.', icon: 'wallet' },
    { text: 'Small fees count too: platform cuts, load, subscriptions, transport.', icon: 'receipt' },
  ],
  objectives: ['Track freelance income and working costs monthly', 'Set aside a tax slice from every payment'],
}, [
  mc('Why should freelancers track income and expenses?', [
    'To know real profit and set aside tax money',
    'Records are only for big companies',
    'To forget payments more efficiently',
    'There is no reason at all',
  ], 0, 'State why freelancers keep records.', 'Records reveal true profit and fund tax time — both impossible from memory.'),
  mp('Match each record to what it tracks.', [
    ['Income record', 'Every payment received'],
    ['Expense record', 'Tools, fees, and load paid'],
    ['Tax fund', 'A percent saved for taxes'],
    ['Receipt', 'Proof of a purchase'],
  ], 'Connect money-record terms.', 'Income in, expenses out, tax parked, receipts prove — the four-piece money system.'),
  mc('You earned ₱12,000 this month; fees and tools cost ₱2,000. What is your freelance profit?', [
    '₱10,000',
    '₱12,000',
    '₱2,000',
    '₱14,000',
  ], 0, 'Compute freelance profit.', 'Profit = income − costs: 12,000 − 2,000 = ₱10,000.'),
  tf('Freelancers should keep business money in a separate wallet or account.', true, 'Value account separation.', 'Separation turns abstract discipline into a wall you cannot accidentally spend through.'),
  mc('What is the best monthly money habit for a freelancer?', [
    'List income and expenses, then set aside the tax percent',
    'Spend everything immediately and proudly',
    'Wait for tax season and panic there',
    'Guess the year\'s income in December',
  ], 0, 'Choose the monthly money routine.', 'A monthly list plus an instant tax slice keeps every season calm.'),
  pf('💰', 'Every peso in and out, listed', 'mint', ['Money records', 'Movie stubs', 'Game scores', 'Random slips'], 0, 'Recognize money records.', 'The record sheet is where burst income becomes a clear monthly picture.'),
  wb('Set aside a ___ of every payment for tax.', ['percent', 'pizza', 'puzzle', 'parade'], 0, 'Recall the tax-slice habit.', 'A fixed percent moved immediately beats whatever is left in December (nothing).'),
  sc('Tax season arrives and you kept no records all year.', 'What is the responsible recovery move?', [
    'Start records now and estimate from GCash and bank history',
    'Ignore taxes forever and hope',
    'Invent random numbers for the form',
    'Panic-free guessing with vibes',
  ], 0, 'Recover from missing records.', 'Payment histories are a usable fallback — and the nudge to never skip records again.'),
  sb('Sort each cost: business expense or personal spend?', ['Business expense', 'Personal spend'], [
    ['Canva subscription for client work', 0],
    ['A new game console', 1],
    ['Internet load for client calls', 0],
    ['Birthday blowout for yourself', 1],
    ['Portfolio domain fee', 0],
  ], 'Classify freelance costs.', 'Costs that exist to earn client income are business; everything else is personal.'),
  os('Order the monthly money routine.', ['List every payment received', 'List tools and fees paid', 'Compute the profit', 'Move the tax percent to savings'], 'Sequence the monthly routine.', 'Income, costs, profit, tax slice — fifteen minutes that buy year-long calm.'),
  cr('Mother', 'Anak, magkano na kinikita mo sa freelance? Basta malaki?', 'Answer with real numbers.', [
    'Here is the record: ₱12,000 in, ₱2,000 costs, ₱10,000 profit this month',
    'Lots! I never write anything down',
    'Secret, even from me',
  ], 0, 'Report freelance income with evidence.', 'Records answer money questions in one line — and build family trust.'),
  sw('Money fog', 'Money clear', 'Swipe each habit: fog or clear?', [
    ['Separate account for work money', true],
    ['Everything in one wallet', false],
    ['Tax percent moved monthly', true],
    ['Spends the tax fund on shoes', false],
    ['Keeps fee receipts in one place', true],
    ['No records at all', false],
  ], 'Audit money-clarity habits.', 'Separation, slices, and receipts give clarity; single wallets and memory give fog.'),
  si('Mia reviews her money sheet. Tap the habit that will hurt her in March.', [
    ['Income listed per client', false],
    ['Fees: platform and load, listed', false],
    ['Skips recording "maliit lang naman"', true],
    ['Sets 10% aside every payday', false],
  ], 'Spot the skipped record.', 'Small unrecorded fees distort profit — and small habits collapse tax estimates.'),
  ab('Mia plans her ₱10,000 profit month: living costs, tax fund, and a skills-and-gear fund.', 10000, [
    ['Living costs', 5000, 5500],
    ['Tax fund', 900, 1100],
    ['Skills and gear fund', 3400, 3800],
  ], [[5000, 5500], [900, 1100], [3400, 3800]], 'Split freelance profit across three jobs.', 'Living costs first, tax protected, and a growth fund that raises future rates.'),
  tf('Small fees like platform charges still count as expenses.', true, 'Value small-cost tracking.', 'Platform cuts and load feel tiny but change real profit and tax math.'),
  mp('Match each money term to its meaning.', [
    ['Gross income', 'All money received'],
    ['Expenses', 'The costs of working'],
    ['Net profit', 'Income minus expenses'],
    ['Tax fund', 'The saved percent for taxes'],
  ], 'Review the freelancer money math.', 'Gross minus expenses is net; the tax slice comes out of net, immediately.'),
]);

newLesson({
  id: 'fl-l14-getting-paid-safely', moduleId: 'm3',
  title: 'Getting Paid Safely',
  subtitle: 'Deposits, milestones, and calm follow-ups',
  body: 'Getting paid is a skill, and it starts before any work: take a deposit. For big projects, break payment into milestones — half at kickoff, part at the mid-check, the rest on final delivery — so no single invoice grows too big to pay. Write the payment terms into the agreement: amount, method (GCash, bank, or platform), and the due date. When payment slips past due, the sequence is calm: a friendly reminder, a firmer second notice, then pausing new work until the balance settles. Nico records every transfer in a sheet and sends receipts instantly — his clients learn that paying him is easy and professional.',
  cards: [
    { text: 'Deposits before work; milestones for big projects.', icon: 'card', visual: { kind: 'timeline', steps: [{ label: 'Kickoff 50%' }, { label: 'Mid-check 30%' }, { label: 'Final 20%' }] } },
    { text: 'Write amount, method, and due date into the agreement — not into memory.', icon: 'document-text' },
    { text: 'Late payment sequence: friendly reminder, firmer notice, pause new work.', icon: 'time' },
    { text: 'Record every transfer and send receipts instantly.', icon: 'wallet' },
  ],
  objectives: ['Structure payments with deposits and milestones', 'Follow up on late payments professionally'],
}, [
  mc('Why ask for a deposit before starting work?', [
    'The client commits, and you are not working on hope',
    'Deposits are illegal in freelancing',
    'To buy gifts with client money',
    'No reason, it is just tradition',
  ], 0, 'Explain the purpose of deposits.', 'Deposits transfer commitment and cover your first hours of work.'),
  mp('Match each payment term to its meaning.', [
    ['Deposit', 'Part payment before work'],
    ['Milestone', 'Payment at a project stage'],
    ['Payment terms', 'When and how you get paid'],
    ['Reminder', 'A polite due-date message'],
  ], 'Connect safe-payment vocabulary.', 'Deposits start, milestones stage, terms define, reminders collect.'),
  mc('A brand-new client offers an ₱8,000 project with no history. Which terms are safest?', [
    '50% deposit, 50% on delivery',
    '100% payment after six months, maybe',
    'All work first, no agreement',
    'A free sample week first',
  ], 0, 'Set safe terms with strangers.', 'Half upfront halves your risk; the rest arrives against delivery.'),
  tf('GCash, bank transfers, and platform payments all leave records you can check.', true, 'Value traceable payment methods.', 'Traceable payments are evidence — cash in an envelope is not.'),
  mc('An invoice is seven days past due. What is the correct sequence?', [
    'Friendly reminder, firmer notice, then pause new work',
    'Threaten immediately and loudly',
    'Do nothing forever out of hiya',
    'Delete their files at once',
  ], 0, 'Sequence late-payment escalation.', 'Escalate in steps — politeness first, firmness second, paused work last.'),
  pf('💳', 'Deposit first, then the balance', 'lavender', ['Getting paid', 'Freebies', 'Lottery', 'Charity'], 0, 'Recognize safe payment structure.', 'The card stands for structured payment: deposit, milestones, balance, receipt.'),
  wb('Break big projects into ___ payments.', ['milestone', 'mystery', 'mosaic', 'mirror'], 0, 'Recall milestone payments.', 'Milestones keep every invoice small enough to pay — and every stage funded.'),
  sc('A client delays payment two weeks with excuses, and wants to start another project with you.', 'What is the professional move?', [
    'Pause new work until the old balance is settled',
    'Start anyway and hope harder',
    'Work free to rebuild trust',
    'Shame them in freelancer groups',
  ], 0, 'Link new work to settled balances.', 'Pausing is business, not revenge: unpaid balances come before new promises.'),
  sb('Sort each habit: safe payment practice or risky habit?', ['Safe practice', 'Risky habit'], [
    ['Deposit before starting', 0],
    ['Full work with zero deposit', 1],
    ['Written payment terms', 0],
    ['"Bayad na lang kapag mayaman na ako"', 1],
    ['Milestone payments for big projects', 0],
  ], 'Audit payment habits.', 'Deposits, terms, and milestones protect; hope-based terms invite losses.'),
  os('Order the smooth collection flow.', ['Send invoice with the due date', 'Confirm the client received it', 'Send a reminder on the due day', 'Send a receipt when paid'], 'Sequence payment collection.', 'Invoice, confirm, remind, receipt — the quiet machine that gets freelancers paid.'),
  cr('Client', 'Bayaran kita pagkatapos ng project, promise! Basta simulan mo na ngayon.', 'Reply with your standard terms.', [
    '50% deposit today, balance on delivery — that is how I start every project',
    'Sure, free work until you feel like paying',
    'Fine, and I will wait forever',
  ], 0, 'Hold your payment line kindly.', 'Standard terms stated calmly feel professional, not confrontational.'),
  sw('Payment risk', 'Payment safe', 'Swipe each habit: risk or safe?', [
    ['Deposit received first', true],
    ['Months of free work on hope', false],
    ['Milestones for big projects', true],
    ['Verbal promise-only terms', false],
    ['Records every transfer', true],
    ['Loses invoice copies', false],
  ], 'Reinforce safe collection habits.', 'Safety is deposits, milestones, and records; risk is hope and memory.'),
  si('Nico reviews his payment plan. Tap the decision that will hurt him.', [
    ['Invoice sent with due date', false],
    ['50% deposit received', false],
    ['Starts a ₱15,000 project with zero deposit because "mabait naman siya"', true],
    ['Records transfers in a sheet', false],
  ], 'Spot the depositless start.', 'Kindness is not collateral — a ₱15,000 start with zero deposit is a gamble.'),
  ab('Nico plans a ₱12,000 three-week brand kit as milestones: kickoff, mid-check, and final delivery.', 12000, [
    ['Kickoff deposit', 5000, 5500],
    ['Mid-project payment', 3500, 4000],
    ['Final delivery payment', 3200, 3400],
  ], [[5000, 5500], [3500, 4000], [3200, 3400]], 'Split a project into milestone payments.', 'Front-load the deposit, keep the final slice real — every stage funds the next.'),
  tf('Polite reminders often collect faster than angry threats.', true, 'Prefer calm collections.', 'Anger makes clients defensive; a clear reminder makes paying easy.'),
  mp('Match each collection tool to its moment.', [
    ['Invoice', 'Sent at delivery or milestone'],
    ['Due date', 'Written on the invoice'],
    ['Reminder', 'Sent on and after due day'],
    ['Receipt', 'Sent the moment payment lands'],
  ], 'Place collection tools in order.', 'Invoice opens, due date schedules, reminders nudge, receipts close.'),
]);
