// The circuit: a closed Catmull–Rom spline sampled into evenly spaced points with
// tangents, normals, cumulative arc length and an exact lap length. Everything the
// physics, the opponents and the renderer need lives here.

import { TRACK, POWERUPS } from './config.js';
import { clamp, wrapAngle } from './math.js';

/** Build the track once; the result is immutable and safe to share everywhere. */
export function buildTrack() {
  const cps = TRACK.controlPoints;
  const n = cps.length;
  const S = TRACK.samplesPerSegment;
  const N = n * S;

  const samples = new Float32Array(N * 2); // [x0, y0, x1, y1, ...]
  const tangents = new Float32Array(N * 2);
  const normals = new Float32Array(N * 2);
  const cumLen = new Float32Array(N + 1);

  // Catmull–Rom with uniform parameterisation.
  for (let i = 0; i < n; i++) {
    const p0 = cps[(i - 1 + n) % n];
    const p1 = cps[i];
    const p2 = cps[(i + 1) % n];
    const p3 = cps[(i + 2) % n];
    for (let s = 0; s < S; s++) {
      const t = s / S;
      const t2 = t * t;
      const t3 = t2 * t;
      const ix = i * S + s;
      const x = 0.5 * (
        (2 * p1.x) +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3
      );
      const y = 0.5 * (
        (2 * p1.y) +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3
      );
      samples[ix * 2] = x;
      samples[ix * 2 + 1] = y;
    }
  }

  // Tangents & cumulative length.
  let len = 0;
  for (let i = 0; i < N; i++) {
    const next = (i + 1) % N;
    const dx = samples[next * 2] - samples[i * 2];
    const dy = samples[next * 2 + 1] - samples[i * 2 + 1];
    const l = Math.hypot(dx, dy);
    len += l;
    cumLen[i + 1] = len;
    tangents[i * 2] = dx / l;
    tangents[i * 2 + 1] = dy / l;
    normals[i * 2] = -tangents[i * 2 + 1];
    normals[i * 2 + 1] = tangents[i * 2];
  }

  const halfW = TRACK.halfWidth;
  const fullW = halfW * 2;

  /** World point at sample index (wrapped). */
  function pointAt(idx) {
    const i = ((idx % N) + N) % N;
    return { x: samples[i * 2], y: samples[i * 2 + 1] };
  }
  /** Unit tangent at sample index (wrapped). */
  function tangentAt(idx) {
    const i = ((idx % N) + N) % N;
    return { x: tangents[i * 2], y: tangents[i * 2 + 1] };
  }
  /** Unit outward normal at sample index (wrapped). */
  function normalAt(idx) {
    const i = ((idx % N) + N) % N;
    return { x: normals[i * 2], y: normals[i * 2 + 1] };
  }

  /** Nearest sample index and distance from world point (x, y). Uses a local window
   * around the hint index when given; falls back to a full scan on the first call. */
  function nearest(x, y, hint) {
    let bestIdx = hint ?? 0;
    let bestD2 = Infinity;
    const window = hint == null ? N : 80;
    const start = hint == null ? 0 : hint - window;
    const end = hint == null ? N - 1 : hint + window;
    for (let k = start; k <= end; k++) {
      const i = ((k % N) + N) % N;
      const dx = samples[i * 2] - x;
      const dy = samples[i * 2 + 1] - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    return { idx: bestIdx, dist: Math.sqrt(bestD2) };
  }

  /** True when the point is inside the drivable surface. */
  function onTrack(x, y, hint) {
    const { idx, dist } = nearest(x, y, hint);
    return { on: dist <= halfW, idx, dist };
  }

  /** The start/finish line's world position, tangent and normal. */
  const startLine = (() => {
    const p = pointAt(0);
    const t = tangentAt(0);
    const n = normalAt(0);
    return { x: p.x, y: p.y, tx: t.x, ty: t.y, nx: n.x, ny: n.y };
  })();

  // Resolve power-up world positions from config indices.
  const powerups = POWERUPS.map(pu => {
    const p = pointAt(pu.idx);
    const n = normalAt(pu.idx);
    return { ...pu, x: p.x, y: p.y, nx: n.x, ny: n.y, active: true, cooldown: 0 };
  });

  return {
    N,
    halfW,
    fullW,
    length: len,
    cumLen,
    samples,
    pointAt,
    tangentAt,
    normalAt,
    nearest,
    onTrack,
    startLine,
    powerups,
  };
}
