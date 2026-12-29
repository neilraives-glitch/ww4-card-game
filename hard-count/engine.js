/* Hard Count — rules engine. No DOM, no dice.
   The only randomness is shuffling the two decks, plus the bot varying its own
   secret calls so it can't be memorised. Loaded as a classic script by
   index.html (after cards.js and teams.js) and via require() by the tests. */
(function (root) {
'use strict';

const LANES = ['run', 'short', 'deep'];
const LANE_NAME = { run: 'Run', short: 'Short pass', deep: 'Deep pass' };
const { ABILITIES, TIERS, CARDS, STARTERS } = typeof require === 'function' ? require('./cards.js') : root.HC_CARDS;
const { TEAMS } = typeof require === 'function' ? require('./teams.js') : root.HC_TEAMS;
const PAYROLL = 6, KEY_BONUS = 6, OPENING_DRAW = 4, QUARTER_DRAW = 3;
/* Playoff games keep going while tied, up to here. */
const LAST_PLAYOFF_QUARTER = 12;
const REC_SLOTS = ['R0', 'R1', 'R2'];
const SLOTS = {
  QB: ['QB'], RB: ['RB'], OL: ['OL'], REC: REC_SLOTS,
  DL: ['DL0', 'DL1'], LB: ['LB0', 'LB1'], DB: ['DB0', 'DB1'],
};
const DEF_SLOTS = { run: SLOTS.DL, short: SLOTS.LB, deep: SLOTS.DB };
const POINTS = { td: 7, fg: 3, stop: 0, turnover: 0 };

const isOff = c => c.pos === 'QB' || c.pos === 'RB' || c.pos === 'OL' || c.pos === 'REC';
/* deck: a team's or starter deck's key, or a list of card ids. */
function buildDeck(deck) {
  const all = (typeof deck === 'string' ? (TEAMS[deck] || STARTERS[deck]).deck : deck).map(id => ({ ...CARDS[id] }));
  return { off: all.filter(isOff), def: all.filter(c => !isOff(c)) };
}
function shuffle(a, rng) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const walkon = pos => ({ id: 'walkon', name: 'Walk-on', pos, label: pos === 'REC' ? 'WR' : pos, tier: 'walkon', ability: null, cost: 0, power: 1 });

/* team: a rival's key, or { team, deck } for a player's own deck. */
function newSide(team, rng) {
  const own = typeof team === 'object', d = buildDeck(own ? team.deck : team), slots = {};
  for (const [pos, ids] of Object.entries(SLOTS)) ids.forEach(s => { slots[s] = walkon(pos); });
  const s = {
    team: own ? team.team : team, offDeck: shuffle(d.off, rng), defDeck: shuffle(d.def, rng), hand: [], money: 0,
    slots, routes: { R0: 'short', R1: 'short', R2: 'deep' }, score: 0, attacks: [], boost: 0, audibleUsed: false,
  };
  for (let i = 0; i < OPENING_DRAW; i++) { draw(s, 'off'); draw(s, 'def'); }
  return s;
}
function newGame(a, b, rng = Math.random) {
  const g = { quarter: 1, sides: [newSide(a, rng), newSide(b, rng)] };
  g.sides.forEach(s => { s.money += PAYROLL; });
  return g;
}
function draw(s, which) {
  const c = s[which === 'off' ? 'offDeck' : 'defDeck'].pop();
  if (c) s.hand.push(c);
  return c || null;
}
const has = (s, ability) => Object.values(s.slots).find(c => c.ability === ability);

/* The weakest spot at a position is always the one a new signing takes. */
function slotFor(s, card) {
  return SLOTS[card.pos].reduce((w, id) => (s.slots[id].power < s.slots[w].power ? id : w));
}
function canSign(s, card) { return s.hand.includes(card) && card.cost <= s.money; }
function sign(s, card) {
  if (!canSign(s, card)) return null;
  const slot = slotFor(s, card), old = s.slots[slot];
  s.hand.splice(s.hand.indexOf(card), 1);
  s.money -= card.cost;
  s.slots[slot] = card;
  return { card, slot, old };
}
function undoSign(s, rec) {
  s.slots[rec.slot] = rec.old; s.money += rec.card.cost; s.hand.push(rec.card);
}
/* Both pass lanes keep at least one receiver. Moving the only receiver out of a
   lane swaps in the weaker of the other two. */
function moveReceiver(s, id) {
  const from = s.routes[id], to = from === 'short' ? 'deep' : 'short';
  if (REC_SLOTS.filter(r => s.routes[r] === from).length === 1) {
    const others = REC_SLOTS.filter(r => r !== id);
    const w = others.reduce((a, b) => (s.slots[b].power < s.slots[a].power ? b : a));
    s.routes[w] = from;
  }
  s.routes[id] = to;
}

/* Everything that goes into one matchup, itemised so the screen can show why. */
function matchup(o, d, lane, key, quarter) {
  const off = [], def = [];
  const pass = lane !== 'run';
  if (pass) {
    off.push([o.slots.QB.name, o.slots.QB.power]);
    REC_SLOTS.filter(r => o.routes[r] === lane).forEach(r => off.push([o.slots[r].name, o.slots[r].power]));
  } else ['RB', 'OL'].forEach(k => off.push([o.slots[k].name, o.slots[k].power]));
  DEF_SLOTS[lane].forEach(k => def.push([d.slots[k].name, d.slots[k].power]));

  const ctx = { o, d, lane, key, quarter, pass, hit: key === lane };
  const apply = (side, list, kind) => {
    for (const slot of Object.keys(side.slots)) {
      const c = side.slots[slot], ab = c.ability && ABILITIES[c.ability];
      if (!ab || ab.side !== kind) continue;
      const n = ab.val({ ...ctx, inLane: side.routes[slot] === lane });
      if (n) list.push([ab.name, n, true]);
    }
  };
  if (key === lane) {
    const bell = !pass && has(o, 'bellcow');
    const n = Math.max(0, (bell ? 2 : KEY_BONUS) - (has(o, 'wall') ? 3 : 0));
    if (n) def.push([n < KEY_BONUS ? `Defended it (${ABILITIES[bell ? 'bellcow' : 'wall'].name})` : 'Defended it', n, true]);
  }
  apply(o, off, 'off');
  apply(d, def, 'def');
  if (o.boost) off.push(['Turnover last quarter', o.boost, true]);
  if (lane === 'deep' && has(d, 'shutdown')) {
    const best = Math.max(...REC_SLOTS.filter(r => o.routes[r] === lane).map(r => o.slots[r].power));
    if (best > 1) off.push([ABILITIES.shutdown.name, -Math.floor(best / 2), true]);
  }

  const sum = l => l.reduce((t, x) => t + x[1], 0);
  const offTotal = sum(off), defTotal = sum(def), margin = offTotal - defTotal;
  let result = margin >= 7 ? 'td' : margin >= 1 ? 'fg' : margin <= (has(d, 'hawk') ? -5 : -8) ? 'turnover' : 'stop';
  let note = null;
  if (result === 'td' && lane === 'deep' && has(d, 'nofly')) { result = 'fg'; note = 'nofly'; }
  if (result === 'td' && lane === 'run' && has(d, 'goalwall')) { result = 'fg'; note = 'goalwall'; }
  if (result === 'turnover' && margin > -8) note = 'hawk';
  if (result === 'stop' && lane === 'deep' && has(d, 'pick')) { result = 'turnover'; note = 'pick'; }
  return { lane, key, off, def, offTotal, defTotal, margin, result, note, points: POINTS[result] };
}

/* calls: [{attack, defend}, {attack, defend}] — final, after any audible. */
function playQuarter(g, calls) {
  const drives = [0, 1].map(i => matchup(g.sides[i], g.sides[1 - i], calls[i].attack, calls[1 - i].defend, g.quarter));
  drives.forEach((r, i) => {
    const s = g.sides[i];
    s.score += r.points; s.attacks.push(calls[i].attack); s.boost = 0;
  });
  drives.forEach((r, i) => { if (r.result === 'turnover') g.sides[1 - i].boost = 3; });
  return drives;
}
function isOver(g) {
  const [a, b] = g.sides;
  if (g.quarter < 4) return false;
  return a.score !== b.score || g.quarter >= (g.playoff ? LAST_PLAYOFF_QUARTER : 5);
}
function nextQuarter(g) { g.quarter++; g.sides.forEach(s => { s.money += PAYROLL; }); }

/* ── Bot ─────────────────────────────────────────────────────────────────
   Sees only what a person in its seat would: its own hand, and the other
   lineup as it stood at the last reveal. */
const worth = c => c.power + (c.tier === 'superstar' ? 3 : c.tier === 'star' ? 2 : c.ability ? 1 : 0);

function botDraw(s, rng) {
  // Draw for whichever side of the ball is weaker.
  const str = ks => ks.reduce((t, k) => t + s.slots[k].power, 0);
  for (let i = 0; i < QUARTER_DRAW; i++) {
    const inHand = side => s.hand.filter(c => isOff(c) === (side === 'off')).length;
    const o = str(['QB', 'RB', 'OL', ...REC_SLOTS]) + inHand('off') * 2;
    const d = str(['DL0', 'DL1', 'LB0', 'LB1', 'DB0', 'DB1']) + inHand('def') * 2;
    const w = o === d ? (rng() < .5 ? 'off' : 'def') : o < d ? 'off' : 'def';
    if (!draw(s, w)) draw(s, w === 'off' ? 'def' : 'off');
  }
}
function botSign(s) {
  // Best affordable set of signings by total worth added.
  const hand = s.hand.filter(c => worth(c) > Math.min(...SLOTS[c.pos].map(k => worth(s.slots[k]))))
    .sort((a, b) => b.cost - a.cost);
  let best = { v: 0, set: [] };
  const base = {};
  for (const [p, ids] of Object.entries(SLOTS)) base[p] = ids.map(k => worth(s.slots[k]));
  const top = (l, n) => l.slice().sort((a, b) => b - a).slice(0, n).reduce((t, x) => t + x, 0);
  (function go(i, money, set) {
    let v = 0;
    for (const p of Object.keys(SLOTS)) {
      const add = set.filter(c => c.pos === p).map(worth);
      if (add.length) v += top(base[p].concat(add), SLOTS[p].length) - top(base[p], SLOTS[p].length);
    }
    if (v > best.v) best = { v, set };
    for (let j = i; j < hand.length; j++) if (hand[j].cost <= money) go(j + 1, money - hand[j].cost, set.concat(hand[j]));
  })(0, s.money, []);
  // Leftover upgrades are caught by the search; sign strongest first.
  best.set.forEach(c => sign(s, c));
}
const VALUE = { td: 7, fg: 3, stop: 0, turnover: -2 };
/* Mixed strategy for one drive by fictitious play over the 3x3 of calls. */
function solve(o, d, quarter, n = 300) {
  const m = LANES.map(a => LANES.map(k => { const r = matchup(o, d, a, k, quarter); return VALUE[r.result] + r.margin * .02; }));
  const ac = [0, 0, 0], kc = [0, 0, 0], av = [0, 0, 0], kv = [0, 0, 0];
  let a = 0, k = 0;
  for (let t = 0; t < n; t++) {
    ac[a]++; kc[k]++;
    for (let i = 0; i < 3; i++) { av[i] += m[i][k]; kv[i] += m[a][i]; }
    a = av.indexOf(Math.max(...av)); k = kv.indexOf(Math.min(...kv));
  }
  let v = 0;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) v += m[i][j] * ac[i] * kc[j] / n / n;
  return { attack: ac.map(x => x / n), defend: kc.map(x => x / n), value: v };
}
function pick(p, rng) { let r = rng(); for (let i = 0; i < 3; i++) if ((r -= p[i]) < 0) return LANES[i]; return LANES[p.indexOf(Math.max(...p))]; }
function botRoutes(s, seen, quarter) {
  let best = null;
  for (let m = 1; m < 7; m++) {
    REC_SLOTS.forEach((r, i) => { s.routes[r] = m >> i & 1 ? 'deep' : 'short'; });
    const v = solve(s, seen, quarter, 60).value;
    if (!best || v > best.v + 1e-9) best = { v, r: { ...s.routes } };
  }
  s.routes = best.r;
}
function botSetup(s, seen, quarter) { botSign(s); botRoutes(s, seen, quarter); }
function botCalls(s, opp, quarter, rng) {
  return { attack: pick(solve(s, opp, quarter).attack, rng), defend: pick(solve(opp, s, quarter).defend, rng) };
}
function canAudible(s) { return !s.audibleUsed && !!has(s, 'audible'); }
function botAudible(s, opp, attack, key, quarter) {
  if (!canAudible(s)) return attack;
  const val = l => VALUE[matchup(s, opp, l, key, quarter).result];
  const best = LANES.reduce((b, l) => (val(l) > val(b) ? l : b), attack);
  if (val(best) - val(attack) >= 3) { s.audibleUsed = true; return best; }
  return attack;
}
/* A whole game between two bots; returns the score. */
function autoplay(a, b, rng = Math.random, playoff = false) {
  const g = newGame(a, b, rng);
  g.playoff = playoff;
  for (;;) {
    const seen = g.sides.map(snapshot);
    g.sides.forEach((s, i) => { if (g.quarter > 1) botDraw(s, rng); botSetup(s, seen[1 - i], g.quarter); });
    const calls = g.sides.map((s, i) => botCalls(s, g.sides[1 - i], g.quarter, rng));
    playQuarter(g, calls.map((c, i) => ({ ...c, attack: botAudible(g.sides[i], g.sides[1 - i], c.attack, calls[1 - i].defend, g.quarter) })));
    if (isOver(g)) return g.sides.map(s => s.score);
    nextQuarter(g);
  }
}
const snapshot = s => ({ ...s, slots: { ...s.slots }, routes: { ...s.routes }, attacks: s.attacks.slice(), hand: [] });

const HC = { LANES, LANE_NAME, TIERS, ABILITIES, CARDS, STARTERS, TEAMS, isOff, SLOTS, REC_SLOTS, DEF_SLOTS, QUARTER_DRAW, KEY_BONUS,
  buildDeck, newGame, draw, has, slotFor, canSign, sign, undoSign, moveReceiver, matchup, playQuarter, isOver, nextQuarter,
  botDraw, botSetup, botSign, botRoutes, botCalls, botAudible, canAudible, autoplay, snapshot, solve };
if (typeof module !== 'undefined' && module.exports) module.exports = HC; else root.HC = HC;
})(this);
