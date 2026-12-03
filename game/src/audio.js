// A tiny Web Audio synthesiser: engine tone from sawtooth + square, tyre screech
// from filtered noise, UI beeps. All created on first user gesture (so the context
// resumes). No external audio files.

let ctx = null;
let master = null;
let engineA = null;
let engineB = null;
let engineGain = null;
let engineFilter = null;
let screechSrc = null;
let screechGain = null;
let screechFilter = null;
let beepCtx = null;

function ensureContext() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.45;
  master.connect(ctx.destination);

  // Engine: two oscillators (saw + square an octave down) through a low-pass.
  engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 900;
  engineFilter.Q.value = 5;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineA = ctx.createOscillator();
  engineA.type = 'sawtooth';
  engineA.frequency.value = 65;
  engineB = ctx.createOscillator();
  engineB.type = 'square';
  engineB.frequency.value = 32;
  const bGain = ctx.createGain(); bGain.gain.value = 0.28;
  engineA.connect(engineFilter);
  engineB.connect(bGain); bGain.connect(engineFilter);
  engineFilter.connect(engineGain);
  engineGain.connect(master);
  engineA.start();
  engineB.start();

  // Tyre screech: band-passed white noise.
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  screechSrc = ctx.createBufferSource();
  screechSrc.buffer = buf;
  screechSrc.loop = true;
  screechFilter = ctx.createBiquadFilter();
  screechFilter.type = 'bandpass';
  screechFilter.frequency.value = 1600;
  screechFilter.Q.value = 1.4;
  screechGain = ctx.createGain();
  screechGain.gain.value = 0;
  screechSrc.connect(screechFilter);
  screechFilter.connect(screechGain);
  screechGain.connect(master);
  screechSrc.start();

  return true;
}

/** Resume the context on first user gesture. */
export function unlock() {
  if (ensureContext() && ctx.state === 'suspended') {
    ctx.resume();
  }
}

/** Engine tone follows speed and throttle. `ratio` is 0..1 of maxSpeed. */
export function setEngine(ratio, throttle) {
  if (!ctx) return;
  const base = 55 + ratio * 220;
  engineA.frequency.setTargetAtTime(base, ctx.currentTime, 0.03);
  engineB.frequency.setTargetAtTime(base * 0.5, ctx.currentTime, 0.03);
  const target = throttle ? 0.18 * (0.4 + ratio * 0.6) : 0.02;
  engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.06);
}

/** Tyre screech follows lateral slip (0..1). */
export function setScreech(slip) {
  if (!ctx) return;
  const target = Math.min(0.22, slip * 0.35);
  screechGain.gain.setTargetAtTime(target, ctx.currentTime, 0.04);
}

/** Short UI beep at frequency Hz for ms milliseconds. */
export function beep(freq = 880, ms = 90) {
  if (!ensureContext()) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.value = freq;
  g.gain.value = 0.12;
  o.connect(g); g.connect(master);
  const now = ctx.currentTime;
  o.start(now);
  g.gain.setTargetAtTime(0, now + ms / 1000, 0.005);
  o.stop(now + ms / 1000 + 0.02);
}

/** Countdown beeps: 3, 2, 1, GO! (different pitch). */
export function countdownBeep(step) {
  if (step === 0) beep(523, 120);     // 3
  else if (step === 1) beep(659, 120); // 2
  else if (step === 2) beep(784, 120); // 1
  else beep(1047, 220);                // GO!
}

/** Finish jingle. */
export function finishJingle() {
  if (!ensureContext()) return;
  const notes = [784, 988, 1175, 1568];
  notes.forEach((f, i) => setTimeout(() => beep(f, 140), i * 110));
}

/** Collision thud. */
export function thud() {
  if (!ensureContext()) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.value = 110;
  g.gain.value = 0.18;
  o.connect(g); g.connect(master);
  const now = ctx.currentTime;
  o.start(now);
  g.gain.setTargetAtTime(0, now, 0.015);
  o.stop(now + 0.08);
}

/** Master volume. */
export function setVolume(v) {
  if (master) master.gain.value = clamp(v, 0, 1);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
