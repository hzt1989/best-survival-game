# best-survival-game

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/hzt1989/best-survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/hzt1989/best-survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

**Emberwild** — a complete 2D survival game that plays offline in a desktop browser. You wake on a wild island with nothing but your hands: chop wood, mine stone, pick berries, craft an axe, light a campfire to hold the wolves back, and build a shelter before dawn of Day 4. Days are for gathering; nights belong to the wolf packs. Hunger drains, starvation bites, and every resource you spend is a choice — a campfire's light is safety, a shelter is victory.

- Day/night cycle with real consequences: nights are darker, colder, and full of wolves
- Health + hunger HUD, backpack (B), crafting (C), hotbar (1–5)
- Gathering (trees, rocks, berry bushes), crafting (axe, campfire, shelter), combat, wolf drops
- Win by surviving three nights with a shelter standing; lose when your health hits zero
- Original hand-drawn flat art, no libraries, no network requests — just static files

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Or hand the game in the way make.fun grades it:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | Move |
| Click / E | Gather nearby, attack toward cursor |
| Space | Swing |
| Q / F | Eat berries / meat |
| B / Tab | Backpack |
| C | Crafting |
| 4 / 5 | Place campfire / shelter |
| H | Help |

---

<sub>Entered on [make.fun](https://make.fun/?ref=z2bnx8gk&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
