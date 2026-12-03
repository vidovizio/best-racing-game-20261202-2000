# Apex Rift

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/vidovizio/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/vidovizio/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Original top-down arcade racer built for the make.fun "Best Racing Game" bounty (deadline 2026-12-04).

## Game Overview

**Apex Rift** is a minimalist, zero-dependency 2D circuit racer. Race against three AI opponents on a peanut-shaped track with flowing corners and a tight mid-track kink. Three laps, best lap tracking, WebAudio-synthesised engine and tyre sounds — no external assets.

## Controls

| Key | Action |
|-----|--------|
| **W** / **↑** / **Left stick up** | Throttle |
| **S** / **↓** / **Left stick down** | Brake / Reverse |
| **A** / **←** / **Left stick left** | Steer left |
| **D** / **→** / **Right stick right** | Steer right |
| **Space** / **Enter** / **A button** | Start / Confirm / Restart |
| **Shift** / **B button** | Handbrake (drift) |
| **P** / **Esc** / **Start button** | Pause / Resume |

Mouse/touch works too: click/tap and drag to steer, a second finger (or right-click) throttles.

## How to Play

1. Open `game/index.html` in a desktop browser (Chrome/Firefox/Edge).
2. Press **Space** / **Enter** / click to start the countdown.
3. Complete **3 laps** as fast as you can.
4. Your best lap is saved locally — beat it next run!
5. At the result screen press **Space** / click to race again.

## Technical Notes

- Pure ES modules, no build step, no `node_modules`.
- Canvas 2D rendering at 1280×720 logical resolution, fixed 60 Hz simulation step.
- Catmull-Rom spline track from 12 control points (312 sampled segments).
- Arcade physics: velocity vector, heading, lateral slip, steer/throttle/brake/handbrake.
- Three AI rivals with pure-pursuit steering, lane offsets and skill variance.
- WebAudio synthesis: saw+square engine tone, filtered noise tyre screech, procedural beeps/jingles.
- Five UI phases: title → countdown → race → paused / result.
- Screenshots captured via `?shot=start|play|finish|result` query parameter.

## Screenshots

| | |
|---|---|
| ![Start](screenshots/1-start.jpg) | ![Play](screenshots/2-play.jpg) |
| ![Finish](screenshots/3-finish.jpg) | ![Result](screenshots/4-result.jpg) |

## License

MIT — see [LICENSE](LICENSE).
