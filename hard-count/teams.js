/* Hard Count — the 24 teams: look, style and deck.
   Names and logos belong to the leagues and teams that own them. Logo files are
   not in this repository; without them the game shows initials. To swap in
   other teams, change this file and hard-count/logos/. */
(function (root) {
'use strict';
const { CARDS, slug } = typeof require === 'function' ? require('./cards.js') : root.HC_CARDS;

/* city | nickname | color | short | style | blurb | seven stars | depth
   color carries white text. The stars are 2 superstars and 5 stars; the other
   23 cards are filled in below. depth 0 to 1 is how many of those have an
   ability, which is what makes one team tougher than another. */
const LIST = `
Arizona|Vipers|#b3131b|ARI|Quick strike|Fast scores through the air. Make them work underneath.|Dash Montclair, Isaiah Nightingale, Jet Valentine, Mateo Silvera, Nikolai Varga, Trey Lockhart, Anders Lindqvist|0.5
Arlington|Renegades|#1f6fa8|ARL|Ball control|Patient drives and few mistakes.|Augustus Penhallow, Solomon Crowe, Roman Achterberg, Gus Halvorsen, Harlan Brock, Rafe Castellano, Viktor Strand|0.2
Birmingham|Stallions|#8c1d33|BHM|Complete team|No weak spot. Spend wisely and hope they guess wrong.|Boone Tarkington, Thaddeus Kane, Wendell Okafor-Lane, Quincy Adebayo-Reed, Ezekiel Brandt, Desmond Varley, Malachi Rowe|0.8
Columbus|Aviators|#1d3f73|CLB|Air raid|Deep, then deeper.|Lucian Frost, Isaiah Nightingale, Rocco Delmonte, Jet Valentine, Anders Lindqvist, Moses Ironwood, Quentin Ash|0.3
Dallas|Renegades|#23282e|DAL|Trick plays|Decoys everywhere. Guess wrong and they score.|Augustus Penhallow, Lucian Frost, Mateo Silvera, Cassius Thorne, Ezekiel Brandt, Quentin Ash, Trey Lockhart|0.7
DC|Defenders|#b5122b|DC|Defense-first|Win ugly. They punish the attack you repeat.|Thaddeus Kane, August Rainier, Nikolai Varga, Desmond Varley, Malachi Rowe, Quentin Ash, Harlan Brock|0.6
Houston|Gamblers|#1c1c1e|HOU|Big play|Every drive swings for the end zone.|Dash Montclair, Boone Tarkington, Jet Valentine, Cassius Thorne, Quincy Adebayo-Reed, Rafe Castellano, Quentin Ash|0.4
Houston|Roughnecks|#0f2b5c|HOU|Spread offense|Three receivers and nowhere to hide.|Lucian Frost, Dash Montclair, Anders Lindqvist, Roman Achterberg, Jet Valentine, Viktor Strand, Malachi Rowe|0.5
Los Angeles|Wildcats|#ad4a00|LA|Pass rush|Throw quickly or not at all.|August Rainier, Isaiah Nightingale, Viktor Strand, Nikolai Varga, Desmond Varley, Mateo Silvera, Wendell Okafor-Lane|0.1
Louisville|Kings|#0a4526|LOU|Power run|Big blockers, bigger back.|Boone Tarkington, Magnus Oyelaran, Harlan Brock, Moses Ironwood, Rafe Castellano, Malachi Rowe, Quincy Adebayo-Reed|0.3
Memphis|Showboats|#14284f|MEM|Showtime|All flash on offense. Test their defense.|Dash Montclair, Lucian Frost, Jet Valentine, Mateo Silvera, Roman Achterberg, Anders Lindqvist, Trey Lockhart|0.2
Michigan|Panthers|#6d1530|MCH|Ground and pound|You know the run is coming. Stopping it is the hard part.|Boone Tarkington, Solomon Crowe, Gus Halvorsen, Harlan Brock, Moses Ironwood, Ezekiel Brandt, Desmond Varley|0.5
New Jersey|Generals|#b01c2e|NJ|Workhorse|One more run, then one more after that.|Boone Tarkington, August Rainier, Gus Halvorsen, Wendell Okafor-Lane, Harlan Brock, Viktor Strand, Rafe Castellano|0.1
New Orleans|Breakers|#1e5bb0|NO|Play action|Stop the run and they throw over you.|Magnus Oyelaran, Isaiah Nightingale, Wendell Okafor-Lane, Cassius Thorne, Jet Valentine, Nikolai Varga, Desmond Varley|0.4
New York|Guardians|#3a3f45|NY|Brick wall|Points are hard to come by against them.|Thaddeus Kane, Solomon Crowe, Moses Ironwood, Desmond Varley, Trey Lockhart, Malachi Rowe, Roman Achterberg|0.6
Orlando|Guardians|#2f6417|ORL|Bend, don’t break|They give up field goals, not touchdowns.|Thaddeus Kane, Isaiah Nightingale, Rafe Castellano, Trey Lockhart, Ezekiel Brandt, Anders Lindqvist, Mateo Silvera|0.6
Orlando|Storm|#b84000|ORL|Takeaways|Throw deep at your own risk.|Isaiah Nightingale, Solomon Crowe, Nikolai Varga, Quentin Ash, Rafe Castellano, Wendell Okafor-Lane, Jet Valentine|0.8
Philadelphia|Stars|#b3122e|PHI|Balanced|Run or pass, they are comfortable with both.|Augustus Penhallow, Boone Tarkington, Quincy Adebayo-Reed, Anders Lindqvist, Viktor Strand, Desmond Varley, Trey Lockhart|0.6
Pittsburgh|Maulers|#1b1b1b|PIT|Trench war|Every yard is a fight up front.|Magnus Oyelaran, Thaddeus Kane, Moses Ironwood, Harlan Brock, Ezekiel Brandt, Rafe Castellano, Cassius Thorne|0
San Antonio|Brahmas|#24353b|SA|Late-game|Build a lead early. They own the 4th quarter.|Dash Montclair, Thaddeus Kane, Gus Halvorsen, Quincy Adebayo-Reed, Roman Achterberg, Ezekiel Brandt, Trey Lockhart|0.4
Seattle|Dragons|#0f5c50|SEA|Disguise|What they show you is not what you get.|August Rainier, Augustus Penhallow, Desmond Varley, Mateo Silvera, Malachi Rowe, Nikolai Varga, Rocco Delmonte|0.3
St. Louis|BattleHawks|#10309a|STL|Fly high|A deep threat on both sides of the ball.|Lucian Frost, Isaiah Nightingale, Jet Valentine, Rocco Delmonte, Quentin Ash, Viktor Strand, Desmond Varley|1
Tampa Bay|Bandits|#a81820|TB|Steal and score|They live off your turnovers.|Lucian Frost, Solomon Crowe, Rafe Castellano, Quentin Ash, Trey Lockhart, Mateo Silvera, Cassius Thorne|0.2
Tampa Bay|Vipers|#08682f|TB|Underneath|Short passes all day until you take them away.|Dash Montclair, Solomon Crowe, Roman Achterberg, Anders Lindqvist, Malachi Rowe, Viktor Strand, Quincy Adebayo-Reed|0`.trim().split('\n');

const SIZE = { QB: 3, RB: 3, OL: 3, REC: 6, DL: 5, LB: 5, DB: 5 };
const hash = t => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h ^ h >>> 13) >>> 0) / 4294967296; };
/* Fill a team's deck with starters and role players: always the same for the same team. */
function fill(id, stars, depth) {
  const deck = stars.map(slug);
  for (const [pos, size] of Object.entries(SIZE)) {
    const open = size - deck.filter(c => CARDS[c].pos === pos).length;
    const plain = tier => Object.values(CARDS).filter(c => c.pos === pos && c.tier === tier && c.ability !== 'mismatch')
      .map(c => [c.id, hash(id + c.id) * .5 + (c.ability ? depth : 1 - depth)]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    const s = plain('starter'), r = plain('role'), n = Math.min(s.length, open - Math.min(r.length, Math.floor(open / 2)));
    deck.push(...s.slice(0, n), ...r.slice(0, open - n));
  }
  return deck;
}
const TEAMS = {};
for (const line of LIST) {
  const [city, nick, color, short, style, blurb, stars, depth] = line.split('|'), id = slug(city + ' ' + nick);
  TEAMS[id] = { id, name: city + ' ' + nick, city, nick, color, short, style, blurb, deck: fill(id, stars.split(',').map(n => n.trim()), +depth) };
}
/* Easiest to hardest, from `node hard-count/simulate.js 200 ranks`. Re-run after changing a deck. */
const RANKS = [
  'orlando-guardians', 'pittsburgh-maulers', 'los-angeles-wildcats', 'new-orleans-breakers',
  'new-york-guardians', 'dc-defenders', 'columbus-aviators', 'arizona-vipers',
  'san-antonio-brahmas', 'orlando-storm', 'tampa-bay-bandits', 'new-jersey-generals',
  'louisville-kings', 'arlington-renegades', 'seattle-dragons', 'michigan-panthers',
  'houston-gamblers', 'tampa-bay-vipers', 'birmingham-stallions', 'memphis-showboats',
  'st-louis-battlehawks', 'dallas-renegades', 'philadelphia-stars', 'houston-roughnecks',
];
RANKS.forEach((id, i) => { TEAMS[id].level = Math.floor(i * 3 / RANKS.length); });
const LEVELS = ['Good first opponent', 'Tough', 'Contender'];

/* Saves made before these teams existed used seven placeholder rivals. */
const RENAMED = { anvils: 'michigan-panthers', comets: 'houston-roughnecks', foghorns: 'dc-defenders', mirage: 'dallas-renegades',
  sawyers: 'louisville-kings', riptide: 'orlando-storm', furies: 'san-antonio-brahmas' };
const renameTeams = x => x && JSON.parse(JSON.stringify(x).replace(/"([a-z]+)"/g, (m, k) => (Object.hasOwn(RENAMED, k) ? `"${RENAMED[k]}"` : m)));

const out = { TEAMS, RANKS, LEVELS, renameTeams };
if (typeof module !== 'undefined' && module.exports) module.exports = out; else root.HC_TEAMS = out;
})(this);
