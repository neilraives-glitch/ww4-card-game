/* Balance check: node hard-count/simulate.js [games] */
const HC = require('./engine.js');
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
const topHeavy = { // saves for stars and superstars only until the 4th
  setup(s, seen, q) { const h = s.hand; if (q < 4) s.hand = h.filter(c => c.cost >= 4); const held = q < 4 ? h.filter(c => c.cost < 4) : []; HC.botSign(s); s.hand = s.hand.concat(held); HC.botRoutes(s, seen, q); }, calls: HC.botCalls };
const cheap = { // never signs above starter
  setup(s, seen, q) { const h = s.hand; s.hand = h.filter(c => c.cost < 4); HC.botSign(s); s.hand = s.hand.concat(h.filter(c => c.cost >= 4)); HC.botRoutes(s, seen, q); }, calls: HC.botCalls };

function play(teams, pol, rng, stats) {
  const g = HC.newGame(...teams, rng);
  for (;;) {
    const seen = g.sides.map(HC.snapshot);
    g.sides.forEach((s, i) => { if (g.quarter > 1) HC.botDraw(s, rng); pol[i].setup(s, seen[1 - i], g.quarter, rng); });
    const calls = g.sides.map((s, i) => pol[i].calls(s, g.sides[1 - i], g.quarter, rng));
    const final = calls.map((c, i) => ({ ...c, attack: HC.botAudible(g.sides[i], g.sides[1 - i], c.attack, calls[1 - i].defend, g.quarter) }));
    HC.playQuarter(g, final).forEach((r, i) => { stats.res[r.result]++; stats.lane[teams[i]][r.lane]++; });
    if (HC.isOver(g)) break;
    HC.nextQuarter(g);
  }
  stats.n++; if (g.quarter > 4) stats.ot++;
  const [a, b] = g.sides.map(s => s.score);
  stats.pts += a + b; stats.gap += Math.abs(a - b); stats.w[a > b ? 0 : b > a ? 1 : 2]++;
}
const N = +process.argv[2] || 1000;
function run(label, teams, pol) {
  const st = { n: 0, ot: 0, pts: 0, gap: 0, w: [0, 0, 0], res: { td: 0, fg: 0, stop: 0, turnover: 0 }, lane: { anvils: { run: 0, short: 0, deep: 0 }, comets: { run: 0, short: 0, deep: 0 } } };
  const rng = seeded(7);
  for (let i = 0; i < N; i++) play(teams, pol, rng, st);
  const t = Object.values(st.res).reduce((a, b) => a + b), pc = x => (100 * x).toFixed(0) + '%';
  console.log(label.padEnd(44), 'W/L/T', st.w.map(x => pc(x / N)).join(' '), '| pts/team', (st.pts / N / 2).toFixed(1), 'gap', (st.gap / N).toFixed(1), 'OT', pc(st.ot / N),
    '|', Object.entries(st.res).map(([k, v]) => k + ' ' + pc(v / t)).join(' '));
  for (const [k, l] of Object.entries(st.lane)) { const s = l.run + l.short + l.deep; if (s && label.startsWith('Anvils')) console.log('   ', k, 'attacks:', Object.entries(l).map(([a, v]) => a + ' ' + pc(v / s)).join(' ')); }
}
const A = 'anvils', C = 'comets';
run('Anvils vs Comets, both smart', [A, C], [smart, smart]);
if (process.argv[3] === 'teams') process.exit();
for (const t of [A, C]) {
  run(t + ' mirror: smart vs careless', [t, t], [smart, careless]);
  run(t + ' mirror: smart vs same roster, random calls', [t, t], [smart, goodRosterRandomCalls]);
  run(t + ' mirror: mixed roster vs stars only', [t, t], [smart, topHeavy]);
  run(t + ' mirror: mixed roster vs no stars', [t, t], [smart, cheap]);
}
