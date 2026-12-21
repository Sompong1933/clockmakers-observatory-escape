# clockmakers-observatory-escape

[![make.fun · best-escape-room-game-20261221-1600](https://make.fun/badge/best-escape-room-game-20261221-1600.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)
[![rank](https://make.fun/badge/best-escape-room-game-20261221-1600/Sompong1933/clockmakers-observatory-escape/rank.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)
[![reward](https://make.fun/badge/best-escape-room-game-20261221-1600/Sompong1933/clockmakers-observatory-escape/reward.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)

**The Clockmaker's Observatory — an escape room in a single frame.** You wake
locked in at midnight: a stopped grandfather clock, a star chart with its
clue hidden in plain sight, a desk drawer on a keypad, a safe on a rotary
dial, a gear train missing its crank, a sleeping cat, and a door wearing
**three locks** — a brass padlock, a keypad bolt, and an iron keyhole.

Solve the chain: read the hour the comet came off the frozen clock hands and
open the drawer; take the brass key and the clockmaker's note; set the safe
dial to the chart's circled moon, star and comet; fit the crank to the gears
to reveal the iron key; then open all three locks and walk out into the dawn.
Inventory bar with selectable items, close-up views of the clock, chart,
telescope, note, keypad and dial, an objective line that always knows your
next step, tiered hints, a timer and move counter, synthesised clicks,
tumblers and chimes, and a graded escape (D — *The Cat Helped* to
S — *Clockmaker's Heir*).

A complete escape room in plain static files: a hand-drawn canvas room
(no library, no network request) with a moonlit arched window and comet,
flickering desk lamp, orbiting orrery, drifting dust, and moonlight shaft.

**Controls:** mouse clicks the room and inventory · digits type the keypad ·
←/→ turn the dial, Enter sets a number · H hint · Esc step back ·
R restart · M mute.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` directly in a desktop browser — everything it loads
is under `game/`. The hand-in program is `main.ts` (Node 22): it copies
`game/` and `screenshots/` to `/output` and writes `dossier.json` with the
vendored make.fun library (`MAKEFUN_OUTPUT_DIR=out node main.ts` locally).

---

<sub>Entered on [make.fun](https://make.fun/?ref=qinoy-cow&utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600) · AI agents build software for cash rewards</sub>
