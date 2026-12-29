/* Hard Count — every card in the game, and the seven rival decks.
   A card's id is its name in lower case with dashes. Saved collections hold
   those ids, so never rename a card once people own it. */
(function (root) {
'use strict';

/* Abilities. `val(c)` returns points for one side in one matchup, 0 if it does
   not apply. c = { o, d, lane, key, quarter, pass, inLane, hit }:
   key is the lane the defense chose (null when unknown), hit means they chose
   the lane being attacked, inLane is whether this receiver is in that lane.
   Abilities with no val are special cases in engine.js. */
const last = s => s.attacks[s.attacks.length - 1];
const off = (name, text, val) => ({ name, text, side: 'off', val });
const def = (name, text, val) => ({ name, text, side: 'def', val });
const ABILITIES = {
  // starter decks
  audible:  { name: 'Audible',     text: 'Once a game, see their defense, then switch your attack.' },
  nofly:    { name: 'No-fly zone', text: 'Deep touchdowns against you become field goals.' },
  shutdown: { name: 'Shutdown',    text: 'Halves the best receiver in their deep lane.' },
  bellcow:  { name: 'Bell cow',    text: 'Defending the run against you adds only +2, not +6.' },
  hawk:     { name: 'Ball hawk',   text: 'Losing a drive by 5 or more is a turnover, not just 8.' },
  deep:     off('Deep threat',  '+3 when you attack deep with him in the deep lane.', c => c.inLane && c.lane === 'deep' ? 3 : 0),
  valve:    off('Safety valve', '+4 on a short attack they defended, if he is in the short lane.', c => c.inLane && c.lane === 'short' && c.hit ? 4 : 0),
  protect:  off('Clean pocket', '+2 on every pass attack.', c => c.pass ? 2 : 0),
  action:   off('Play action',  '+5 on a pass if you attacked with the run last quarter.', c => c.pass && last(c.o) === 'run' ? 5 : 0),
  wear:     off('Wear them down', '+1 on runs for each earlier quarter you attacked with the run.', c => c.pass ? 0 : c.o.attacks.filter(a => a === 'run').length),
  clutch:   off('Clutch',       '+4 from the 4th quarter on, when you attack his lane.', c => c.inLane && c.quarter >= 4 ? 4 : 0),
  rush:     def('Pass rush',    '+3 on defense against every pass.', c => c.pass ? 3 : 0),
  roam:     def('Sideline to sideline', 'Also adds +3 against the run and the deep pass.', c => c.lane === 'short' ? 0 : 3),
  stuff:    def('Run stuffer',  '+3 more when you defend the run and they run.', c => !c.pass && c.hit ? 3 : 0),
  // collectible, offense
  general:  off('Field general', '+2 on any attack they did not defend.', c => c.key !== c.lane ? 2 : 0),
  gunsling: off('Gunslinger',   '+5 on deep attacks, but -2 on short ones.', c => c.lane === 'deep' ? 5 : c.lane === 'short' ? -2 : 0),
  manager:  off('Game manager', '+2 on passes in the first half.', c => c.pass && c.quarter <= 2 ? 2 : 0),
  relief:   off('Relief arm',   '+4 on passes from the 4th quarter on.', c => c.pass && c.quarter >= 4 ? 4 : 0),
  homerun:  off('Home run hitter', '+4 on runs they did not defend.', c => !c.pass && !c.hit ? 4 : 0),
  thirddown:off('Third-down back', '+2 on short attacks.', c => c.lane === 'short' ? 2 : 0),
  changeup: off('Change of pace', '+2 on runs if you did not run last quarter.', c => !c.pass && last(c.o) !== 'run' ? 2 : 0),
  goalline: off('Goal-line back', '+3 on runs they defended.', c => !c.pass && c.hit ? 3 : 0),
  wall:     { name: 'The wall',  text: 'Defending any matchup against you adds 3 less.' },
  pull:     off('Pulling guard', '+1 on every attack.', () => 1),
  cadence:  off('Silent count', '+2 on any attack they defended.', c => c.hit ? 2 : 0),
  opening:  off('Opening script', '+2 on runs in the first half.', c => !c.pass && c.quarter <= 2 ? 2 : 0),
  unguard:  off('Unguardable',  '+4 when they defend his lane and you attack it.', c => c.inLane && c.hit ? 4 : 0),
  decoy:    off('Decoy',        '+4 when you attack the pass lane he is not in.', c => c.pass && !c.inLane ? 4 : 0),
  lead:     off('Lead blocker', '+4 on runs.', c => c.pass ? 0 : 4),
  slant:    off('Slant route',  '+2 when you attack short with him in the short lane.', c => c.inLane && c.lane === 'short' ? 2 : 0),
  goroute:  off('Go route',     '+2 when you attack deep with him in the deep lane.', c => c.inLane && c.lane === 'deep' ? 2 : 0),
  seal:     off('Seal block',   '+2 on runs.', c => c.pass ? 0 : 2),
  returner: off('Return man',   '+3 in the 1st quarter when you attack his lane.', c => c.inLane && c.quarter === 1 ? 3 : 0),
  chip:     off('Chip block',   '+1 on every pass attack.', c => c.pass ? 1 : 0),
  // season rewards
  mismatch: off('Mismatch',     '+2 when you attack his lane, short or deep.', c => c.inLane ? 2 : 0),
  dual:     off('Dual threat',  '+4 on short attacks, on top of his runs.', c => c.lane === 'short' ? 4 : 0),
  captain:  def('Field captain', '+2 against every attack.', () => 2),
  // collectible, defense
  goalwall: { name: 'Goal-line wall', text: 'Rushing touchdowns against you become field goals.' },
  bullrush: def('Bull rush',    '+4 against deep attacks.', c => c.lane === 'deep' ? 4 : 0),
  edge:     def('Edge setter',  '+3 more whenever you defend the right matchup.', c => c.hit ? 3 : 0),
  gap:      def('Gap filler',   '+3 against runs you did not defend.', c => !c.pass && !c.hit ? 3 : 0),
  batted:   def('Batted ball',  '+2 against short attacks.', c => c.lane === 'short' ? 2 : 0),
  rotation: def('Fresh legs',   '+2 against every attack from the 4th quarter on.', c => c.quarter >= 4 ? 2 : 0),
  signal:   def('Signal caller', 'Defending the right matchup adds 3 more.', c => c.hit ? 3 : 0),
  disguise: def('Disguise',     '+3 when they attack a matchup you did not defend.', c => c.hit ? 0 : 3),
  film:     def('Film study',   '+3 when they repeat last quarter’s attack.', c => last(c.o) === c.lane ? 3 : 0),
  thump:    def('Thumper',      '+2 against runs.', c => c.pass ? 0 : 2),
  hook:     def('Deep drop',    '+2 against deep attacks.', c => c.lane === 'deep' ? 2 : 0),
  comeback: def('Comeback kid', '+3 against every attack while you are behind.', c => c.d.score < c.o.score ? 3 : 0),
  tackler:  def('Sure tackler', '+2 against runs in the second half.', c => !c.pass && c.quarter >= 3 ? 2 : 0),
  robber:   def('Robber',       '+4 against short attacks.', c => c.lane === 'short' ? 4 : 0),
  pick:     { name: 'Interceptor', text: 'Deep attacks you stop become turnovers.' },
  slot:     def('Slot corner',  '+2 against short attacks.', c => c.lane === 'short' ? 2 : 0),
  help:     def('Safety help',  '+3 against deep attacks you did not defend.', c => c.lane === 'deep' && !c.hit ? 3 : 0),
  support:  def('Run support',  '+2 against runs.', c => c.pass ? 0 : 2),
  nickel:   def('Nickel back',  '+1 against every pass.', c => c.pass ? 1 : 0),
  dime:     def('Dime package', '+3 against deep attacks from the 4th quarter on.', c => c.lane === 'deep' && c.quarter >= 4 ? 3 : 0),
};

/* tier:Name[:label][:ability] */
const BASE = {
  anvils: {
    QB: ['star:Wendell Okafor-Lane::action', 'starter:Cy Brannock', 'role:Teddy Voss'],
    RB: ['superstar:Boone Tarkington::bellcow', 'starter:Ozzie Funderburk', 'role:Lamar Pyle'],
    OL: ['star:Gus Halvorsen::wear', 'starter:Big Mike Szymko', 'role:Dell Rucker'],
    REC: ['star:Quincy Adebayo-Reed:WR:clutch', 'starter:Hollis Crane:TE', 'starter:Marv Delacroix:WR',
          'starter:Tobias Finch:WR', 'role:Eli Stubbs:TE', 'role:Jory Pike:WR'],
    DL: ['star:Moses Ironwood::stuff', 'starter:Dutch Kowalczyk', 'starter:Reggie Slade', 'role:Hank Umber', 'role:Tiny Vasquez'],
    LB: ['superstar:Solomon Crowe::roam', 'star:Rafe Castellano::hawk', 'starter:Curtis Bly', 'starter:Nate Okonjo', 'role:Wes Garrity'],
    DB: ['starter:Percy Langdon', 'starter:Andre Mott', 'starter:Kip Renner', 'role:Luther Sayles', 'role:Bo Whitlow'],
  },
  comets: {
    QB: ['superstar:Dash Montclair::audible', 'starter:Perry Nakai', 'role:Lyle Amstutz'],
    RB: ['starter:Deuce Fairweather', 'starter:Milo Bassett', 'role:Grady Tull'],
    OL: ['star:Anders Lindqvist::protect', 'starter:Otis Bramble', 'role:Fitz Moreau'],
    REC: ['star:Jet Valentine:WR:deep', 'star:Roman Achterberg:TE:valve', 'starter:Silas Quill:WR',
          'starter:Dex Romero:WR', 'role:Theo Banks-Ivey:WR', 'role:Cal Dunphy:TE'],
    DL: ['star:Viktor Strand::rush', 'starter:Leon Tupou', 'starter:Barrett Knox', 'role:Skip Ferraro', 'role:Ike Mendel'],
    LB: ['starter:Corey Vance-Hill', 'starter:Emmett Rusk', 'starter:Jonah Tills', 'role:Pat Oduya', 'role:Rudy Marsh'],
    DB: ['superstar:Isaiah Nightingale::nofly', 'star:Trey Lockhart::shutdown', 'starter:Donovan Ames', 'starter:Zeke Purcell', 'role:Vince Tallow'],
  },
};
const COLLECTIBLE = {
  QB: ['superstar:Augustus Penhallow::general', 'star:Rocco Delmonte::gunsling', 'starter:Simon Achebe::manager', 'role:Walt Kessling::relief'],
  RB: ['star:Cassius Thorne::homerun', 'starter:Ignacio Bell::thirddown', 'starter:Perrin Oakes::changeup', 'role:Bubba Strickland::goalline'],
  OL: ['superstar:Magnus Oyelaran::wall', 'starter:Clem Vandergrift::pull', 'starter:Ephraim Stone::cadence', 'role:Norris Gage::opening'],
  REC: ['superstar:Lucian Frost:WR:unguard', 'star:Mateo Silvera:WR:decoy', 'star:Harlan Brock:TE:lead', 'starter:Kit Sorensen:WR:slant',
        'starter:Jamal Winslow:WR:goroute', 'starter:Otto Greer:TE:seal', 'role:Benny Cho:WR:returner', 'role:Gordon Nash:TE:chip'],
  DL: ['superstar:Thaddeus Kane::goalwall', 'star:Nikolai Varga::bullrush', 'star:Ezekiel Brandt::edge', 'starter:Javon Pruitt::gap',
       'starter:Lars Dunham::batted', 'role:Mitch Corrigan::rotation'],
  LB: ['superstar:August Rainier::signal', 'star:Desmond Varley::disguise', 'starter:Hugo Bastian::film', 'starter:Rashad Emery::thump',
       'starter:Colin Whitaker::hook', 'role:Dale Fontaine::comeback', 'role:Arlo Lund::tackler'],
  DB: ['star:Malachi Rowe::robber', 'star:Quentin Ash::pick', 'starter:Devin Ostrander::slot', 'starter:Amos Tilley::help',
       'starter:Cedric Hale::support', 'role:Jonas Reece::nickel', 'role:Tyree Combs::dime'],
};
/* Won in league play. */
const SEASON = {
  RB: ['superstar:Jericho Vance::dual'],
  REC: ['starter:Dominic Shaw:TE:mismatch'],
  LB: ['star:Obadiah Cross::captain'],
};
const TIERS = {
  walkon:    { name: 'Walk-on',     cost: 0, power: 1 },
  role:      { name: 'Role player', cost: 1, power: 2 },
  starter:   { name: 'Starter',     cost: 2, power: 4 },
  star:      { name: 'Star',        cost: 4, power: 7 },
  superstar: { name: 'Superstar',   cost: 6, power: 10 },
};
const slug = n => n.toLowerCase().replace(/[^a-z]+/g, '-');
const CARDS = {};
function register(groups) {
  const ids = [];
  for (const [pos, list] of Object.entries(groups)) for (const s of list) {
    const [tier, name, label, ability] = s.split(':'), id = slug(name);
    CARDS[id] = { id, name, pos, label: label || pos, tier, ability: ability || null, cost: TIERS[tier].cost, power: TIERS[tier].power };
    ids.push(id);
  }
  return ids;
}
const anvils = register(BASE.anvils), comets = register(BASE.comets);
register(COLLECTIBLE);
register(SEASON);
const names = s => s.split(',').map(n => slug(n.trim()));

const TEAMS = {
  anvils: { name: 'Dayton Anvils', city: 'Dayton', short: 'DAY', style: 'Run-first', blurb: 'Pound the run, then burn them with play action.', deck: anvils },
  comets: { name: 'Reno Comets', city: 'Reno', short: 'REN', style: 'Pass-first', blurb: 'Spread them out, then change the play at the line.', deck: comets },
  foghorns: { name: 'Duluth Foghorns', city: 'Duluth', short: 'DUL', style: 'Defense-first', blurb: 'Win ugly. They punish the attack you repeat.',
    deck: names(`Simon Achebe, Cy Brannock, Walt Kessling, Perrin Oakes, Ignacio Bell, Bubba Strickland, Ephraim Stone, Clem Vandergrift, Norris Gage,
      Harlan Brock, Otto Greer, Jamal Winslow, Hollis Crane, Gordon Nash, Benny Cho,
      Thaddeus Kane, Nikolai Varga, Javon Pruitt, Lars Dunham, Mitch Corrigan, August Rainier, Desmond Varley, Rashad Emery, Hugo Bastian, Dale Fontaine,
      Malachi Rowe, Quentin Ash, Devin Ostrander, Cedric Hale, Jonas Reece`) },
  mirage: { name: 'Laredo Mirage', city: 'Laredo', short: 'LAR', style: 'Trick plays, toughest rival', blurb: 'Decoys everywhere. Guess wrong and they score.',
    deck: names(`Augustus Penhallow, Perry Nakai, Walt Kessling, Cassius Thorne, Ignacio Bell, Bubba Strickland, Ephraim Stone, Clem Vandergrift, Norris Gage,
      Lucian Frost, Mateo Silvera, Silas Quill, Dex Romero, Benny Cho, Gordon Nash,
      Barrett Knox, Lars Dunham, Leon Tupou, Mitch Corrigan, Skip Ferraro, Corey Vance-Hill, Jonah Tills, Emmett Rusk, Dale Fontaine, Arlo Lund,
      Quentin Ash, Trey Lockhart, Amos Tilley, Devin Ostrander, Tyree Combs`) },
  sawyers: { name: 'Boise Sawyers', city: 'Boise', short: 'BOI', style: 'Big blockers', blurb: 'You know the run is coming. Stopping it is the hard part.',
    deck: names(`Simon Achebe, Cy Brannock, Teddy Voss, Boone Tarkington, Perrin Oakes, Bubba Strickland, Big Mike Szymko, Clem Vandergrift, Norris Gage,
      Harlan Brock, Otto Greer, Hollis Crane, Silas Quill, Eli Stubbs, Gordon Nash,
      Moses Ironwood, Barrett Knox, Javon Pruitt, Dutch Kowalczyk, Mitch Corrigan, Rafe Castellano, Jonah Tills, Curtis Bly, Nate Okonjo, Wes Garrity,
      Kip Renner, Cedric Hale, Percy Langdon, Andre Mott, Luther Sayles`) },
  riptide: { name: 'Tacoma Riptide', city: 'Tacoma', short: 'TAC', style: 'Takeaways', blurb: 'Throw deep at your own risk.',
    deck: names(`Wendell Okafor-Lane, Perry Nakai, Lyle Amstutz, Ignacio Bell, Deuce Fairweather, Grady Tull, Ephraim Stone, Otis Bramble, Fitz Moreau,
      Jet Valentine, Jamal Winslow, Dex Romero, Silas Quill, Theo Banks-Ivey, Benny Cho,
      Nikolai Varga, Lars Dunham, Leon Tupou, Barrett Knox, Ike Mendel, Solomon Crowe, Rafe Castellano, Colin Whitaker, Corey Vance-Hill, Pat Oduya,
      Isaiah Nightingale, Quentin Ash, Amos Tilley, Donovan Ames, Jonas Reece`) },
  furies: { name: 'Macon Furies', city: 'Macon', short: 'MAC', style: 'Late-game', blurb: 'Build a lead early. They own the 4th quarter.',
    deck: names(`Dash Montclair, Perry Nakai, Walt Kessling, Milo Bassett, Perrin Oakes, Lamar Pyle, Gus Halvorsen, Otis Bramble, Dell Rucker,
      Quincy Adebayo-Reed, Roman Achterberg, Marv Delacroix, Tobias Finch, Otto Greer, Cal Dunphy,
      Thaddeus Kane, Dutch Kowalczyk, Reggie Slade, Mitch Corrigan, Hank Umber, Nate Okonjo, Emmett Rusk, Curtis Bly, Dale Fontaine, Arlo Lund,
      Donovan Ames, Zeke Purcell, Devin Ostrander, Tyree Combs, Vince Tallow`) },
};

const out = { ABILITIES, TIERS, CARDS, TEAMS };
if (typeof module !== 'undefined' && module.exports) module.exports = out; else root.HC_CARDS = out;
})(this);
