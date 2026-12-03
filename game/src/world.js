// The race: four cars on the circuit, lap counting, finishing, standing order and the
// little tyre-mark / dust effects that make the screenshots alive.

import { TOTAL_LAPS, RIVALS, PLAYER, CAR } from './config.js';
import { clamp, wrapAngle, lerp } from './math.js';
import { createCarState, stepCar, speed } from './car.js';
import { driveAI } from './ai.js';

/** Push the car back towards the centreline when it has wandered miles away. */
function contain(car, track) {
  const { on, dist, idx } = track.onTrack(car.x, car.y, car.lastIdx);
  if (dist <= track.halfW * 2) return;
  // Strong pull back.
  const n = track.normalAt(idx);
  const targetX = track.pointAt(idx).x + n.x * track.halfW * 0.6;
  const targetY = track.pointAt(idx).y + n.y * track.halfW * 0.6;
  car.x = lerp(car.x, targetX, 0.35);
  car.y = lerp(car.y, targetY, 0.35);
  // Damp velocity hard so we don't slingshot.
  car.vx *= 0.3;
  car.vy *= 0.3;
}

/** Simple circle-circle push-apart between the four cars. */
function resolveCollisions(cars) {
  const r = CAR.width * 0.7;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const rr = r * r;
      if (d2 < rr && d2 > 0.01) {
        const d = Math.sqrt(d2);
        const push = (rr - d) * 0.5 / d;
        a.x -= dx * push; a.y -= dy * push;
        b.x += dx * push; b.y += dy * push;
        // Damp a bit so we don't bounce forever.
        a.vx *= 0.8; a.vy *= 0.8;
        b.vx *= 0.8; b.vy *= 0.8;
      }
    }
  }
}

/** Create a fresh race state (cars on the grid, timers zeroed). */
function createRaceState(track) {
  const N = track.N;
  // Grid: two rows of two cars each. Row 0 is the pole pair, row 1 behind them.
  // Player starts 3rd (row 1, left slot).
  const gridSlots = [
    { row: 0, side: -1, isRival: 0 },   // VEX pole
    { row: 0, side: 1,  isRival: 1 },   // ORIN 2nd
    { row: 1, side: -1, isPlayer: true }, // YOU   3rd
    { row: 1, side: 1,  isRival: 2 },   // TALON 4th
  ];

  const cars = [];
  for (let s = 0; s < gridSlots.length; s++) {
    const slot = gridSlots[s];
    const rowOffset = 10 + slot.row * 14; // samples behind the start line
    const idx = (N - rowOffset) % N;
    const p = track.pointAt(idx);
    const t = track.tangentAt(idx);
    const n = track.normalAt(idx);
    const lane = slot.side * 9;
    if (slot.isPlayer) {
      cars.push(createCarState(
        0, p.x + n.x * lane, p.y + n.y * lane, Math.atan2(t.y, t.x),
        true, PLAYER.name, PLAYER.color
      ));
    } else {
      const r = RIVALS[slot.isRival];
      const rivalCar = createCarState(
        s + 1, p.x + n.x * lane, p.y + n.y * lane, Math.atan2(t.y, t.x),
        false, r.name, r.color
      );
      rivalCar.rivalIndex = slot.isRival;
      cars.push(rivalCar);
    }
  }

  // Initialise each car's progress bookkeeping from its grid sample.
  for (const c of cars) {
    c.lastIdx = track.nearest(c.x, c.y).idx;
    c.total = c.lastIdx - N; // negative because we're behind the line
    c.lapStart = 0;
  }

  // Tyre marks: {x, y, angle, alpha}. Capped, oldest fade out.
  const marks = [];
  // Dust puffs off-road: {x, y, r, alpha}.
  const dust = [];

  return {
    track,
    cars,
    time: 0,
    marks,
    dust,
    phase: 'grid',     // grid | countdown | race | paused | result
    countdown: 3,
    finished: false,
    finishTime: 0,
    winnerId: -1,
    events: [],
  };
}

/** The public API returned to main.js. */
export function createRace(track) {
  const state = createRaceState(track);

  function reset() {
    Object.assign(state, createRaceState(track));
  }

  /** One fixed step. `input` is the player's {steer,throttle,brake,handbrake}.
   *  Returns an array of events that happened this step. */
  function update(dt, input) {
    state.events.length = 0;
    if (state.phase !== 'race') {
      // During countdown we only tick the clock; physics is frozen.
      if (state.phase === 'countdown') {
        state.countdown -= dt;
        if (state.countdown <= 0) {
          state.phase = 'race';
          state.countdown = 0;
        }
      }
      return state.events;
    }

    state.time += dt;
    const N = track.N;

    // Step every car.
    for (let i = 0; i < state.cars.length; i++) {
      const car = state.cars[i];
      const control = car.isPlayer ? input : driveAI(car, track, dt, RIVALS[car.rivalIndex]);
      const onSurf = track.onTrack(car.x, car.y, car.lastIdx).on;
      stepCar(car, control, dt, onSurf);

      // Progress bookkeeping.
      const { idx } = track.nearest(car.x, car.y, car.lastIdx);
      let d = idx - car.lastIdx;
      if (d > N / 2) d -= N;
      if (d < -N / 2) d += N;
      car.lastIdx = idx;
      car.total += d;

      // Lap detection.
      const completed = Math.floor(car.total / N);
      if (completed > car.lap) {
        const thisLap = state.time - car.lapStart;
        car.lapTimes.push(thisLap);
        if (thisLap < car.bestLap) car.bestLap = thisLap;
        car.lapStart = state.time;
        car.lap = completed;
        state.events.push({ type: 'lap', car, lap: car.lap, time: thisLap });
      }
    }

    // Containment and collisions.
    for (const c of state.cars) contain(c, track);
    resolveCollisions(state.cars);

    // Tyre marks / dust from the player (keeps the arrays small).
    const player = state.cars[0];
    const onSurf = track.onTrack(player.x, player.y, player.lastIdx).on;
    if (player.slip > 0.45 && onSurf) {
      const ang = player.angle;
      const rx = Math.cos(ang + Math.PI / 2);
      const ry = Math.sin(ang + Math.PI / 2);
      const backX = player.x - Math.cos(ang) * (CAR.length * 0.45);
      const backY = player.y - Math.sin(ang) * (CAR.length * 0.45);
      state.marks.push({
        x: backX + rx * 5, y: backY + ry * 5, a: ang, life: 1.0,
      });
      state.marks.push({
        x: backX - rx * 5, y: backY - ry * 5, a: ang, life: 1.0,
      });
      if (state.marks.length > 300) state.marks.splice(0, state.marks.length - 300);
    }
    if (!onSurf && Math.random() < 0.35) {
      state.dust.push({
        x: player.x + (Math.random() - 0.5) * 24,
        y: player.y + (Math.random() - 0.5) * 24,
        r: 3 + Math.random() * 5,
        life: 0.6,
      });
      if (state.dust.length > 80) state.dust.splice(0, state.dust.length - 80);
    }

    // Fade marks & dust.
    for (const m of state.marks) m.life -= dt * 0.7;
    for (const d of state.dust) d.life -= dt * 2.5;
    if (state.marks.length && state.marks[0].life <= 0) {
      const i = state.marks.findIndex(m => m.life > 0);
      if (i > 0) state.marks.splice(0, i);
    }
    if (state.dust.length && state.dust[0].life <= 0) {
      const i = state.dust.findIndex(d => d.life > 0);
      if (i > 0) state.dust.splice(0, i);
    }

    // Finish detection: first car to complete TOTAL_LAPS.
    for (const car of state.cars) {
      if (!car.finished && car.lap >= TOTAL_LAPS) {
        car.finished = true;
        car.finishTime = state.time;
        state.events.push({ type: 'finish', car, time: state.time });
        if (state.finished === false) {
          state.finished = true;
          state.finishTime = state.time;
          state.winnerId = car.id;
        }
      }
    }

    return state.events;
  }

  /** Current standing order: finished cars first (by finishTime), then by total desc. */
  function standings() {
    return [...state.cars].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished) return a.finishTime - b.finishTime;
      return b.total - a.total;
    });
  }

  /** Player's 1-based position. */
  function playerPos() {
    const order = standings();
    return order.findIndex(c => c.isPlayer) + 1;
  }

  /** Player's current lap display (1..TOTAL_LAPS). */
  function playerLap() {
    return Math.min(state.cars[0].lap + 1, TOTAL_LAPS);
  }

  /** Best lap among all cars (for the result screen). */
  function overallBest() {
    let best = Infinity;
    for (const c of state.cars) if (c.bestLap < best) best = c.bestLap;
    return Number.isFinite(best) ? best : null;
  }

  return Object.freeze({
    get state() { return state; },
    reset,
    update,
    standings,
    playerPos,
    playerLap,
    overallBest,
    track,
  });
}
