/* Balance check: node hard-count/simulate.js [games] [ranks|decisions|collection|season] */
const HC = require('./engine.js'), HP = require('./profile.js'), HS = require('./season.js');
function seeded(n) { return () => { n |= 0; n = n + 0x6D2B79F5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const any = (a, rng) => a[Math.floor(rng() * a.length)];
const smart = {
  setup: HC.botSetup, calls: HC.botCalls,
};
const careless = { // signs whatever it can, calls at random
  setup(s, seen, q, rng) { let o; while ((o = s.hand.filter(c => HC.canSign(s, c) && c.power > s.slots[HC.slotFor(s, c)].power)).length) HC.sign(s, any(o, rng)); },
  calls: (s, o, q, rng) => ({ attack: any(HC.LANES, rng), defend: any(HC.LANES, rng) }),
};
const goodRosterRandomCalls = { setup: HC.botSetup, calls: careless.calls };
function play(teams, pol, rng, stats) {
  const g = HC.newGame(...teams, rng);
  for (;;) {
    const seen = g.sides.map(HC.snapshot);
    g.sides.forEach((s, i) => { if (g.quarter > 1) HC.botDraw(s, rng); pol[i].setup(s, seen[1 - i], g.quarter, rng); });
    const calls = g.sides.map((s, i) => pol[i].calls(s, g.sides[1 - i], g.quarter, rng));
    const final = calls.map((c, i) => ({ ...c, attack: HC.botAudible(g.sides[i], g.sides[1 - i], c.attack, calls[1 - i].defend, g.quarter) }));
    HC.playQuarter(g, final).forEach((r, i) => { stats.res[r.result]++; });
    if (HC.isOver(g)) break;
    HC.nextQuarter(g);
  }
  stats.n++; if (g.quarter > 4) stats.ot++;
  const [a, b] = g.sides.map(s => s.score);
  stats.pts += a + b; stats.gap += Math.abs(a - b); stats.w[a > b ? 0 : b > a ? 1 : 2]++;
}
const N = +process.argv[2] || 300, mode = process.argv[3] || 'ranks';
const pc = x => (100 * x).toFixed(0) + '%', NAMES = Object.keys(HC.STARTERS);
function run(label, teams, pol = [smart, smart]) {
  const st = { n: 0, ot: 0, pts: 0, gap: 0, w: [0, 0, 0], res: { td: 0, fg: 0, stop: 0, turnover: 0 } };
  const rng = seeded(7);
  for (let i = 0; i < N; i++) play(teams, pol, rng, st);
  const t = Object.values(st.res).reduce((a, b) => a + b);
  console.log(label.padEnd(42), 'W/L/T', st.w.map(x => pc(x / N)).join(' '), '| pts', (st.pts / N / 2).toFixed(1), 'OT', pc(st.ot / N),
    '|', Object.entries(st.res).map(([k, v]) => k + ' ' + pc(v / t)).join(' '));
}
const own = deck => ({ team: 'me', deck });
/* Best cards by power and ability, with some tiers left out. */
const build = tiers => HP.autofill([], Object.values(HC.CARDS).filter(c => tiers.includes(c.tier)).map(c => c.id));
const modes = {
  /* Every team against both starter decks, easiest first: the order for RANKS in teams.js. */
  ranks() {
    const rng = seeded(3);
    Object.keys(HC.TEAMS).map(t => { let w = 0; for (let i = 0; i < N; i++) for (const s of NAMES) { const [x, y] = HC.autoplay(t, s, rng); w += x > y ? 1 : x === y ? .5 : 0; } return [w / N / 2, t]; })
      .sort((x, y) => x[0] - y[0]).forEach(([w, t]) => console.log(pc(w).padStart(4), t, '-', HC.TEAMS[t].level));
  },
  decisions() { run('comets mirror: smart vs careless', ['comets', 'comets'], [smart, careless]);
    run('comets mirror: smart vs random calls', ['comets', 'comets'], [smart, goodRosterRandomCalls]); },
  /* How far does a bigger collection carry you against a starter deck? */
  collection() {
    const full = build(['role', 'starter', 'star', 'superstar']), noSS = build(['role', 'starter', 'star']), cheap = build(['role', 'starter']);
    for (const s of ['anvils', 'comets']) { run('full collection vs ' + s, [own(full), s]); run('no superstars vs ' + s, [own(noSS), s]); run('roles + starters only vs ' + s, [own(cheap), s]); }
  },
  /* Whole seasons with the bot in your seat. */
  season() {
    const rng = seeded(11), full = build(['role', 'starter', 'star', 'superstar']);
    for (const [label, deck] of [['anvils starter', HC.STARTERS.anvils.deck], ['comets starter', HC.STARTERS.comets.deck], ['full collection', full]]) {
      for (const n of [1, 3]) {
        const c = {}; let w = 0;
        for (let i = 0; i < N; i++) {
          const s = HS.newSeason(n, HS.pickRivals(n, null, [], rng)); let g;
          while ((g = HS.nextGame(s))) HS.advance(s, HC.autoplay(own(deck), g.rival, rng, g.playoff), (a, b, p) => HC.autoplay(a, b, rng, p));
          c[s.finish] = (c[s.finish] || 0) + 1; w += HS.myRow(s).w;
        }
        console.log(label.padEnd(16), 'season', n, 'avg wins', (w / N).toFixed(1), Object.entries(c).map(([k, v]) => k + ' ' + pc(v / N)).join(', '));
      }
    }
  },
};
modes[mode]();
