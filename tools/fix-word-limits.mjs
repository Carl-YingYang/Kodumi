#!/usr/bin/env node
/**
 * One-time word-limit rewrites for the 14 remaining expansion courses
 * (prompt hard max 28 words, answer texts hard max 14, explanation hard 40).
 * Every rewrite is hand-edited to preserve meaning and option roles
 * (correct options stay correct; distractors stay plausible-but-wrong).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'data', 'courses');

// qid -> { prompt?, a0..a3?, expl? } (aK matches the answer id suffix)
const TABLE = {
  'entrepreneurship-fundamentals': {
    'ent-l01-what-is-entrepreneurship-q2': {
      prompt: 'You start selling affordable banana cue packs at the school gate because classmates arrive hungry every morning. Which part already shows entrepreneurship?',
    },
    'ent-l01-what-is-entrepreneurship-q4': { a1: 'It needs huge money and a fancy office before it can start' },
    'ent-l01-what-is-entrepreneurship-q5': {
      prompt: 'Your family says entrepreneurship is only for people with capital and offices. Using the lesson, what is your strongest response?',
      a2: 'You already solve a paid problem: classmates buy your snacks daily',
    },
    'ent-l02-problems-ideas-opportunities-q1': { a1: 'A problem is a difficulty people feel; an idea is a possible fix' },
    'ent-l02-problems-ideas-opportunities-q2': {
      prompt: 'Neighbors queue an hour to pay utility bills and you imagine a pickup-and-pay service. What is still missing before this is a real opportunity?',
    },
    'ent-l02-problems-ideas-opportunities-q3': { a0: 'Office workers in one building would pay for desk lunch delivery' },
    'ent-l02-problems-ideas-opportunities-q4': { a2: 'They love an idea without checking whether anyone will pay' },
    'ent-l02-problems-ideas-opportunities-q5': {
      prompt: 'You can study three complaints: lost umbrellas, vendors short on change, families out of cooking gas. Following the lesson, what do you do first?',
      a1: 'Pick the one felt most often, by people who can pay for a fix',
    },
    'ent-l03-problems-worth-solving-q2': {
      prompt: 'Your print shop sits near a university. Students ask daily for last-minute binding and many walk away from the long wait. Why is this problem worth solving?',
      a1: 'It is frequent, painful, and students nearby will pay',
    },
    'ent-l03-problems-worth-solving-q5': {
      prompt: 'Solve a once-a-year barangay fiesta problem, or a daily market vendor problem? Both pay the same per sale. Which do you choose?',
    },
    'ent-l04-target-customers-q2': { a2: 'It shows the exact price, cup size and spot your buyers fit' },
    'ent-l04-target-customers-q5': {
      prompt: 'Selling affordable school supplies: senior high students near your house, or office workers across town? You can start with one. What is the smartest first move?',
      a0: 'Start with the group you can reach and observe easily',
    },
    'ent-l06-value-proposition-q2': { a0: 'For office workers stuck at desks, warm lunches delivered before noon' },
    'ent-l06-value-proposition-q5': { a1: 'For dorm students with no time: washed, dried and folded in one day' },
    'ent-l08-startup-costs-and-pricing-q2': {
      prompt: 'Your halo-halo costs ₱25 a cup and sells at ₱30. Sales are booming, yet most days end with almost nothing. What is the problem?',
    },
    'ent-l08-startup-costs-and-pricing-q5': { a1: 'Between ₱18 and ₱22: cost covered with a small margin' },
    'ent-l08-startup-costs-and-pricing-i1': {
      prompt: 'You saved ₱3,000 for an ice candy stand. Split it so startup costs, first-week stock and one slow week are all covered.',
    },
    'ent-l09-operations-and-first-customers-q2': { a0: 'Shop Friday, cook Saturday morning, deliver before lunch, check supplies' },
    'ent-l10-presenting-a-business-plan-q5': { a0: 'Each cup costs twenty and sells for forty; about thirty cups a day' },
  },
  'marketing-fundamentals': {
    'mkt-l01-marketing-vs-selling-q1': { a2: 'Selling pushes what you have; marketing starts by understanding buyers' },
    'mkt-l01-marketing-vs-selling-q2': {
      prompt: 'You notice nearby office workers want fast, affordable lunches, so you offer pre-packed meals at a fair price by their gate. What is this?',
    },
    'mkt-l01-marketing-vs-selling-q3': { a3: 'It matches a message to one audience instead of pushing at everyone' },
    'mkt-l01-marketing-vs-selling-q5': { a2: 'Study who needs your items and reshape offer, price and message' },
    'mkt-l04-brand-identity-positioning-i1': { a1: 'Pick one premium look and calm tone, then match every post and reply' },
    'mkt-l07-content-social-media-q3': { a1: 'Tips give value first and build trust; ads push a purchase now' },
    'mkt-l08-simple-campaign-q5': { a1: 'The promo added fifteen orders; weigh that gain against its costs' },
    'mkt-l09-measuring-results-q5': {
      prompt: 'Your budget boosts either the funny post with huge reach but zero orders, or the plain tips post that brings daily questions and orders. What do you do?',
    },
  },
  'customer-service-sales': {
    'cs-l01-good-customer-service-q2': { a0: 'Apologize, give a restock date, offer a similar item in stock' },
    'cs-l01-good-customer-service-q4': { a1: 'Service also depends on how customers feel, not just speed' },
    'cs-l01-good-customer-service-q5': {
      prompt: 'Hot afternoon, you are the only crew. Three customers at once: one to order, one with a wrong receipt, one waiting to be greeted. What now?',
      a2: 'Greet all three, work the order and receipt in turn, tell the third you are coming',
    },
    'cs-l02-understanding-customer-needs-q1': { a1: 'The request is what they ask; the need is the problem behind it' },
    'cs-l02-understanding-customer-needs-q3': { a0: 'Ask how often and where they run, then suggest matching options' },
    'cs-l02-understanding-customer-needs-q5': {
      prompt: 'A buyer chats asking for the cheapest courier. History shows they once received a broken item. What is the wisest recommendation?',
      a2: 'Sturdier packing with tracking; the real need is safe delivery',
    },
    'cs-l03-active-listening-questions-q4': { a3: 'Ask when it stopped charging, then paraphrase their answer back' },
    'cs-l03-active-listening-questions-q5': { a0: 'Ask what they expected, paraphrase, offer to remake the drink' },
    'cs-l03-active-listening-questions-i1': {
      a1: 'Paraphrase, then ask: how were you hoping it would look or fit?',
    },
    'cs-l04-communicating-professionally-q2': {
      a2: 'Hi! Thanks for reaching out. Your parcel left our hub yesterday - tracking link inside. I will update you today.',
    },
    'cs-l04-communicating-professionally-q4': {
      a1: 'Sorry, used items are outside our refund policy. I can offer a discount on your next purchase.',
    },
    'cs-l04-communicating-professionally-q5': {
      prompt: 'A customer messages your salon page at midnight for a slot tomorrow. You are not the owner and tomorrow is full. What is the best professional reply?',
      a2: 'Apologize that tomorrow is full, offer open slots, confirm with the owner in the morning',
    },
    'cs-l05-explaining-products-honestly-q2': { a3: 'Explain the price-versus-durability trade-off, then let them choose' },
    'cs-l05-explaining-products-honestly-q3': { a0: 'Honest limits earn trust and repeat business; overselling earns refunds' },
    'cs-l05-explaining-products-honestly-q5': {
      a3: 'Say the repair may fail again, then let the customer decide with that truth',
    },
    'cs-l06-handling-complaints-q2': { a0: 'Apologize, acknowledge the frustration, ask for the order details' },
    'cs-l06-handling-complaints-q4': { a2: 'Acknowledgment calms the talk while the facts are checked separately' },
    'cs-l06-handling-complaints-q5': {
      prompt: 'A buyer threatens angry reviews over a parcel the courier damaged - already confirmed. What is the strongest professional move?',
      a0: 'Apologize, replace or refund per policy, act fast, review packaging',
    },
    'cs-l07-resolving-problems-fairly-q2': { a1: 'Ask how the hair was washed, check products, then review the record' },
    'cs-l07-resolving-problems-fairly-q3': {
      prompt: 'A repair shop posts: no full refunds after seven days. A customer returns on day nine, unit still glitching. What is fair?',
      a2: 'Offer what is possible, like a free recheck, and explain the policy',
    },
    'cs-l07-resolving-problems-fairly-q5': {
      prompt: 'Your shop shipped the wrong size; return shipping costs nearly the item price. Which resolution is fairest and most practical?',
      a2: 'Discount to keep it, or ship the right size free - their pick',
    },
    'cs-l08-followup-and-loyalty-q1': { a0: 'A check-in after the sale to see how it all worked out' },
    'cs-l08-followup-and-loyalty-q4': {
      a2: 'Message today: is the phone charging well? Offer help if anything seems off',
    },
    'cs-l08-followup-and-loyalty-q5': {
      a3: 'Message before they notice, apologize, give the honest date, add a small gesture',
    },
  },
  'freelancing-client-management': {
    'fl-l01-how-freelancing-works-q2': {
      prompt: 'Marco, a student, designed a bakery logo for ₱1,500 and just delivered the file. What is the final step of the basic freelancing cycle?',
    },
    'fl-l01-how-freelancing-works-q4': { a1: 'Clients still set requirements and deadlines; flexible is not boss-free' },
    'fl-l01-how-freelancing-works-q5': { a0: 'Invoice with the agreed amount, then follow up politely if late' },
    'fl-l02-service-and-niche-q4': { a3: 'A niche makes your offers and samples fit one client type deeply' },
    'fl-l02-service-and-niche-q5': {
      prompt: 'Ella writes food blog posts and reviews. Clients: a shoe store needing product descriptions, or a food startup needing blog posts. Which choice applies niche thinking?',
      a1: 'Start with the food startup; her samples are strongest there',
    },
    'fl-l03-simple-portfolio-q2': { a3: 'Practice logos for imaginary brands, or redesign a real local menu' },
    'fl-l03-simple-portfolio-q3': { a1: 'A portfolio shows work samples; a resume lists experience' },
    'fl-l03-simple-portfolio-q4': { a0: 'Feature the four strongest logos; label the rest as other work' },
    'fl-l03-simple-portfolio-q5': {
      a2: 'Show the sample, call it a class project, explain her approach',
    },
    'fl-l04-freelancer-profile-q3': { a2: 'A profile speaks to all clients; a proposal answers one job post' },
    'fl-l04-freelancer-profile-q4': { a1: 'A long unfocused list hides what he actually does best' },
    'fl-l04-freelancer-profile-q5': {
      a3: 'Rewrite the summary: her service, her clients, her results',
    },
    'fl-l05-client-proposals-q1': {
      a0: 'A short offer for one job: proof, a plan, and a price',
    },
    'fl-l05-client-proposals-q2': {
      prompt: "A post asks for a carinderia menu redesign, current menu attached. Which opening line shows you actually read the post?",
      a1: 'The menu reads text-heavy; I would group sections with bold prices',
      a3: 'I did not open the attachment, but I am confident I can do it',
    },
    'fl-l05-client-proposals-q5': {
      prompt: 'A job post: ten product descriptions, budget about ₱4,000. Her usual rate is ₱800 per article. What is the most professional response?',
      a0: 'State her rate, note ten articles cost ₱8,000, discuss count or budget',
    },
    'fl-l06-pricing-and-scope-q5': { a1: 'Explain that extra pages are new work; offer an updated price' },
    'fl-l06-pricing-and-scope-i1': {
      a1: 'Deliver the six agreed articles; quote the banner as new work',
    },
    'fl-l07-client-briefs-requirements-q2': {
      prompt: "A brief says: make our customer chat replies friendlier. The assistant is unsure what friendlier means for this brand. Smartest move?",
      a0: 'Send two sample rewrites in different tones and ask which fits',
    },
    'fl-l07-client-briefs-requirements-q5': {
      prompt: "A brief mixes two jobs - banner redesign plus twenty product rewrites - with one price and deadline. What is wise before starting?",
      a2: 'Confirm both tasks in writing; agree the price covers both',
    },
    'fl-l08-client-communication-q5': {
      a3: 'Confirm each change in writing, note the timeline or price effect, agree first',
    },
    'fl-l09-delivering-and-revisions-q2': { a3: 'A new article is separate work; offer a price for it politely' },
    'fl-l09-delivering-and-revisions-q3': {
      a1: 'Clearly named files, a short inclusion list, the agreed next step',
    },
    'fl-l09-delivering-and-revisions-q5': {
      a0: 'Fix the intro tone in the revision round; quote the new sections',
    },
    'fl-l10-invoices-payments-relationships-q3': {
      a3: 'A short polite note restating the amount and asking what is needed',
    },
    'fl-l10-invoices-payments-relationships-q4': {
      a2: 'Repeat clients stay for consistent reliability; one slip ends it',
    },
    'fl-l10-invoices-payments-relationships-q5': {
      a1: 'Confirm scope and schedule, then deliver consistently every cycle',
    },
  },
  'personal-finance-foundations': {
    'pf-l04-needs-wants-expenses-q5': {
      prompt: "Lito's ₱500 allowance covers ₱200 fare and food plus ₱150 load for schoolwork. The rest goes to milk tea and game skins. About how much goes to wants?",
    },
    'pf-l04-needs-wants-expenses-i1': {
      a0: 'The ₱180 promo covers schoolwork and shows with room to spare',
      a1: 'Buy the ₱99 study load now; decide the show from what is left',
    },
    'pf-l06-responsible-financial-habits-q5': {
      prompt: 'Enzo saves ₱20 every school day, five days a week. After four weeks, how much has the routine set aside, and what does it show?',
    },
    'pf-l08-emergency-funds-q5': {
      prompt: "Rico's emergency fund hit ₱1,000; medicine used ₱600. Rebuilding at ₱100 a week, how many weeks back to ₱1,000?",
    },
    'pf-l09-scams-and-risks-q4': {
      a0: 'Real saving takes time; guaranteed fast profits are the scam signature',
    },
    'pf-l09-scams-and-risks-q5': {
      prompt: 'An online seller offers a phone far below market, but payment must be sent fully before delivery and the seller is unverifiable. The wise call?',
    },
    'pf-l10-your-finance-plan-q2': {
      prompt: "Mia's plan: ₱50 savings, ₱350 needs, ₱50 wants from ₱500. Her emergency fund gets whatever is left. How much is that per week?",
    },
    'pf-l10-your-finance-plan-q5': {
      prompt: 'Ben gets ₱600 weekly: ₱900 shoes in ten weeks, ₱400 weekly needs, ₱100 snacks. Can the plan balance, and how?',
    },
  },
  'budgeting-saving': {
    'bs-l02-tracking-expenses-q5': {
      prompt: "Jasmine's week: fares ₱60 on four days, snacks ₱30 on three days, one ₱50 load. What is her total, and which category is biggest?",
    },
    'bs-l04-fixed-variable-expenses-q2': {
      prompt: "Ana's budget has a fixed ₱300 data plan and food that swings ₱600-₱900. Money is tight. Where is the safer place to trim?",
    },
    'bs-l04-fixed-variable-expenses-q5': {
      prompt: "Carla's allowance is ₱2,000. Fixed costs: ₱300 data plus ₱200 water share. How much remains for variable spending and savings?",
    },
    'bs-l07-emergency-savings-fund-i1': {
      a1: 'Withdraw ₱450, leave ₱350 untouched, restart the ₱50 weekly rebuild',
    },
    'bs-l08-reviewing-your-budget-q2': {
      a0: 'Off by ₱80; raise the snack line from a lower-priority category',
    },
  },
  'banking-digital-payments': {
    'bp-l01-what-is-a-bank-q5': {
      prompt: 'Ana wants a safe place for ₱2,000 from cookie sales and a way to send part to her mother in another province. Which option fits both?',
    },
    'bp-l03-fees-and-statements-q4': { a2: 'Each fee with its date and amount, so he can question or avoid them' },
    'bp-l03-fees-and-statements-q5': {
      prompt: "You need ₱1,000 cash today. A machine nearby charges ₱15; a free machine across town costs ₱30 transport. Which costs less overall?",
    },
    'bp-l03-fees-and-statements-i1': {
      a1: 'Question the mystery ₱20 charge; compare transfer channels monthly',
    },
    'bp-l05-ewallets-digital-payments-q3': {
      a1: 'Cashing in adds money; cashing out turns balance into cash',
    },
    'bp-l08-payment-scams-fraud-q5': {
      prompt: 'A new number claims to be your aunt: phone lost, send ₱2,000 now, tell no one. What is the safest next step?',
    },
  },
  'credit-debt-loans': {
    'cd-l04-comparing-loan-costs-q5': {
      prompt: "Kuya Ronnie can spare ₱700 monthly. Offer A: ₱1,100 monthly for five months. Offer B: ₱530 monthly for ten months. Which respects his budget?",
    },
    'cd-l04-comparing-loan-costs-i1': {
      a1: "Offer B: ₱530 monthly fits ₱600 spare; total ₱5,300 beats A's ₱5,500",
      a2: 'B but paying only when money is loose misses the fixed duty',
    },
    'cd-l07-debt-repayment-plan-q5': {
      a2: 'Pay ₱1,000 on the ₱2,000 debt until cleared, then shift it all over',
    },
  },
  'investing-fundamentals': {
    'iv-l02-saving-vs-investing-q4': {
      a2: 'So a sudden expense never forces selling investments at a bad time',
    },
    'iv-l02-saving-vs-investing-q5': {
      prompt: 'Liza has a small emergency fund, no high-interest debt, and money she will not need for about ten years. What can she now consider?',
    },
    'iv-l05-diversification-i1': {
      a1: 'Use the diversified fund so one bad outcome hurts only a slice; doubt the tip',
    },
    'iv-l06-time-horizons-q5': {
      prompt: 'Ana is 25 with an emergency fund, thinking about money for retirement decades away. Based on horizons alone, which approach fits the lesson?',
    },
    'iv-l07-inflation-purchasing-power-q5': {
      a1: 'His money may lose purchasing power; some invest to try to outpace it',
    },
  },
  'graphic-design-foundations': {
    'gd-l01-what-is-graphic-design-q5': {
      a1: 'Make the date and place bold and large; group smaller details',
    },
    'gd-l03-using-contrast-q5': {
      a0: 'Prices the same weight as the names, on a shorter line',
      a1: 'Prices in large bold type on a deep red band; names smaller',
    },
    'gd-l05-typography-pairing-q4': {
      a2: 'One bold display font for headlines, one calm readable font for details',
    },
    'gd-l07-composition-balance-q5': {
      a3: 'Photo on one side, answered by a clear title block on the other',
    },
  },
  'photography-fundamentals': {
    'ph-l04-composition-framing-q5': {
      a3: 'Frame the speaker slightly off center with a clean background',
    },
    'ph-l05-natural-artificial-light-q5': {
      a1: 'Free natural light, like a window or golden hour, often wins',
    },
  },
  'video-editing-storytelling': {
    've-l01-video-storytelling-q2': {
      a3: 'One sentence: who it is about, what happens, what viewers should feel',
    },
    've-l02-shot-types-framing-q5': {
      a3: 'Wide of the path, medium of the walk, close-up at the falls',
    },
    've-l03-organizing-footage-q5': {
      a0: 'One project folder, sorted folders, favorites marked as you watch',
    },
    've-l04-editing-timeline-q4': {
      a0: 'Removing a clip from the timeline never deletes the original file',
    },
    've-l05-cuts-transitions-continuity-q3': {
      a0: 'A cut switches instantly; a dissolve gradually blends two shots',
    },
    've-l06-pacing-music-audio-q1': {
      a2: 'How fast the video moves, set by how long each shot stays up',
    },
    've-l08-basic-color-correction-q3': {
      a2: 'Correction cleans up neutrally; grading pushes a mood creatively',
    },
    've-l09-exporting-videos-q3': {
      a1: 'Resolution is pixel count; frame rate is pictures per second',
    },
    've-l10-first-short-video-q4': {
      a3: 'If the take fails a little, there is nothing to fall back on',
    },
  },
  'digital-writing-communication': {
    'dw-l01-know-your-audience-q2': {
      a0: 'Teen version: short, energetic lines about what to bring; official: date, venue, respectful details',
    },
    'dw-l01-know-your-audience-q3': {
      a2: 'Audience is who reads; purpose is what the message should do',
    },
    'dw-l01-know-your-audience-q4': {
      a1: "Burying each reader's needs makes the message feel irrelevant",
    },
    'dw-l01-know-your-audience-q5': {
      a3: 'A kind line about the week, then time, place, what to bring',
    },
    'dw-l03-ideas-and-paragraphs-q3': {
      a0: 'The sports fest is on the last Saturday, at the covered court',
    },
    'dw-l06-social-media-captions-q2': {
      a0: 'New linen dress just landed. Small to XL, ₱450. Message SUN to reserve',
      a1: 'Hello everyone, hope you are well... anyway, a dress, somewhere below',
    },
    'dw-l06-social-media-captions-q5': {
      a0: 'Hook and essentials first in short lines, then one clear action',
    },
    'dw-l06-social-media-captions-i1': {
      a1: 'Hook first, then size, price, and how to order, then one action',
    },
    'dw-l07-inclusive-accessible-writing-q1': {
      a2: 'Every reader understands and acts, including screen-reader users',
    },
    'dw-l07-inclusive-accessible-writing-q2': {
      a1: 'Screen readers cannot read text inside images, so details are lost',
    },
    'dw-l07-inclusive-accessible-writing-q4': {
      a3: 'Plain language also helps busy readers and small screens',
    },
    'dw-l08-editing-proofreading-q4': {
      a2: 'Right after writing, your brain reads what it meant, not what it typed',
    },
    'dw-l09-first-writing-project-q5': {
      a0: 'Read it back as a stranger; move the meeting time up front',
    },
  },
  'public-speaking-presentations': {
    'ps-l03-openings-conclusions-q3': {
      a1: 'The audience is ready to wrap up, so the new item has no anchor',
    },
    'ps-l03-openings-conclusions-q5': {
      a2: 'Attention and memory peak at the start and end of a talk',
    },
    'ps-l07-managing-anxiety-q5': {
      a1: 'The opening is the most nervous moment; automatic words carry you',
    },
    'ps-l08-first-presentation-challenge-q5': {
      a0: 'Pick her strongest topic, build it, rehearse timed, then review',
    },
  },
};

let applied = 0;
let missing = 0;
for (const [courseId, fixes] of Object.entries(TABLE)) {
  const path = join(dir, `${courseId}.json`);
  const course = JSON.parse(readFileSync(path, 'utf8'));
  const byQid = new Map(course.lessons.flatMap((l) => l.questions).map((q) => [q.id, q]));
  for (const [qid, r] of Object.entries(fixes)) {
    const q = byQid.get(qid);
    if (!q) { console.log(`MISSING ${courseId}/${qid}`); missing += 1; continue; }
    if (r.prompt) { q.prompt = r.prompt; applied += 1; }
    if (r.expl) { q.explanation = r.expl; applied += 1; }
    for (const [suffix, text] of Object.entries(r)) {
      if (suffix === 'prompt' || suffix === 'expl') continue;
      const a = (q.answers ?? []).find((x) => x.id.endsWith(`-${suffix}`));
      if (a) { a.text = text; applied += 1; }
      else { console.log(`MISSING ANSWER ${courseId}/${qid}/${suffix}`); missing += 1; }
    }
  }
  writeFileSync(path, JSON.stringify(course, null, 2) + '\n', 'utf8');
  console.log(`${courseId}: rewrites applied`);
}
console.log(`total applied: ${applied}, missing: ${missing}`);
