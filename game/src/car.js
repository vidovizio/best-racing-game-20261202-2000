// The arcade car: velocity vector, heading and a steering/accel/brake/handbrake model.
// Pure TypeScript would complain about mutating a plain object, but this is fast and simple.

import { CAR } from './config.js';
import { clamp, wrapAngle } from './math.js';

/** One car's mutable state. */
export function createCarState(id, x, y, angle, isPlayer = false, name = '', color = '#fff') {
  return {
    id,
    isPlayer,
    name,
    color,
    x,
    y,
    angle,
    vx: 0,
    vy: 0,
    /** Total progress in samples; can go negative (grid) and grows unbounded. */
    total: 0,
    lastIdx: 0,
    lap: 0,
    lapStart: 0,
    bestLap: Infinity,
    lapTimes: [],
    finished: false,
    finishTime: 0,
    /** Current lateral slip magnitude for tyre marks / sound. */
    slip: 0,
    /** Distance from centreline (positive = right). */
    offDist: 0,
    /** For tyre marks: we keep a tiny history of when we were sliding. */
    markTimer: 0,
    /** Drift bonus state. */
    driftBonusActive: false,
    driftBonusTimer: 0,
    /** Active power-up effect. */
    powerupEffect: null, // {type: 'boost'|'oil', timer: number, strength: number}
    /** Invulnerability / flash after crash. */
    hitFlash: 0,
  };
}

/** One fixed step: apply inputs, drag, steering, lateral grip and integration. */
export function stepCar(car, control, dt, surface, track = null) {
  const { steer = 0, throttle = 0, brake = 0, handbrake = false } = control;
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const rightX = -forwardY;
  const rightY = forwardX;

  // Decompose velocity into forward / lateral.
  let fwd = car.vx * forwardX + car.vy * forwardY;
  let lat = car.vx * rightX + car.vy * rightY;

  // Throttle / brake.
  if (throttle) fwd += CAR.accel * dt;
  if (brake) {
    if (fwd > 4) fwd -= CAR.brake * dt;
    else fwd -= CAR.accel * 0.5 * dt; // creep into reverse
  }

  // Power-up: boost effect
  if (car.powerupEffect && car.powerupEffect.type === 'boost') {
    fwd *= car.powerupEffect.strength;
    car.powerupEffect.timer -= dt;
    if (car.powerupEffect.timer <= 0) car.powerupEffect = null;
  }

  // Speed clamp (before drag for deterministic feel).
  fwd = clamp(fwd, -CAR.reverseMax, CAR.maxSpeed);

  // Drag: stronger off-road.
  const drag = surface ? CAR.drag : CAR.offroadDrag;
  fwd -= fwd * drag * dt;

  // Power-up: oil effect reduces grip drastically
  let gripMult = 1.0;
  if (car.powerupEffect && car.powerupEffect.type === 'oil') {
    gripMult = car.powerupEffect.gripMult;
    car.powerupEffect.timer -= dt;
    if (car.powerupEffect.timer <= 0) car.powerupEffect = null;
  }

  // Lateral grip: exponential decay, looser when drifting or off-road.
  const baseGrip = (handbrake || !surface) ? CAR.driftGrip : CAR.grip;
  const grip = baseGrip * gripMult;
  lat *= Math.exp(-grip * dt);

  // Steering authority grows with speed; steering at low speed still works but gently.
  const authority = clamp(Math.abs(fwd) / 70, 0, 1);
  car.angle += wrapAngle(steer) * CAR.turnRate * authority * dt * (fwd < 0 ? -1 : 1);

  // Slip magnitude for effects (rough normalisation).
  car.slip = Math.abs(lat) / (Math.abs(fwd) + 40);

  // Drift bonus: when slip in sweet spot and throttle held, extra forward thrust.
  const inDriftZone = car.slip >= CAR.driftBonusSlipMin && car.slip <= CAR.driftBonusSlipMax;
  if (inDriftZone && throttle && fwd > 20 && surface) {
    fwd += CAR.driftBonusAccel * dt;
    car.driftBonusActive = true;
    car.driftBonusTimer = 0.15;
  } else {
    car.driftBonusTimer -= dt;
    if (car.driftBonusTimer <= 0) car.driftBonusActive = false;
  }

  // Recompose velocity into world space with the NEW angle (so the car actually turns).
  const nf = Math.cos(car.angle);
  const nr = -Math.sin(car.angle);
  car.vx = nf * fwd + nr * lat;
  car.vy = nr * fwd - nf * lat;

  // Integrate position.
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Off-road speed cap: if we drift way off, the simulation itself slows us down.
  if (!surface && Math.abs(fwd) > CAR.maxSpeed * CAR.offroadSpeed) {
    const scale = CAR.offroadSpeed * CAR.maxSpeed / Math.abs(fwd);
    fwd *= scale;
    car.vx = nf * fwd + nr * lat;
    car.vy = nr * fwd - nf * lat;
  }

  // Hit flash decay.
  if (car.hitFlash > 0) car.hitFlash -= dt;
}

/** Current speed in field pixels a second. */
export function speed(car) {
  return Math.hypot(car.vx, car.vy);
}

/** Current speed in display km/h. */
export function speedKmh(car) {
  return speed(car) * CAR.kmhPerPixel;
}

/** Apply a power-up effect to the car. */
export function applyPowerup(car, type, data) {
  if (type === 'boost') {
    car.powerupEffect = { type: 'boost', timer: data.duration ?? 1.5, strength: data.strength ?? 1.3 };
  } else if (type === 'oil') {
    car.powerupEffect = { type: 'oil', timer: data.duration ?? 2.0, gripMult: data.gripMult ?? 0.25 };
  }
}

/** Trigger hit flash on collision. */
export function triggerHitFlash(car) {
  car.hitFlash = 0.18;
}
