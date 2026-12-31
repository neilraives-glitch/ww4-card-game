# Hard Count (prototype)

A football card collecting and deck building game against 23 bot teams, with seasons and playoffs. Separate from World War 4: nothing here is shared with it.
No dice, no spins, no random packs. The only chance is the order of your shuffled decks.

Open `/hard-count/` on the dev server (`python devserver.py 5500` from the repo root).

## Rules

- **Lineup:** offense is 1 QB, 1 RB, 1 OL, 3 WR/TE. Defense is 2 DL, 2 LB, 2 DB. Unfilled spots are free walk-ons with 1 power.
- **Payroll:** $6M each quarter; unspent money carries over. Signed players stay all game.
- **Tiers (cost / power):** role $1M / 2, starter $2M / 4, star $4M / 7, superstar $6M / 10. Stars and superstars have abilities. Tiers never change.
- **Decks:** 15 offense + 15 defense, at most 2 superstars and 5 stars. Draw 4 + 4 to open, then 3 a quarter from either deck.
- **Matchups:** run = RB + OL vs DL. Short = QB + short receivers vs LB. Deep = QB + deep receivers vs DB. Each pass lane needs at least one receiver.
- **Each quarter:** sign in secret, reveal both lineups, then secretly choose one matchup to attack and one to defend (+6). Both teams get a drive.
- **Result by margin:** +7 touchdown (7), +1 field goal (3), 0 to -7 stop, -8 turnover (the other team gets +3 next quarter).
- Tied after four quarters: one overtime quarter, then it stands as a tie.

## Seasons

- Pick one of 24 teams (or make your own club). Each season draws seven opponents from the rest, with more contenders in seasons 2 and 3, and teams you haven't met come first.
- Eight teams, seven games: you meet each opponent once. Win = 2 points in the table, tie = 1, then point difference.
- Top four make the playoffs: 1 v 4 and 2 v 3, then a final. Playoff games stay in overtime until someone leads; one still tied after quarter 12 goes to the higher seed.
- The other clubs' results are real games between their decks (`HC.autoplay`), never invented scores.
- Payout at the end: title 600, lost final 300, lost semifinal 150, missed 50, on top of each game's coins.
- Quitting a season game forfeits it 0-7. Closing the page does not; the game resumes.

## Collection

- 103 players. You start with 30 (the run-first or pass-first starter deck) and own cards for good.
- **No randomness in getting cards.** Each has a fixed coin price (role 50, starter 100, star 300, superstar 600; half for cards with no ability) or is the stated reward for one of eleven goals.
- Coins: win 100, tie 75, loss 50, first win over each rival +100. Quitting pays nothing.
- Up to five decks: 15 offense + 15 defense, enough players to fill all 12 spots, at most 2 superstars and 5 stars.
- The club is saved in `localStorage`, and also to the player's private `data/users/<id>/club` document where the page runs as a claude.ai artifact. The save with the higher `rev` wins.

## Team names and logos

The teams are real USFL, XFL and UFL teams. Their names and logos belong to their owners, and this project has no license to them.
`logos/` is git-ignored because this repository is public; without it the game shows team colors and initials.
Before any public release, get permission or replace the teams: everything about them is in `teams.js` and `logos/`.

## Match prototype

`match/` is a separate try at a deeper match: play cards, tired players, a real field with downs, and answers after both calls are shown.
It shares only player names, the font and logos with the main game. Two teams for now.
Run `node hard-count/match/simulate.js 400` to compare ways of playing against the full bot, and `node --test hard-count/match/match.test.js` for the rules.
To put it on a page of its own, copy `match/`, `cards.js`, `fonts/` and `logos/` into one folder and drop the `../` from the paths in `index.html`.

## Files

| File | What it is |
|---|---|
| `index.html` | The game screen |
| `cards.js` | All 100 cards, abilities and the two starter decks. Card ids are saved in collections, so don't rename cards |
| `teams.js` | The 24 teams: names, colors, styles, decks and difficulty ranking |
| `tools/logos.py` | Makes `logos/` from a folder of team PNGs |
| `engine.js` | Rules and the bot. No DOM |
| `season.js` | Schedule, standings, playoffs. No DOM |
| `profile.js` | Collection, deck rules, prices, goals and rewards. No DOM |
| `*.test.js` | `node --test hard-count/*.test.js` |
| `simulate.js` | Bot-vs-bot balance check: `node hard-count/simulate.js 200 ranks` (or `decisions`, `collection`, `season`) |
| `fonts/` | Archivo, SIL Open Font License |

Tuning lives in `cards.js`, the constants at the top of `engine.js` and the thresholds in `matchup()`.
Re-run the simulation after changing any of them.
