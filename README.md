# Sunset Strikers — 5-a-side soccer

An original 5-a-side soccer game for make.fun's **"Make the best soccer game"**
bounty ($100 shared by the top 50; 1st $20). Free entry. It runs in a desktop
browser from static files with no network request, played with keyboard and mouse.

**The match:** Sunset Strikers (orange) vs Harbour Blues (blue) in the Golden
Hour Cup final — ninety match-minutes in ninety real seconds, under the
floodlights, in front of a crowd that jumps when a goal goes in.

## How to play

- **Move:** WASD or arrow keys (you control the home player nearest the ball —
  white ring, "YOU" tag, stamina bar above them).
- **Pass:** Space — to the best-placed teammate ahead of you.
- **Shoot:** K, or click anywhere on the pitch to shoot at that spot. Shots rise
  off the grass; aim for the far post.
- **Tackle:** X — poke the ball loose when you are tight on the carrier.
- **Sprint:** hold Shift — it drains stamina, which comes back when you ease off.
- **Pause:** P. **Mute:** M. **Restart:** R. **Kick off:** Enter or click.

## What's in the game

- Full match flow: kickoff, goals with a GOAL! celebration and crowd roar, kickoff
  to the conceding team, full-time whistle and a result screen with shots/saves.
- Passing that leads the receiver, pressing and tackling, shooting with lift,
  goalkeepers who track the ball, dive at shots and parry them wide, and posts
  that ping the ball back out.
- Stamina that rewards shaping a move rather than chasing the ball all game.
- Synthesised sound only (Web Audio): kicks, whistles, saves, the post, and a
  crowd bed that swells on a goal. No audio files, no network requests.
- Everything is original: the teams, players, names, art and sounds are our own.

## Layout

- `main.ts` — Node 22 entrypoint: copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json`.
- `serve.ts` — tiny static server for local play-testing (`node serve.ts`,
  then http://localhost:8080).
- `shots.json` — the four screenshot scenes (`?shot=start|play|goal|end`).
- `game/index.html` — the page; `game/src/` — the game, one job per file:
  `config.js` (tuning, teams, palette), `random.js` (seeded RNG),
  `world.js` (rules, physics, AI), `render.js` (drawing),
  `input.js` (keyboard + mouse), `audio.js` (synth sounds),
  `autopilot.js` (the driver screenshots and self-test play through),
  `shots.js` (screenshot staging), `main.js` (boot, loop, self-test).
- `vendor/makefun-game.ts` — the kit's library, copied unchanged.
- `screenshots/` — 4 real renders of the game's own code (1280×720 JPEG).

## Self-test

Open `http://localhost:8080/index.html?selftest=1` — a scripted full match
runs through the game's own update path (win possession, complete a pass,
take a shot, score a close-range goal, reach full time) and reports
`SELFTEST PASS` or the failing phase in the page title.

MIT licensed (see LICENSE).
