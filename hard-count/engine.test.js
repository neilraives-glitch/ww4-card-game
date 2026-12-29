/* node --test hard-count/ */
const test = require('node:test'), assert = require('node:assert');
const HC = require('./engine.js'), HP = require('./profile.js');
const card = (pos, power, ability = null, tier = 'starter') => ({ id: pos + power, name: pos, pos, power, ability, tier, cost: 2 });
function sides() { const g = HC.newGame('anvils', 'comets', () => .4); return [g, ...g.sides]; }

test('catalogue: 103 unique cards, every ability real and used once', () => {
  const all = Object.values(HC.CARDS), used = all.map(c => c.ability).filter(Boolean);
  assert.equal(all.length, 103);
  assert.deepEqual([...used].sort(), Object.keys(HC.ABILITIES).sort());
  all.filter(c => c.cost >= 4).forEach(c => assert.ok(c.ability));
});
test('all 24 team decks and both starter decks are legal', () => {
  assert.equal(Object.keys(HC.TEAMS).length, 24);
  for (const [k, t] of Object.entries({ ...HC.TEAMS, ...HC.STARTERS })) {
    assert.equal(new Set(t.deck).size, 30, k); t.deck.forEach(id => assert.ok(HC.CARDS[id], id));
    assert.deepEqual(HP.problems(t.deck), [], k);
  }
});
test('teams: ranked once each, eight to a level, and white text is readable on every color', () => {
  const { RANKS } = require('./teams.js');
  assert.deepEqual([...RANKS].sort(), Object.keys(HC.TEAMS).sort());
  for (const l of [0, 1, 2]) assert.equal(Object.values(HC.TEAMS).filter(t => t.level === l).length, 8);
  for (const t of Object.values(HC.TEAMS)) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(t.color.slice(i, i + 2), 16) / 255).map(v => (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4));
    assert.ok(1.05 / (.2126 * r + .7152 * g + .0722 * b + .05) >= 4.5, t.id);
    assert.ok(!t.deck.some(c => ['jericho-vance', 'obadiah-cross', 'dominic-shaw'].includes(c)), t.id);
  }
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
  // collectible cards
  for (const [slot, ab, lane, key, q, n] of [
    ['QB', 'general', 'run', 'deep', 1, 2], ['QB', 'general', 'run', 'run', 1, 0], ['QB', 'gunsling', 'deep', null, 1, 5], ['QB', 'gunsling', 'short', null, 1, -2],
    ['QB', 'manager', 'deep', null, 2, 2], ['QB', 'manager', 'deep', null, 3, 0], ['QB', 'relief', 'short', null, 4, 4], ['QB', 'relief', 'short', null, 3, 0],
    ['RB', 'homerun', 'run', 'deep', 1, 4], ['RB', 'homerun', 'run', 'run', 1, 0], ['RB', 'thirddown', 'short', null, 1, 2], ['RB', 'changeup', 'run', null, 1, 2],
    ['RB', 'goalline', 'run', 'run', 1, 3], ['OL', 'wall', 'deep', 'deep', 1, 3], ['OL', 'wall', 'deep', 'run', 1, 0], ['OL', 'pull', 'run', null, 1, 1],
    ['OL', 'cadence', 'short', 'short', 1, 2], ['OL', 'opening', 'run', null, 2, 2], ['OL', 'opening', 'run', null, 3, 0],
    ['R0', 'unguard', 'short', 'short', 1, 4], ['R0', 'unguard', 'deep', 'deep', 1, 0], ['R0', 'decoy', 'deep', null, 1, 4], ['R0', 'decoy', 'short', null, 1, 0], ['R0', 'decoy', 'run', null, 1, 0],
    ['R0', 'lead', 'run', null, 1, 4], ['R0', 'slant', 'short', null, 1, 2], ['R2', 'goroute', 'deep', null, 1, 2], ['R2', 'seal', 'run', null, 1, 2],
    ['R0', 'returner', 'short', null, 1, 3], ['R0', 'returner', 'short', null, 2, 0], ['R0', 'chip', 'deep', null, 1, 1],
    ['R0', 'mismatch', 'short', null, 1, 2], ['R2', 'mismatch', 'deep', null, 1, 2], ['R0', 'mismatch', 'deep', null, 1, 0], ['RB', 'dual', 'short', null, 1, 4], ['RB', 'dual', 'deep', null, 1, 0],
  ]) assert.equal(delta(slot, ab, a, mg(lane, key, q)), n, ab);
  for (const [slot, ab, lane, key, q, n] of [
    ['DL0', 'bullrush', 'deep', null, 1, 4], ['DL0', 'edge', 'deep', 'deep', 1, 3], ['DL0', 'edge', 'deep', 'run', 1, 0], ['DL0', 'gap', 'run', 'deep', 1, 3], ['DL0', 'gap', 'run', 'run', 1, 0],
    ['DL0', 'batted', 'short', null, 1, 2], ['DL0', 'rotation', 'run', null, 4, 2], ['LB0', 'signal', 'run', 'run', 1, 3], ['LB0', 'disguise', 'run', 'deep', 1, 3], ['LB0', 'disguise', 'run', 'run', 1, 0],
    ['LB0', 'thump', 'run', null, 1, 2], ['LB0', 'hook', 'deep', null, 1, 2], ['LB0', 'tackler', 'run', null, 3, 2], ['LB0', 'tackler', 'run', null, 2, 0], ['LB0', 'film', 'run', null, 1, 0],
    ['LB0', 'comeback', 'run', null, 1, 0], ['DB0', 'robber', 'short', null, 1, 4], ['DB0', 'slot', 'short', null, 1, 2], ['DB0', 'help', 'deep', 'run', 1, 3], ['DB0', 'help', 'deep', 'deep', 1, 0],
    ['LB0', 'captain', 'run', null, 1, 2], ['LB0', 'captain', 'deep', 'deep', 1, 2], ['DB0', 'support', 'run', null, 1, 2], ['DB0', 'nickel', 'deep', null, 1, 1], ['DB0', 'dime', 'deep', null, 4, 3],
  ]) assert.equal(delta(slot, ab, b, mg(lane, key, q)), -n || 0, ab);
  a.score = 3; assert.equal(delta('LB0', 'comeback', b, mg('run')), -3); a.score = 0;
  a.attacks = ['deep']; assert.equal(delta('LB0', 'film', b, mg('deep')), -3); assert.equal(delta('LB0', 'film', b, mg('run')), 0); a.attacks = [];
  a.slots.RB = card('RB', 20); assert.equal(m('run').result, 'td');
  b.slots.DL0 = card('DL', 1, 'goalwall'); assert.equal(m('run').result, 'fg'); a.slots.RB = card('RB', 1);
  b.slots.DB0 = card('DB', 4); assert.equal(m('deep').result, 'stop');
  b.slots.DB0 = card('DB', 4, 'pick'); assert.equal(m('deep').result, 'turnover'); b.slots.DB0 = card('DB', 1); b.slots.DL0 = card('DL', 1);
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
  a.score = 0; g.playoff = true; g.quarter = 5; assert.equal(HC.isOver(g), false);
  g.quarter = 12; assert.equal(HC.isOver(g), true); g.quarter = 6; a.score = 3; assert.equal(HC.isOver(g), true);
});
