/* node --test hard-count/season.test.js */
const test = require('node:test'), assert = require('node:assert');
const HC = require('./engine.js'), HS = require('./season.js'), HP = require('./profile.js');
const fresh = () => HP.newProfile('anvils', { name: 'Home team', color: 'teal' });
const RANK = require('./teams.js').RANKS;
const chalk = (a, b) => (RANK.indexOf(a) < RANK.indexOf(b) ? [10, 3] : [3, 10]);
const season = n => HS.newSeason(n, HS.pickRivals(n, null, []));
const G = (a, b) => ({ rival: 'dc-defenders', score: [a, b], drives: [] });
const copy = x => JSON.parse(JSON.stringify(x));

test('schedule: everyone plays every week and meets everyone once', () => {
  for (const n of [1, 2, 3]) {
    const s = season(n), met = new Set();
    s.weeks.forEach(w => { assert.equal(new Set(w.flat()).size, 8); assert.equal(w[0][0], 'me'); w.forEach(g => met.add([...g].sort().join())); });
    assert.equal(met.size, 28);
  }
  assert.equal(HC.TEAMS[season(1).weeks[6][0][1]].level, 2);
});
test('standings: wins, then ties, then point difference', () => {
  const s = season(1);
  HS.advance(s, [7, 7], () => [14, 0]);
  const t = HS.standings(s); assert.deepEqual(t.slice(0, 3).map(r => r.w), [1, 1, 1]); assert.equal(t.slice(3, 5).every(r => r.t === 1), true);
  assert.equal(t.reduce((n, r) => n + r.pf - r.pa, 0), 0);
});
test('unbeaten run: seven wins, semifinal, final, title and every reward once', () => {
  const p = fresh(); assert.ok(HP.startSeason(p)); assert.equal(HP.startSeason(p), false);
  let r;
  for (let i = 0; i < 7; i++) { assert.equal(HP.seasonKey(p), '1-' + i); r = HP.finishSeasonGame(p, G(9, 3), chalk); assert.equal(r.others.length, 3); assert.equal(r.finish, null); }
  assert.equal(p.season.stage, 'semi'); assert.equal(p.season.seeds[0], 'me'); assert.deepEqual(r.goals.sort(), ['perfect', 'playoffs']);
  r = HP.finishSeasonGame(p, G(3, 0), chalk); assert.equal(p.season.stage, 'final'); assert.equal(r.others.length, 1);
  const before = p.coins; r = HP.finishSeasonGame(p, G(3, 0), chalk);
  assert.equal(r.finish, 'champion'); assert.equal(p.coins - before, 700); assert.equal(p.season.champion, 'me'); assert.ok(p.owned.includes('jericho-vance'));
  assert.equal(HP.seasonKey(p), null); assert.deepEqual(p.history, [{ n: 1, w: 7, l: 0, t: 0, finish: 'champion', champion: 'me' }]);
  assert.ok(HP.startSeason(p)); assert.equal(p.season.n, 2);
});
test('missing the playoffs finishes the bracket without you', () => {
  const p = fresh(); HP.startSeason(p); let r;
  for (let i = 0; i < 7; i++) r = HP.finishSeasonGame(p, G(0, 7), chalk);
  assert.equal(r.finish, 'missed'); assert.equal(r.others.length, 6); assert.equal(p.season.stage, 'done'); assert.notEqual(p.season.champion, 'me'); assert.equal(p.coins, 7 * 50 + 50);
});
test('losing the semifinal, the final, and forfeiting', () => {
  const upTo = () => { const p = fresh(); HP.startSeason(p); for (let i = 0; i < 7; i++) HP.finishSeasonGame(p, G(9, 3), chalk); return p; };
  let p = upTo(), r = HP.finishSeasonGame(p, G(0, 3), chalk); assert.equal(r.finish, 'semifinal'); assert.equal(r.others.length, 2); assert.ok(p.season.final.score);
  p = upTo(); HP.finishSeasonGame(p, G(3, 0), chalk); assert.equal(HP.finishSeasonGame(p, G(0, 3), chalk).finish, 'runner-up');
  p = fresh(); HP.startSeason(p); r = HP.finishSeasonGame(p, null, chalk);
  assert.equal(r.coins, 0); assert.equal(p.stats.games, 0); assert.equal(HS.myRow(p.season).l, 1);
});
test('a playoff game tied at the limit goes to the higher seed', () => {
  assert.equal(HS.winner({ clubs: ['dc-defenders', 'me'], score: [3, 3] }), 'dc-defenders');
});
test('a season survives saving at every stage, and junk is dropped', () => {
  const p = fresh(); HP.startSeason(p);
  while (HS.nextGame(p.season)) { assert.deepEqual(HP.load(copy(p)).season, p.season); HP.finishSeasonGame(p, G(9, 3), chalk); }
  assert.deepEqual(HP.load(copy(p)).season, p.season); assert.deepEqual(HP.load(copy(p)).history, p.history);
  for (const bad of [{}, { ...copy(p.season), champion: 'nobody' }, { ...copy(p.season), stage: 'regular' }, { ...copy(p.season), weeks: [] }]) assert.equal(HP.load({ ...copy(p), season: bad }).season, null);
  const old = copy(fresh()); delete old.season; delete old.history; delete old.stats.titles; // saved before seasons
  const q = HP.load(old); assert.equal(q.season, null); assert.deepEqual(q.history, []); assert.equal(q.stats.titles, 0);
});
test('real bot games drive a whole season', () => {
  const s = season(2); let n = 0;
  while (HS.nextGame(s)) { const g = HS.nextGame(s); HS.advance(s, HC.autoplay('anvils', g.rival, Math.random, g.playoff), (a, b, p) => HC.autoplay(a, b, Math.random, p)); n++; }
  assert.ok(n >= 7 && n <= 9); assert.ok(HS.clubsOf(s).includes(s.champion));
});
test('rivals: never you or a shared nickname, and everyone comes around within a few seasons', () => {
  for (const mine of [null, ...Object.keys(HC.TEAMS)]) {
    const p = HP.newProfile('anvils', { team: mine }), met = new Set();
    for (let k = 0; k < 14; k++) {
      p.season = null; HP.startSeason(p); p.history.push({ n: k + 1, w: 0, l: 7, t: 0, finish: 'missed', champion: 'dc-defenders' });
      const c = HS.clubsOf(p.season).slice(1), nicks = c.concat(mine || []).map(x => HC.TEAMS[x].nick);
      assert.equal(c.length, 7); assert.equal(new Set(nicks).size, nicks.length); assert.ok(!c.includes(mine)); c.forEach(x => met.add(x));
      if (k === 2) assert.ok(met.size >= 15, String(met.size));
    }
  }
});
