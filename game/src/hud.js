// The interface: big lap and position readouts, the style-score panel with
// its live arithmetic, the one-rule hook strip, a speedometer with nitro
// meter, live standings, a minimap, countdown lights, and the title,
// garage, results and champion screens. Everything is sized to read at
// thumbnail scale: the screenshots are the game's whole argument.

import { VIEW, RACE, CAR, PALETTE, TRACK, LIVERIES, formatTime, clamp } from './config.js';
import { formatScore, chainMath } from './scoring.js';
import { MEDAL_DEFS, MEDAL_FAMILIES, MEDAL_TOTAL, medalCount, nextMedalProgress } from './medals.js';
import { championshipStandings, pointsFor, CHAMPIONSHIP_ROUNDS, ROUND_CIRCUITS } from './championship.js';
import { Track, CIRCUITS } from './track.js';

// Click targets shared with main.js so buttons and hit-tests never drift.
export const TITLE_BUTTONS = {
  start: { x: 200, y: 540, w: 240, h: 56 },
  championship: { x: 460, y: 540, w: 360, h: 56 },
  garage: { x: 840, y: 540, w: 240, h: 56 },
  circuit: { x: VIEW.width / 2 - 210, y: 620, w: 420, h: 44 },
};
export const RESULTS_BUTTON = { x: VIEW.width / 2 - 210, y: 640, w: 420, h: 56 };
export const CHAMPION_BUTTON = { x: VIEW.width / 2 - 180, y: 672, w: 360, h: 56 };
export const HOOK_LINE = 'DRIFT = NITRO · NO SLIDE, NO SPEED';

let circuitFactsCache = null;
/**
 * Every circuit's facts, computed from the real splines: corner count,
 * the corner names, lap length, surface and weather, and which
 * championship round it hosts (or -1 for a single-race circuit).
 */
export function circuitFacts() {
  if (!circuitFactsCache) {
    circuitFactsCache = CIRCUITS.map((circuit, i) => {
      const track = new Track(i);
      return {
        name: circuit.name,
        tagline: circuit.tagline,
        surface: circuit.surface,
        weather: circuit.weather,
        corners: track.cornerCount(),
        cornerNames: track.corners.map((c) => c.name),
        lapKm: track.lapKm(),
        round: ROUND_CIRCUITS.indexOf(i),
        samples: track.samples,
      };
    });
  }
  return circuitFactsCache;
}

/** Named corners across the whole calendar — the title-screen number. */
export function totalNamedCorners() {
  return circuitFacts().reduce((sum, fact) => sum + fact.corners, 0);
}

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

/** Nearest unearned medal with numeric progress, for the score panel. */
function nextMedalLine(world) {
  const earned = world.hudInfo?.circuitMedals || new Set();
  const best = nextMedalProgress({ ...world.stats, styleScore: world.style.total }, earned);
  if (!best) return '';
  // Points progress prints compactly (436K/600K) so the line never clips.
  const compact = (v) => (v >= 1000 ? `${Math.round(v / 1000)}K` : `${Math.round(v)}`);
  const shown = best.unit === ' pts' ? compact(best.value) : best.value.toFixed(best.unit === 's' ? 1 : 0);
  const goal = best.unit === ' pts' ? compact(best.target) : best.target;
  return `NEXT MEDAL: ${best.def.name} ${shown}/${goal}${best.unit}`;
}

export function drawHud(ctx, world) {
  const p = world.player;
  const style = world.style;
  const info = world.hudInfo || {};
  // Top-center: the one rule of the game, always on screen.
  panel(ctx, VIEW.width / 2 - 320, 14, 640, 48);
  text(ctx, HOOK_LINE, VIEW.width / 2, 39, 26, PALETTE.hudAccent, 'center');
  // Top-left: lap, position, times, championship and medal counters,
  // plus the circuit and the next named corner on the road ahead.
  panel(ctx, 16, 16, 296, 216);
  text(ctx, `LAP ${world.playerLap}/${RACE.laps}`, 32, 46, 40, PALETTE.hudText);
  text(ctx, `POS ${p.position}/${RACE.carCount}`, 32, 88, 30, PALETTE.hudAccent);
  const last = p.lapTimes.length ? formatTime(p.lapTimes[p.lapTimes.length - 1]) : '--:--.-';
  text(ctx, `TIME ${formatTime(world.raceTime)}   LAST ${last}`, 32, 118, 16, '#cfd6e4', 'left', 'normal');
  const champLine = info.champActive
    ? `CHAMPIONSHIP R${info.champRound + 1}/${CHAMPIONSHIP_ROUNDS} · ${info.champPoints} PTS`
    : 'SINGLE RACE';
  text(ctx, champLine, 32, 140, 15, PALETTE.hudTeal);
  text(ctx, `MEDALS ${info.medalCount ?? 0}/${MEDAL_TOTAL}`, 32, 160, 15, '#ffd76a');
  text(ctx, `${world.track.circuit.name} · ${world.track.cornerCount()} CORNERS`, 32, 182, 15, PALETTE.hudText);
  const nextCorner = world.track.nextCorner(p.distAlong);
  if (nextCorner) {
    const atCorner = world.track.cornerAt(p.distAlong, 110);
    const cornerLine = atCorner
      ? `AT ${atCorner.name.toUpperCase()}${p.drifting ? ' — DRIFTING!' : ''}`
      : `NEXT: ${nextCorner.name.toUpperCase()}`;
    text(ctx, cornerLine, 32, 204, 14, p.drifting && atCorner ? '#5dff8a' : '#9fb4d8');
  }
  // Top-right: minimap, then the style-score panel with its arithmetic.
  drawMinimap(ctx, world, VIEW.width - 268, 16, 252, 168);
  panel(ctx, VIEW.width - 268, 196, 252, 118);
  text(ctx, 'STYLE', VIEW.width - 252, 218, 15, PALETTE.hudAccent);
  text(ctx, formatScore(style.total), VIEW.width - 32, 222, 32, PALETTE.hudText, 'right');
  text(ctx, `DRIFT ${formatScore(style.drift)} · SLIP ${formatScore(style.slipstream)}`, VIEW.width - 252, 250, 14, '#cfd6e4', 'left', 'normal');
  const math = chainMath(style);
  if (math) text(ctx, math, VIEW.width - 252, 272, 16, PALETTE.hudTeal);
  else if (style.lastBonusTime > 0) text(ctx, `${style.lastBonus} +${formatScore(style.lastBonusPoints)}`, VIEW.width - 252, 272, 16, '#ffd76a');
  const next = nextMedalLine(world);
  if (next) text(ctx, next, VIEW.width - 252, 294, 13, '#9fb4d8', 'left', 'normal');
  // Bottom-left: live standings with gaps and the points each place pays.
  panel(ctx, 16, VIEW.height - 196, 292, 180);
  text(ctx, info.champActive ? 'STANDINGS · PTS AT STAKE' : 'STANDINGS', 32, VIEW.height - 172, 15, PALETTE.hudAccent);
  world.standings.forEach((car, i) => {
    const y = VIEW.height - 146 + i * 24;
    ctx.fillStyle = car.livery.body;
    ctx.fillRect(32, y - 7, 14, 14);
    const gap = i === 0 ? 'LEADER' : `+${world.gapSeconds(car).toFixed(1)}s`;
    const base = car.finished ? `${car.livery.name}  ${formatTime(car.finishTime)}` : `${car.livery.name}  ${gap}`;
    const label = info.champActive ? `${base}  · ${pointsFor(i + 1)}pts` : base;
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
    text(ctx, world.posFlash, 36, 258, 26, world.posFlash.startsWith('▲') ? '#5dff8a' : PALETTE.danger);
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

function drawButton(ctx, rect, label, sub) {
  ctx.fillStyle = '#12c2a0';
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 14);
  ctx.fill();
  text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 - (sub ? 9 : 0), 24, '#06231c', 'center');
  if (sub) text(ctx, sub, rect.x + rect.w / 2, rect.y + rect.h / 2 + 15, 13, '#0a4a3a', 'center');
}

export function drawTitle(ctx, world, bestLap) {
  ctx.fillStyle = 'rgba(18, 10, 30, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const grad = ctx.createLinearGradient(0, 60, 0, 170);
  grad.addColorStop(0, '#ffe29a');
  grad.addColorStop(0.55, '#ffb03a');
  grad.addColorStop(1, '#ff6b4a');
  ctx.fillStyle = grad;
  ctx.font = '900 92px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SUNFALL GP', VIEW.width / 2, 118);
  text(ctx, HOOK_LINE, VIEW.width / 2, 178, 27, PALETTE.hudTeal, 'center');
  text(ctx, `${CIRCUITS.length} CIRCUITS · ${totalNamedCorners()} NAMED CORNERS · 5 RIVALS · ${MEDAL_TOTAL} MEDALS · ${CHAMPIONSHIP_ROUNDS}-ROUND CHAMPIONSHIP`, VIEW.width / 2, 210, 20, PALETTE.hudText, 'center');
  panel(ctx, VIEW.width / 2 - 330, 232, 660, 288);
  const lines = [
    ['Drive', 'WASD / Arrow keys — or hold the mouse and steer'],
    ['Drift', 'Hold SHIFT in corners: the slide charges nitro'],
    ['Nitro', 'SPACE — spend it on the straights, watch the flame'],
    ['Style', 'Drift chains, slipstreams and overtakes score'],
    ['', 'points. Clean laps pay 80,000. Beat the field'],
    ['', 'and the scoreboard at the same time.'],
    ['Start', 'Press throttle just before green: PERFECT START'],
    ['', 'Jump the lights and you sit out a one-second hold'],
    ['Keys', 'P pause · H help · M mute · R restart · T circuit'],
  ];
  lines.forEach(([key, value], i) => {
    const y = 262 + i * 30;
    if (key) text(ctx, key, VIEW.width / 2 - 300, y, 19, PALETTE.hudAccent);
    text(ctx, value, VIEW.width / 2 - 190, y, 19, PALETTE.hudText, 'left', 'normal');
  });
  drawButton(ctx, TITLE_BUTTONS.start, 'START RACE', 'ENTER · single race');
  drawButton(ctx, TITLE_BUTTONS.championship, 'CHAMPIONSHIP', `C · ${CHAMPIONSHIP_ROUNDS} rounds, points table`);
  drawButton(ctx, TITLE_BUTTONS.garage, 'GARAGE', 'G · circuits, corners, medals');
  // Circuit switcher.
  const c = TITLE_BUTTONS.circuit;
  ctx.fillStyle = 'rgba(16, 14, 30, 0.85)';
  ctx.strokeStyle = PALETTE.hudPanelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(c.x, c.y, c.w, c.h, 10);
  ctx.fill();
  ctx.stroke();
  text(ctx, `◀  CIRCUIT: ${world.track.circuit.name}  ▶`, VIEW.width / 2, c.y + 23, 19, PALETTE.hudText, 'center');
  text(ctx, 'click or press T to change circuit', VIEW.width / 2, c.y + 64, 14, '#cfd6e4', 'center', 'normal');
  if (bestLap && Number.isFinite(bestLap)) {
    text(ctx, `Your best lap: ${formatTime(bestLap)}`, VIEW.width - 20, 24, 18, PALETTE.hudTeal, 'right');
  }
}

/**
 * Results with the full accounting: finish times, best laps, championship
 * points per place, the style-score breakdown, medals earned this race
 * and the running championship table.
 */
export function drawResults(ctx, world, extras = {}) {
  ctx.fillStyle = 'rgba(18, 10, 30, 0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const p = world.player;
  const champ = extras.champ;
  const headline = p.position === 1 ? 'YOU WIN!' : `FINISHED ${p.position}${['st', 'nd', 'rd'][p.position - 1] || 'th'}`;
  text(ctx, headline, VIEW.width / 2, 84, 60, p.position === 1 ? '#5dff8a' : PALETTE.hudText, 'center');
  const roundLabel = champ?.active ? ` · CHAMPIONSHIP ROUND ${champ.round} OF ${CHAMPIONSHIP_ROUNDS}` : '';
  text(ctx, `${world.track.circuit.name} — FINAL STANDINGS${roundLabel}`, VIEW.width / 2, 126, 19, PALETTE.hudAccent, 'center');
  panel(ctx, VIEW.width / 2 - 360, 148, 720, 300);
  world.standings.forEach((car, i) => {
    const y = 184 + i * 44;
    ctx.fillStyle = car.livery.body;
    ctx.fillRect(VIEW.width / 2 - 320, y - 13, 26, 26);
    const time = car.finished ? formatTime(car.finishTime) : `+${world.gapSeconds(car).toFixed(1)}s (racing)`;
    const best = Number.isFinite(car.bestLap) ? `best ${formatTime(car.bestLap)}` : '';
    text(ctx, `${i + 1}. ${car.livery.driver}`, VIEW.width / 2 - 278, y, 24, car.isPlayer ? PALETTE.hudTeal : PALETTE.hudText);
    text(ctx, time, VIEW.width / 2 + 96, y, 22, PALETTE.hudText, 'right');
    text(ctx, best, VIEW.width / 2 + 232, y, 17, '#cfd6e4', 'right', 'normal');
    if (champ?.active) text(ctx, `+${pointsFor(i + 1)} PTS`, VIEW.width / 2 + 330, y, 20, '#ffd76a', 'right');
  });
  // Style accounting and medals, the second scoreboard.
  const style = world.style;
  const earnedNames = (extras.medalsEarned || []).map((id) => MEDAL_DEFS.find((d) => d.id === id)?.name || id);
  // Wrap the medal names so a big haul never runs off the panel.
  const medalLines = [];
  if (earnedNames.length) {
    let line = 'MEDALS EARNED: ';
    for (const name of earnedNames) {
      const piece = line.endsWith(': ') ? name : ` · ${name}`;
      if (line.length + piece.length > 86 && medalLines.length === 0) {
        medalLines.push(line);
        line = name;
      } else {
        line += piece;
      }
    }
    medalLines.push(`${line} — ${extras.medalTotal ?? 0}/${MEDAL_TOTAL}`);
  } else {
    medalLines.push(`MEDALS ${extras.medalTotal ?? 0}/${MEDAL_TOTAL} — NONE NEW THIS RACE`);
  }
  const panelHeight = medalLines.length > 1 ? 150 : 128;
  panel(ctx, VIEW.width / 2 - 360, 462, 720, panelHeight);
  text(ctx, `STYLE ${formatScore(style.total)}`, VIEW.width / 2 - 330, 490, 26, PALETTE.hudTeal);
  text(ctx, `DRIFT ${formatScore(style.drift)} + SLIPSTREAM ${formatScore(style.slipstream)} + BONUSES ${formatScore(style.bonuses)}`, VIEW.width / 2 - 330, 518, 16, '#cfd6e4', 'left', 'normal');
  text(ctx, `NAMED CORNERS DRIFTED: ${world.stats.cornersDrifted}/${world.track.cornerCount()} · BEST CHAIN x${world.stats.maxChain}`, VIEW.width / 2 - 330, 540, 15, '#9fb4d8', 'left', 'normal');
  medalLines.forEach((line, i) => {
    text(ctx, line, VIEW.width / 2 - 330, 564 + i * 22, 16, '#ffd76a');
  });
  if (champ?.active) {
    const table = championshipStandings(champ)
      .map((row) => `${row.driver.toUpperCase()} ${row.points}`)
      .join(' · ');
    text(ctx, `CHAMPIONSHIP: ${table}`, VIEW.width / 2, 462 + panelHeight + 18, 16, PALETTE.hudText, 'center');
  }
  const label = champ?.active
    ? (champ.round < CHAMPIONSHIP_ROUNDS ? `NEXT ROUND: ${CIRCUITS[ROUND_CIRCUITS[champ.round]].name}` : 'CHAMPIONSHIP TABLE')
    : 'RACE AGAIN';
  drawButton(ctx, RESULTS_BUTTON, label, 'or press ENTER');
}

/** Mini circuit outline for garage cards, drawn from the real spline. */
function drawTrackOutline(ctx, samples, x, y, w, h) {
  const sx = w / TRACK.worldWidth;
  const sy = h / TRACK.worldHeight;
  const scale = Math.min(sx, sy);
  const ox = x + (w - TRACK.worldWidth * scale) / 2;
  const oy = y + (h - TRACK.worldHeight * scale) / 2;
  ctx.strokeStyle = '#e8e2d2';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  samples.forEach((s, i) => {
    const px = ox + s.x * scale;
    const py = oy + s.y * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#3d4149';
  ctx.lineWidth = 1.8;
  ctx.stroke();
}

/**
 * The garage: the championship catalog. The full twelve-circuit roster
 * with corner counts, lap lengths, weather and round status; the
 * six-driver table with skill bars and points; the next circuit's
 * outline with its named corners printed; and the 48-medal wall in
 * twelve families, earned medals lit.
 */
export function drawGarage(ctx, world, champ, medalState) {
  ctx.fillStyle = 'rgba(14, 8, 26, 0.8)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, 'SUNFALL GP CHAMPIONSHIP', VIEW.width / 2, 40, 38, PALETTE.hudText, 'center');
  text(ctx, HOOK_LINE, VIEW.width / 2, 72, 18, PALETTE.hudTeal, 'center');
  text(ctx, `${CIRCUITS.length} CIRCUITS · ${totalNamedCorners()} NAMED CORNERS · ${MEDAL_TOTAL} MEDALS · ${CHAMPIONSHIP_ROUNDS} ROUNDS · ONE CHAMPION`, VIEW.width / 2, 96, 17, PALETTE.hudAccent, 'center');
  const facts = circuitFacts();
  // Left: the circuit roster, championship rounds badged.
  panel(ctx, 24, 112, 612, 356);
  text(ctx, 'CIRCUIT ROSTER', 40, 132, 17, PALETTE.hudAccent);
  text(ctx, 'CORNERS · LAP', 236, 132, 12, '#9fb4d8');
  text(ctx, 'WEATHER', 392, 132, 12, '#9fb4d8');
  text(ctx, 'STATUS', 620, 132, 12, '#9fb4d8', 'right');
  facts.forEach((fact, i) => {
    const y = 156 + i * 26;
    if (fact.round >= 0) {
      ctx.fillStyle = PALETTE.hudAccent;
      ctx.fillRect(24, y - 11, 4, 22);
      text(ctx, `R${fact.round + 1}`, 40, y, 14, PALETTE.hudAccent);
    } else {
      text(ctx, '—', 40, y, 14, '#8d97ad');
    }
    text(ctx, fact.name, 74, y, 15, fact.round >= 0 ? PALETTE.hudText : '#cfd6e4');
    text(ctx, `${fact.corners} · ${fact.lapKm.toFixed(1)} KM`, 236, y, 13, PALETTE.hudAccent);
    text(ctx, fact.weather, 392, y, 12, '#cfd6e4', 'left', 'normal');
    let status = fact.round >= 0 ? 'NOT RUN' : 'SINGLE RACE';
    let colour = '#8d97ad';
    if (champ?.active && fact.round >= 0 && champ.roundResults[fact.round]) {
      const mine = champ.roundResults[fact.round].find((r) => r.isPlayer);
      status = `DONE P${mine.position} +${mine.points} PTS`;
      colour = PALETTE.hudTeal;
    } else if (champ?.active && fact.round === champ.round) {
      status = 'NEXT ROUND';
      colour = '#ffd76a';
    }
    text(ctx, status, 620, y, 13, colour, 'right');
    if (i < facts.length - 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(40, y + 13);
      ctx.lineTo(620, y + 13);
      ctx.stroke();
    }
  });
  // Right top: driver roster with skill bars and championship points.
  panel(ctx, 652, 112, 604, 180);
  text(ctx, 'DRIVERS', 668, 132, 17, PALETTE.hudAccent);
  const table = champ?.active && champ.round > 0 ? championshipStandings(champ) : null;
  const roster = LIVERIES.map((livery) => {
    const row = table?.find((r) => r.driver === livery.driver);
    return { livery, points: row ? row.points : 0, wins: row ? row.wins : 0 };
  }).sort((a, b) => (table ? b.points - a.points : 0));
  roster.forEach(({ livery, points, wins }, i) => {
    const y = 156 + i * 23;
    ctx.fillStyle = livery.body;
    ctx.fillRect(668, y - 8, 16, 16);
    text(ctx, livery.name, 694, y, 15, livery.driver === 'You' ? PALETTE.hudTeal : PALETTE.hudText);
    if (livery.driver === 'You') {
      text(ctx, 'THAT IS YOU', 812, y, 13, PALETTE.hudTeal);
    } else {
      const skill = Math.round(livery.skill * 100);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(812, y - 5, 120, 10);
      ctx.fillStyle = PALETTE.hudAccent;
      ctx.fillRect(812, y - 5, 120 * (skill / 100), 10);
      text(ctx, `SKILL ${skill}`, 942, y, 13, '#cfd6e4');
    }
    if (wins > 0) text(ctx, `${wins} WIN${wins > 1 ? 'S' : ''}`, 1140, y, 13, '#5dff8a', 'right');
    text(ctx, `${points} PTS`, 1240, y, 15, '#ffd76a', 'right');
  });
  // Right bottom: the next circuit up close — outline and corner names.
  const featuredIndex = champ?.active && champ.round < CHAMPIONSHIP_ROUNDS
    ? ROUND_CIRCUITS[champ.round]
    : world.circuitIndex;
  const featured = facts[featuredIndex];
  panel(ctx, 652, 304, 604, 164);
  text(ctx, `NEXT UP — ${featured.name}`, 668, 324, 17, PALETTE.hudAccent);
  text(ctx, `${RACE.laps} LAPS · ${featured.corners} CORNERS · ${featured.lapKm.toFixed(1)} KM`, 1240, 324, 14, PALETTE.hudText, 'right');
  drawTrackOutline(ctx, featured.samples, 664, 338, 210, 118);
  text(ctx, featured.tagline, 890, 348, 13, '#cfd6e4', 'left', 'normal');
  text(ctx, `${featured.surface} · ${featured.weather}`, 890, 368, 13, PALETTE.hudTeal);
  text(ctx, 'NAMED CORNERS:', 890, 390, 12, PALETTE.hudAccent);
  featured.cornerNames.slice(0, 12).forEach((name, i) => {
    const col = Math.floor(i / 4);
    const row = i % 4;
    text(ctx, name, 890 + col * 124, 408 + row * 14, 11, '#e8e2d2', 'left', 'normal');
  });
  if (featured.cornerNames.length > 12) {
    text(ctx, `+${featured.cornerNames.length - 12} more on the road`, 890, 458, 11, '#9fb4d8', 'left', 'normal');
  }
  // Bottom: the medal wall — 48 medals, twelve families of four.
  const held = medalCount(medalState);
  const earnedSet = new Set(medalState.earned);
  text(ctx, `MEDAL WALL — ${held}/${MEDAL_TOTAL} EARNED`, 24, 486, 17, PALETTE.hudAccent);
  MEDAL_FAMILIES.forEach((family, f) => {
    const groupX = 16 + (f % 3) * 416;
    const groupY = 502 + Math.floor(f / 3) * 62;
    const familyDefs = MEDAL_DEFS.slice(f * 4, f * 4 + 4);
    const familyDone = familyDefs.every((def) => earnedSet.has(def.id));
    text(ctx, family, groupX + 2, groupY, 11, familyDone ? '#ffd76a' : '#9fb4d8');
    familyDefs.forEach((def, i) => {
      const x = groupX + i * 104;
      const y = groupY + 8;
      const earned = earnedSet.has(def.id);
      ctx.fillStyle = earned ? 'rgba(255, 190, 60, 0.92)' : 'rgba(255,255,255,0.07)';
      ctx.strokeStyle = earned ? '#ffe29a' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, 100, 44, 8);
      ctx.fill();
      ctx.stroke();
      const colour = earned ? '#3a2400' : '#8d97ad';
      text(ctx, earned ? '★' : '☆', x + 50, y + 13, 15, colour, 'center');
      const words = def.name.split(' ');
      words.forEach((word, w) => {
        text(ctx, word, x + 50, y + 27 + w * 11, word.length > 11 ? 9 : 10, colour, 'center');
      });
    });
  });
  text(ctx, 'ENTER start race · C championship · T next circuit · G or ESC back to title', VIEW.width / 2, 764, 15, '#cfd6e4', 'center', 'normal');
}

/** A simple gold trophy drawn from paths — the championship prize. */
function drawTrophy(ctx, cx, cy, s) {
  ctx.fillStyle = '#ffc61a';
  ctx.strokeStyle = '#9c7400';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 34 * s, cy - 44 * s);
  ctx.lineTo(cx + 34 * s, cy - 44 * s);
  ctx.lineTo(cx + 26 * s, cy + 2 * s);
  ctx.quadraticCurveTo(cx, cy + 22 * s, cx - 26 * s, cy + 2 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx - 42 * s, cy - 28 * s, 12 * s, Math.PI * 0.5, Math.PI * 1.6);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + 42 * s, cy - 28 * s, 12 * s, Math.PI * 1.4, Math.PI * 0.5, true);
  ctx.stroke();
  ctx.fillRect(cx - 6 * s, cy + 16 * s, 12 * s, 18 * s);
  ctx.fillRect(cx - 22 * s, cy + 34 * s, 44 * s, 8 * s);
  text(ctx, '★', cx, cy - 18 * s, 30 * s, '#7c5a00', 'center');
}

/**
 * The championship finale: champion crowned, round-by-round points
 * arithmetic for every driver, and the player's style and medal totals.
 */
export function drawChampion(ctx, world, champ, medalState, styleTotal) {
  ctx.fillStyle = 'rgba(14, 8, 26, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawTrophy(ctx, VIEW.width / 2, 108, 1.15);
  text(ctx, 'SUNFALL GP CHAMPION', VIEW.width / 2, 196, 24, PALETTE.hudAccent, 'center');
  const champion = champ.champion || '—';
  const champLivery = LIVERIES.find((l) => l.driver === champion);
  text(ctx, champion.toUpperCase(), VIEW.width / 2, 248, 72, champLivery ? champLivery.body : PALETTE.hudText, 'center');
  const facts = circuitFacts();
  panel(ctx, VIEW.width / 2 - 450, 292, 900, 268);
  text(ctx, 'DRIVER', VIEW.width / 2 - 410, 322, 15, PALETTE.hudAccent);
  const roundX = [-170, -30, 110, 250];
  ROUND_CIRCUITS.forEach((circuitIndex, r) => {
    text(ctx, `R${r + 1} ${facts[circuitIndex].name}`, VIEW.width / 2 + roundX[r], 322, 13, PALETTE.hudAccent, 'center');
  });
  text(ctx, 'TOTAL', VIEW.width / 2 + 410, 322, 15, PALETTE.hudAccent, 'right');
  championshipStandings(champ).forEach((row, i) => {
    const y = 356 + i * 36;
    const livery = LIVERIES.find((l) => l.driver === row.driver);
    ctx.fillStyle = livery ? livery.body : '#888';
    ctx.fillRect(VIEW.width / 2 - 410, y - 10, 20, 20);
    text(ctx, `${i + 1}. ${row.driver}`, VIEW.width / 2 - 376, y, 21, row.driver === 'You' ? PALETTE.hudTeal : PALETTE.hudText);
    row.rounds.forEach((points, r) => {
      const label = r === 0 ? `${points}` : `+ ${points}`;
      text(ctx, label, VIEW.width / 2 + roundX[r], y, 20, PALETTE.hudText, 'center');
    });
    text(ctx, `= ${row.points}`, VIEW.width / 2 + 410, y, 22, '#ffd76a', 'right');
  });
  const held = medalCount(medalState);
  text(ctx, `YOUR STYLE ${formatScore(styleTotal)} · MEDALS ${held}/${MEDAL_TOTAL}`, VIEW.width / 2, 592, 22, PALETTE.hudTeal, 'center');
  const mine = medalState.earned
    .map((id) => MEDAL_DEFS.find((d) => d.id === id)?.name)
    .filter(Boolean);
  if (mine.length) {
    const shown = mine.slice(0, 8);
    const more = mine.length - shown.length;
    const line = more > 0 ? `${shown.join(' · ')} · +${more} MORE` : shown.join(' · ');
    text(ctx, line, VIEW.width / 2, 624, 15, '#ffd76a', 'center', 'normal');
  }
  drawButton(ctx, CHAMPION_BUTTON, 'BACK TO TITLE', 'or press ENTER');
  void world;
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
