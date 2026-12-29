/* node --test hard-count/profile.test.js */
const test = require('node:test'), assert = require('node:assert');
const HC = require('./engine.js'), HP = require('./profile.js');
const fresh = () => HP.newProfile('anvils', { name: 'Home team', color: 'teal' });
const game = (a, b, drives = [], rival = 'dc-defenders') => ({ rival, score: [a, b], drives });

test('a new club owns one starter deck that is ready to play', () => {
  for (const s of ['anvils', 'comets']) { const p = HP.newProfile(s, {}); assert.equal(p.owned.length, 30); assert.deepEqual(HP.problems(p.decks[0].cards), []); }
});
test('buying takes the listed price once, never goal cards or without the coins', () => {
  const p = fresh(); p.coins = 650;
  assert.ok(HP.buy(p, 'lucian-frost')); assert.equal(p.coins, 50);
  assert.equal(HP.buy(p, 'lucian-frost'), false); assert.equal(HP.buy(p, 'jet-valentine'), false);
  assert.ok(HP.buy(p, 'cy-brannock') === false && HP.buy(p, 'perry-nakai')); assert.equal(p.coins, 0);
  p.coins = 9999; assert.equal(HP.buy(p, 'august-rainier'), false); assert.equal(p.coins, 9999);
});
test('every card can be had: bought, earned by a goal, or in a starter deck', () => {
  assert.equal(new Set(HP.GOALS.map(g => g.card)).size, HP.GOALS.length);
  HP.GOALS.forEach(g => { assert.ok(HC.CARDS[g.card]); for (const s of ['anvils', 'comets']) assert.ok(!HC.STARTERS[s].deck.includes(g.card)); });
  Object.values(HC.CARDS).forEach(c => assert.ok(HP.goalFor(c.id) || HP.price(c.id) > 0));
});
test('deck rules', () => {
  const d = HC.STARTERS.anvils.deck.slice();
  assert.match(HP.blocked(d, 'jet-valentine'), /full/);
  const d2 = d.filter(id => id !== 'cy-brannock' && id !== 'teddy-voss' && id !== 'wendell-okafor-lane');
  assert.deepEqual(HP.problems(d2), ['Add 3 on offense', 'Needs 1 QB']);
  assert.match(HP.blocked(d2, 'dash-montclair'), /2 superstars/);
  assert.equal(HP.blocked(d2, 'jet-valentine'), null);
});
test('autofill always completes a legal deck and keeps what was there', () => {
  const p = fresh();
  assert.deepEqual(HP.problems(HP.autofill([], p.owned)), []);
  const all = Object.keys(HC.CARDS), keep = ['lyle-amstutz', 'bo-whitlow'], full = HP.autofill(keep, all);
  assert.deepEqual(HP.problems(full), []); keep.forEach(id => assert.ok(full.includes(id)));
});
test('rewards: pay, first-win bonus once, goals once', () => {
  const p = fresh();
  let r = HP.finishGame(p, game(14, 3, [{ mine: true, lane: 'run', result: 'td' }, { mine: false, lane: 'deep', result: 'stop' }]));
  assert.equal(r.coins, 200); assert.deepEqual(r.goals, ['first-win', 'blowout']);
  assert.ok(p.owned.includes('kit-sorensen')); assert.equal(p.stats.runTd, 1); assert.equal(p.stats.stops, 1);
  r = HP.finishGame(p, game(7, 3)); assert.equal(r.coins, 100); assert.deepEqual(r.goals, []);
  assert.equal(HP.finishGame(p, game(3, 3)).coins, 75); assert.equal(HP.finishGame(p, game(0, 3)).coins, 50);
  assert.equal(p.coins, 425); assert.equal(p.owned.length, 32);
  ['seattle-dragons', 'orlando-storm', 'arizona-vipers', 'michigan-panthers'].forEach(t => HP.finishGame(p, game(3, 0, [], t)));
  assert.ok(!p.goals.includes('rivals'));
  assert.deepEqual(HP.finishGame(p, game(3, 0, [], 'dallas-renegades')).goals, ['rivals']);
});
test('loading survives junk and drops unknown cards', () => {
  for (const x of [null, 3, {}, { v: 1, owned: [], decks: [] }, { v: 9 }]) assert.equal(HP.load(x), null);
  const p = fresh(); p.owned.push('nobody', 'toString'); p.decks[0].cards.push('nobody', 'jet-valentine'); p.deck = 7; p.coins = 'abc';
  const q = HP.load(JSON.parse(JSON.stringify(p)));
  assert.equal(q.owned.length, 30); assert.equal(q.decks[0].cards.length, 30); assert.equal(q.deck, 0); assert.equal(q.coins, 0);
});
test('a club saved with the old placeholder rivals keeps its season, wins and history', () => {
  const old = JSON.parse(JSON.stringify(fresh())); delete old.met;
  const o = ['anvils', 'comets', 'sawyers', 'foghorns', 'riptide', 'furies', 'mirage'];
  const weeks = o.map((_, w) => { const at = k => o[(w + k + 7) % 7]; return [['me', at(0)], [at(1), at(-1)], [at(2), at(-2)], [at(3), at(-3)]]; });
  old.season = { n: 2, stage: 'regular', weeks, scores: [[[7, 3], [3, 0], [3, 0], [3, 0]]], seeds: [], semis: [], final: null, champion: null };
  old.stats.beaten = { anvils: 2, mirage: 1 }; old.history = [{ n: 1, w: 3, l: 4, t: 0, finish: 'missed', champion: 'mirage' }]; old.club.name = 'mirage';
  const p = HP.load(old);
  assert.equal(p.season.scores.length, 1); assert.equal(p.season.weeks[0][0][1], 'michigan-panthers'); assert.equal(HP.seasonKey(p), '2-1');
  assert.deepEqual(p.stats.beaten, { 'michigan-panthers': 2, 'dallas-renegades': 1 }); assert.equal(p.history[0].champion, 'dallas-renegades'); assert.equal(p.club.name, 'mirage'); assert.equal(p.club.team, null);
});
test('choosing a team', () => {
  const p = HP.newProfile('comets', { team: 'dc-defenders' });
  assert.equal(HP.load(JSON.parse(JSON.stringify(p))).club.team, 'dc-defenders');
  HP.startSeason(p); const r = p.season.weeks[0][0][1];
  assert.ok(HP.teamBusy(p, r)); assert.ok(!HP.teamBusy(p, 'dc-defenders'));
});
