#!/usr/bin/env node
/** One-off normalizer: fixes builder-call arg shapes inside credit-debt-loans.patch.mjs */
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = new URL('./credit-debt-loans.patch.mjs', import.meta.url).pathname;
let src = readFileSync(FILE, 'utf8');

const BUILDERS = ['pf', 'tf', 'pairs', 'wb', 'osq', 'sb', 'swipe', 'spot', 'sc', 'mc', 'chat', 'vc', 'bud', 'mini'];

// Parse balanced top-level args starting at the '(' after the builder name.
function parseArgs(src, openIdx) {
  const args = [];
  let depth = 1, start = openIdx + 1, i = openIdx + 1;
  let quote = null;
  for (; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === '\\') { i++; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '\'' || c === '"' || c === '`') { quote = c; continue; }
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') {
      depth--;
      if (depth === 0) { args.push(src.slice(start, i)); i++; break; }
    } else if (c === ',' && depth === 1) { args.push(src.slice(start, i)); start = i + 1; }
  }
  return { args: args.map((a) => a.trim()), end: i };
}
const unq = (s) => { const t = s.trim(); if (/^'(.*)'$/.test(t) || /^"(.*)"$/.test(t)) return t.slice(1, -1); return null; };

// per-lid learning objectives for shapes that lack them
const LO = {
  sc: {
    'cd-l01-what-is-credit-i6': 'Choose sensible credit for an urgent, budgeted need.',
    'cd-l02-how-interest-works-i7': 'Compare repayment timings by total interest cost.',
    'cd-l03-types-of-loans-i7': 'Match a cash need to a fitting loan type.',
    'cd-l04-comparing-loan-costs-i7': 'Weigh budget fit and total cost together.',
    'cd-l05-borrowing-risks-i7': 'Apply the income-loss test before signing.',
    'cd-l06-recognizing-overborrowing-i7': 'Choose the first response to overborrowing signs.',
    'cd-l07-debt-repayment-plan-i7': 'Aim the extra peso for fastest debt reduction.',
    'cd-l08-predatory-lending-scams-i7': 'Reject the advance-fee pattern and choose safely.',
    'cd-l09-responsible-credit-habits-i7': 'Explain what a clean repayment record earns.',
  },
  swipe: {
    'cd-l01-what-is-credit-i9': 'Sort everyday moves into credit and cash columns.',
    'cd-l02-how-interest-works-i9': 'Classify loan choices by their interest cost.',
    'cd-l03-types-of-loans-i9': 'Sort borrowing sources into formal and informal.',
    'cd-l04-comparing-loan-costs-i9': 'Classify comparison habits as smart or teaser-fed.',
    'cd-l05-borrowing-risks-i9': 'Sort loan situations by the risk they carry.',
    'cd-l06-recognizing-overborrowing-i9': 'Sort daily money signs as healthy or warning.',
    'cd-l07-debt-repayment-plan-i9': 'Classify repayment actions as plan moves or breaks.',
    'cd-l08-predatory-lending-scams-i9': 'Sort lender signals into legitimate and red flags.',
    'cd-l09-responsible-credit-habits-i9': 'Classify borrowing habits as responsible or risky.',
    'cd-l10-what-is-a-credit-score-i6': 'Sort behaviors by their effect on your credit record.',
    'cd-l11-building-credit-history-i6': 'Sort actions as record builders or record breakers.',
    'cd-l12-reading-your-credit-report-i6': 'Sort record-protection moves from record-damaging ones.',
    'cd-l13-borrowing-for-big-goals-i6': 'Sort borrowing checks as smart or blind spots.',
    'cd-l14-escaping-the-debt-trap-i6': 'Sort actions as exits from or feeds into the trap.',
    'cd-l15-your-credit-action-plan-i6': 'Sort habits as plan keepers or plan leaks.',
  },
  spot: {
    'cd-l01-what-is-credit-i10': 'Find the line that hides a credit mistake.',
    'cd-l02-how-interest-works-i10': 'Find the line that miscalculates the interest.',
    'cd-l03-types-of-loans-i10': 'Find the line that mixes borrowing purposes.',
    'cd-l04-comparing-loan-costs-i10': 'Find the line that draws the wrong comparison.',
    'cd-l05-borrowing-risks-i10': 'Find the line that ignores the real risk.',
    'cd-l06-recognizing-overborrowing-i10': 'Find the line that feeds the debt spiral.',
    'cd-l07-debt-repayment-plan-i10': 'Find the line that breaks the plan rule.',
    'cd-l08-predatory-lending-scams-i10': 'Find the flyer lines that signal a predatory lender.',
    'cd-l09-responsible-credit-habits-i10': 'Find the line that breaks a responsible habit.',
    'cd-l10-what-is-a-credit-score-i11': 'Find the line that weakens the loan application.',
    'cd-l11-building-credit-history-i11': 'Find the habit line that will hurt the record.',
    'cd-l13-borrowing-for-big-goals-i11': 'Find the plan line that needs fixing.',
    'cd-l14-escaping-the-debt-trap-i11': 'Find the line that aims extras at the wrong debt.',
  },
  mini: {
    'cd-l12-reading-your-credit-report-xm1': 'Turn the yearly report check into a written plan.',
    'cd-l15-your-credit-action-plan-xm1': 'Write the habits that keep credit healthy.',
  },
  vc: { 'cd-l13-borrowing-for-big-goals-i10': 'Compare two equipment-loan offers by total cost.' },
  bud: { 'cd-l14-escaping-the-debt-trap-i10': 'Allocate an escape-month budget that protects essentials.' },
};

const callRe = new RegExp(`(?<![\\w$])(${BUILDERS.join('|')})\\(`);
console.error('SOURCE:', callRe.source, '| matches:', (src.match(new RegExp(callRe.source, 'g')) || []).length);
let out = '', pos = 0, changed = 0;
while (true) {
  const m = callRe.exec(src.slice(pos));
  if (!m) { out += src.slice(pos); break; }
  const start = pos + m.index;
  out += src.slice(pos, start);
  const { args, end } = parseArgs(src, start + m[0].length - 1);
  const name = m[1];
  const lid = unq(args[0]);
  if (!lid) { out += src.slice(start, end); pos = end; continue; } // builder definition or non-call
  const second = unq(args[1]) ?? '';
  const hasM = /^m\d$/.test(second);
  const mod = hasM ? second : (Number(lid.match(/cd-l(\d\d)/)[1]) <= 5 ? 'm1' : 'm2');
  const slugIdx = hasM ? 2 : 1;
  const slug = unq(args[slugIdx]);
  let rest = args.slice(slugIdx + 1);
  const firstIsNum = /^-?\d+(\.\d+)?$/.test(rest[0]);
  const key = `${lid}-${slug}`;
  const q = (s) => JSON.stringify(s);
  const norm = (arr) => arr.join(', ');
  if (['pf', 'tf', 'osq', 'pairs', 'wb'].includes(name) && firstIsNum) {
    // [D, LO, D2, ...] -> [LO, D, ...]
    if (!/^-?\d+(\.\d+)?$/.test(rest[2])) throw new Error(`${key}: expected dup D at rest[2]`);
    rest = [rest[1], rest[0], ...rest.slice(3)];
  } else if (name === 'sc' && firstIsNum) {
    // [D, scenario, prompt, expl, opts, correct] -> [LO, D, ...]
    const lo = LO.sc[key]; if (!lo) throw new Error(`${key}: missing sc LO`);
    rest = [q(lo), ...rest];
  } else if (name === 'swipe') {
    // [D, left, right, D2, expl, cards] -> [LO, D, left, right, expl, cards]
    if (!/^-?\d+(\.\d+)?$/.test(rest[3])) throw new Error(`${key}: expected dup D at rest[3]`);
    const lo = LO.swipe[key]; if (!lo) throw new Error(`${key}: missing swipe LO`);
    rest = [q(lo), rest[0], rest[1], rest[2], rest[4], rest[5]];
  } else if (name === 'spot' && firstIsNum) {
    const lo = LO.spot[key]; if (!lo) throw new Error(`${key}: missing spot LO`);
    rest = [q(lo), ...rest];
  } else if (name === 'mini' && firstIsNum) {
    const lo = LO.mini[key]; if (!lo) throw new Error(`${key}: missing mini LO`);
    rest = [q(lo), ...rest];
  } else if (name === 'vc' && firstIsNum) {
    const lo = LO.vc[key]; if (!lo) throw new Error(`${key}: missing vc LO`);
    rest = [q(lo), ...rest];
  } else if (name === 'bud' && firstIsNum) {
    const lo = LO.bud[key]; if (!lo) throw new Error(`${key}: missing bud LO`);
    rest = [q(lo), ...rest];
  }
  const rebuilt = `${name}(${norm([args[0], q(mod), q(slug), ...rest])})`;
  out += rebuilt;
  changed++;
  pos = end;
}
writeFileSync(FILE, out);
console.log(`normalized ${changed} builder calls`);
