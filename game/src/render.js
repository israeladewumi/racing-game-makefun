// Rendering: the circuit is painted once onto a world-sized canvas (grass,
// sand runoff, kerbs, asphalt, start line, trees, grandstand) and blitted
// under a follow camera; cars, skid marks and particles draw live on top.

import { TRACK, PALETTE, CAR, clamp } from './config.js';
import { makeRng } from './rng.js';

function ribbonPath(ctx, track, offsetA, offsetB) {
  const s = track.samples;
  ctx.beginPath();
  for (let i = 0; i < s.length; i += 1) {
    const p = s[i];
    const x = p.x + p.nx * offsetA;
    const y = p.y + p.ny * offsetA;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  for (let i = s.length - 1; i >= 0; i -= 1) {
    const p = s[i];
    ctx.lineTo(p.x + p.nx * offsetB, p.y + p.ny * offsetB);
  }
  ctx.closePath();
}

function paintKerbs(ctx, track, side) {
  const s = track.samples;
  const inner = side * TRACK.halfWidth;
  const outer = side * (TRACK.halfWidth + TRACK.kerbWidth);
  for (let i = 0; i < s.length; i += 1) {
    const a = s[i];
    const b = s[(i + 1) % s.length];
    ctx.fillStyle = Math.floor(i / 3) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
    ctx.beginPath();
    ctx.moveTo(a.x + a.nx * inner, a.y + a.ny * inner);
    ctx.lineTo(b.x + b.nx * inner, b.y + b.ny * inner);
    ctx.lineTo(b.x + b.nx * outer, b.y + b.ny * outer);
    ctx.lineTo(a.x + a.nx * outer, a.y + a.ny * outer);
    ctx.closePath();
    ctx.fill();
  }
}

function paintStartLine(ctx, track) {
  const at = track.pointAt(track.startDist, 0);
  const rows = 3;
  const cols = 8;
  const cellW = (TRACK.halfWidth * 2) / cols;
  const cellL = 9;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#14141c' : '#f7f5ee';
      const lateral = -TRACK.halfWidth + c * cellW;
      const along = (r - rows / 2) * cellL;
      const x = at.x + at.nx * lateral + at.tx * along;
      const y = at.y + at.ny * lateral + at.ty * along;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + at.nx * cellW, y + at.ny * cellW);
      ctx.lineTo(x + at.nx * cellW + at.tx * cellL, y + at.ny * cellW + at.ty * cellL);
      ctx.lineTo(x + at.tx * cellL, y + at.ty * cellL);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Start gantry: two posts and a banner across the track.
  const postL = track.pointAt(track.startDist, -(TRACK.halfWidth + 26));
  const postR = track.pointAt(track.startDist, TRACK.halfWidth + 26);
  ctx.fillStyle = '#23232e';
  ctx.fillRect(postL.x - 7, postL.y - 7, 14, 14);
  ctx.fillRect(postR.x - 7, postR.y - 7, 14, 14);
  ctx.strokeStyle = '#ffb03a';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(postL.x, postL.y);
  ctx.lineTo(postR.x, postR.y);
  ctx.stroke();
  ctx.fillStyle = '#fff7e8';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SUNFALL GP', (postL.x + postR.x) / 2, (postL.y + postR.y) / 2);
}

function paintDecorations(ctx, track, rng) {
  const clearOfTrack = (x, y, margin) => {
    const probe = track.probe(x, y, track.nearestIndex(x, y, 0, track.samples.length));
    return Math.abs(probe.lateral) > TRACK.halfWidth + TRACK.barrierGap + margin;
  };
  // Mow stripes.
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let x = 0; x < TRACK.worldWidth; x += 140) {
    if ((x / 140) % 2 === 0) ctx.fillRect(x, 0, 140, TRACK.worldHeight);
  }
  // Infield pond, placed on the first candidate spot clear of the circuit.
  const pondSpots = [[1400, 950], [1100, 1050], [1700, 900], [900, 800], [1500, 1200]];
  for (const [px, py] of pondSpots) {
    if (!clearOfTrack(px, py, 240)) continue;
    ctx.fillStyle = '#4fa8c9';
    ctx.beginPath();
    ctx.ellipse(px, py, 200, 115, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.ellipse(px - 55, py - 28, 115, 52, 0.4, 0, Math.PI * 2);
    ctx.fill();
    break;
  }
  // Trees: shadowed canopies kept clear of the circuit.
  for (let i = 0; i < 260; i += 1) {
    const x = 60 + rng() * (TRACK.worldWidth - 120);
    const y = 60 + rng() * (TRACK.worldHeight - 120);
    if (!clearOfTrack(x, y, 26)) continue;
    const r = 15 + rng() * 20;
    ctx.fillStyle = 'rgba(30,50,20,0.35)';
    ctx.beginPath();
    ctx.arc(x + 7, y + 9, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rng() > 0.5 ? '#3f7a2e' : '#4c8a35';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,220,150,0.35)';
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.35, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  // Tyre stacks on corner exits.
  for (let i = 0; i < track.samples.length; i += 24) {
    const s = track.samples[i];
    if (Math.abs(s.curvature) < 0.0035) continue;
    const side = s.curvature > 0 ? -1 : 1;
    const x = s.x + s.nx * side * (TRACK.halfWidth + 34);
    const y = s.y + s.ny * side * (TRACK.halfWidth + 34);
    for (let t = 0; t < 3; t += 1) {
      ctx.fillStyle = t % 2 === 0 ? '#d93b3b' : '#f4f1e8';
      ctx.beginPath();
      ctx.arc(x + t * 13 - 13, y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#23232e';
      ctx.beginPath();
      ctx.arc(x + t * 13 - 13, y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Grandstand beside the start straight.
  const gs = track.pointAt(track.startDist + 260, -(TRACK.halfWidth + 120));
  ctx.save();
  ctx.translate(gs.x, gs.y);
  ctx.rotate(Math.atan2(gs.ty, gs.tx));
  ctx.fillStyle = '#2c2c38';
  ctx.fillRect(-150, -34, 300, 68);
  const seatColours = ['#ffb03a', '#2ee6c8', '#e83e8c', '#3f7dff', '#f4f1e8'];
  for (let row = 0; row < 4; row += 1) {
    for (let seat = 0; seat < 34; seat += 1) {
      ctx.fillStyle = seatColours[Math.floor(rng() * seatColours.length)];
      ctx.fillRect(-142 + seat * 8.4, -26 + row * 14, 6, 9);
    }
  }
  ctx.fillStyle = '#ffb03a';
  ctx.fillRect(-156, -44, 312, 8);
  ctx.restore();
  paintBrakingBoards(ctx, track);
  paintBanners(ctx, track);
}

/** 150 / 100 / 50 boards on the run into the tightest corner. */
function paintBrakingBoards(ctx, track) {
  const apex = track.hairpin();
  const outside = apex.curvature > 0 ? -1 : 1;
  const boards = [[150, 190], [100, 130], [50, 70]];
  for (const [label, back] of boards) {
    const p = track.pointAt(apex.dist - back, outside * (TRACK.halfWidth + 30));
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(p.ty, p.tx));
    ctx.fillStyle = '#f4f1e8';
    ctx.fillRect(-17, -13, 34, 26);
    ctx.strokeStyle = '#d93b3b';
    ctx.lineWidth = 3;
    ctx.strokeRect(-17, -13, 34, 26);
    ctx.fillStyle = '#23232e';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(label), 0, 1);
    ctx.restore();
  }
}

/** Trackside sponsor boards along the straights, in the circuit's own colours. */
function paintBanners(ctx, track) {
  const spots = [
    { at: track.startDist + 520, side: 1, words: 'SUNFALL GP', colour: '#ff8c1a' },
    { at: track.startDist + 1250, side: -1, words: 'DRIFT · BOOST · WIN', colour: '#12c2a0' },
    { at: track.startDist + 2400, side: 1, words: track.circuit.name, colour: '#e83e8c' },
    { at: track.startDist + 3600, side: -1, words: 'BRAKE LATE', colour: '#3f7dff' },
  ];
  for (const spot of spots) {
    const p = track.pointAt(spot.at, spot.side * (TRACK.halfWidth + 96));
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(p.ty, p.tx));
    ctx.fillStyle = '#23232e';
    ctx.fillRect(-104, -19, 208, 38);
    ctx.fillStyle = spot.colour;
    ctx.fillRect(-104, -19, 208, 6);
    ctx.fillStyle = '#fff7e8';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(spot.words, 0, 3);
    ctx.restore();
  }
}

export function buildTrackLayer(track, seed) {
  const canvas = document.createElement('canvas');
  canvas.width = TRACK.worldWidth;
  canvas.height = TRACK.worldHeight;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, TRACK.worldWidth, TRACK.worldHeight);
  grad.addColorStop(0, PALETTE.grassLight);
  grad.addColorStop(1, PALETTE.grassDark);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, TRACK.worldWidth, TRACK.worldHeight);
  const rng = makeRng(seed * 31 + 7);
  // Sand runoff, kerbs, asphalt, centre dashes.
  ribbonPath(ctx, track, -(TRACK.halfWidth + TRACK.kerbWidth + TRACK.runoffWidth), TRACK.halfWidth + TRACK.kerbWidth + TRACK.runoffWidth);
  ctx.fillStyle = PALETTE.sand;
  ctx.fill();
  paintKerbs(ctx, track, -1);
  paintKerbs(ctx, track, 1);
  ribbonPath(ctx, track, -TRACK.halfWidth, TRACK.halfWidth);
  ctx.fillStyle = PALETTE.asphalt;
  ctx.fill();
  ctx.strokeStyle = PALETTE.asphaltEdge;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(247,245,238,0.5)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  ctx.beginPath();
  track.samples.forEach((s, i) => {
    if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  paintStartLine(ctx, track);
  paintDecorations(ctx, track, rng);
  return canvas;
}

function drawCar(ctx, car, time) {
  const { body, trim, wing, bodyType } = car.livery;
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow.
  ctx.fillStyle = 'rgba(10,10,20,0.35)';
  ctx.beginPath();
  ctx.ellipse(4, 6, CAR.length * 0.52, CAR.width * 0.62, car.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.angle);
  const L = CAR.length;
  const W = CAR.width;
  // Wheels.
  ctx.fillStyle = '#15151d';
  const wheelW = bodyType === 2 ? 9 : 7;
  const wheelL = bodyType === 1 ? 13 : 11;
  const steerAngle = car.steerVisual * 0.4;
  const wheel = (x, y, steer) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steer);
    ctx.fillRect(-wheelL / 2, -wheelW / 2, wheelL, wheelW);
    ctx.restore();
  };
  wheel(L * 0.32, -W * 0.52, steerAngle);
  wheel(L * 0.32, W * 0.52, steerAngle);
  wheel(-L * 0.34, -W * 0.52, 0);
  wheel(-L * 0.34, W * 0.52, 0);
  // Body: nose taper differs by silhouette type.
  ctx.fillStyle = body;
  ctx.beginPath();
  if (bodyType === 0) {
    ctx.moveTo(L * 0.55, 0);
    ctx.lineTo(L * 0.28, -W * 0.30);
    ctx.lineTo(-L * 0.38, -W * 0.42);
    ctx.lineTo(-L * 0.46, -W * 0.30);
    ctx.lineTo(-L * 0.46, W * 0.30);
    ctx.lineTo(-L * 0.38, W * 0.42);
    ctx.lineTo(L * 0.28, W * 0.30);
  } else if (bodyType === 1) {
    ctx.moveTo(L * 0.52, -W * 0.16);
    ctx.lineTo(L * 0.30, -W * 0.46);
    ctx.lineTo(-L * 0.44, -W * 0.46);
    ctx.lineTo(-L * 0.44, W * 0.46);
    ctx.lineTo(L * 0.30, W * 0.46);
    ctx.lineTo(L * 0.52, W * 0.16);
  } else {
    ctx.moveTo(L * 0.58, 0);
    ctx.quadraticCurveTo(L * 0.2, -W * 0.5, -L * 0.4, -W * 0.36);
    ctx.lineTo(-L * 0.48, 0);
    ctx.lineTo(-L * 0.4, W * 0.36);
    ctx.quadraticCurveTo(L * 0.2, W * 0.5, L * 0.58, 0);
  }
  ctx.closePath();
  ctx.fill();
  // Livery stripe and cockpit.
  ctx.fillStyle = trim;
  ctx.fillRect(-L * 0.44, -2.2, L * 0.9, 4.4);
  ctx.fillStyle = '#191924';
  ctx.beginPath();
  ctx.ellipse(-L * 0.05, 0, 9, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.arc(-L * 0.05, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  // Number roundel on the nose.
  ctx.fillStyle = '#f7f5ee';
  ctx.beginPath();
  ctx.arc(L * 0.3, 0, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#23232e';
  ctx.font = 'bold 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.slot + 1), L * 0.3, 0.5);
  // Wings.
  ctx.fillStyle = wing;
  ctx.fillRect(L * 0.44, -W * 0.58, 5, W * 1.16);
  const rearWingW = bodyType === 2 ? W * 1.05 : W * 1.3;
  ctx.fillRect(-L * 0.5, -rearWingW / 2, 6, rearWingW);
  ctx.fillStyle = trim;
  ctx.fillRect(-L * 0.5, -rearWingW / 2, 6, 3);
  ctx.fillRect(-L * 0.5, rearWingW / 2 - 3, 6, 3);
  // Nitro flame.
  if (car.nitroActive) {
    const flicker = 16 + Math.sin(time * 46 + car.slot * 3) * 5;
    const flame = ctx.createLinearGradient(-L * 0.5, 0, -L * 0.5 - flicker - 14, 0);
    flame.addColorStop(0, 'rgba(120,230,255,0.95)');
    flame.addColorStop(0.5, 'rgba(255,170,40,0.85)');
    flame.addColorStop(1, 'rgba(255,80,40,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-L * 0.5, -5);
    ctx.lineTo(-L * 0.5 - flicker - 14, 0);
    ctx.lineTo(-L * 0.5, 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  if (car.isPlayer) {
    // Marker so the player's car is unmistakable in any frame.
    const bob = Math.sin(time * 5) * 2;
    ctx.fillStyle = '#2ee6c8';
    ctx.beginPath();
    ctx.moveTo(car.x - 8, car.y - 34 + bob);
    ctx.lineTo(car.x + 8, car.y - 34 + bob);
    ctx.lineTo(car.x, car.y - 24 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
}

export class Renderer {
  constructor(track, seed) {
    this.trackLayer = buildTrackLayer(track, seed);
    this.camera = { x: 0, y: 0, zoom: 1 };
  }

  follow(car, viewW, viewH, dt) {
    const vw = viewW / this.camera.zoom;
    const vh = viewH / this.camera.zoom;
    const lookX = car.x + car.vx * 0.35;
    const lookY = car.y + car.vy * 0.35;
    const tx = clamp(lookX - vw / 2, 0, Math.max(0, TRACK.worldWidth - vw));
    const ty = clamp(lookY - vh / 2, 0, Math.max(0, TRACK.worldHeight - vh));
    const k = dt ? 1 - Math.exp(-6 * dt) : 1;
    this.camera.x += (tx - this.camera.x) * k;
    this.camera.y += (ty - this.camera.y) * k;
  }

  overview(viewW, viewH) {
    this.camera.zoom = Math.min(viewW / TRACK.worldWidth, viewH / TRACK.worldHeight) * 1.04;
    this.camera.x = (TRACK.worldWidth - viewW / this.camera.zoom) / 2;
    this.camera.y = (TRACK.worldHeight - viewH / this.camera.zoom) / 2;
  }

  draw(ctx, world, viewW, viewH) {
    const zoom = this.camera.zoom;
    ctx.save();
    ctx.fillStyle = '#5d8a38';
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.scale(zoom, zoom);
    ctx.translate(-this.camera.x, -this.camera.y);
    const vw = viewW / zoom;
    const vh = viewH / zoom;
    ctx.drawImage(this.trackLayer, this.camera.x, this.camera.y, vw, vh, this.camera.x, this.camera.y, vw, vh);
    // Skid marks.
    ctx.strokeStyle = 'rgba(18,18,24,0.55)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const m of world.skidMarks) {
      if (m.x1 < this.camera.x - 40 || m.x1 > this.camera.x + vw + 40) continue;
      ctx.globalAlpha = clamp(1 - m.age / 26, 0, 1) * 0.8;
      ctx.beginPath();
      ctx.moveTo(m.x1, m.y1);
      ctx.lineTo(m.x2, m.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Particles under cars for smoke, over for sparks: two passes by kind.
    for (const p of world.particles) {
      if (p.kind === 'spark' || p.kind === 'confetti') continue;
      const t = 1 - p.life / p.maxLife;
      if (p.kind === 'smoke') ctx.fillStyle = `rgba(235,235,240,${0.34 * t})`;
      else if (p.kind === 'dust') ctx.fillStyle = `rgba(216,190,140,${0.4 * t})`;
      else if (p.kind === 'wind') ctx.fillStyle = `rgba(255,255,255,${0.55 * t})`;
      else ctx.fillStyle = `rgba(255,170,60,${0.8 * t})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const car of world.cars) drawCar(ctx, car, world.time);
    for (const p of world.particles) {
      if (p.kind === 'spark') {
        ctx.fillStyle = 'rgba(255,205,80,0.95)';
        ctx.fillRect(p.x - 1.6, p.y - 1.6, 3.2, 3.2);
      } else if (p.kind === 'confetti') {
        ctx.fillStyle = `hsl(${p.hue}, 85%, 62%)`;
        ctx.fillRect(p.x - 2.5, p.y - 1.5, 5, 3);
      }
    }
    ctx.restore();
    // Speed lines at high pace: motion you can see in a still frame.
    const kmh = world.playerKmh();
    if (kmh > 165 && world.phase === 'race') {
      ctx.strokeStyle = `rgba(255,255,255,${clamp((kmh - 165) / 220, 0, 0.4)})`;
      ctx.lineWidth = 2;
      const cx = viewW / 2;
      const cy = viewH / 2;
      for (let i = 0; i < 14; i += 1) {
        const a = (i / 14) * Math.PI * 2 + Math.sin(world.time * 3 + i) * 0.1;
        const r1 = Math.max(viewW, viewH) * 0.42;
        const r2 = r1 + 40 + (kmh - 165) * 0.35;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
        ctx.stroke();
      }
    }
    // Sunset vignette.
    const vg = ctx.createRadialGradient(viewW / 2, viewH / 2, viewH * 0.42, viewW / 2, viewH / 2, viewH * 0.95);
    vg.addColorStop(0, 'rgba(60,20,60,0)');
    vg.addColorStop(1, 'rgba(60,20,60,0.22)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, viewW, viewH);
  }
}
