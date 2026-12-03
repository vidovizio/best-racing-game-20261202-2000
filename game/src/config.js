// Every tuning number and colour of Apex Rift in one place: a top-down circuit racer on a
// fixed 1280x720 logical field. Nothing here depends on the window size; the renderer scales
// the field to fit. The circuit is authored as a closed loop of control points that track.js
// smooths into a drivable spline.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display does. */
export const STEP = 1 / 60;

/** Laps a race lasts, and how many fastest laps the result screen keeps. */
export const TOTAL_LAPS = 3;
export const LAP_HISTORY = 3;

/** The circuit: control points go clockwise from the start straight along the bottom. */
export const TRACK = {
  halfWidth: 30,
  samplesPerSegment: 26,
  controlPoints: [
    { x: 250, y: 612 },
    { x: 470, y: 642 },
    { x: 720, y: 640 },
    { x: 918, y: 598 },
    { x: 1032, y: 500 },
    { x: 1052, y: 372 },
    { x: 1000, y: 262 },
    { x: 880, y: 214 },
    { x: 770, y: 230 },
    { x: 700, y: 280 },
    { x: 620, y: 300 },
    { x: 540, y: 250 },
    { x: 470, y: 196 },
    { x: 360, y: 186 },
    { x: 250, y: 206 },
    { x: 165, y: 268 },
    { x: 130, y: 380 },
    { x: 140, y: 500 },
    { x: 190, y: 590 },
  ],
};

/** Power-up zones placed along the track (sample index, type, radius). */
export const POWERUPS = [
  // Boost pads (green) - speed burst
  { idx: 45, type: 'boost', radius: 28, strength: 1.35, cooldown: 3.0 },
  { idx: 180, type: 'boost', radius: 28, strength: 1.3, cooldown: 3.0 },
  { idx: 290, type: 'boost', radius: 28, strength: 1.25, cooldown: 3.0 },
  // Oil/slow zones (dark slick) - traction loss
  { idx: 110, type: 'oil', radius: 32, gripMult: 0.25, duration: 2.5 },
  { idx: 240, type: 'oil', radius: 32, gripMult: 0.3, duration: 2.0 },
];

/** The car's arcade physics: speeds in field pixels a second, angles in radians. */
export const CAR = {
  length: 34,
  width: 18,
  maxSpeed: 335,
  reverseMax: 80,
  accel: 330,
  brake: 640,
  drag: 0.62,
  turnRate: 3.15,
  grip: 7.2,
  driftGrip: 1.5,
  offroadDrag: 3.4,
  offroadSpeed: 0.55,
  /** Drift bonus: when slip in sweet spot, extra forward thrust. */
  driftBonusAccel: 180,
  driftBonusSlipMin: 0.35,
  driftBonusSlipMax: 0.75,
  /** Field pixels a second shown as km/h: maxSpeed lands near 218 on the dial. */
  kmhPerPixel: 0.65,
  maxKmh: 220,
};

/** The three opponents: names, liveries, lane preference and how hard they push. */
export const RIVALS = [
  { name: 'VEX', color: '#ff4d6d', accent: '#ffd0d8', skill: 0.965, lane: -7, aggression: 1.05 },
  { name: 'ORIN', color: '#9d6bff', accent: '#e2d6ff', skill: 0.945, lane: 8, aggression: 0.98 },
  { name: 'TALON', color: '#59e07a', accent: '#d6ffe1', skill: 0.985, lane: -2, aggression: 1.02 },
];

export const PLAYER = { name: 'YOU', color: '#39e1ff', accent: '#eafcff' };

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'apex-rift.bestlap';

/** Particle system constants. */
export const PARTICLES = {
  maxCount: 500,
  driftSpawnRate: 0.15,
  crashSpawnCount: 18,
  oilSpawnRate: 0.25,
  boostSpawnRate: 0.12,
};

export const PALETTE = {
  backdrop: '#080b10',
  grass: '#17301f',
  grassLight: '#1c3a26',
  asphalt: '#2f343d',
  asphaltLight: '#3a4049',
  kerb: '#e9edef',
  kerbRed: '#cf3f31',
  hudPanel: 'rgba(9, 13, 19, 0.72)',
  hudEdge: 'rgba(120, 200, 230, 0.28)',
  text: '#eef4f8',
  muted: '#8fa0ae',
  accent: '#39e1ff',
  gold: '#ffcf5a',
  boost: '#00ff88',
  oil: '#1a1a1a',
  particleDrift: '#5aa3ff',
  particleDust: '#c9b896',
  particleSpark: '#ffcf5a',
  particleSmoke: '#3a3a3a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const FONT_MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
