// The game loop: fixed-step simulation, input handling, audio, rendering and the
// five UI phases (title → countdown → race → paused / result). Also handles the
// `?shot=` screenshot flow by delegating to shots.js.

import { FIELD, STEP, TOTAL_LAPS, BEST_KEY, PLAYER, RIVALS } from './config.js';
import { buildTrack } from './track.js';
import { createRace } from './world.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { unlock, setEngine, setScreech, countdownBeep, finishJingle, thud } from './audio.js';
import { runShot, autoShot } from './shots.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');

// Screenshot mode owns the canvas entirely: hand off to shots.js and never boot the
// normal title/race loop, or the two renderers would fight over the same canvas.
if (shotName) {
  autoShot();
} else {
  bootGame();
}

function bootGame() {
  const track = buildTrack();
  const race = createRace(track);
  const input = createInput(canvas);
  const renderer = createRenderer(canvas, track);

  // Phase state.
  let phase = 'title';          // title | countdown | race | paused | result
  let countdown = 3;
  let banner = null;            // {text, sub, color, t, life}
  let lastTime = 0;
  let accumulator = 0;

  // Best lap from localStorage.
  let bestLap = Number(localStorage.getItem(BEST_KEY)) || null;

  // Countdown beep tracking.
  let lastCountdownInt = 4;

  /** The core loop. */
  function frame(now) {
    if (lastTime === 0) lastTime = now;
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;
    accumulator += dt;

    const controls = input.poll();

    // Pause toggle from input.
    if (controls.paused && phase === 'race') {
      phase = 'paused';
      renderer.startTransition(true);
    } else if (controls.paused && phase === 'paused') {
      phase = 'race';
      renderer.startTransition(false);
    }

    // Audio unlock on any interaction.
    if (controls.action || controls.throttle || controls.brake || Math.abs(controls.steer) > 0) {
      unlock();
    }

    // Phase transitions.
    if (phase === 'title') {
      if (controls.action) {
        phase = 'countdown';
        countdown = 3;
        lastCountdownInt = 4;
        race.reset();
        renderer.startTransition(false); // fade out title
      }
    } else if (phase === 'countdown') {
      countdown -= dt;
      const step = Math.ceil(countdown);
      // Play beep on each integer tick.
      if (step !== lastCountdownInt && step >= 0 && step <= 3) {
        countdownBeep(3 - step);
        lastCountdownInt = step;
      }
      if (countdown <= 0) {
        phase = 'race';
        countdown = 0;
        race.state.phase = 'race';
        race.state.countdown = 0;
        renderer.startTransition(true); // fade in race
      }
    } else if (phase === 'race') {
      // Fixed-step simulation.
      while (accumulator >= STEP) {
        const events = race.update(STEP, controls);
        handleEvents(events);
        accumulator -= STEP;
      }
      // Audio follows player.
      const player = race.state.cars[0];
      const kmh = Math.hypot(player.vx, player.vy) * 0.65;
      setEngine(kmh / 220, controls.throttle);
      setScreech(player.slip);

      // Update screen transitions.
      renderer.updateTransition(STEP);

      // Trigger screen shake on collisions (handled via events in world).
      // Could check for recent collisions here if needed.
    } else if (phase === 'result') {
      renderer.updateTransition(STEP);
      if (controls.action) {
        phase = 'title';
        race.reset();
        bestLap = Number(localStorage.getItem(BEST_KEY)) || null;
        renderer.startTransition(true);
      }
    } else if (phase === 'paused') {
      renderer.updateTransition(STEP);
    }

    // Update banner timer.
    if (banner) {
      banner.t -= dt;
      if (banner.t <= 0) banner = null;
    }

    // Build the view for the renderer.
    const view = {
      race,
      phase,
      countdown: phase === 'countdown' ? countdown : null,
      banner,
      bestLap,
    };

    renderer.draw(view);
    requestAnimationFrame(frame);
  }

  /** React to events emitted by the race step. */
  function handleEvents(events) {
    for (const e of events) {
      if (e.type === 'lap' && e.car.isPlayer) {
        const lap = e.car.lap;
        if (lap === TOTAL_LAPS) {
          banner = { text: 'FINAL LAP', sub: 'PUSH HARD', color: '#ffcf5a', t: 2.5, life: 2.5 };
        } else if (lap === 2) {
          banner = { text: 'LAP 2', sub: 'STAY CLEAN', color: '#39e1ff', t: 1.8, life: 1.8 };
        }
        // Update persisted best lap.
        if (e.car.bestLap < (bestLap || Infinity)) {
          bestLap = e.car.bestLap;
          localStorage.setItem(BEST_KEY, String(bestLap));
        }
      } else if (e.type === 'finish' && e.car.isPlayer) {
        phase = 'result';
        finishJingle();
        // Persist best.
        if (e.car.bestLap < (bestLap || Infinity)) {
          bestLap = e.car.bestLap;
          localStorage.setItem(BEST_KEY, String(bestLap));
        }
        renderer.startTransition(false); // fade to result
      }
    }
  }

  // Kick off.
  requestAnimationFrame(frame);

  // Expose for dev console.
  window.__race = race;
  window.__track = track;
}
