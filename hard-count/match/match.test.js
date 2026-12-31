/* node --test hard-count/match/match.test.js */
const test = require('node:test'), assert = require('node:assert');
const HM = require('./engine.js'), SIM = require('./simulate.js');
const { PLAYS, PLAYERS, TEAMS, SLOTS } = HM;
const game = () => { const g = HM.newGame('panthers', 'roughnecks', SIM.seeded(4)); g.phase = 'play'; return g; };
const run = { lane: 'run', who: 'RB', card: null }, bal = { stack: null, card: null };
test('teams: 30 players, 15 plays, every spot can be filled', () => {
  for (const t of Object.values(TEAMS)) {
    assert.equal(new Set(t.roster).size, 30); assert.equal(t.book.length, 15); assert.ok(t.book.every(p => PLAYS[p]));
    for (const [pos, l] of Object.entries(SLOTS)) assert.ok(t.roster.filter(id => PLAYERS[id].pos === pos).length >= l.length);
  }
});
test('stacking adds 6, tires the pair, and they recover after a snap off', () => {
  const g = game(), a = HM.resolve(g, run, { stack: 'run', card: null }), b = HM.resolve(g, run, { stack: 'short', card: null });
  assert.equal(b.margin - a.margin, 6);
  HM.finishSnap(g, a); assert.deepEqual(g.sides[1].tired, { DL0: true, DL1: true }); assert.deepEqual(g.sides[0].tired, { RB: true });
  HM.finishSnap(g, HM.resolve(g, { lane: 'short', who: 'R0', card: null }, bal)); assert.deepEqual(g.sides[1].tired, {}); assert.deepEqual(g.sides[0].tired, { R0: true });
});
test('hurry-up keeps tired players tired', () => {
  const g = game(); g.sides[1].tired = { DB0: true };
  HM.finishSnap(g, HM.resolve(g, { ...run, card: 'hurry' }, bal)); assert.ok(g.sides[1].tired.DB0);
});
test('answers: audible, shift, max protect and checkdown', () => {
  const g = game(), deep = { lane: 'deep', who: 'R0', card: null }, d = { stack: 'deep', card: 'blitz' };
  const aud = HM.resolve(g, deep, d, [{ side: 'off', card: 'audible', lane: 'run', who: 'RB' }]);
  assert.equal(aud.lane, 'run'); assert.ok(!aud.def.some(x => x[0] === 'Stacked it')); assert.ok(aud.def.some(x => x[0] === 'Blitz' && x[1] === -3));
  const shifted = HM.resolve(g, deep, d, [{ side: 'off', card: 'audible', lane: 'run', who: 'RB' }, { side: 'def', card: 'shift' }]);
  assert.ok(shifted.def.some(x => x[0] === 'Stacked it'));
  assert.ok(!HM.resolve(g, deep, d, [{ side: 'off', card: 'protect' }]).def.some(x => x[0] === 'Blitz'));
  const c = HM.resolve(g, deep, d, [{ side: 'off', card: 'check' }]); assert.equal(c.yards, 6); assert.equal(c.pick, false);
});
test('downs, kicks and punts', () => {
  const g = game(); g.ball = 64; assert.ok(!HM.canKick(g)); g.ball = 65; assert.ok(HM.canKick(g));
  HM.kick(g); assert.equal(g.sides[0].score, 3); assert.equal(g.off, 1); assert.equal(g.ball, 30);
  HM.punt(g); assert.equal(g.off, 0); assert.equal(g.ball, 30);
  g.down = 4; g.togo = 20; HM.finishSnap(g, { ...HM.resolve(g, run, bal), yards: 5 }); assert.equal(g.off, 1); assert.equal(g.ball, 65);
});
test('the bot never reads your hand: same call when your cards are swapped for others it cannot see', () => {
  const g = game(), h = JSON.parse(JSON.stringify(g)), you = h.sides[1], all = you.plays.concat(you.book);
  you.plays = all.slice(-6); you.book = all.slice(0, -6); [you.hand, you.defDeck] = [[], you.defDeck.concat(you.hand)];
  for (let n = 0; n < 40; n++) assert.deepEqual(HM.botCall(g, 0, SIM.seeded(n)), HM.botCall(h, 0, SIM.seeded(n)));
});
test('200 games finish; money and spots stay legal; state survives saving', () => {
  const rng = SIM.seeded(2), st = { ev: {}, lane: {}, stack: {}, yd: {}, cards: 0, answers: 0, snaps: 0, left: 0 };
  let ties = 0;
  const check = { ...SIM.smart, call: (g, i, r) => { assert.deepEqual(JSON.parse(JSON.stringify(g)), g); for (const s of g.sides) { assert.ok(s.money >= 0); for (const [k, id] of Object.entries(s.slots)) assert.equal(PLAYERS[id].pos, HM.POS[k]); assert.equal(s.plays.length + s.book.length + s.used.length, 15); } assert.ok(g.ball > 0 && g.ball < 100 && g.togo > 0 && g.down < 5); return HM.botCall(g, i, r); } };
  for (let n = 0; n < 200; n++) { const [a, b] = SIM.play(['panthers', 'roughnecks'], [check, check], rng, st); ties += a === b; }
  assert.ok(ties < 14, String(ties));
});
test('thinking beats always playing the biggest card', () => {
  const rng = SIM.seeded(8), st = { ev: {}, lane: {}, stack: {}, yd: {}, cards: 0, answers: 0, snaps: 0, left: 0 }; let w = 0, l = 0;
  for (let n = 0; n < 300; n++) { const seat = n & 1, sc = SIM.play(n & 2 ? ['panthers', 'roughnecks'] : ['roughnecks', 'panthers'], seat ? [SIM.BOTS['biggest everything'], SIM.smart] : [SIM.smart, SIM.BOTS['biggest everything']], rng, st); w += sc[seat] > sc[1 - seat]; l += sc[seat] < sc[1 - seat]; }
  assert.ok(w > l * 1.6, w + '-' + l);
});
