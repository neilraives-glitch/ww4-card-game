/* Hard Count — collection, decks and rewards. No DOM and no chance: every card
   has a fixed price or a stated goal. */
(function (root) {
'use strict';
const HC = typeof require === 'function' ? require('./engine.js') : root.HC;
const { CARDS, TEAMS, SLOTS, isOff } = HC;

const PRICE = { role: 50, starter: 100, star: 300, superstar: 600 };
/* Plain cards cost half as much as ones with an ability. */
const price = id => PRICE[CARDS[id].tier] / (CARDS[id].ability ? 1 : 2);
const PAY = { win: 100, tie: 75, loss: 50, firstWin: 100 };
const LIMIT = { superstar: 2, star: 5 };
const MAX_DECKS = 5;

/* Goals read the running totals in profile.stats. */
const GOALS = [
  { id: 'first-win',  text: 'Win a game',                         need: 1,  get: s => s.wins,           card: 'kit-sorensen' },
  { id: 'touchdowns', text: 'Score 5 touchdowns',                 need: 5,  get: s => s.td,             card: 'hugo-bastian' },
  { id: 'ground',     text: 'Score 3 rushing touchdowns',         need: 3,  get: s => s.runTd,          card: 'cassius-thorne' },
  { id: 'air',        text: 'Score 3 deep touchdowns',            need: 3,  get: s => s.deepTd,         card: 'rocco-delmonte' },
  { id: 'stops',      text: 'Stop 15 drives',                     need: 15, get: s => s.stops,          card: 'malachi-rowe' },
  { id: 'blowout',    text: 'Win a game by 10 or more',           need: 1,  get: s => s.blowouts,       card: 'desmond-varley' },
  { id: 'rivals',     text: 'Beat all four rivals',               need: 4,  get: s => Object.keys(TEAMS).filter(t => s.beaten[t]).length, card: 'august-rainier' },
  { id: 'ten-wins',   text: 'Win 10 games',                       need: 10, get: s => s.wins,           card: 'augustus-penhallow' },
];
const goalFor = id => GOALS.find(g => g.card === id);

const emptyStats = () => ({ games: 0, wins: 0, td: 0, runTd: 0, deepTd: 0, stops: 0, blowouts: 0, beaten: {} });
function newProfile(starter, club) {
  const cards = TEAMS[starter].deck.slice();
  return { v: 1, rev: 1, club, coins: 0, owned: cards, decks: [{ name: 'Starter deck', cards: cards.slice() }], deck: 0, stats: emptyStats(), goals: [] };
}
/* Accept whatever was saved, dropping anything this version doesn't know. */
function load(p) {
  if (!p || typeof p !== 'object' || p.v !== 1 || !Array.isArray(p.owned) || !Array.isArray(p.decks)) return null;
  const uniq = a => [...new Set(a)].filter(id => Object.prototype.hasOwnProperty.call(CARDS, id));
  const owned = uniq(p.owned);
  const decks = p.decks.filter(d => d && Array.isArray(d.cards)).slice(0, MAX_DECKS)
    .map(d => ({ name: String(d.name || 'Deck').slice(0, 24), cards: uniq(d.cards).filter(id => owned.includes(id)) }));
  if (!owned.length || !decks.length) return null;
  const club = p.club || {}, stats = { ...emptyStats(), ...(p.stats || {}) };
  stats.beaten = { ...(stats.beaten || {}) };
  return { v: 1, rev: +p.rev || 1, club: { name: String(club.name || 'Home team').slice(0, 18), color: String(club.color || 'teal') }, coins: Math.max(0, Math.floor(+p.coins || 0)),
    owned, decks, deck: Math.min(Math.max(0, p.deck | 0), decks.length - 1), stats, goals: (p.goals || []).filter(id => GOALS.some(g => g.id === id)) };
}

/* ── decks ── */
const POS_NAME = { QB: 'QB', RB: 'RB', OL: 'OL', REC: 'WR/TE', DL: 'DL', LB: 'LB', DB: 'DB' };
function tally(cards) {
  const t = { off: 0, def: 0, superstar: 0, star: 0, role: 0, starter: 0, pos: { QB: 0, RB: 0, OL: 0, REC: 0, DL: 0, LB: 0, DB: 0 } };
  cards.forEach(id => { const c = CARDS[id]; t[isOff(c) ? 'off' : 'def']++; t[c.tier]++; t.pos[c.pos]++; });
  return t;
}
/* What still has to change before this deck can play. Empty means ready. */
function problems(cards) {
  const t = tally(cards), out = [];
  for (const [k, n] of [['off', 'offense'], ['def', 'defense']]) {
    const d = 15 - t[k];
    if (d) out.push(d > 0 ? `Add ${d} on ${n}` : `Remove ${-d} on ${n}`);
  }
  for (const [p, slots] of Object.entries(SLOTS)) if (t.pos[p] < slots.length) out.push(`Needs ${slots.length} ${POS_NAME[p]}`);
  if (t.superstar > LIMIT.superstar) out.push('Only 2 superstars');
  if (t.star > LIMIT.star) out.push('Only 5 stars');
  return out;
}
/* Why this card can't go in right now, or null. */
function blocked(cards, id) {
  const c = CARDS[id], t = tally(cards), side = isOff(c) ? 'off' : 'def';
  if (t[side] >= 15) return `${side === 'off' ? 'Offense' : 'Defense'} is full. Remove a card first.`;
  if (LIMIT[c.tier] && t[c.tier] >= LIMIT[c.tier]) return `A deck can have ${LIMIT[c.tier]} ${c.tier}s. Remove one first.`;
  return null;
}
/* Fill the open spots with the strongest owned cards that fit. */
function autofill(cards, owned) {
  const out = cards.slice();
  const best = owned.filter(id => !out.includes(id)).map(id => CARDS[id]).sort((a, b) => b.power - a.power || !!b.ability - !!a.ability);
  const add = c => { if (!out.includes(c.id) && !blocked(out, c.id)) out.push(c.id); };
  // Cover every position first, keeping two spare per spot where possible.
  for (const [p, slots] of Object.entries(SLOTS)) {
    const mine = best.filter(c => c.pos === p);
    for (const c of mine) { if (tally(out).pos[p] >= Math.min(slots.length * 2, 5)) break; add(c); }
  }
  best.forEach(add);
  return out;
}

/* ── market and rewards ── */
const canBuy = (p, id) => !p.owned.includes(id) && !goalFor(id) && p.coins >= price(id);
function buy(p, id) {
  if (!canBuy(p, id)) return false;
  p.coins -= price(id); p.owned.push(id);
  return true;
}
/* game: { rival, score: [mine, theirs], drives: [{ mine: bool, lane, result }] } */
function finishGame(p, game) {
  const s = p.stats, [a, b] = game.score, won = a > b, lines = [];
  s.games++;
  const pay = won ? PAY.win : a === b ? PAY.tie : PAY.loss;
  lines.push([won ? 'Win' : a === b ? 'Tie' : 'Played to the end', pay]);
  if (won) {
    s.wins++;
    if (a - b >= 10) s.blowouts++;
    if (!s.beaten[game.rival]) lines.push([`First win over ${TEAMS[game.rival].city}`, PAY.firstWin]);
    s.beaten[game.rival] = (s.beaten[game.rival] || 0) + 1;
  }
  for (const d of game.drives) {
    if (d.mine && d.result === 'td') { s.td++; if (d.lane === 'run') s.runTd++; if (d.lane === 'deep') s.deepTd++; }
    if (!d.mine && (d.result === 'stop' || d.result === 'turnover')) s.stops++;
  }
  const coins = lines.reduce((t, l) => t + l[1], 0);
  p.coins += coins;
  const earned = GOALS.filter(g => !p.goals.includes(g.id) && g.get(s) >= g.need);
  earned.forEach(g => { p.goals.push(g.id); if (!p.owned.includes(g.card)) p.owned.push(g.card); });
  return { lines, coins, goals: earned.map(g => g.id) };
}

const out = { price, PAY, LIMIT, MAX_DECKS, GOALS, POS_NAME, goalFor, newProfile, load, tally, problems, blocked, autofill, canBuy, buy, finishGame };
if (typeof module !== 'undefined' && module.exports) module.exports = out; else root.HP = out;
})(this);
