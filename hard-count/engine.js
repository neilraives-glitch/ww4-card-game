/* Hard Count — rules engine. No DOM, no dice.
   The only randomness is shuffling the two decks, plus the bot varying its own
   secret calls so it can't be memorised. Loaded as a classic script by
   index.html and via require() by the tests. */
(function (root) {
'use strict';

const LANES = ['run', 'short', 'deep'];
const LANE_NAME = { run: 'Run', short: 'Short pass', deep: 'Deep pass' };
const TIERS = {
  walkon:    { name: 'Walk-on',     cost: 0, power: 1 },
  role:      { name: 'Role player', cost: 1, power: 2 },
  starter:   { name: 'Starter',     cost: 2, power: 4 },
  star:      { name: 'Star',        cost: 4, power: 7 },
  superstar: { name: 'Superstar',   cost: 6, power: 10 },
};
const PAYROLL = 6, KEY_BONUS = 6, OPENING_DRAW = 4, QUARTER_DRAW = 3;
const REC_SLOTS = ['R0', 'R1', 'R2'];
const SLOTS = {
  QB: ['QB'], RB: ['RB'], OL: ['OL'], REC: REC_SLOTS,
  DL: ['DL0', 'DL1'], LB: ['LB0', 'LB1'], DB: ['DB0', 'DB1'],
};
const DEF_SLOTS = { run: SLOTS.DL, short: SLOTS.LB, deep: SLOTS.DB };
const POINTS = { td: 7, fg: 3, stop: 0, turnover: 0 };

const ABILITIES = {
  audible:   { name: 'Audible',       text: 'Once a game, see their defense, then switch your attack.' },
  nofly:     { name: 'No-fly zone',   text: 'Deep touchdowns against you become field goals.' },
  deep:      { name: 'Deep threat',   text: '+3 when you attack deep with him in the deep lane.' },
  valve:     { name: 'Safety valve',  text: '+4 on a short attack they defended, if he is in the short lane.' },
  protect:   { name: 'Clean pocket',  text: '+2 on every pass attack.' },
  rush:      { name: 'Pass rush',     text: '+3 on defense against every pass.' },
  shutdown:  { name: 'Shutdown',      text: 'Halves the best receiver in their deep lane.' },
  bellcow:   { name: 'Bell cow',      text: 'Defending the run against you adds only +2, not +6.' },
  roam:      { name: 'Sideline to sideline', text: 'Also adds +3 against the run and the deep pass.' },
  action:    { name: 'Play action',   text: '+5 on a pass if you attacked with the run last quarter.' },
  wear:      { name: 'Wear them down', text: '+1 on runs for each earlier quarter you attacked with the run.' },
  stuff:     { name: 'Run stuffer',   text: '+3 more when you defend the run and they run.' },
  hawk:      { name: 'Ball hawk',     text: 'Losing a drive by 5 or more is a turnover, not just 8.' },
  clutch:    { name: 'Clutch',        text: '+4 from the 4th quarter on, when you attack his lane.' },
};

/* Decks: tier:Name[:pos label][:ability]. 15 offense and 15 defense each,
   2 superstars and 5 stars across the 30. */
const TEAMS = {
  anvils: {
    name: 'Dayton Anvils', city: 'Dayton', short: 'DAY', style: 'Run-first',
    blurb: 'Pound the run, then burn them with play action.',
    roster: {
      QB: ['star:Wendell Okafor-Lane::action', 'starter:Cy Brannock', 'role:Teddy Voss'],
      RB: ['superstar:Boone Tarkington::bellcow', 'starter:Ozzie Funderburk', 'role:Lamar Pyle'],
      OL: ['star:Gus Halvorsen::wear', 'starter:Big Mike Szymko', 'role:Dell Rucker'],
      REC: ['star:Quincy Adebayo-Reed:WR:clutch', 'starter:Hollis Crane:TE', 'starter:Marv Delacroix:WR',
            'starter:Tobias Finch:WR', 'role:Eli Stubbs:TE', 'role:Jory Pike:WR'],
      DL: ['star:Moses Ironwood::stuff', 'starter:Dutch Kowalczyk', 'starter:Reggie Slade', 'role:Hank Umber', 'role:Tiny Vasquez'],
      LB: ['superstar:Solomon Crowe::roam', 'star:Rafe Castellano::hawk', 'starter:Curtis Bly', 'starter:Nate Okonjo', 'role:Wes Garrity'],
      DB: ['starter:Percy Langdon', 'starter:Andre Mott', 'starter:Kip Renner', 'role:Luther Sayles', 'role:Bo Whitlow'],
    },
  },
  comets: {
    name: 'Reno Comets', city: 'Reno', short: 'REN', style: 'Pass-first',
    blurb: 'Spread them out, then change the play at the line.',
    roster: {
      QB: ['superstar:Dash Montclair::audible', 'starter:Perry Nakai', 'role:Lyle Amstutz'],
      RB: ['starter:Deuce Fairweather', 'starter:Milo Bassett', 'role:Grady Tull'],
      OL: ['star:Anders Lindqvist::protect', 'starter:Otis Bramble', 'role:Fitz Moreau'],
      REC: ['star:Jet Valentine:WR:deep', 'star:Roman Achterberg:TE:valve', 'starter:Silas Quill:WR',
            'starter:Dex Romero:WR', 'role:Theo Banks-Ivey:WR', 'role:Cal Dunphy:TE'],
      DL: ['star:Viktor Strand::rush', 'starter:Leon Tupou', 'starter:Barrett Knox', 'role:Skip Ferraro', 'role:Ike Mendel'],
      LB: ['starter:Corey Vance-Hill', 'starter:Emmett Rusk', 'starter:Jonah Tills', 'role:Pat Oduya', 'role:Rudy Marsh'],
      DB: ['superstar:Isaiah Nightingale::nofly', 'star:Trey Lockhart::shutdown', 'starter:Donovan Ames', 'starter:Zeke Purcell', 'role:Vince Tallow'],
    },
  },
};

function buildDeck(teamId) {
  const off = [], def = [];
  for (const [pos, list] of Object.entries(TEAMS[teamId].roster)) list.forEach((s, i) => {
    const [tier, name, label, ability] = s.split(':');
    (SLOTS[pos] && 'QB RB OL REC'.includes(pos) ? off : def).push({
      id: `${teamId}-${pos}-${i}`, name, pos, label: label || pos, tier, ability: ability || null,
      cost: TIERS[tier].cost, power: TIERS[tier].power,
    });
  });
  return { off, def };
}
function shuffle(a, rng) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const walkon = pos => ({ id: 'walkon', name: 'Walk-on', pos, label: pos === 'REC' ? 'WR' : pos, tier: 'walkon', ability: null, cost: 0, power: 1 });

function newSide(teamId, rng) {
  const d = buildDeck(teamId), slots = {};
  for (const [pos, ids] of Object.entries(SLOTS)) ids.forEach(s => { slots[s] = walkon(pos); });
  const s = {
    team: teamId, offDeck: shuffle(d.off, rng), defDeck: shuffle(d.def, rng), hand: [], money: 0,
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

  const add = (list, ab, n) => list.push([ABILITIES[ab].name, n, true]);
  const inLane = ab => REC_SLOTS.some(r => o.slots[r].ability === ab && o.routes[r] === lane);
  if (pass && has(o, 'protect')) add(off, 'protect', 2);
  if (pass && has(o, 'action') && o.attacks[o.attacks.length - 1] === 'run') add(off, 'action', 5);
  if (lane === 'deep' && inLane('deep')) add(off, 'deep', 3);
  if (lane === 'short' && key === lane && inLane('valve')) add(off, 'valve', 4);
  if (quarter >= 4 && inLane('clutch')) add(off, 'clutch', 4);
  if (!pass && has(o, 'wear')) {
    const n = o.attacks.filter(a => a === 'run').length;
    if (n) add(off, 'wear', n);
  }
  if (o.boost) off.push(['Turnover last quarter', o.boost, true]);

  if (key === lane) {
    const bell = !pass && has(o, 'bellcow');
    def.push([bell ? 'Defended it (Bell cow)' : 'Defended it', bell ? 2 : KEY_BONUS, true]);
    if (!pass && has(d, 'stuff')) add(def, 'stuff', 3);
  }
  if (pass && has(d, 'rush')) add(def, 'rush', 3);
  if (lane !== 'short' && has(d, 'roam')) add(def, 'roam', 3);
  if (lane === 'deep' && has(d, 'shutdown')) {
    const best = Math.max(...REC_SLOTS.filter(r => o.routes[r] === lane).map(r => o.slots[r].power));
    if (best > 1) add(off, 'shutdown', -Math.floor(best / 2));
  }

  const sum = l => l.reduce((t, x) => t + x[1], 0);
  const offTotal = sum(off), defTotal = sum(def), margin = offTotal - defTotal;
  let result = margin >= 7 ? 'td' : margin >= 1 ? 'fg' : margin <= (has(d, 'hawk') ? -5 : -8) ? 'turnover' : 'stop';
  let note = null;
  if (result === 'td' && lane === 'deep' && has(d, 'nofly')) { result = 'fg'; note = 'nofly'; }
  if (result === 'turnover' && margin > -8) note = 'hawk';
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
  return g.quarter >= 5 || (g.quarter === 4 && a.score !== b.score);
}
function nextQuarter(g) { g.quarter++; g.sides.forEach(s => { s.money += PAYROLL; }); }

/* ── Bot ─────────────────────────────────────────────────────────────────
   Sees only what a person in its seat would: its own hand, and the other
   lineup as it stood at the last reveal. */
const worth = c => c.power + (c.tier === 'superstar' ? 3 : c.tier === 'star' ? 2 : 0);

function botDraw(s, rng) {
  // Draw for whichever side of the ball is weaker.
  const str = ks => ks.reduce((t, k) => t + s.slots[k].power, 0);
  for (let i = 0; i < QUARTER_DRAW; i++) {
    const inHand = side => s.hand.filter(c => ('QB RB OL REC'.includes(c.pos)) === (side === 'off')).length;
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
const snapshot = s => ({ ...s, slots: { ...s.slots }, routes: { ...s.routes }, attacks: s.attacks.slice(), hand: [] });

const HC = { LANES, LANE_NAME, TIERS, ABILITIES, TEAMS, SLOTS, REC_SLOTS, DEF_SLOTS, QUARTER_DRAW, KEY_BONUS,
  buildDeck, newGame, draw, has, slotFor, canSign, sign, undoSign, moveReceiver, matchup, playQuarter, isOver, nextQuarter,
  botDraw, botSetup, botSign, botRoutes, botCalls, botAudible, canAudible, snapshot, solve };
if (typeof module !== 'undefined' && module.exports) module.exports = HC; else root.HC = HC;
})(this);
