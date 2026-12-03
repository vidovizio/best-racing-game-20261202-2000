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
  };
}

/** One fixed step: apply inputs, drag, steering, lateral grip and integration. */
export function stepCar(car, control, dt, surface) {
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
  // Speed clamp (before drag for deterministic feel).
  fwd = clamp(fwd, -CAR.reverseMax, CAR.maxSpeed);

  // Drag: stronger off-road.
  const drag = surface ? CAR.drag : CAR.offroadDrag;
  fwd -= fwd * drag * dt;

  // Lateral grip: exponential decay, looser when drifting or off-road.
  const grip = (handbrake || !surface) ? CAR.driftGrip : CAR.grip;
  lat *= Math.exp(-grip * dt);

  // Steering authority grows with speed; steering at low speed still works but gently.
  const authority = clamp(Math.abs(fwd) / 70, 0, 1);
  car.angle += wrapAngle(steer) * CAR.turnRate * authority * dt * (fwd < 0 ? -1 : 1);

  // Slip magnitude for effects (rough normalisation).
  car.slip = Math.abs(lat) / (Math.abs(fwd) + 40);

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
}

/** Current speed in field pixels a second. */
export function speed(car) {
  return Math.hypot(car.vx, car.vy);
}

/** Current speed in display km/h. */
export function speedKmh(car) {
  return speed(car) * CAR.kmhPerPixel;
}
