# Apex Rift

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/vidovizio/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/vidovizio/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Original top-down arcade racer built for the make.fun "Best Racing Game" bounty (deadline 2026-12-04).

## Game Overview

**Apex Rift** is a minimalist, zero-dependency 2D circuit racer. Race against three AI opponents on a peanut-shaped track with flowing corners and a tight mid-track kink. Three laps, best lap tracking, WebAudio-synthesised engine and tyre sounds — no external assets.

## New Features (Enhanced Version)

- **Smarter AI with Racing Line**: Opponents now hunt apexes, adjust their line for upcoming corners, and scale difficulty each lap (+3.5% per lap, max +7%).
- **Drift Bonus System**: Hold a controlled drift (slip 0.35–0.75) while accelerating to earn a temporary forward thrust bonus — master the "perfect drift" for extra speed.
- **Power-Ups on Track**: 3 **Boost Pads** (green arrows) give a 1.25–1.35× speed burst; 2 **Oil Slicks** (dark iridescent patches) slash grip to 25–30% for 2–2.5s. Both respawn after cooldown.
- **Particle Effects**: Drift dust, crash sparks/smoke, boost trails, oil droplets, and screen shake on impact — all with a capped particle system.
- **Parallax Background**: Three scrolling layers (mountains, trees, foreground details) that follow the camera for depth.
- **Enhanced Visuals**: Detailed car bodies with gradients, highlights, rear wings, nose cones, hit-flash on collision, drift bonus indicator.
- **Complete HUD**: Race position (1st/2nd/3rd/4th with gold for 1st), lap counter, best lap, speedometer, race clock, **mini track map** (bottom center) showing all cars, power-ups, and the start/finish line.
- **Polished Transitions**: 3-2-1-GO countdown with beeps, fade-in/out screen transitions between phases, "FINAL LAP" and "FINISH" banners.
- **Result Screen**: Final position, total race time, best lap, per-lap split times (gold highlight for best), opponent gaps.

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
- Catmull-Rom spline track from 19 control points (494 sampled segments).
- Arcade physics: velocity vector, heading, lateral slip, steer/throttle/brake/handbrake, drift bonus, power-up effects.
- Three AI rivals with pure-pursuit steering, racing-line apex hunting, lane offsets, skill variance, and per-lap difficulty scaling.
- WebAudio synthesis: saw+square engine tone, filtered noise tyre screech, procedural beeps/jingles.
- Five UI phases: title → countdown → race → paused / result.
- Particle system: drift, crash, boost, oil, smoke (max 500 particles).
- Parallax renderer with 3 background layers, camera follow with lerp, screen shake.
- Screenshots captured via `?shot=start|play|finish|result` query parameter.

## Screenshots

| | |
|---|---|
| ![Start](screenshots/1-start.jpg) | ![Play](screenshots/2-play.jpg) |
| ![Finish](screenshots/3-finish.jpg) | ![Result](screenshots/4-result.jpg) |

## License

MIT — see [LICENSE](LICENSE).
