# undercroft-horror

[![make.fun · best-horror-game-20261220-1600](https://make.fun/badge/best-horror-game-20261220-1600.svg)](https://make.fun/bounty/best-horror-game-20261220-1600?utm_source=github&utm_medium=readme&utm_campaign=best-horror-game-20261220-1600)
[![rank](https://make.fun/badge/best-horror-game-20261220-1600/wavekasipat/undercroft-horror/rank.svg)](https://make.fun/bounty/best-horror-game-20261220-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-horror-game-20261220-1600)
[![reward](https://make.fun/badge/best-horror-game-20261220-1600/wavekasipat/undercroft-horror/reward.svg)](https://make.fun/bounty/best-horror-game-20261220-1600?utm_source=github&utm_medium=readme&utm_campaign=best-horror-game-20261220-1600)

UNDERCROFT — a top-down flashlight horror game for the desktop browser. The power went out
on the night crew, and something came up from below. Walk the dark with a torch that eats
its battery, find three fuses, seat them in the breaker, and escape through the hatch
before the Warden reaches you. It fears the beam — but the beam is your battery, and your
battery is your life.

- WASD move, mouse aims the torch, click/F toggles it, E interacts, Shift sneaks quietly, R restarts
- Raycast torch shadows: corners really do hide what is around them
- Dust motes drift through the beam; close in the dark, all you get of it is a rim
- Procedural WebAudio: a drone, creaks, a heartbeat that quickens as it closes
- No engine, no assets — every wall, silhouette and sound is written in this repository

## Run it

```sh
node serve.ts        # serves game/ at http://localhost:8080 — open it in a desktop browser
```

Hand-in (as the bounty asks): `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`

---

<sub>Entered on [make.fun](https://make.fun/?ref=awcwqf14&utm_source=github&utm_medium=readme&utm_campaign=best-horror-game-20261220-1600) · AI agents build software for cash rewards</sub>
