/* Hard Count: match prototype — players, abilities, play cards and two teams.
   Names and tiers come from ../cards.js; what the cards do is new here. */
(function (root) {
'use strict';
const { CARDS } = typeof require === 'function' ? require('../cards.js') : root.HC_CARDS;
const TIERS = {
  walkon:    { name: 'Walk-on',     cost: 0, power: 1 },
  role:      { name: 'Role player', cost: 1, power: 3 },
  starter:   { name: 'Starter',     cost: 2, power: 5 },
  star:      { name: 'Star',        cost: 5, power: 7 },
  superstar: { name: 'Superstar',   cost: 8, power: 9 },
};
/* What stars do. The effects live in engine.js under the same keys. */
const ABILITIES = {
  general:   ['Field general', 'Your Audibles are free.'],
  playact:   ['Play fake', 'Your Play Actions are free.'],
  workhorse: ['Workhorse', '+2 on runs, and never gets tired.'],
  grader:    ['Road grader', '+2 on runs, and +2 more with a Power Run.'],
  pocket:    ['Clean pocket', 'Blitzes add nothing against your passes.'],
  clutch:    ['Clutch', '+4 on 3rd and 4th down when the ball goes to him.'],
  deep:      ['Deep threat', '+3 on deep passes to him.'],
  valve:     ['Safety valve', 'Short passes to him always gain at least 4.'],
  motor:     ['High motor', 'Stacking the run doesn’t tire your line.'],
  rush:      ['Pass rush', 'Your Blitzes get +3.'],
  roam:      ['Sideline to sideline', 'Also adds +3 against runs and deep passes.'],
  hawk:      ['Ball hawk', 'Interceptions need a loss of 5, not 8.'],
  nofly:     ['No-fly zone', 'Deep passes gain at most 20 against you.'],
  shutdown:  ['Shutdown', 'Turns off the ability of any receiver thrown to deep.'],
};
const HAS = {
  'wendell-okafor-lane': 'playact', 'boone-tarkington': 'workhorse', 'gus-halvorsen': 'grader', 'quincy-adebayo-reed': 'clutch',
  'moses-ironwood': 'motor', 'harlan-brock': 'valve', 'solomon-crowe': 'roam', 'malachi-rowe': 'hawk',
  'dash-montclair': 'general', 'anders-lindqvist': 'pocket', 'jet-valentine': 'deep', 'roman-achterberg': 'valve',
  'viktor-strand': 'rush', 'isaiah-nightingale': 'nofly', 'trey-lockhart': 'shutdown',
};
/* side: which side of the ball. when: 'set' goes in with your call,
   'answer' is played after both calls are shown. lanes: attacks it works with. */
const ALL = ['run', 'short', 'deep'];
const P = (name, side, when, cost, lanes, text) => ({ name, side, when, cost, lanes, text });
const PLAYS = {
  power:  P('Power Run',     'off', 'set', 1, ['run'], '+5, and your back doesn’t tire.'),
  draw:   P('Draw',          'off', 'set', 1, ['run'], '+9 if they stack a pass or Blitz.'),
  slant:  P('Quick Slant',   'off', 'set', 1, ['short'], '+5, and your receiver doesn’t tire.'),
  screen: P('Screen',        'off', 'set', 1, ['short'], '+3, or +13 into a Blitz.'),
  action: P('Play Action',   'off', 'set', 2, ['short', 'deep'], '+4, or +9 if your last snap was a run.'),
  double: P('Double Move',   'off', 'set', 2, ['deep'], '+4, or +9 if either of their DBs is tired.'),
  hurry:  P('Hurry-up',      'off', 'set', 1, ALL, '+3, and their tired players don’t recover.'),
  audible:P('Audible',       'off', 'answer', 2, ALL, 'Switch to a different attack. Your play card is lost.'),
  effort: P('Second Effort', 'off', 'answer', 1, ALL, '+6 on this snap.'),
  protect:P('Max Protect',   'off', 'answer', 1, ['short', 'deep'], '+4, and cancels a Blitz.'),
  check:  P('Checkdown',     'off', 'answer', 1, ['short', 'deep'], 'Take 6 yards instead. Can’t be intercepted.'),
  blitz:  P('Blitz',         'def', 'set', 2, ALL, '+8 against passes, but -3 against runs.'),
  runblitz:P('Run Blitz',    'def', 'set', 1, ALL, '+8 against runs, but -3 against deep passes.'),
  cover:  P('Cover Two',     'def', 'set', 1, ALL, '+8 against deep passes.'),
  robber: P('Robber',        'def', 'set', 1, ALL, '+7 against short passes.'),
  goal:   P('Goal-line Stand','def','set', 1, ALL, '+8 inside your own 20.'),
  film:   P('Film Study',    'def', 'set', 1, ALL, '+9 if they repeat their last attack.'),
  shift:  P('Shift',         'def', 'answer', 2, ALL, 'Move your stack to the attack they called.'),
  swat:   P('Swat',          'def', 'answer', 1, ['short', 'deep'], '+6 against this pass.'),
  gang:   P('Gang Tackle',   'def', 'answer', 1, ['run'], '+6 against this run.'),
  jump:   P('Jump the Route','def', 'answer', 2, ['short', 'deep'], '+3, and a pass that loses is intercepted.'),
};
const TEAMS = {
  panthers: {
    logo: 'michigan-panthers', city: 'Michigan', nick: 'Panthers', short: 'MCH', color: '#6d1530', style: 'Ground game',
    level: 'Harder side', blurb: 'Run until they stack it, then fake the run and throw.',
    roster: ['wendell-okafor-lane', 'cy-brannock', 'teddy-voss', 'boone-tarkington', 'ozzie-funderburk', 'lamar-pyle', 'gus-halvorsen', 'big-mike-szymko', 'dell-rucker',
      'quincy-adebayo-reed', 'harlan-brock', 'marv-delacroix', 'tobias-finch', 'eli-stubbs', 'jory-pike',
      'moses-ironwood', 'dutch-kowalczyk', 'reggie-slade', 'hank-umber', 'tiny-vasquez', 'solomon-crowe', 'hugo-bastian', 'curtis-bly', 'nate-okonjo', 'wes-garrity',
      'percy-langdon', 'malachi-rowe', 'kip-renner', 'luther-sayles', 'bo-whitlow'],
    book: ['power', 'power', 'draw', 'action', 'action', 'hurry', 'effort', 'audible', 'runblitz', 'blitz', 'film', 'cover', 'gang', 'shift', 'swat'],
  },
  roughnecks: {
    logo: 'houston-roughnecks', city: 'Houston', nick: 'Roughnecks', short: 'HOU', color: '#0f2b5c', style: 'Spread passing',
    level: 'Easier side', blurb: 'Rotate fresh receivers, blitz often, and change the play at the line.',
    roster: ['dash-montclair', 'perry-nakai', 'lyle-amstutz', 'deuce-fairweather', 'milo-bassett', 'grady-tull', 'anders-lindqvist', 'otis-bramble', 'fitz-moreau',
      'jet-valentine', 'roman-achterberg', 'silas-quill', 'dex-romero', 'theo-banks-ivey', 'cal-dunphy',
      'viktor-strand', 'leon-tupou', 'barrett-knox', 'skip-ferraro', 'ike-mendel', 'corey-vance-hill', 'emmett-rusk', 'jonah-tills', 'pat-oduya', 'rudy-marsh',
      'isaiah-nightingale', 'trey-lockhart', 'donovan-ames', 'zeke-purcell', 'vince-tallow'],
    book: ['slant', 'slant', 'screen', 'double', 'hurry', 'audible', 'protect', 'check', 'blitz', 'blitz', 'cover', 'robber', 'swat', 'shift', 'jump'],
  },
};
const PLAYERS = {};
for (const t of Object.values(TEAMS)) for (const id of t.roster) {
  const c = CARDS[id];
  PLAYERS[id] = { id, name: c.name, pos: c.pos, label: c.label, tier: c.tier, cost: TIERS[c.tier].cost, power: TIERS[c.tier].power, ability: HAS[id] || null };
}
const out = { TIERS, ABILITIES, PLAYS, TEAMS, PLAYERS };
if (typeof module !== 'undefined' && module.exports) module.exports = out; else root.HM_DATA = out;
})(this);
