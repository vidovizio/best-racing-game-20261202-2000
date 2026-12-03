// Screenshot staging for the four mandatory images. The page runs with `?shot=NAME`
// and this module drives the race deterministically (autopilot on the player car) to
// the requested moment, draws one frame, and leaves the canvas holding it. The capture
// itself is done from outside (see README / shots.json) by reading canvas.toDataURL().

import { STEP, TOTAL_LAPS, CAR } from './config.js';
import { createRace } from './world.js';
import { buildTrack } from './track.js';
import { createRenderer } from './render.js';
import { speed } from './car.js';

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function wrapAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a <= -Math.PI) a += Math.PI * 2; return a; }

/** Pure-pursuit autopilot for the player car, so a shot always shows a real race. */
function autopilot(car, track) {
  const N = track.N;
  const { idx } = track.nearest(car.x, car.y, car.lastIdx);
  car.lastIdx = idx;
  const segLen = track.length / N;
  const spd = Math.hypot(car.vx, car.vy);
  const lookAhead = clamp(55 + spd * 0.25, 55, 140);
  const ahead = Math.round(lookAhead / segLen);
  const tp = track.pointAt((idx + ahead) % N);
  const tn = track.normalAt((idx + ahead) % N);
  const dx = tp.x + tn.x - car.x;
  const dy = tp.y + tn.y - car.y;
  const diff = wrapAngle(Math.atan2(dy, dx) - car.angle);
  const steer = clamp(diff * 2.3, -1, 1);

  function vFromCurve(samples) {
    const a1 = track.tangentAt(idx);
    const a2 = track.tangentAt((idx + samples) % N);
    const bend = Math.abs(wrapAngle(Math.atan2(a2.y, a2.x) - Math.atan2(a1.y, a1.x)));
    if (bend < 0.02) return 335;
    const radius = (samples * segLen) / bend;
    return Math.min(335, 3.15 * radius * 0.96);
  }
  const nearS = Math.round(70 / segLen);
  const farS = Math.round(130 / segLen);
  const targetSpeed = Math.min(vFromCurve(nearS), vFromCurve(farS)) * 0.99;
  let throttle = 0, brake = 0;
  if (spd < targetSpeed * 0.97) throttle = 1;
  else if (spd > targetSpeed * 1.04) brake = 1;
  const handbrake = vFromCurve(nearS) < 140 && Math.abs(diff) > 0.55;
  return { steer, throttle, brake, handbrake };
}

function makeView(race, phase, banner) {
  return { race, phase, countdown: null, banner, bestLap: race.overallBest() };
}

/** Simulate `seconds` of racing with the player on autopilot (no drawing). */
function advance(race, track, seconds) {
  const frames = Math.round(seconds / STEP);
  for (let f = 0; f < frames; f++) {
    const player = race.state.cars[0];
    race.update(STEP, autopilot(player, track));
  }
}

/** Run one named shot and leave the finished frame on the canvas. Resolves with name. */
export async function runShot(name) {
  const track = buildTrack();
  const race = createRace(track);
  const canvas = document.getElementById('game');
  const renderer = createRenderer(canvas, track);

  // Kick the lights out and start racing (world.js freezes physics until 'race').
  race.state.phase = 'race';
  race.state.countdown = 0;

  let view;
  if (name === 'start') {
    // Cover: FIRST SCREENSHOT - strongest cover. Race start, pack tight, dust/particles,
    // just after 3-2-1-GO, all 4 cars visible, dramatic moment. ~3.5 seconds in.
    advance(race, track, 4.0);
    // Add a banner to show the GO moment.
    const banner = { text: 'GO!', sub: '', color: '#ffcf5a', t: 1.0, life: 1.0 };
    view = makeView(race, 'race', banner);
  } else if (name === 'play') {
    // Mid-race: cars spread out, drift particles, tyre marks, power-ups visible,
    // boost/oil zones in action. ~18 seconds in (lap 2, tight corner).
    advance(race, track, 18.0);
    view = makeView(race, 'race', null);
  } else if (name === 'finish') {
    // Finish line crossing: player crossing line on final lap, rivals close behind,
    // particles, dramatic. ~55 seconds in.
    advance(race, track, 55.0);
    const banner = { text: 'FINISH', sub: `LAP ${TOTAL_LAPS}/${TOTAL_LAPS}`, color: '#ffcf5a', t: 1.2, life: 1.2 };
    view = makeView(race, 'race', banner);
  } else if (name === 'result') {
    // Same simulation, then the results screen with best lap + standings.
    advance(race, track, 55.0);
    view = makeView(race, 'result', null);
  } else {
    throw new Error(`unknown shot: ${name}`);
  }

  // Draw the single final frame, then mark ready (tab may be hidden, rAF won't fire).
  renderer.draw(view);
  document.body.dataset.shotDone = 'true';
  document.body.dataset.shot = name;
  return name;
}

/** Auto-run when `?shot=NAME` is present. Exposes the canvas for external capture. */
export function autoShot() {
  const params = new URLSearchParams(location.search);
  const name = params.get('shot');
  if (!name) return;
  runShot(name).catch(err => {
    document.body.dataset.shotError = String(err && err.message ? err.message : err);
    console.error(err);
  });
}
