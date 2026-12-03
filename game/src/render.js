// The renderer: bakes the entire circuit once to an off-screen canvas, then each frame
// draws that backdrop, the tyre marks, the four cars, particles, and the HUD / overlays.
// All drawing uses the 1280x720 logical field; the canvas is scaled to fit the window.

import { FIELD, PALETTE, FONT, FONT_MONO, TOTAL_LAPS, CAR, PARTICLES } from './config.js';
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

  // Draw power-up zones on the track.
  drawPowerups(g, track);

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

function drawPowerups(g, track) {
  for (const pu of track.powerups) {
    if (!pu.active) continue;
    g.save();
    g.translate(pu.x, pu.y);
    if (pu.type === 'boost') {
      // Green arrow pad.
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, pu.radius);
      grad.addColorStop(0, '#00ff88');
      grad.addColorStop(0.5, '#00cc6a');
      grad.addColorStop(1, 'rgba(0,204,106,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, pu.radius, 0, Math.PI * 2);
      g.fill();
      // Up arrow.
      g.fillStyle = '#fff';
      g.beginPath();
      g.moveTo(0, -pu.radius * 0.35);
      g.lineTo(-pu.radius * 0.3, pu.radius * 0.2);
      g.lineTo(pu.radius * 0.3, pu.radius * 0.2);
      g.closePath();
      g.fill();
    } else if (pu.type === 'oil') {
      // Dark slick with iridescent shimmer.
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, pu.radius);
      grad.addColorStop(0, '#0a0a0a');
      grad.addColorStop(0.5, '#1a1a1a');
      grad.addColorStop(1, 'rgba(26,26,26,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, pu.radius, 0, Math.PI * 2);
      g.fill();
      // Rainbow shimmer lines.
      g.strokeStyle = 'rgba(255,255,255,0.12)';
      g.lineWidth = 1.5;
      for (let i = -3; i <= 3; i++) {
        g.beginPath();
        g.moveTo(-pu.radius, i * 4);
        g.lineTo(pu.radius, i * 4);
        g.stroke();
      }
    }
    g.restore();
  }
}

/** Create parallax background layers. */
function createParallaxLayers() {
  // Layer 0: distant mountains
  // Layer 1: mid-ground trees
  // Layer 2: foreground detail
  const layers = [];
  for (let i = 0; i < 3; i++) {
    const c = document.createElement('canvas');
    c.width = FIELD.width;
    c.height = FIELD.height;
    const g = c.getContext('2d');
    // Draw simple scenery.
    if (i === 0) {
      // Mountains
      g.fillStyle = '#0d141c';
      for (let m = 0; m < 5; m++) {
        const x = m * 280 + 50;
        const h = 120 + (m * 37) % 100;
        g.beginPath();
        g.moveTo(x - 180, FIELD.height);
        g.lineTo(x, FIELD.height - h);
        g.lineTo(x + 180, FIELD.height);
        g.closePath();
        g.fill();
      }
    } else if (i === 1) {
      // Trees/clumps
      g.fillStyle = '#132a1e';
      for (let t = 0; t < 12; t++) {
        const x = t * 110 + 20;
        const y = FIELD.height * 0.3 + (t * 47) % 200;
        const r = 25 + (t * 13) % 20;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
    } else {
      // Foreground detail - light posts, signs
      g.fillStyle = '#1a1f28';
      for (let f = 0; f < 8; f++) {
        const x = f * 160 + 40;
        const y = FIELD.height * 0.65 + (f * 31) % 150;
        g.fillRect(x, y - 80, 4, 80);
        g.fillRect(x - 8, y - 80, 20, 12);
      }
    }
    layers.push(c);
  }
  return layers;
}

/** Create the renderer API. */
export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const backdrop = bakeTrack(track);
  const parallaxLayers = createParallaxLayers();

  let scale = 1, ox = 0, oy = 0;
  let cameraX = 0, cameraY = 0;
  let screenShake = 0;
  let transitionAlpha = 0;
  let transitionPhase = 'none'; // 'none' | 'fadeIn' | 'fadeOut'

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

  function startTransition(inward = true) {
    transitionPhase = inward ? 'fadeIn' : 'fadeOut';
    transitionAlpha = inward ? 1 : 0;
  }

  function updateTransition(dt) {
    if (transitionPhase === 'fadeIn') {
      transitionAlpha = Math.max(0, transitionAlpha - dt * 2.5);
      if (transitionAlpha <= 0) transitionPhase = 'none';
    } else if (transitionPhase === 'fadeOut') {
      transitionAlpha = Math.min(1, transitionAlpha + dt * 3);
      if (transitionAlpha >= 1) transitionPhase = 'none';
    }
  }

  /** Draw one frame. `view` contains the race state plus the UI phase. */
  function draw(view) {
    const { race, phase, countdown, banner, bestLap } = view;
    const { cars, marks, dust, particles, time } = race.state;

    // Update camera to follow player smoothly.
    const player = cars[0];
    const targetX = player.x - FIELD.width / 2;
    const targetY = player.y - FIELD.height / 2;
    cameraX = lerp(cameraX, targetX, 0.12);
    cameraY = lerp(cameraY, targetY, 0.12);

    // Apply screen shake.
    let shakeX = 0, shakeY = 0;
    if (screenShake > 0) {
      shakeX = (Math.random() - 0.5) * screenShake * 2;
      shakeY = (Math.random() - 0.5) * screenShake * 2;
      screenShake = Math.max(0, screenShake - 1/60 * 8);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, ox + shakeX, oy + shakeY);

    // 0. Parallax background (drawn first, before track).
    drawParallax(ctx);

    // 1. Static backdrop (track).
    ctx.drawImage(backdrop, 0, 0);

    // 2. Power-up zones (dynamic - drawn on top of track).
    drawPowerups(ctx, track);

    // 3. Tyre marks (under cars, over asphalt).
    for (const m of marks) {
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.a);
      ctx.globalAlpha = clamp(m.life, 0, 1) * 0.35;
      ctx.fillStyle = '#101820';
      ctx.fillRect(-1.5, -3, 3, 6);
      ctx.restore();
    }

    // 4. Dust puffs.
    for (const d of dust) {
      ctx.globalAlpha = clamp(d.life, 0, 1) * 0.5;
      ctx.fillStyle = '#c9b896';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 5. Particles (drift, crash, boost, oil, smoke).
    for (const p of particles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.globalAlpha = (p.alpha ?? 1) * 0.8;
      ctx.fillStyle = p.color;
      if (p.type === 'spark') {
        // Elongated sparks.
        const len = (p.currentSize ?? p.size) * 2;
        const ang = Math.atan2(p.vy, p.vx);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-len, 0);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (p.type === 'smoke' || p.type === 'oil') {
        ctx.beginPath();
        ctx.arc(0, 0, p.currentSize ?? p.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Drift dust, boost particles.
        ctx.beginPath();
        ctx.arc(0, 0, p.currentSize ?? p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 6. Cars (draw all; order doesn't matter much top-down).
    for (const car of cars) drawCar(ctx, car, cars[0], time);

    // 7. HUD (only during race / paused).
    if (phase === 'race' || phase === 'paused') {
      drawHUD(ctx, race, time, bestLap);
      if (phase === 'paused') drawPauseOverlay(ctx);
    }

    // 8. Phase overlays.
    if (phase === 'countdown') drawCountdown(ctx, countdown);
    else if (phase === 'title') drawTitle(ctx);
    else if (phase === 'result') drawResult(ctx, race, bestLap);

    // 9. Transient banner (FINAL LAP / FINISH flash).
    if (banner && banner.t > 0) drawBanner(ctx, banner);

    // 10. Screen transition overlay.
    if (transitionAlpha > 0) {
      ctx.globalAlpha = transitionAlpha;
      ctx.fillStyle = '#080b10';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.globalAlpha = 1;
    }
  }

  function drawParallax(ctx) {
    // Draw layers with increasing parallax factor.
    const factors = [0.08, 0.18, 0.35];
    for (let i = 0; i < parallaxLayers.length; i++) {
      const layer = parallaxLayers[i];
      const factor = factors[i];
      const px = (cameraX * factor) % FIELD.width;
      const py = (cameraY * factor) % FIELD.height;
      // Draw twice to tile seamlessly.
      ctx.drawImage(layer, -px, -py);
      ctx.drawImage(layer, -px + FIELD.width, -py);
      ctx.drawImage(layer, -px, -py + FIELD.height);
      ctx.drawImage(layer, -px + FIELD.width, -py + FIELD.height);
    }
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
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

    // Hit flash.
    if (car.hitFlash > 0) {
      const alpha = car.hitFlash / 0.18;
      ctx.globalAlpha = alpha * 0.6;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, CAR.length * 0.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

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

    // Boost trail effect.
    if (car.powerupEffect && car.powerupEffect.type === 'boost') {
      const grad = ctx.createLinearGradient(-CAR.length * 0.5, 0, -CAR.length * 1.2, 0);
      grad.addColorStop(0, 'rgba(0,255,136,0.6)');
      grad.addColorStop(1, 'rgba(0,255,136,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-CAR.length * 0.5, -CAR.width * 0.3);
      ctx.lineTo(-CAR.length * 1.3, -CAR.width * 0.6);
      ctx.lineTo(-CAR.length * 1.3, CAR.width * 0.6);
      ctx.lineTo(-CAR.length * 0.5, CAR.width * 0.3);
      ctx.closePath();
      ctx.fill();
    }

    // Wheels with steering rotation for front wheels.
    ctx.fillStyle = '#111418';
    const wx = CAR.length * 0.28;
    const wy = CAR.width * 0.52;
    const wW = 7, wH = 4.5;
    // Front wheels (slight steer indication).
    const steerAngle = (car.isPlayer || car.rivalIndex != null) ? 0 : 0; // could add steering viz
    roundRect(ctx, -wx - wW/2, -wy - wH/2, wW, wH, 1.5); ctx.fill();
    roundRect(ctx, -wx - wW/2,  wy - wH/2, wW, wH, 1.5); ctx.fill();
    // Rear wheels.
    roundRect(ctx,  wx - wW/2, -wy - wH/2, wW, wH, 1.5); ctx.fill();
    roundRect(ctx,  wx - wW/2,  wy - wH/2, wW, wH, 1.5); ctx.fill();

    // Body with detailed livery.
    const bodyGrad = ctx.createLinearGradient(0, -CAR.width/2, 0, CAR.width/2);
    bodyGrad.addColorStop(0, car.color);
    bodyGrad.addColorStop(0.5, shadeColor(car.color, -0.15));
    bodyGrad.addColorStop(1, shadeColor(car.color, -0.4));
    ctx.fillStyle = bodyGrad;
    roundRect(ctx, -CAR.length/2, -CAR.width/2, CAR.length, CAR.width, 6);
    ctx.fill();

    // Body highlight (top edge).
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-CAR.length/2 + 6, -CAR.width/2);
    ctx.lineTo(CAR.length/2 - 6, -CAR.width/2);
    ctx.stroke();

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

    // Drift bonus visual indicator.
    if (car.driftBonusActive) {
      ctx.fillStyle = 'rgba(255,207,90,0.7)';
      ctx.font = 'bold 11px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('⚡ DRIFT', 0, -CAR.length * 0.35);
    }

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
    drawPanel(ctx, 20, 16, 240, 110, () => {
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
      ctx.fillStyle = pos === 1 ? PALETTE.gold : PALETTE.accent;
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

    // Mini track indicator (bottom center).
    drawMiniTrack(ctx, race);

    // Drift bonus indicator.
    if (player.driftBonusActive) {
      ctx.save();
      ctx.translate(FIELD.width / 2, FIELD.height - 80);
      ctx.globalAlpha = 0.5 + Math.sin(time * 12) * 0.5;
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 14px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('⚡ PERFECT DRIFT', 0, 0);
      ctx.restore();
    }
  }

  function drawMiniTrack(ctx, race) {
    const track = race.track;
    const player = race.state.cars[0];
    const N = track.N;
    const halfW = track.halfW;

    const miniW = 180;
    const miniH = 100;
    const mx = FIELD.width / 2 - miniW / 2;
    const my = FIELD.height - miniH - 20;

    // Background panel.
    drawPanel(ctx, mx - 6, my - 6, miniW + 12, miniH + 12, () => {});

    // Compute bounding box of track for scaling.
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < N; i++) {
      const p = track.pointAt(i);
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    const trackW = maxX - minX;
    const trackH = maxY - minY;
    const scale = Math.min(miniW / trackW, miniH / trackH) * 0.88;
    const cx = mx + miniW / 2;
    const cy = my + miniH / 2;

    // Draw track outline.
    ctx.strokeStyle = 'rgba(120,200,230,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const p0 = track.pointAt(0);
    ctx.moveTo(cx + (p0.x - (minX + trackW/2)) * scale, cy + (p0.y - (minY + trackH/2)) * scale);
    for (let i = 1; i < N; i++) {
      const p = track.pointAt(i);
      ctx.lineTo(cx + (p.x - (minX + trackW/2)) * scale, cy + (p.y - (minY + trackH/2)) * scale);
    }
    ctx.closePath();
    ctx.stroke();

    // Start/finish line.
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1.5;
    const sf = track.pointAt(0);
    const sfPrev = track.pointAt(N - 1);
    ctx.beginPath();
    ctx.moveTo(cx + (sf.x - (minX + trackW/2)) * scale, cy + (sf.y - (minY + trackH/2)) * scale);
    ctx.lineTo(cx + (sfPrev.x - (minX + trackW/2)) * scale, cy + (sfPrev.y - (minY + trackH/2)) * scale);
    ctx.stroke();

    // Power-up markers.
    for (const pu of track.powerups) {
      if (!pu.active) continue;
      const px = cx + (pu.x - (minX + trackW/2)) * scale;
      const py = cy + (pu.y - (minY + trackH/2)) * scale;
      ctx.fillStyle = pu.type === 'boost' ? '#00ff88' : '#444';
      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // All cars as dots.
    for (const car of race.state.cars) {
      const p = track.pointAt(car.lastIdx);
      const px = cx + (p.x - (minX + trackW/2)) * scale;
      const py = cy + (p.y - (minY + trackH/2)) * scale;
      ctx.fillStyle = car.isPlayer ? PALETTE.accent : car.color;
      ctx.beginPath();
      ctx.arc(px, py, car.isPlayer ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
      // Player direction indicator.
      if (car.isPlayer) {
        const dirX = Math.cos(car.angle) * 6;
        const dirY = Math.sin(car.angle) * 6;
        ctx.strokeStyle = PALETTE.accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + dirX, py + dirY);
        ctx.stroke();
      }
    }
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

  function triggerScreenShake(intensity = 6) {
    screenShake = Math.max(screenShake, intensity);
  }

  // Screenshot helper for the `?shot=` flow: draws one frame and resolves when done.
  function capture() {
    return new Promise(resolve => {
      requestAnimationFrame(() => resolve(canvas.toDataURL('image/jpeg', 0.88)));
    });
  }

  return Object.freeze({ draw, resize, capture, canvas, startTransition, updateTransition, triggerScreenShake });
}
