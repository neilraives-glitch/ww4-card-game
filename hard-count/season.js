/* Hard Count — league seasons. Eight clubs, seven games each, then the top four
   play a semifinal and a final. No DOM. `sim(a, b, playoff)` returns a score for
   a game between two rivals; season results are only ever real games. */
(function (root) {
'use strict';
const HC = typeof require === 'function' ? require('./engine.js') : root.HC;
const { TEAMS } = HC, WEEKS = 7;
const isClub = c => c === 'me' || Object.hasOwn(TEAMS, c);
const clubsOf = s => ['me', ...s.weeks.map(w => w[0][1])];

/* Seven rivals for season n: more contenders each season up to the third.
   Teams you haven't met in a season come first, and two teams that share a
   nickname never land in the same season. Season 1 runs easiest to hardest. */
const MIX = [[3, 3, 1], [2, 3, 2], [1, 3, 3]];
function pickRivals(n, mine, seen, rng = Math.random) {
  const nicks = new Set(mine ? [TEAMS[mine].nick] : []), out = [];
  MIX[Math.min(n, MIX.length) - 1].forEach((count, level) => {
    const pool = shuffle(Object.values(TEAMS).filter(t => t.level === level && t.id !== mine), rng)
      .sort((a, b) => seen.includes(a.id) - seen.includes(b.id));
    for (const t of pool) { if (!count) break; if (nicks.has(t.nick)) continue; nicks.add(t.nick); out.push(t.id); count--; }
  });
  return n === 1 ? out : shuffle(out, rng);
}
function shuffle(a, rng) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function schedule(order) {
  // Circle method: `me` stays put and the others rotate, so everyone meets once.
  const n = order.length, weeks = [];
  for (let w = 0; w < n; w++) {
    const at = k => order[(w + k + n) % n], games = [['me', at(0)]];
    for (let k = 1; k <= (n - 1) / 2; k++) games.push([at(k), at(-k)]);
    weeks.push(games);
  }
  return weeks;
}
function newSeason(n, rivals) {
  return { n, stage: 'regular', weeks: schedule(rivals), scores: [], seeds: [], semis: [], final: null, champion: null };
}

function standings(s) {
  const CLUBS = clubsOf(s);
  const t = Object.fromEntries(CLUBS.map(c => [c, { club: c, w: 0, l: 0, t: 0, pf: 0, pa: 0 }]));
  s.scores.forEach((week, w) => week.forEach(([x, y], i) => {
    const [a, b] = s.weeks[w][i].map(c => t[c]);
    a.pf += x; a.pa += y; b.pf += y; b.pa += x;
    if (x > y) { a.w++; b.l++; } else if (y > x) { b.w++; a.l++; } else { a.t++; b.t++; }
  }));
  return Object.values(t).sort((a, b) => (b.w * 2 + b.t) - (a.w * 2 + a.t) || (b.pf - b.pa) - (a.pf - a.pa) || b.pf - a.pf || CLUBS.indexOf(a.club) - CLUBS.indexOf(b.club));
}
/* The game you play next: { round, week, rival, playoff }, or null. */
function nextGame(s) {
  if (s.stage === 'regular') return { round: 'week', week: s.scores.length, rival: s.weeks[s.scores.length][0][1], playoff: false };
  if (s.stage === 'semi') { const g = s.semis.find(x => x.clubs.includes('me')); return { round: 'semi', week: WEEKS, rival: g.clubs.find(c => c !== 'me'), playoff: true }; }
  if (s.stage === 'final') return { round: 'final', week: WEEKS + 1, rival: s.final.clubs.find(c => c !== 'me'), playoff: true };
  return null;
}
/* clubs are listed higher seed first, so a game still tied at the limit goes to them. */
const winner = g => g.clubs[g.score[1] > g.score[0] ? 1 : 0];
const loser = g => g.clubs[g.score[1] > g.score[0] ? 0 : 1];

/* Record your game, play everyone else's, and move the season on.
   Returns { round, others: [{ clubs, score }], finish } — finish once you are done. */
function advance(s, mine, sim) {
  const now = nextGame(s), others = [];
  if (!now) return null;
  const play = (clubs, playoff) => { const g = { clubs, score: sim(clubs[0], clubs[1], playoff) }; others.push(g); return g; };
  const setMine = g => { g.score = g.clubs[0] === 'me' ? mine : [mine[1], mine[0]]; return g; };
  const byeSeed = (a, b) => s.seeds.indexOf(a) - s.seeds.indexOf(b);
  if (s.stage === 'regular') {
    const w = s.scores.length;
    s.scores.push(s.weeks[w].map((clubs, i) => (i ? play(clubs, false).score : mine)));
    if (s.scores.length < WEEKS) return { round: 'week', others };
    s.seeds = standings(s).slice(0, 4).map(r => r.club);
    const [a, b, c, d] = s.seeds;
    s.semis = [{ clubs: [a, d], score: null }, { clubs: [b, c], score: null }];
    if (s.seeds.includes('me')) { s.stage = 'semi'; return { round: 'week', others }; }
    s.semis = s.semis.map(g => play(g.clubs, true));
    s.final = play(s.semis.map(winner).sort(byeSeed), true);
    return done(s, 'week', others, 'missed');
  }
  if (s.stage === 'semi') {
    s.semis = s.semis.map(g => (g.clubs.includes('me') ? setMine(g) : play(g.clubs, true)));
    s.final = { clubs: s.semis.map(winner).sort(byeSeed), score: null };
    if (s.final.clubs.includes('me')) { s.stage = 'final'; return { round: 'semi', others }; }
    s.final = play(s.final.clubs, true);
    return done(s, 'semi', others, 'semifinal');
  }
  setMine(s.final);
  return done(s, 'final', others, winner(s.final) === 'me' ? 'champion' : 'runner-up');
}
function done(s, round, others, finish) {
  s.stage = 'done'; s.champion = winner(s.final); s.finish = finish;
  return { round, others, finish };
}
const myRow = s => standings(s).find(r => r.club === 'me');

/* Check a saved season piece by piece; anything off and it is dropped. */
function load(s) {
  try {
    const CLUBS = clubsOf(s);
    if (new Set(CLUBS).size !== 8 || !CLUBS.every(isClub)) return null;
    const club = c => { if (!CLUBS.includes(c)) throw 0; return c; }, num = x => { if (!Number.isInteger(x) || x < 0) throw 0; return x; };
    const pair = (p, f) => { if (!Array.isArray(p) || p.length !== 2) throw 0; return p.map(f); };
    const game = g => ({ clubs: pair(g.clubs, club), score: g.score ? pair(g.score, num) : null });
    if (!['regular', 'semi', 'final', 'done'].includes(s.stage) || s.weeks.length !== WEEKS || s.scores.length > WEEKS) return null;
    if ((s.stage === 'regular') !== (s.scores.length < WEEKS)) return null;
    const out = { n: num(s.n), stage: s.stage,
      weeks: s.weeks.map(w => { if (w.length !== CLUBS.length / 2 || w[0][0] !== 'me') throw 0; return w.map(g => pair(g, club)); }),
      scores: s.scores.map(w => { if (w.length !== CLUBS.length / 2) throw 0; return w.map(p => pair(p, num)); }),
      seeds: s.seeds.map(club), semis: s.semis.map(game), final: s.final ? game(s.final) : null, champion: s.champion ? club(s.champion) : null };
    if (s.stage === 'done') { if (!out.final.score || !out.champion) return null; out.finish = String(s.finish); }
    else nextGame(out).rival.length;
    return out;
  } catch (e) { return null; }
}

const out = { isClub, clubsOf, WEEKS, pickRivals, newSeason, standings, nextGame, advance, winner, loser, myRow, load };
if (typeof module !== 'undefined' && module.exports) module.exports = out; else root.HS = out;
})(this);
