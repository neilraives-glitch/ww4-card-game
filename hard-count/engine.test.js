/* node --test hard-count/ */
const test = require('node:test'), assert = require('node:assert');
const HC = require('./engine.js');
const card = (pos, power, ability = null, tier = 'starter') => ({ id: pos + power, name: pos, pos, power, ability, tier, cost: 2 });
function sides() { const g = HC.newGame('anvils', 'comets', () => .4); return [g, ...g.sides]; }

test('decks: 15 + 15, unique names, 2 superstars and 5 stars at most', () => {
  const names = [];
  for (const t of Object.keys(HC.TEAMS)) {
    const d = HC.buildDeck(t), all = d.off.concat(d.def);
    assert.equal(d.off.length, 15); assert.equal(d.def.length, 15);
    assert.equal(all.filter(c => c.tier === 'superstar').length, 2);
    assert.equal(all.filter(c => c.tier === 'star').length, 5);
    all.forEach(c => { assert.equal(!!c.ability, c.cost >= 4); if (c.ability) assert.ok(HC.ABILITIES[c.ability]); names.push(c.name); });
  }
  assert.equal(new Set(names).size, 60);
});
test('opening: 4 cards from each deck, $6M, 12 walk-ons', () => {
  const [, a] = sides();
  assert.equal(a.hand.length, 8); assert.equal(a.money, 6);
  assert.equal(Object.values(a.slots).filter(c => c.tier === 'walkon').length, 12);
});
test('signing costs money, takes the weakest spot, and undo restores it all', () => {
  const [, a] = sides(); a.slots.DL0 = card('DL', 4);
  const c = card('DL', 2); a.hand = [c];
  const rec = HC.sign(a, c);
  assert.equal(rec.slot, 'DL1'); assert.equal(a.money, 4);
  HC.undoSign(a, rec);
  assert.equal(a.money, 6); assert.deepEqual(a.hand, [c]); assert.equal(a.slots.DL1.tier, 'walkon');
  a.money = 1; assert.equal(HC.sign(a, c), null);
});
test('both pass lanes always keep a receiver', () => {
  const [, a] = sides();
  for (const id of ['R2', 'R0', 'R1', 'R1', 'R2', 'R0', 'R0']) {
    const was = a.routes[id]; HC.moveReceiver(a, id);
    assert.notEqual(a.routes[id], was);
    assert.equal(new Set(Object.values(a.routes)).size, 2);
  }
});
test('margins: +7 touchdown, +1 field goal, tie is a stop, -8 turnover', () => {
  const [, a, b] = sides(); b.slots.DL0 = card('DL', 5); b.slots.DL1 = card('DL', 5);
  const at = rb => { a.slots.RB = card('RB', rb - 1); return HC.matchup(a, b, 'run', 'deep', 1).result; };
  assert.deepEqual([17, 16, 11, 10, 3, 2].map(at), ['td', 'fg', 'fg', 'stop', 'stop', 'turnover']);
});
test('abilities change the numbers as their text says', () => {
  const [, a, b] = sides();
  const m = (l, k = null, q = 1) => HC.matchup(a, b, l, k, q);
  const delta = (slot, c, side, f) => { const old = side.slots[slot], x = f(); side.slots[slot] = { ...old, ability: c }; const y = f(); side.slots[slot] = old; return y - x; };
  const mg = (l, k, q) => () => m(l, k, q).margin;
  assert.equal(delta('OL', 'protect', a, mg('deep')), 2);
  assert.equal(delta('R2', 'deep', a, mg('deep')), 3);
  assert.equal(delta('R0', 'deep', a, mg('short')), 0);
  assert.equal(delta('R0', 'valve', a, mg('short', 'short')), 4);
  assert.equal(delta('R0', 'valve', a, mg('short', 'run')), 0);
  assert.equal(delta('R0', 'clutch', a, mg('short', null, 4)), 4);
  assert.equal(delta('R0', 'clutch', a, mg('short', null, 3)), 0);
  assert.equal(delta('RB', 'bellcow', a, mg('run', 'run')), 4);
  assert.equal(delta('DL0', 'rush', b, mg('short')), -3);
  assert.equal(delta('DL0', 'stuff', b, mg('run', 'run')), -3);
  assert.equal(delta('LB0', 'roam', b, mg('deep')), -3);
  assert.equal(delta('LB0', 'roam', b, mg('short')), 0);
  a.slots.R2 = card('REC', 7); assert.equal(delta('DB0', 'shutdown', b, mg('deep')), -3);
  a.attacks = ['run', 'run'];
  assert.equal(delta('OL', 'wear', a, mg('run')), 2);
  assert.equal(delta('QB', 'action', a, mg('short')), 5);
  a.attacks = ['run', 'deep']; assert.equal(delta('QB', 'action', a, mg('short')), 0);
  a.slots.R2 = card('REC', 20); assert.equal(m('deep').result, 'td');
  b.slots.DB0 = card('DB', 1, 'nofly'); assert.equal(m('deep').result, 'fg');
  a.slots.R2 = card('REC', 1); b.slots.DL0 = card('DL', 6); assert.equal(m('run').margin, -5);
  assert.equal(m('run').result, 'stop'); b.slots.LB0 = card('LB', 1, 'hawk'); assert.equal(m('run').result, 'turnover');
});
test('a turnover gives the other team +3 next quarter, once', () => {
  const [g, a, b] = sides(); b.slots.DL0 = card('DL', 20);
  HC.playQuarter(g, [{ attack: 'run', defend: 'run' }, { attack: 'run', defend: 'deep' }]);
  assert.equal(b.boost, 3); HC.nextQuarter(g);
  HC.playQuarter(g, [{ attack: 'deep', defend: 'run' }, { attack: 'run', defend: 'deep' }]);
  assert.equal(b.boost, 0); assert.equal(a.money, 12);
});
test('one overtime at most', () => {
  const [g, a] = sides(); g.quarter = 4; assert.equal(HC.isOver(g), false);
  g.quarter = 5; assert.equal(HC.isOver(g), true);
  g.quarter = 4; a.score = 3; assert.equal(HC.isOver(g), true);
});
