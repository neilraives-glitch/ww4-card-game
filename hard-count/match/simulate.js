/* Does thinking win? node hard-count/match/simulate.js [games] [filter]
   Each line is a different way to play against the full bot, both teams and both seats. */
const HM = require('./engine.js');
const { PLAYS, PLAYERS, LANES, REC } = HM;
const seeded = n => () => { n = n + 0x6D2B79F5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const any = (a, r) => a[Math.floor(r() * a.length)];
const smart = { sign: (g, i) => HM.botSign(g, i), call: HM.botCall, answer: HM.botAnswer, kick: HM.botKick };
const biggestSign = (g, i) => { const s = g.sides[i]; for (;;) { const o = s.hand.filter(id => HM.canSign(s, id) && PLAYERS[id].power > HM.at(s, HM.slotFor(s, id)).power).sort((a, b) => PLAYERS[b].power - PLAYERS[a].power); if (!o.length) return; HM.sign(s, o[0]); } };
/* Highest power attack or strongest-looking stack, plus the dearest card it can afford. */
const biggestCall = (g, i, r) => {
  const s = g.sides[i], attack = i === g.off, c = attack ? HM.offCalls().sort((a, b) => sum(g, b) - sum(g, a))[0] : { stack: threat(g) };
  const card = [...new Set(s.plays)].filter(p => HM.canPlay(s, p, attack ? 'off' : 'def', 'set', attack ? c.lane : null)).sort((a, b) => PLAYS[b].cost - PLAYS[a].cost)[0] || null;
  return { ...c, card };
};
const sum = (g, c) => HM.resolve(g, { ...c, card: null }, { stack: null, card: null }).margin + (c.lane === 'deep' ? -1 : 0);
const threat = g => HM.offCalls().sort((a, b) => sum(g, b) - sum(g, a))[0].lane;
const randomCall = (g, i, r) => (i === g.off ? { ...any(HM.offCalls(), r), card: null } : { ...any(HM.defCalls(), r), card: null });
const BOTS = {
  'smart (mirror)': smart,
  'biggest everything': { ...smart, sign: biggestSign, call: biggestCall },
  'biggest signings, smart calls': { ...smart, sign: biggestSign },
  'smart signings, biggest calls': { ...smart, call: biggestCall },
  'random calls, no cards': { ...smart, call: randomCall },
  'refuses stars': { ...smart, sign: (g, i) => { const s = g.sides[i], h = s.hand; s.hand = h.filter(id => PLAYERS[id].cost < 3); HM.botSign(g, i); s.hand = s.hand.concat(h.filter(id => PLAYERS[id].cost >= 3)); } },
  'never answers': { ...smart, answer: () => null },
  'no play cards at all': { ...smart, answer: () => null, call: (g, i, r) => { const s = g.sides[i], p = s.plays; s.plays = []; const c = HM.botCall(g, i, r); s.plays = p; return c; } },
  'ignores tiredness': { ...smart, call: (g, i, r) => { const t = g.sides.map(s => s.tired); g.sides.forEach(s => { s.tired = {}; }); const c = HM.botCall(g, i, r); g.sides.forEach((s, k) => { s.tired = t[k]; }); return c; } },
};
for (const k of [0, 2, 4, 6, 8, 10]) BOTS['keeps $' + k + 'M'] = { ...smart, sign: (g, i) => HM.botSign(g, i, g.quarter === 4 ? Math.min(k, 2) : k) };
function play(teams, pol, rng, st) {
  const g = HM.newGame(...teams, rng);
  let guard = 0;
  while (g.phase !== 'over' && guard++ < 500) {
    if (g.phase === 'office') { g.sides.forEach((s, i) => pol[i].sign(g, i)); g.phase = 'play'; }
    const k = pol[g.off].kick(g);
    if (k) { HM[k](g); st.ev[k === 'kick' ? 'fg' : 'punt'] = (st.ev[k === 'kick' ? 'fg' : 'punt'] || 0) + 1; continue; }
    const calls = [0, 1].map(i => pol[i].call(g, i, rng)), oc = calls[g.off], dc = calls[1 - g.off], played = [];
    [oc, dc].forEach((c, n) => { if (c.card) { HM.spend(g.sides[n ? 1 - g.off : g.off], c.card); st.cards++; } });
    const asked = []; let i;
    while ((i = HM.toAnswer(g, oc, dc, played, asked)) !== null) { asked.push(i); const a = pol[i].answer(g, i, oc, dc, played); if (a) { HM.spend(g.sides[i], a.card); played.push(a); st.answers++; } }
    const r = HM.resolve(g, oc, dc, played); st.lane[r.lane] = (st.lane[r.lane] || 0) + 1; st.stack[r.stack] = (st.stack[r.stack] || 0) + 1; st.yd[r.lane] = (st.yd[r.lane] || 0) + r.yards;
    const e = HM.finishSnap(g, r); st.ev[e.event] = (st.ev[e.event] || 0) + 1; st.snaps++;
  }
  if (g.phase !== 'over') throw Error('stuck');
  st.left += g.sides[0].money;
  return g.sides.map(s => s.score);
}
module.exports = { play, smart, seeded, BOTS };
if (require.main === module) {
  const N = +process.argv[2] || 200, T = ['panthers', 'roughnecks'];
  for (const [name, bot] of Object.entries(BOTS)) {
    if (process.argv[3] && !name.includes(process.argv[3])) continue;
    const rng = seeded(9), st = { ev: {}, lane: {}, stack: {}, yd: {}, cards: 0, answers: 0, snaps: 0, left: 0 }; let w = 0, l = 0, pf = 0, pa = 0, pan = 0;
    for (let n = 0; n < N; n++) {
      const seat = n & 1, t = n >> 1 & 1, teams = [T[t], T[1 - t]], sc = play(teams, seat ? [smart, bot] : [bot, smart], rng, st), a = sc[seat], b = sc[1 - seat];
      w += a > b; l += b > a; pf += a; pa += b; pan += sc[t] > sc[1 - t] ? 1 : sc[t] === sc[1 - t] ? .5 : 0;
    }
    const p = x => Math.round(100 * x / N) + '%';
    console.log(name.padEnd(31), 'win', p(w), 'lose', p(l), 'tie', p(N - w - l), '| pts', (pf / N).toFixed(1), (pa / N).toFixed(1), '| Panthers', p(pan),
      name.startsWith('smart (') ? '\n  ' + JSON.stringify({ ev: st.ev, lane: st.lane, stack: st.stack, ydsPer: Object.fromEntries(LANES.map(x => [x, +(st.yd[x] / st.lane[x]).toFixed(1)])), cardsPerGame: st.cards / N, answersPerGame: st.answers / N, moneyLeft: st.left / N }) : '');
  }
}
