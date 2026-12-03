// The interface: big lap and position readouts, a speedometer with nitro
// meter, live standings, a minimap, countdown lights, and the title, pause,
// help and results screens. Everything is sized to read at thumbnail scale.

import { VIEW, RACE, CAR, PALETTE, TRACK, formatTime, clamp } from './config.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.strokeStyle = PALETTE.hudPanelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.stroke();
}

function text(ctx, str, x, y, size, colour, align = 'left', weight = 'bold') {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function drawMinimap(ctx, world, x, y, w, h) {
  panel(ctx, x, y, w, h);
  const pad = 14;
  const sx = (w - pad * 2) / TRACK.worldWidth;
  const sy = (h - pad * 2) / TRACK.worldHeight;
  const scale = Math.min(sx, sy);
  const ox = x + (w - TRACK.worldWidth * scale) / 2;
  const oy = y + (h - TRACK.worldHeight * scale) / 2;
  ctx.strokeStyle = '#e8e2d2';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  world.track.samples.forEach((s, i) => {
    const px = ox + s.x * scale;
    const py = oy + s.y * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#3d4149';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  const start = world.track.pointAt(world.track.startDist, 0);
  ctx.fillStyle = '#ffb03a';
  ctx.fillRect(ox + start.x * scale - 3, oy + start.y * scale - 3, 6, 6);
  for (const car of world.cars) {
    const px = ox + car.x * scale;
    const py = oy + car.y * scale;
    ctx.fillStyle = car.livery.body;
    ctx.beginPath();
    ctx.arc(px, py, car.isPlayer ? 5.5 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

export function drawHud(ctx, world) {
  const p = world.player;
  // Top-left: lap, position, times.
  panel(ctx, 16, 16, 252, 128);
  text(ctx, `LAP ${world.playerLap}/${RACE.laps}`, 32, 48, 40, PALETTE.hudText);
  text(ctx, `POS ${p.position}/${RACE.carCount}`, 32, 92, 30, PALETTE.hudAccent);
  const last = p.lapTimes.length ? formatTime(p.lapTimes[p.lapTimes.length - 1]) : '--:--.-';
  text(ctx, `TIME ${formatTime(world.raceTime)}   LAST ${last}`, 32, 124, 16, '#cfd6e4', 'left', 'normal');
  // Top-right: minimap.
  drawMinimap(ctx, world, VIEW.width - 268, 16, 252, 168);
  // Bottom-left: live standings with gaps — the field stays close, on screen.
  panel(ctx, 16, VIEW.height - 196, 268, 180);
  text(ctx, 'STANDINGS', 32, VIEW.height - 172, 15, PALETTE.hudAccent);
  world.standings.forEach((car, i) => {
    const y = VIEW.height - 146 + i * 24;
    ctx.fillStyle = car.livery.body;
    ctx.fillRect(32, y - 7, 14, 14);
    const gap = i === 0 ? 'LEADER' : `+${world.gapSeconds(car).toFixed(1)}s`;
    const label = car.finished ? `${car.livery.name}  ${formatTime(car.finishTime)}` : `${car.livery.name}  ${gap}`;
    text(ctx, `${i + 1}. ${label}`, 54, y, 16, car.isPlayer ? PALETTE.hudTeal : PALETTE.hudText);
  });
  // Bottom-right: speedometer and nitro.
  const kmh = Math.round(world.playerKmh());
  panel(ctx, VIEW.width - 284, VIEW.height - 156, 268, 140);
  text(ctx, `${kmh}`, VIEW.width - 110, VIEW.height - 104, 64, PALETTE.hudText, 'right');
  text(ctx, 'km/h', VIEW.width - 36, VIEW.height - 86, 20, PALETTE.hudAccent, 'right');
  const speedFrac = clamp(kmh / (CAR.nitroTopSpeed * CAR.kmhPerPx), 0, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(VIEW.width - 262, VIEW.height - 66, 224, 12);
  ctx.fillStyle = p.nitroActive ? '#7ce7ff' : PALETTE.hudAccent;
  ctx.fillRect(VIEW.width - 262, VIEW.height - 66, 224 * speedFrac, 12);
  text(ctx, 'NITRO', VIEW.width - 262, VIEW.height - 40, 14, '#7ce7ff');
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(VIEW.width - 196, VIEW.height - 47, 158, 12);
  ctx.fillStyle = '#7ce7ff';
  ctx.fillRect(VIEW.width - 196, VIEW.height - 47, 158 * p.nitro, 12);
  if (p.drifting) text(ctx, 'DRIFT +NITRO', VIEW.width - 150, VIEW.height - 178, 18, PALETTE.hudTeal, 'center');
  if (p.slipstream) text(ctx, 'SLIPSTREAM!', VIEW.width - 150, VIEW.height - 202, 18, '#7ce7ff', 'center');
  if (world.posFlashTime > 0) {
    text(ctx, world.posFlash, 36, 170, 26, world.posFlash.startsWith('▲') ? '#5dff8a' : PALETTE.danger);
  }
  if (p.offTrack && world.phase === 'race') text(ctx, 'OFF TRACK', VIEW.width / 2, 44, 22, PALETTE.danger, 'center');
  // Wrong-way warning.
  const probe = world.track.probe(p.x, p.y, p.sampleIndex);
  const headingDot = Math.cos(p.angle) * probe.sample.tx + Math.sin(p.angle) * probe.sample.ty;
  if (world.phase === 'race' && headingDot < -0.4 && p.speed > 60) {
    text(ctx, 'WRONG WAY!', VIEW.width / 2, 78, 30, PALETTE.danger, 'center');
  }
  // Banner flashes: GO!, LAP 2, FINAL LAP, FINISH!
  if (world.bannerTime > 0 && world.banner) {
    const scale = 1 + Math.max(0, world.bannerTime - 1.2) * 0.4;
    ctx.save();
    ctx.translate(VIEW.width / 2, VIEW.height * 0.3);
    ctx.scale(scale, scale);
    text(ctx, world.banner, 0, 0, 64, world.banner === 'GO!' ? '#5dff8a' : PALETTE.hudText, 'center');
    ctx.restore();
  }
  // Countdown lights.
  if (world.phase === 'countdown') {
    panel(ctx, VIEW.width / 2 - 130, 96, 260, 84);
    for (let i = 0; i < 3; i += 1) {
      const lit = world.countdownStage > i;
      ctx.fillStyle = lit ? '#ff4040' : 'rgba(255,255,255,0.15)';
      ctx.beginPath();
      ctx.arc(VIEW.width / 2 - 64 + i * 64, 138, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    text(ctx, 'GET READY', VIEW.width / 2, 208, 20, PALETTE.hudText, 'center');
  }
}

export function drawTitle(ctx, world, bestLap) {
  ctx.fillStyle = 'rgba(18, 10, 30, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const grad = ctx.createLinearGradient(0, 90, 0, 210);
  grad.addColorStop(0, '#ffe29a');
  grad.addColorStop(0.55, '#ffb03a');
  grad.addColorStop(1, '#ff6b4a');
  ctx.fillStyle = grad;
  ctx.font = '900 96px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SUNFALL GP', VIEW.width / 2, 150);
  text(ctx, `${world.track.circuit.name} · 3 LAPS · 6 CARS · ONE WINNER`, VIEW.width / 2, 216, 21, PALETTE.hudText, 'center');
  text(ctx, world.track.circuit.tagline, VIEW.width / 2, 244, 16, PALETTE.hudAccent, 'center', 'normal');
  panel(ctx, VIEW.width / 2 - 330, 262, 660, 318);
  const lines = [
    ['Drive', 'WASD / Arrow keys — or hold the mouse and steer'],
    ['Drift', 'Hold SHIFT in corners: slide to charge nitro'],
    ['Nitro', 'SPACE — spend it on the straights'],
    ['Race', 'Beat 5 rivals over 3 laps. Grass slows you down,'],
    ['', 'kerbs are fine, the barrier is not. Brake early'],
    ['', 'for the hairpin; the field stays close all race.'],
    ['Start', 'Press throttle just before green: PERFECT START'],
    ['', 'Jump the lights and you sit out a one-second hold'],
    ['Keys', 'P pause · H help · M mute · R restart · T circuit'],
  ];
  lines.forEach(([key, value], i) => {
    const y = 292 + i * 33;
    if (key) text(ctx, key, VIEW.width / 2 - 300, y, 19, PALETTE.hudAccent);
    text(ctx, value, VIEW.width / 2 - 190, y, 19, PALETTE.hudText, 'left', 'normal');
  });
  // Start button.
  const bx = VIEW.width / 2 - 150;
  const by = 596;
  ctx.fillStyle = '#12c2a0';
  ctx.beginPath();
  ctx.roundRect(bx, by, 300, 62, 14);
  ctx.fill();
  text(ctx, 'START RACE', VIEW.width / 2, by + 32, 28, '#06231c', 'center');
  text(ctx, 'or press ENTER', VIEW.width / 2, by + 86, 17, '#cfd6e4', 'center', 'normal');
  // Circuit switcher.
  const cx = VIEW.width / 2 - 210;
  const cy = by + 104;
  ctx.fillStyle = 'rgba(16, 14, 30, 0.85)';
  ctx.strokeStyle = PALETTE.hudPanelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cx, cy, 420, 44, 10);
  ctx.fill();
  ctx.stroke();
  text(ctx, `◀  CIRCUIT: ${world.track.circuit.name}  ▶`, VIEW.width / 2, cy + 23, 19, PALETTE.hudText, 'center');
  text(ctx, 'click or press T to change circuit', VIEW.width / 2, cy + 64, 14, '#cfd6e4', 'center', 'normal');
  if (bestLap && Number.isFinite(bestLap)) {
    text(ctx, `Your best lap: ${formatTime(bestLap)}`, VIEW.width - 20, 24, 18, PALETTE.hudTeal, 'right');
  }
  void world;
}

export function drawResults(ctx, world) {
  ctx.fillStyle = 'rgba(18, 10, 30, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const p = world.player;
  const headline = p.position === 1 ? 'YOU WIN!' : `FINISHED ${p.position}${['st', 'nd', 'rd'][p.position - 1] || 'th'}`;
  text(ctx, headline, VIEW.width / 2, 128, 64, p.position === 1 ? '#5dff8a' : PALETTE.hudText, 'center');
  text(ctx, 'SUNSET COAST CIRCUIT — FINAL STANDINGS', VIEW.width / 2, 176, 19, PALETTE.hudAccent, 'center');
  panel(ctx, VIEW.width / 2 - 340, 208, 680, 316);
  world.standings.forEach((car, i) => {
    const y = 248 + i * 44;
    ctx.fillStyle = car.livery.body;
    ctx.fillRect(VIEW.width / 2 - 300, y - 13, 26, 26);
    const time = car.finished ? formatTime(car.finishTime) : `+${world.gapSeconds(car).toFixed(1)}s (racing)`;
    const best = Number.isFinite(car.bestLap) ? `best ${formatTime(car.bestLap)}` : '';
    text(ctx, `${i + 1}. ${car.livery.driver}`, VIEW.width / 2 - 258, y, 24, car.isPlayer ? PALETTE.hudTeal : PALETTE.hudText);
    text(ctx, time, VIEW.width / 2 + 130, y, 22, PALETTE.hudText, 'right');
    text(ctx, best, VIEW.width / 2 + 300, y, 17, '#cfd6e4', 'right', 'normal');
  });
  const bx = VIEW.width / 2 - 160;
  const by = 556;
  ctx.fillStyle = '#12c2a0';
  ctx.beginPath();
  ctx.roundRect(bx, by, 320, 60, 14);
  ctx.fill();
  text(ctx, 'RACE AGAIN', VIEW.width / 2, by + 31, 27, '#06231c', 'center');
  text(ctx, 'or press ENTER', VIEW.width / 2, by + 84, 17, '#cfd6e4', 'center', 'normal');
}

export function drawOverlay(ctx, title, lines) {
  ctx.fillStyle = 'rgba(18, 10, 30, 0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, title, VIEW.width / 2, 220, 54, PALETTE.hudText, 'center');
  panel(ctx, VIEW.width / 2 - 320, 272, 640, 60 + lines.length * 34);
  lines.forEach((line, i) => {
    text(ctx, line, VIEW.width / 2, 306 + i * 34, 19, PALETTE.hudText, 'center', 'normal');
  });
}
