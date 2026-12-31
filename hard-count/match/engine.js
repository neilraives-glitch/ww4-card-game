/* Hard Count: match prototype — rules and bot. No DOM and no dice: the only
   chance is the order cards are drawn, plus the bot mixing its secret calls.
   Game state is plain JSON, so it can be saved as it is. */
(function (root) {
'use strict';
const { ABILITIES, PLAYS, TEAMS, PLAYERS, TIERS } = typeof require === 'function' ? require('./data.js') : root.HM_DATA;
const LANES = ['run', 'short', 'deep'];
const LANE_NAME = { run: 'Run', short: 'Short pass', deep: 'Deep pass' };
const SLOTS = { QB: ['QB'], RB: ['RB'], OL: ['OL'], REC: ['R0', 'R1', 'R2'], DL: ['DL0', 'DL1'], LB: ['LB0', 'LB1'], DB: ['DB0', 'DB1'] };
const REC = SLOTS.REC, GROUP = { run: SLOTS.DL, short: SLOTS.LB, deep: SLOTS.DB };
const POS = Object.fromEntries(Object.entries(SLOTS).flatMap(([p, l]) => l.map(s => [s, p])));
const RULES = { quarters: 4, snaps: 8, firstPay: 20, pay: 9, otPay: 3, otStart: 50, otSnaps: 4, otRounds: 6, stack: 6, home: 2, start: 30, range: 65, punt: 40, plays: 6, morePlays: 3, players: 12, morePlayers: 4 };

function shuffle(a, rng) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const WALKON = pos => ({ id: null, name: 'Walk-on', pos, label: pos === 'REC' ? 'WR' : pos, tier: 'walkon', cost: 0, power: TIERS.walkon.power, ability: null });
const at = (s, slot) => (s.slots[slot] ? PLAYERS[s.slots[slot]] : WALKON(POS[slot]));
const power = (s, slot) => { const p = at(s, slot).power; return s.tired[slot] ? Math.floor(p / 2) : p; };
const has = (s, ab) => Object.values(s.slots).some(id => id && PLAYERS[id].ability === ab);
const isOff = id => ['QB', 'RB', 'OL', 'REC'].includes(PLAYERS[id].pos);

function newGame(a, b, rng = Math.random) {
  const side = team => ({ team, offDeck: shuffle(TEAMS[team].roster.filter(isOff), rng), defDeck: shuffle(TEAMS[team].roster.filter(id => !isOff(id)), rng),
    book: shuffle(TEAMS[team].book, rng), hand: [], plays: [], used: [], money: 0, slots: {}, tired: {}, score: 0, last: null });
  const g = { quarter: 0, snap: 0, off: 0, first: 0, ball: RULES.start, down: 1, togo: 10, sides: [side(a), side(b)], phase: 'office', log: [] };
  startQuarter(g);
  return g;
}
/* Payroll and cards, then both sides sign players. */
function startQuarter(g) {
  g.quarter++; g.snap = RULES.snaps; g.phase = 'office';
  const first = g.quarter === 1;
  for (const s of g.sides) {
    s.money += first ? RULES.firstPay : RULES.pay;
    for (let i = 0; i < (first ? RULES.players : RULES.morePlayers); i++) { const d = i % 2 ? s.defDeck : s.offDeck; if (d.length) s.hand.push(d.pop()); }
    for (let i = 0; i < (first ? RULES.plays : RULES.morePlays); i++) if (s.book.length) s.plays.push(s.book.pop());
  }
  if (g.quarter === 3) possession(g, 1 - g.first, RULES.start);
}
function possession(g, off, ball) {
  if (g.ot && g.phase === 'play') { // overtime: this drive is over
    if (g.ot.turn === 0) { g.ot.turn = 1; off = 1 - g.off; ball = RULES.otStart; }
    else if (g.sides[0].score !== g.sides[1].score || g.ot.round >= RULES.otRounds) { g.phase = 'over'; return; }
    else { g.ot.round++; g.ot.turn = 0; otDeal(g); ball = RULES.otStart; off = g.off; }
    g.snap = RULES.otSnaps;
  }
  g.off = off; g.ball = Math.max(1, Math.min(99, ball)); g.down = 1; g.togo = Math.min(10, 100 - g.ball);
  g.sides.forEach(s => { s.tired = {}; s.last = null; });
}

/* Each overtime round: a little money, and three plays from a playbook that includes used ones again. */
function otDeal(g, rng = Math.random) {
  for (const s of g.sides) {
    s.money += RULES.otPay; s.book = shuffle(s.book.concat(s.used), rng); s.used = [];
    for (let i = 0; i < RULES.morePlays && s.book.length; i++) s.plays.push(s.book.pop());
  }
}

/* Signing: a new player takes the weakest spot at the position. */
const slotFor = (s, id) => SLOTS[PLAYERS[id].pos].reduce((w, k) => (at(s, k).power < at(s, w).power ? k : w));
const canSign = (s, id) => s.hand.includes(id) && PLAYERS[id].cost <= s.money;
function sign(s, id) {
  const slot = slotFor(s, id), old = s.slots[slot] || null;
  s.hand.splice(s.hand.indexOf(id), 1); s.money -= PLAYERS[id].cost; s.slots[slot] = id;
  return { id, slot, old };
}
function unsign(s, r) { s.slots[r.slot] = r.old; s.money += PLAYERS[r.id].cost; s.hand.push(r.id); }

const costOf = (s, play) => ((play === 'audible' && has(s, 'general')) || (play === 'action' && has(s, 'playact')) ? 0 : PLAYS[play].cost);
function canPlay(s, play, side, when, lane) {
  const p = PLAYS[play];
  return s.plays.includes(play) && p.side === side && p.when === when && costOf(s, play) <= s.money && (!lane || p.lanes.includes(lane));
}
function spend(s, play) { s.money -= costOf(s, play); s.plays.splice(s.plays.indexOf(play), 1); s.used.push(play); }

/* The result of one snap, itemised. oc = {lane, who, card}, dc = {stack, card};
   answers = [{side, card, lane?, who?}] in the order they were played. */
function resolve(g, oc, dc, answers = []) {
  const o = g.sides[g.off], d = g.sides[1 - g.off];
  let { lane, who, card } = oc, stack = dc.stack, check = false, protect = false, jump = false;
  const late = [];
  for (const a of answers) {
    if (a.card === 'audible') { lane = a.lane; who = a.who; card = null; late.push(['o', 'Audible', 0]); }
    if (a.card === 'effort') late.push(['o', 'Second Effort', 6]);
    if (a.card === 'protect') { protect = true; late.push(['o', 'Max Protect', 4]); }
    if (a.card === 'check') check = true;
    if (a.card === 'shift') { stack = lane; late.push(['d', 'Shift', 0]); }
    if (a.card === 'swat') late.push(['d', 'Swat', 6]);
    if (a.card === 'gang') late.push(['d', 'Gang Tackle', 6]);
    if (a.card === 'jump') { jump = true; late.push(['d', 'Jump the Route', 3]); }
  }
  const pass = lane !== 'run', off = [], def = [], D = dc.card, blitz = D === 'blitz';
  const man = (s, k, l) => l.push([at(s, k).name, power(s, k), s.tired[k] ? 'tired' : '']);
  const plus = (l, name, n) => { if (n) l.push([name, n, 'x']); };
  const back = at(o, pass ? who : 'RB');
  if (pass) { man(o, 'QB', off); man(o, who, off); } else { man(o, 'RB', off); man(o, 'OL', off); }
  GROUP[lane].forEach(k => man(d, k, def));
  const recAb = pass && !(lane === 'deep' && has(d, 'shutdown')) ? back.ability : null;

  if (stack === lane) plus(def, 'Stacked it', RULES.stack);
  if (!stack) plus(def, 'Stayed balanced', RULES.home);
  if (card === 'power') plus(off, 'Power Run', 5);
  if (card === 'draw') plus(off, 'Draw', blitz || (stack && stack !== 'run') ? 9 : 0);
  if (card === 'slant') plus(off, 'Quick Slant', 5);
  if (card === 'screen') plus(off, 'Screen', blitz ? 13 : 3);
  if (card === 'action') plus(off, 'Play Action', o.last === 'run' ? 9 : 4);
  if (card === 'double') plus(off, 'Double Move', SLOTS.DB.some(k => d.tired[k]) ? 9 : 4);
  if (card === 'hurry') plus(off, 'Hurry-up', 3);
  if (!pass && back.ability === 'workhorse') plus(off, 'Workhorse', 2);
  if (!pass && has(o, 'grader')) plus(off, 'Road grader', card === 'power' ? 4 : 2);
  if (recAb === 'clutch' && g.down >= 3) plus(off, 'Clutch', 4);
  if (recAb === 'deep' && lane === 'deep') plus(off, 'Deep threat', 3);
  if (blitz) { if (!pass) plus(def, 'Blitz', -3); else if (!protect && !has(o, 'pocket')) plus(def, 'Blitz', has(d, 'rush') ? 11 : 8); }
  if (D === 'runblitz') plus(def, 'Run Blitz', lane === 'run' ? 8 : lane === 'deep' ? -3 : 0);
  if (D === 'cover' && lane === 'deep') plus(def, 'Cover Two', 8);
  if (D === 'robber' && lane === 'short') plus(def, 'Robber', 7);
  if (D === 'goal' && g.ball >= 80) plus(def, 'Goal-line Stand', 8);
  if (D === 'film' && o.last === lane) plus(def, 'Film Study', 9);
  if (lane !== 'short' && has(d, 'roam')) plus(def, 'Sideline to sideline', 3);
  late.forEach(([s, n, v]) => plus(s === 'o' ? off : def, n, v));

  const sum = l => l.reduce((t, x) => t + x[1], 0), offTotal = sum(off), defTotal = sum(def), m = offTotal - defTotal;
  let yards, pick = false;
  if (lane === 'run') yards = m <= -5 ? -2 : Math.max(0, Math.min(15, 4 + m));
  else if (lane === 'short') yards = Math.max(0, Math.min(20, 6 + m));
  else yards = m < 0 ? 0 : Math.min(has(d, 'nofly') ? 20 : 50, 15 + 2 * m);
  if (pass) pick = m <= (has(d, 'hawk') ? -5 : -8) || (jump && m < 0);
  if (recAb === 'valve' && lane === 'short' && !pick) yards = Math.max(4, yards);
  if (check && pass) { pick = false; yards = Math.max(6, yards); }
  yards = Math.min(yards, 100 - g.ball);
  return { lane, who: pass ? who : 'RB', card, stack, dcard: D, off, def, offTotal, defTotal, margin: m, yards, pick, td: !pick && g.ball + yards >= 100 };
}
/* Is the offense happy with this snap? Whoever isn't may answer first. */
const offenseAhead = r => !r.pick && (r.td || r.margin >= 0);

/* Whose turn to answer: whoever is losing the snap, once each. asked = sides already asked. */
function toAnswer(g, oc, dc, played, asked) {
  const i = offenseAhead(resolve(g, oc, dc, played)) ? 1 - g.off : g.off;
  return asked.includes(i) ? null : i;
}
/* Apply a snap to the game. Cards have already been paid for. */
function finishSnap(g, r) {
  const o = g.sides[g.off], d = g.sides[1 - g.off], me = g.off, before = { off: g.off, ball: g.ball, down: g.down, togo: g.togo, quarter: g.quarter, snap: g.snap };
  const tireO = {}, tireD = {};
  if (r.card !== (r.lane === 'run' ? 'power' : 'slant') && at(o, r.who).ability !== 'workhorse') tireO[r.who] = true;
  if (r.stack && !(r.stack === 'run' && has(d, 'motor'))) GROUP[r.stack].forEach(k => { tireD[k] = true; });
  if (r.card === 'hurry') Object.assign(tireD, d.tired);
  o.tired = tireO; d.tired = tireD; o.last = r.lane;
  g.snap--;
  let event = 'gain';
  if (r.td) { event = 'td'; o.score += 7; possession(g, 1 - me, RULES.start); }
  else if (r.pick) { event = 'pick'; possession(g, 1 - me, 100 - Math.min(99, g.ball + (r.lane === 'deep' ? 20 : 5))); }
  else {
    g.ball = Math.max(1, g.ball + r.yards); g.togo -= r.yards; g.down++;
    if (g.togo <= 0) { event = 'first'; g.down = 1; g.togo = Math.min(10, 100 - g.ball); }
    else if (g.down > 4) { event = 'downs'; possession(g, 1 - me, 100 - g.ball); }
  }
  const entry = { ...before, event, lane: r.lane, yards: r.yards };
  g.log.push(entry);
  if (g.snap === 0 && g.phase === 'play') { if (g.ot) possession(g, 1 - me, RULES.otStart); else endQuarter(g); }
  return entry;
}
function endQuarter(g) {
  if (g.quarter < RULES.quarters) return startQuarter(g);
  if (g.sides[0].score !== g.sides[1].score) { g.phase = 'over'; return; }
  // Tied: each team gets a short drive from midfield, again if still tied.
  g.phase = 'office'; possession(g, g.first, RULES.otStart); g.phase = 'play';
  g.ot = { round: 1, turn: 0 }; g.snap = RULES.otSnaps; otDeal(g);
}
const canKick = g => g.ball >= RULES.range;
/* Kicks take no time and never miss. */
function kick(g) { g.log.push({ off: g.off, ball: g.ball, quarter: g.quarter, snap: g.snap, down: g.down, togo: g.togo, event: 'fg' }); g.sides[g.off].score += 3; possession(g, 1 - g.off, RULES.start); }
function punt(g) { g.log.push({ off: g.off, ball: g.ball, quarter: g.quarter, snap: g.snap, down: g.down, togo: g.togo, event: 'punt' }); const to = g.ball + RULES.punt; possession(g, 1 - g.off, to >= 100 ? 20 : 100 - to); }

/* ── Bot ─────────────────────────────────────────────────────────────────
   It knows what you could know: both lineups, who is tired, money, how many
   cards you hold and which plays you have used. It never looks at your hand. */
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ep = b => -.4 + .055 * b;
/* Points a spot on the field is worth to the offense. */
function worth(g, ball, down, togo) {
  const half = (g.quarter % 2 ? RULES.snaps : 0) + g.snap - 1;       // snaps left in the half after this one
  const kickNow = ball >= RULES.range ? 3 - ep(RULES.start) * clamp(half / 6, 0, 1) : -9;
  const puntNow = -ep(Math.max(20, 60 - ball)) * clamp(half / 6, 0, 1);
  const fourth = Math.max(kickNow, puntNow);
  if (half <= 0) return ball >= RULES.range ? 1e-3 * ball : 0;
  const fresh = b => ep(b) * clamp((half + 2) / 8, .3, 1);
  if (down === 1) return Math.max(fresh(ball), kickNow);
  if (down === 5) return -ep(100 - ball) * clamp(half / 6, 0, 1);
  const p = [0, 0, clamp(1.06 - .045 * togo, .1, .95), clamp(.88 - .055 * togo, .06, .85), clamp(.72 - .06 * togo, .03, .7)][down];
  const go = p * fresh(Math.min(99, ball + togo));
  return down === 4 ? Math.max(fourth, go - (1 - p) * ep(100 - ball)) : Math.max(kickNow, go + (1 - p) * Math.max(fourth, -1.5));
}
function snapValue(g, r) {
  const o = g.sides[g.off], half = (g.quarter % 2 ? RULES.snaps : 0) + g.snap - 1, k = clamp(half / 6, 0, 1);
  let v;
  if (r.td) v = 7 - ep(RULES.start) * k;
  else if (r.pick) v = -ep(100 - Math.min(99, g.ball + (r.lane === 'deep' ? 20 : 5))) * k;
  else { const b = Math.max(1, g.ball + r.yards), t = g.togo - r.yards; v = t <= 0 ? worth(g, b, 1, 10) : worth(g, b, g.down + 1, t); }
  // Tired players cost a little next snap.
  if (!r.td && !r.pick) {
    if (at(o, r.who).ability !== 'workhorse' && r.card !== 'power' && r.card !== 'slant') v -= at(o, r.who).power * .03;
    if (r.stack && !(r.stack === 'run' && has(g.sides[1 - g.off], 'motor'))) v += .3;
  }
  return v + r.margin * .01;
}
/* What a dollar and a card are worth: less as the game runs out. */
function thrift(g, s) {
  const left = (RULES.quarters - g.quarter) * RULES.snaps + g.snap;
  return { cash: clamp(left / 10, 0, 1) * (s.money > g.snap * 1.2 ? .1 : .3), card: clamp(left / 10, 0, 1) * .35 };
}
const offCalls = () => [{ lane: 'run', who: 'RB' }, ...REC.flatMap(who => [{ lane: 'short', who }, { lane: 'deep', who }])];
const defCalls = () => [...LANES, null].map(stack => ({ stack }));
/* Chance the other side holds a given play, from what is left in the book. */
function odds(s) {
  const left = {}, unseen = s.plays.length + s.book.length;
  s.plays.concat(s.book).forEach(p => { left[p] = (left[p] || 0) + 1; });
  return Object.entries(left).map(([p, n]) => [p, 1 - Math.pow(1 - s.plays.length / unseen, n)]);
}
function mix(m, n = 240) { // fictitious play: rows want high, columns want low
  const R = m.length, C = m[0].length, rc = Array(R).fill(0), cc = Array(C).fill(0), rv = Array(R).fill(0), cv = Array(C).fill(0);
  let r = 0, c = 0;
  for (let t = 0; t < n; t++) {
    rc[r]++; cc[c]++;
    for (let i = 0; i < R; i++) rv[i] += m[i][c];
    for (let j = 0; j < C; j++) cv[j] += m[r][j];
    r = rv.indexOf(Math.max(...rv)); c = cv.indexOf(Math.min(...cv));
  }
  return [rc.map(x => x / n), cc.map(x => x / n)];
}
const draw = (p, rng) => { let x = rng(); for (let i = 0; i < p.length; i++) if ((x -= p[i]) < 0) return i; return p.indexOf(Math.max(...p)); };
function botCall(g, i, rng) {
  const attacking = i === g.off, me = g.sides[i], you = g.sides[1 - i], th = thrift(g, me), yt = thrift(g, you);
  const mk = (base, side, cards) => base.flatMap(c => [{ ...c, card: null, p: 1, fee: 0 }, ...cards.filter(x => !c.lane || PLAYS[x.card].lanes.includes(c.lane)).map(x => ({ ...c, ...x }))]);
  const mine = [...new Set(me.plays)].filter(c => canPlay(me, c, attacking ? 'off' : 'def', 'set')).map(card => ({ card, p: 1, fee: costOf(me, card) * th.cash + th.card }));
  const theirs = odds(you).filter(([c]) => PLAYS[c].side === (attacking ? 'def' : 'off') && PLAYS[c].when === 'set' && costOf(you, c) <= you.money)
    .map(([card, p]) => ({ card, p, fee: costOf(you, card) * yt.cash + yt.card }));
  const O = mk(offCalls(), 'off', attacking ? mine : theirs), D = mk(defCalls(), 'def', attacking ? theirs : mine);
  const plain = new Map(), val = (o, d) => { const k = o.lane + o.who + o.card + d.stack + d.card; if (!plain.has(k)) plain.set(k, snapValue(g, resolve(g, o, d))); return plain.get(k); };
  const m = O.map(o => D.map(d => {
    const full = val(o, d) - (o.card ? o.fee : 0) + (d.card ? d.fee : 0);
    if (o.p === 1 && d.p === 1) return full;
    return attacking ? d.p * full + (1 - d.p) * (val(o, { stack: d.stack, card: null }) - (o.card ? o.fee : 0))
      : o.p * full + (1 - o.p) * (val({ lane: o.lane, who: o.who, card: null }, d) + (d.card ? d.fee : 0));
  }));
  const [po, pd] = mix(m), { fee, p, ...call } = attacking ? O[draw(po, rng)] : D[draw(pd, rng)];
  return call;
}
/* Every legal answer for one side, with the snap it would lead to. */
function answers(g, i, oc, dc, played) {
  const s = g.sides[i], side = i === g.off ? 'off' : 'def', now = resolve(g, oc, dc, played);
  return [...new Set(s.plays)].filter(c => canPlay(s, c, side, 'answer', now.lane)).flatMap(card => {
    const opts = card === 'audible' ? offCalls().filter(c => c.lane !== now.lane).map(c => ({ side, card, ...c })) : [{ side, card }];
    return opts.map(a => ({ a, r: resolve(g, oc, dc, played.concat(a)) }));
  }).filter(({ a, r }) => a.card === 'audible' || r.yards !== now.yards || r.pick !== now.pick);
}
function botAnswer(g, i, oc, dc, played) {
  const s = g.sides[i], sign = i === g.off ? 1 : -1, th = thrift(g, s), base = snapValue(g, resolve(g, oc, dc, played));
  let best = null;
  for (const { a, r } of answers(g, i, oc, dc, played)) {
    const v = sign * (snapValue(g, r) - base) - costOf(s, a.card) * th.cash - th.card;
    if (v > 0 && (!best || v > best.v)) best = { v, a };
  }
  return best && best.a;
}
/* Sign the best set of players for the money, keeping some back for plays. */
const KEEP = [4, 4, 4, 0];
function botSign(g, i, keep = KEEP[g.quarter - 1]) {
  const s = g.sides[i], val = id => (id ? PLAYERS[id].power + (PLAYERS[id].ability ? 1.5 : 0) : 1);
  // How much each spot matters: the first receiver far more than the third.
  const W = { QB: [1.6], RB: [1], OL: [.8], REC: [1.2, .7, .3], DL: [.8, .8], LB: [.8, .8], DB: [1, 1] };
  const top = (l, p) => l.slice().sort((a, b) => b - a).slice(0, W[p].length).reduce((t, x, i) => t + x * W[p][i], 0);
  const budget = Math.max(0, s.money - keep);
  // best[m] = best set costing at most m, one position at a time
  let best = Array.from({ length: budget + 1 }, () => ({ v: 0, set: [] }));
  for (const [p, l] of Object.entries(SLOTS)) {
    const now = l.map(k => val(s.slots[k])), cards = s.hand.filter(id => PLAYERS[id].pos === p && val(id) > Math.min(...now)), sets = [];
    (function go(j, set) { sets.push({ set, cost: set.reduce((t, id) => t + PLAYERS[id].cost, 0), v: top(now.concat(set.map(val)), p) - top(now, p) });
      if (set.length < l.length) for (let k = j; k < cards.length; k++) go(k + 1, set.concat(cards[k])); })(0, []);
    best = best.map((_, m) => sets.reduce((b, x) => (x.cost <= m && best[m - x.cost].v + x.v > b.v + 1e-9 ? { v: best[m - x.cost].v + x.v, set: best[m - x.cost].set.concat(x.set) } : b), best[m]));
  }
  best[budget].set.forEach(id => sign(s, id));
}
/* 'kick', 'punt' or null to run a play. */
function botKick(g) {
  const s = g.sides[g.off], need = g.sides[1 - g.off].score - s.score, left = (g.quarter % 2 ? RULES.snaps : 0) + g.snap, last = g.quarter >= 3;
  if (g.ot) return canKick(g) && need <= 3 && (g.down === 4 || g.snap === 1 || (g.ot.turn && need < 3)) ? 'kick' : null;
  if (last && need > 3 && left <= 4) return null;
  if (canKick(g) && left <= 1 && g.ball < 97) return last && need > 3 ? null : 'kick';
  if (g.down < 4) return null;
  if (last && need > 0 && left <= 6 && !(canKick(g) && need <= 3)) return null;
  if (g.togo <= 2 && g.ball >= 45 && !(canKick(g) && g.ball < 90)) return null;
  return canKick(g) ? 'kick' : left <= 2 ? null : 'punt';
}

const HM = { ABILITIES, PLAYS, TEAMS, PLAYERS, TIERS, LANES, LANE_NAME, SLOTS, REC, GROUP, POS, RULES, newGame, startQuarter, possession, at, power, has, isOff,
  slotFor, canSign, sign, unsign, costOf, canPlay, spend, resolve, offenseAhead, toAnswer, finishSnap, canKick, kick, punt, offCalls, defCalls, answers, odds, botCall, botAnswer, botSign, botKick };
if (typeof module !== 'undefined' && module.exports) module.exports = HM; else root.HM = HM;
})(this);
