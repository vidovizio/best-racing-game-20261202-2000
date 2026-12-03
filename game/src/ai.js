// The opponents: pure-pursuit steering towards a look-ahead point on the centreline,
// plus a simple corner-speed target. Each rival has a lane offset and a skill factor
// so they don't all drive identically. Now with racing-line awareness and per-lap
// difficulty scaling.

import { CAR, RIVALS } from './config.js';
import { clamp, wrapAngle, lerp } from './math.js';
import { speed } from './car.js';

/** One update: compute steer/throttle/brake/handbrake for this rival. */
export function driveAI(car, track, dt, rival, lap = 1) {
  const N = track.N;
  const halfW = track.halfW;

  // Nearest centreline sample.
  const { idx } = track.nearest(car.x, car.y, car.lastIdx);
  car.lastIdx = idx;

  // Per-lap difficulty scaling: rivals get faster each lap (up to a cap).
  const lapScale = 1.0 + Math.min(lap - 1, 2) * 0.035; // +3.5% per lap, max +7%

  // Pure pursuit: point L units ahead along the spline, plus the rival's lane offset.
  // Racing line: adjust target laterally based on upcoming curvature (apex hunting).
  const segLen = track.length / N;
  const lookAhead = clamp(55 + speed(car) * 0.22, 55, 140);
  const aheadSamples = Math.round(lookAhead / segLen);
  const targetIdx = (idx + aheadSamples) % N;

  // Look further ahead for curvature to adjust racing line.
  const curveLookAhead = Math.round(90 / segLen);
  const curveIdx = (idx + curveLookAhead) % N;
  const curveTangent = track.tangentAt(curveIdx);
  const currTangent = track.tangentAt(idx);
  const curveAngle = Math.abs(wrapAngle(Math.atan2(curveTangent.y, curveTangent.x) - Math.atan2(currTangent.y, currTangent.x)));

  // Racing line offset: move toward inside of upcoming corner.
  let racingLineOffset = 0;
  if (curveAngle > 0.15) {
    // Determine corner direction from tangent change.
    const cross = currTangent.x * curveTangent.y - currTangent.y * curveTangent.x;
    racingLineOffset = cross > 0 ? -halfW * 0.45 : halfW * 0.45; // inside of corner
  }

  const tp = track.pointAt(targetIdx);
  const tn = track.normalAt(targetIdx);
  const targetX = tp.x + tn.x * (rival.lane + racingLineOffset);
  const targetY = tp.y + tn.y * (rival.lane + racingLineOffset);

  // Desired heading towards the target point.
  const dx = targetX - car.x;
  const dy = targetY - car.y;
  const desired = Math.atan2(dy, dx);

  // Steer towards it with aggression factor.
  const diff = wrapAngle(desired - car.angle);
  const steer = clamp(diff * 2.2 * rival.aggression, -1, 1);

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
  const targetSpeed = Math.min(vNear, vFar) * rival.skill * lapScale;

  // Throttle / brake to hit targetSpeed.
  const v = speed(car);
  let throttle = 0;
  let brake = 0;
  if (v < targetSpeed * 0.98) throttle = 1;
  else if (v > targetSpeed * 1.06) brake = 1;

  // A tiny bit of handbrake on the tightest hairpin helps rotate.
  const handbrake = vNear < 140 && Math.abs(diff) > 0.5;

  // Slight throttle lift when off-track (self-correction).
  const onSurf = track.onTrack(car.x, car.y, idx).on;
  if (!onSurf && throttle) throttle = 0.6;

  return { steer, throttle, brake, handbrake };
}
