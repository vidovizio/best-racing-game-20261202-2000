// Small numeric helpers shared by the simulation, the opponents and the renderer.

/** `v` kept inside [lo, hi]. */
export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Linear interpolation from a to b by t. */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** An angle folded into (-PI, PI]: the shortest turn from one heading to another. */
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

/** Seconds as m:ss.hh, the race clock's spelling. */
export function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '--:--.--';
  const minutes = Math.floor(sec / 60);
  const seconds = sec - minutes * 60;
  return `${minutes}:${seconds.toFixed(2).padStart(5, '0')}`;
}

/** Kilometres an hour from a speed in field pixels a second. */
export function toKmh(pixelsPerSecond) {
  return Math.abs(pixelsPerSecond) * 0.65;
}

/** A rounded rectangle path (no fill, no stroke): the HUD's panel shape. */
export function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}
