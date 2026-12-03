// The renderer: bakes the entire circuit once to an off-screen canvas, then each frame
// draws that backdrop, the tyre marks, the four cars, and the HUD / overlays.
// All drawing uses the 1280x720 logical field; the canvas is scaled to fit the window.

import { FIELD, PALETTE, FONT, FONT_MONO, TOTAL_LAPS, CAR } from './config.js';
import { clamp, roundRect, formatTime } from './math.js';
import { speed } from './car.js';

/** Build the static track backdrop (grass, road, kerbs, centre line, start/finish). */
function bakeTrack(track) {
  const c = document.createElement('canvas');
  c.width = FIELD.width;
  c.height = FIELD.height;
  const g = c.getContext('2d');

  // Grass base.
  g.fillStyle = PALETTE.grass;
  g.fillRect(0, 0, FIELD.width, FIELD.height);

  // Mown stripes (diagonal, very subtle).
  g.fillStyle = PALETTE.grassLight;
  for (let i = -FIELD.height; i < FIELD.width; i += 96) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 48, 0);
    g.lineTo(i + 48 + FIELD.height, FIELD.height);
    g.lineTo(i + FIELD.height, FIELD.height);
    g.closePath();
    g.fill();
  }

  // The centreline as a Path2D.
  const path = new Path2D();
  const N = track.N;
  const p0 = track.pointAt(0);
  path.moveTo(p0.x, p0.y);
  for (let i = 1; i < N; i++) {
    const p = track.pointAt(i);
    path.lineTo(p.x, p.y);
  }
  path.closePath();

  // Outer shoulder (dark).
  g.strokeStyle = '#0f1a14';
  g.lineWidth = track.fullW + 28;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.stroke(path);

  // Kerb base (white).
  g.strokeStyle = PALETTE.kerb;
  g.lineWidth = track.fullW + 10;
  g.stroke(path);

  // Kerb red dashes (the classic red/white kerbs).
  g.strokeStyle = PALETTE.kerbRed;
  g.lineWidth = track.fullW + 4;
  g.setLineDash([16, 16]);
  g.stroke(path);
  g.setLineDash([]);

  // Asphalt.
  g.strokeStyle = PALETTE.asphalt;
  g.lineWidth = track.fullW;
  g.stroke(path);

  // Inner highlight (subtle).
  g.strokeStyle = PALETTE.asphaltLight;
  g.lineWidth = track.fullW - 10;
  g.globalAlpha = 0.35;
  g.stroke(path);
  g.globalAlpha = 1;

  // Centre dashed line.
  g.strokeStyle = 'rgba(255,255,255,0.28)';
  g.lineWidth = 2.5;
  g.setLineDash([22, 26]);
  g.stroke(path);
  g.setLineDash([]);

  // Start/finish checker at sample 0.
  drawChecker(g, track);

  // "APEX RIFT" painted on the main straight (very faint, adds identity).
  drawWatermark(g, track);

  return c;
}

function drawChecker(g, track) {
  const halfW = track.halfW;
  const cols = 10;
  const cell = (halfW * 2) / cols;
  const rows = 2;
  const start = track.pointAt(0);
  const tx = track.tangentAt(0).x;
  const ty = track.tangentAt(0).y;
  const nx = -ty;
  const ny = tx;
  g.save();
  g.translate(start.x, start.y);
  g.rotate(Math.atan2(ty, tx));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if ((r + c) % 2 === 0) continue;
      g.fillStyle = '#ffffff';
      g.fillRect(c * cell - halfW, r * cell, cell, cell);
    }
  }
  g.restore();
}

function drawWatermark(g, track) {
  // On the bottom straight, roughly between samples 30 and 120.
  const p = track.pointAt(60);
  const t = track.tangentAt(60);
  const ang = Math.atan2(t.y, t.x);
  g.save();
  g.translate(p.x, p.y);
  g.rotate(ang);
  g.font = 'bold 26px ' + FONT;
  g.fillStyle = 'rgba(255,255,255,0.06)';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('APEX RIFT', 0, 0);
  g.restore();
}

/** Create the renderer API. */
export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const backdrop = bakeTrack(track);

  let scale = 1, ox = 0, oy = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sw = rect.width / FIELD.width;
    const sh = rect.height / FIELD.height;
    scale = Math.min(sw, sh);
    ox = (rect.width - FIELD.width * scale) / 2;
    oy = (rect.height - FIELD.height * scale) / 2;
  }

  window.addEventListener('resize', resize);
  resize();

  /** Draw one frame. `view` contains the race state plus the UI phase. */
  function draw(view) {
    const { race, phase, countdown, banner, bestLap } = view;
    const { cars, marks, dust, time } = race.state;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, ox, oy);

    // 1. Static backdrop.
    ctx.drawImage(backdrop, 0, 0);

    // 2. Tyre marks (under cars, over asphalt).
    for (const m of marks) {
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.a);
      ctx.globalAlpha = clamp(m.life, 0, 1) * 0.35;
      ctx.fillStyle = '#101820';
      ctx.fillRect(-1.5, -3, 3, 6);
      ctx.restore();
    }

    // 3. Dust puffs.
    for (const d of dust) {
      ctx.globalAlpha = clamp(d.life, 0, 1) * 0.5;
      ctx.fillStyle = '#c9b896';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 4. Cars (draw all; order doesn't matter much top-down).
    for (const car of cars) drawCar(ctx, car, cars[0], time);

    // 5. HUD (only during race / paused).
    if (phase === 'race' || phase === 'paused') {
      drawHUD(ctx, race, time, bestLap);
      if (phase === 'paused') drawPauseOverlay(ctx);
    }

    // 6. Phase overlays.
    if (phase === 'countdown') drawCountdown(ctx, countdown);
    else if (phase === 'title') drawTitle(ctx);
    else if (phase === 'result') drawResult(ctx, race, bestLap);

    // 7. Transient banner (FINAL LAP / FINISH flash).
    if (banner && banner.t > 0) drawBanner(ctx, banner);
  }

  function drawCar(ctx, car, player, time) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);

    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(3, 4, CAR.length * 0.42, CAR.width * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    // Player glow ring.
    if (car.isPlayer) {
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, CAR.length * 0.55);
      grad.addColorStop(0, 'rgba(57,225,255,0)');
      grad.addColorStop(1, 'rgba(57,225,255,0.22)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, CAR.length * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wheels.
    ctx.fillStyle = '#111418';
    const wx = CAR.length * 0.28;
    const wy = CAR.width * 0.52;
    const wW = 7, wH = 4.5;
    roundRect(ctx, -wx - wW/2, -wy - wH/2, wW, wH, 1.5); ctx.fill();
    roundRect(ctx, -wx - wW/2,  wy - wH/2, wW, wH, 1.5); ctx.fill();
    roundRect(ctx,  wx - wW/2, -wy - wH/2, wW, wH, 1.5); ctx.fill();
    roundRect(ctx,  wx - wW/2,  wy - wH/2, wW, wH, 1.5); ctx.fill();

    // Body.
    const bodyGrad = ctx.createLinearGradient(0, -CAR.width/2, 0, CAR.width/2);
    bodyGrad.addColorStop(0, car.color);
    bodyGrad.addColorStop(1, shadeColor(car.color, -0.35));
    ctx.fillStyle = bodyGrad;
    roundRect(ctx, -CAR.length/2, -CAR.width/2, CAR.length, CAR.width, 6);
    ctx.fill();

    // Cockpit.
    ctx.fillStyle = 'rgba(10,12,16,0.9)';
    roundRect(ctx, -4, -5, 10, 10, 3);
    ctx.fill();

    // Central stripe (player only).
    if (car.isPlayer) {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(-CAR.length/2 + 2, -1.5, CAR.length - 4, 3);
    }

    // Rear wing.
    ctx.fillStyle = 'rgba(20,22,28,0.9)';
    ctx.fillRect(-CAR.length/2 - 2, -CAR.width/2, 2, CAR.width);

    // Nose accent.
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(CAR.length/2, 0);
    ctx.lineTo(CAR.length/2 - 6, -4);
    ctx.lineTo(CAR.length/2 - 6, 4);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // Name tag above car (world space, not rotated).
    ctx.font = '11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const label = car.isPlayer ? 'YOU' : car.name;
    const tw = ctx.measureText(label).width + 8;
    const lx = car.x - tw/2;
    const ly = car.y - CAR.length/2 - 10;
    roundRect(ctx, lx, ly - 16, tw, 16, 3);
    ctx.fillStyle = 'rgba(9,13,19,0.8)';
    ctx.fill();
    ctx.fillStyle = car.isPlayer ? PALETTE.accent : '#fff';
    ctx.fillText(label, car.x, ly - 2);
  }

  function shadeColor(hex, amt) {
    const num = parseInt(hex.slice(1), 16);
    const r = clamp((num >> 16) + amt * 255, 0, 255);
    const g = clamp(((num >> 8) & 255) + amt * 255, 0, 255);
    const b = clamp((num & 255) + amt * 255, 0, 255);
    return `rgb(${r|0},${g|0},${b|0})`;
  }

  function drawHUD(ctx, race, time, bestLap) {
    const player = race.state.cars[0];
    const pos = race.playerPos();
    const lap = race.playerLap();

    // Left panel: lap, position, best.
    drawPanel(ctx, 20, 16, 240, 92, () => {
      ctx.font = '12px ' + FONT;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('LAP', 36, 42);
      ctx.font = 'bold 28px ' + FONT_MONO;
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(`${lap}/${TOTAL_LAPS}`, 36, 74);

      ctx.font = '12px ' + FONT;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('POS', 160, 42);
      ctx.font = 'bold 22px ' + FONT_MONO;
      ctx.fillStyle = PALETTE.accent;
      ctx.fillText(`${pos}/4`, 160, 72);

      ctx.font = '11px ' + FONT;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('BEST', 36, 98);
      ctx.font = '13px ' + FONT_MONO;
      ctx.fillStyle = PALETTE.gold;
      const bl = player.bestLap;
      ctx.fillText(Number.isFinite(bl) ? formatTime(bl) : '--:--.--', 36, 116);
    });

    // Right panel: speedometer.
    drawPanel(ctx, FIELD.width - 260, 16, 240, 120, () => {
      drawSpeedo(ctx, FIELD.width - 140, 98, 72, speed(player) * CAR.kmhPerPixel, CAR.maxKmh);
    });

    // Top-center: race clock.
    ctx.font = '14px ' + FONT_MONO;
    ctx.fillStyle = 'rgba(238,244,248,0.85)';
    ctx.textAlign = 'center';
    ctx.fillText(formatTime(time), FIELD.width / 2, 32);
  }

  function drawSpeedo(ctx, cx, cy, r, kmh, maxKmh) {
    const start = Math.PI * 0.75;
    const end = Math.PI * 2.25;
    // Arc background.
    ctx.lineWidth = 9;
    ctx.strokeStyle = 'rgba(30,40,50,0.7)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, start, end);
    ctx.stroke();
    // Arc fill.
    const ratio = clamp(kmh / maxKmh, 0, 1);
    ctx.strokeStyle = ratio > 0.9 ? PALETTE.gold : PALETTE.accent;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, r, start, start + (end - start) * ratio);
    ctx.stroke();
    // Ticks.
    ctx.strokeStyle = 'rgba(238,244,248,0.35)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= 8; i++) {
      const a = start + (end - start) * (i / 8);
      const x1 = cx + Math.cos(a) * (r - 6);
      const y1 = cy + Math.sin(a) * (r - 6);
      const x2 = cx + Math.cos(a) * (r + 2);
      const y2 = cy + Math.sin(a) * (r + 2);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    // Number.
    ctx.font = 'bold 22px ' + FONT_MONO;
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(Math.round(kmh), cx, cy - 4);
    ctx.font = '10px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('KM/H', cx, cy + 16);
  }

  function drawPanel(ctx, x, y, w, h, drawContent) {
    roundRect(ctx, x, y, w, h, 10);
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.save();
    ctx.translate(0, 0);
    drawContent();
    ctx.restore();
  }

  function drawPauseOverlay(ctx) {
    ctx.fillStyle = 'rgba(9,13,19,0.65)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.font = 'bold 36px ' + FONT;
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 10);
    ctx.font = '14px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P or ESC to resume', FIELD.width / 2, FIELD.height / 2 + 34);
  }

  function drawCountdown(ctx, countdown) {
    ctx.fillStyle = 'rgba(9,13,19,0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const n = Math.ceil(countdown);
    const text = n > 0 ? String(n) : 'GO!';
    ctx.font = 'bold 110px ' + FONT;
    ctx.fillStyle = n > 0 ? PALETTE.accent : PALETTE.gold;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 24;
    ctx.fillText(text, FIELD.width / 2, FIELD.height / 2);
    ctx.shadowBlur = 0;
  }

  function drawTitle(ctx) {
    // Slightly dim the backdrop.
    ctx.fillStyle = 'rgba(8,11,16,0.7)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);

    const cx = FIELD.width / 2;
    const cy = FIELD.height / 2 - 20;

    // Title.
    ctx.font = 'bold 56px ' + FONT;
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('APEX RIFT', cx, cy - 6);

    // Subtitle.
    ctx.font = '16px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.textBaseline = 'top';
    ctx.fillText('A top-down circuit sprint · 3 laps · 4 cars', cx, cy + 14);

    // Controls.
    ctx.font = '13px ' + FONT;
    ctx.fillStyle = 'rgba(143,160,174,0.8)';
    ctx.fillText('W / ↑  accelerate    S / ↓  brake    A D / ← →  steer    SHIFT  drift    P  pause', cx, cy + 54);

    // Prompt.
    ctx.font = 'bold 18px ' + FONT;
    ctx.fillStyle = PALETTE.accent;
    ctx.fillText('Press SPACE / Click to start', cx, cy + 100);

    // Best lap from localStorage.
    try {
      const saved = Number(localStorage.getItem('apex-rift.bestlap'));
      if (Number.isFinite(saved)) {
        ctx.font = '12px ' + FONT_MONO;
        ctx.fillStyle = PALETTE.gold;
        ctx.fillText('Overall best: ' + formatTime(saved), cx, cy + 130);
      }
    } catch {}
  }

  function drawResult(ctx, race, bestLap) {
    ctx.fillStyle = 'rgba(8,11,16,0.85)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);

    const order = race.standings();
    const player = race.state.cars[0];
    const pos = race.playerPos();
    const totalTime = player.finishTime || race.state.time;

    const cx = FIELD.width / 2;
    const top = 90;

    // Header.
    ctx.font = 'bold 42px ' + FONT;
    ctx.fillStyle = pos === 1 ? PALETTE.gold : PALETTE.accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(pos === 1 ? 'WINNER' : `FINISHED ${pos}${pos===1?'st':pos===2?'nd':pos===3?'rd':'th'}`, cx, top);

    // Total time.
    ctx.font = '22px ' + FONT_MONO;
    ctx.fillStyle = PALETTE.text;
    ctx.textBaseline = 'top';
    ctx.fillText('Total: ' + formatTime(totalTime), cx, top + 50);

    // Best lap.
    ctx.font = '16px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Best lap: ' + formatTime(player.bestLap), cx, top + 84);

    // Lap times table.
    const laps = player.lapTimes;
    if (laps.length) {
      ctx.font = '13px ' + FONT_MONO;
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.text;
      const col1 = cx - 80;
      const col2 = cx + 80;
      ctx.fillText('Lap', cx - 100, top + 120);
      ctx.textAlign = 'left';
      ctx.fillText('Time', cx + 20, top + 120);
      laps.forEach((lt, i) => {
        const y = top + 146 + i * 22;
        ctx.textAlign = 'right';
        ctx.fillStyle = PALETTE.muted;
        ctx.fillText(`Lap ${i+1}`, cx - 100, y);
        ctx.textAlign = 'left';
        ctx.fillStyle = lt === player.bestLap ? PALETTE.gold : PALETTE.text;
        ctx.fillText(formatTime(lt), cx + 20, y);
      });
    }

    // Opponents summary.
    ctx.font = '12px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.muted;
    let oy = top + 146 + laps.length * 22 + 16;
    order.forEach((c, i) => {
      if (c.isPlayer) return;
      const gap = c.finished ? formatTime(c.finishTime - totalTime) : `-- laps down`;
      ctx.fillStyle = c.color;
      ctx.fillText(`${i+1}. ${c.name}`, cx - 180, oy);
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(gap, cx + 20, oy);
      oy += 20;
    });

    // Prompt.
    ctx.font = 'bold 16px ' + FONT;
    ctx.fillStyle = PALETTE.accent;
    ctx.textAlign = 'center';
    ctx.fillText('Press SPACE / Click to race again', cx, FIELD.height - 40);
  }

  function drawBanner(ctx, banner) {
    const alpha = clamp(banner.t / banner.life, 0, 1);
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 48px ' + FONT;
    ctx.fillStyle = banner.color || PALETTE.gold;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 20;
    ctx.fillText(banner.text, FIELD.width / 2, FIELD.height / 2 - 10);
    if (banner.sub) {
      ctx.font = '18px ' + FONT;
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(banner.sub, FIELD.width / 2, FIELD.height / 2 + 36);
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }

  // Screenshot helper for the `?shot=` flow: draws one frame and resolves when done.
  function capture() {
    return new Promise(resolve => {
      requestAnimationFrame(() => resolve(canvas.toDataURL('image/jpeg', 0.88)));
    });
  }

  return Object.freeze({ draw, resize, capture, canvas });
}
