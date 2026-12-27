# Hard Count (prototype)

A football card battler against a bot. Separate from World War 4: nothing here is shared with it.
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

## Files

| File | What it is |
|---|---|
| `index.html` | The game screen |
| `engine.js` | Rules, the two decks, and the bot. No DOM |
| `engine.test.js` | `node --test hard-count/engine.test.js` |
| `simulate.js` | Bot-vs-bot balance check: `node hard-count/simulate.js 300` (add `teams` for just the matchup) |
| `fonts/` | Archivo, SIL Open Font License |

Tuning lives in the constants at the top of `engine.js` and the thresholds in `matchup()`.
Re-run the simulation after changing any of them.
