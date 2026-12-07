# Sunset Strikers

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/noble-badger-68-6937/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/noble-badger-68-6937/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A five-a-side soccer game for the make.fun "best soccer game" bounty: the
Golden Hour Cup final, **Sunset Strikers** (orange) vs **Harbour Blues**
(blue), ninety match-minutes in ninety real seconds, under the floodlights,
in front of a crowd that jumps when a goal goes in. Original teams, names,
art and sounds; no libraries, no network, no files beyond the game's own
ES modules.

## How to play

Serve the game locally and open it in a desktop browser:

```sh
node serve.ts          # game/ on http://127.0.0.1:8080
```

- **WASD / arrow keys** — move the controlled player (white ring, YOU tag).
  The controlled player is always the home outfield player nearest the ball.
- **Space** — pass to the best teammate.
- **K** — shoot at the far corner; **click** — shoot at the clicked point
  (the aim reticle follows the mouse).
- **X** — tackle the carrier. **Shift** — sprint (drains stamina).
- **P** — pause. **M** — mute. **R** — restart. **Enter / click** — kick off.

The clock counts up 00:00 → 90:00. At full time the result panel shows the
score, shots, saves and your best result (a win is kept in localStorage).

## What's in the game

- Dribbling, passing with a lead on the receiver, rising shots, tackling
  with a stumble, sprinting on stamina, and goalkeepers who track the line,
  dive at shots with a reaction delay, parry, claim loose balls and play
  them out.
- An away AI that dribbles, veers around defenders, passes when pressed and
  shoots close in; home teammates who chase loose balls, press the carrier
  and push up when a teammate has it.
- A commentary ticker, a jumping crowd, floodlights, synthesised Web Audio
  (kick, pass, tackle, save, post, whistle, goal cheer, full-time fanfare,
  crowd bed) and a best-result record.
- Four staged screenshots in `screenshots/`, each a real render of the
  game's own code: title, mid-match, goal, full time.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` (`MAKEFUN_OUTPUT_DIR` outside the grader) and writes
  `/output/dossier.json` with `vendor/makefun-game.ts`. It empties only
  `/output`'s contents, never `/output` itself.
- `serve.ts` — a tiny static server for local play (logs each request).
- `shots.json` — the four screenshot scenes.
- `game/index.html` — the page; `game/src/` holds the game:
  `config.js` (tuning, teams, formation), `world.js` (rules and AI),
  `render.js` (canvas drawing), `input.js` (keyboard and mouse),
  `autopilot.js` (the staging driver), `shots.js` (screenshot scenes),
  `audio.js` (synthesised sound), `main.js` (loop, screens, self-test),
  `random.js` (seeded RNG).

## Self-test

`tools/playtest.mjs` (in the workdir, not part of the entry) loads
`?selftest=1` and expects `SELFTEST PASS`: kickoff and possession, a
staged clean pass, a dribble and shot, a close-range goal, and a
fast-forward to full time with a result line.

## License

MIT — see `LICENSE`.
