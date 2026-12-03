// The opponents: pure-pursuit steering towards a look-ahead point on the centreline,
// plus a simple corner-speed target. Each rival has a lane offset and a skill factor
// so they don't all drive identically.

import { CAR, RIVALS } from './config.js';
import { clamp, wrapAngle, lerp } from './math.js';
import { speed } from './car.js';

/** One update: compute steer/throttle/brake/handbrake for this rival. */
export function driveAI(car, track, dt, rival) {
  const N = track.N;
  const halfW = track.halfW;

  // Nearest centreline sample.
  const { idx } = track.nearest(car.x, car.y, car.lastIdx);
  car.lastIdx = idx;

  // Pure pursuit: point L units ahead along the spline, plus the rival's lane offset.
  const segLen = track.length / N;
  const lookAhead = clamp(55 + speed(car) * 0.22, 55, 140);
  const aheadSamples = Math.round(lookAhead / segLen);
  const targetIdx = (idx + aheadSamples) % N;
  const tp = track.pointAt(targetIdx);
  const tn = track.normalAt(targetIdx);
  const targetX = tp.x + tn.x * rival.lane;
  const targetY = tp.y + tn.y * rival.lane;

  // Desired heading towards the target point.
  const dx = targetX - car.x;
  const dy = targetY - car.y;
  const desired = Math.atan2(dy, dx);

  // Steer towards it.
  const diff = wrapAngle(desired - car.angle);
  const steer = clamp(diff * 2.2, -1, 1);

  // Corner speed target: look two windows (near and far) and take the tighter one.
  // Curvature = angle change / arc length.
  function maxSpeedFromCurvature(samples) {
    const a1 = track.tangentAt(idx);
    const a2 = track.tangentAt((idx + samples) % N);
    const bend = Math.abs(wrapAngle(Math.atan2(a2.y, a2.x) - Math.atan2(a1.y, a1.x)));
    if (bend < 0.02) return CAR.maxSpeed;
    const arc = samples * segLen;
    const radius = arc / bend;
    return Math.min(CAR.maxSpeed, CAR.turnRate * radius * 0.94);
  }
  const nearS = Math.round(70 / segLen);
  const farS = Math.round(130 / segLen);
  const vNear = maxSpeedFromCurvature(nearS);
  const vFar = maxSpeedFromCurvature(farS);
  const targetSpeed = Math.min(vNear, vFar) * rival.skill;

  // Throttle / brake to hit targetSpeed.
  const v = speed(car);
  let throttle = 0;
  let brake = 0;
  if (v < targetSpeed * 0.98) throttle = 1;
  else if (v > targetSpeed * 1.06) brake = 1;

  // A tiny bit of handbrake on the tightest hairpin helps rotate.
  const handbrake = vNear < 140 && Math.abs(diff) > 0.5;

  return { steer, throttle, brake, handbrake };
}
