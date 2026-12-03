// The circuits: closed Catmull-Rom loops through hand-placed control points.
// Sunset Coast is fast and flowing — long start straight, a kink, a top-right
// hairpin, infield S-curves. Harbour Loop is tighter and more technical, all
// chicanes and short bursts. Samples carry tangent, normal and curvature for
// physics, AI and paint.

import { TRACK, clamp } from './config.js';

const SUNSET_POINTS = [
  [520, 1580], [1080, 1650], [1720, 1610], [2220, 1470],
  [2430, 1160], [2270, 890], [1990, 770], [2090, 510],
  [1890, 290], [1510, 250], [1260, 440], [1010, 310],
  [710, 350], [530, 630], [710, 900], [530, 1170], [430, 1390],
];

const HARBOUR_POINTS = [
  [620, 1520], [1250, 1600], [1920, 1510], [2340, 1260],
  [2290, 920], [2010, 1010], [1760, 720], [1960, 430],
  [1620, 270], [1170, 310], [920, 560], [610, 430],
  [430, 710], [660, 1010], [490, 1260],
];

export const CIRCUITS = [
  { name: 'SUNSET COAST', tagline: 'Fast and flowing — brake late, drift the S-curves', points: SUNSET_POINTS, startNear: [850, 1645] },
  { name: 'HARBOUR LOOP', tagline: 'Tight and technical — chicanes reward patience', points: HARBOUR_POINTS, startNear: [950, 1560] },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  constructor(circuitIndex = 0) {
    const circuit = CIRCUITS[circuitIndex % CIRCUITS.length];
    this.circuit = circuit;
    const pts = circuit.points;
    const n = pts.length;
    const raw = [];
    const per = Math.ceil(TRACK.samples / n);
    for (let i = 0; i < n; i += 1) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      for (let j = 0; j < per; j += 1) raw.push(catmullRom(p0, p1, p2, p3, j / per));
    }
    this.samples = [];
    let dist = 0;
    for (let i = 0; i < raw.length; i += 1) {
      const [x, y] = raw[i];
      const [nx, ny] = raw[(i + 1) % raw.length];
      const seg = Math.hypot(nx - x, ny - y);
      this.samples.push({ x, y, dist, seg, tx: 1, ty: 0, nx: 0, ny: 1, curvature: 0, racingOffset: 0 });
      dist += seg;
    }
    this.length = dist;
    const m = this.samples.length;
    for (let i = 0; i < m; i += 1) {
      const prev = this.samples[(i - 1 + m) % m];
      const cur = this.samples[i];
      const next = this.samples[(i + 1) % m];
      let tx = next.x - prev.x;
      let ty = next.y - prev.y;
      const len = Math.hypot(tx, ty) || 1;
      tx /= len; ty /= len;
      cur.tx = tx; cur.ty = ty;
      cur.nx = -ty; cur.ny = tx;
      const a1 = Math.atan2(cur.y - prev.y, cur.x - prev.x);
      const a2 = Math.atan2(next.y - cur.y, next.x - cur.x);
      let turn = a2 - a1;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      cur.curvature = turn / Math.max(1, cur.seg);
    }
    // Racing line: swing toward the inside of each corner, smoothed over neighbours.
    for (let i = 0; i < m; i += 1) {
      let sum = 0;
      let count = 0;
      for (let k = -14; k <= 22; k += 2) {
        const s = this.samples[(i + k + m) % m];
        sum += clamp(-s.curvature * 2600, -34, 34);
        count += 1;
      }
      this.samples[i].racingOffset = sum / count;
    }
    this.startIndex = this.nearestIndex(circuit.startNear[0], circuit.startNear[1], 0, m);
    this.startDist = this.samples[this.startIndex].dist;
  }

  nearestIndex(x, y, around, window) {
    const m = this.samples.length;
    let best = around;
    let bestD = Infinity;
    const span = Math.min(window, m);
    for (let k = -span; k <= span; k += 1) {
      const i = (((around + k) % m) + m) % m;
      const s = this.samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  /** Distance from a point to the centre line, its sample index and signed lateral offset. */
  probe(x, y, aroundIndex) {
    const i = this.nearestIndex(x, y, aroundIndex, 60);
    const s = this.samples[i];
    const dx = x - s.x;
    const dy = y - s.y;
    const lateral = dx * s.nx + dy * s.ny;
    const along = dx * s.tx + dy * s.ty;
    return { index: i, sample: s, lateral, along, distance: Math.hypot(dx, dy), distAlong: s.dist + along };
  }

  /** Point at an absolute distance along the lap, with optional lateral offset. */
  pointAt(distAlong, lateral = 0) {
    const m = this.samples.length;
    let d = distAlong % this.length;
    if (d < 0) d += this.length;
    let lo = 0;
    let hi = m - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.samples[mid].dist <= d) lo = mid; else hi = mid - 1;
    }
    const s = this.samples[lo];
    const next = this.samples[(lo + 1) % m];
    const t = s.seg > 0 ? clamp((d - s.dist) / s.seg, 0, 1) : 0;
    const x = s.x + (next.x - s.x) * t + s.nx * lateral;
    const y = s.y + (next.y - s.y) * t + s.ny * lateral;
    return { x, y, tx: s.tx, ty: s.ty, nx: s.nx, ny: s.ny, sample: s, index: lo };
  }

  /** The hardest corner in the next `look` pixels: its curvature magnitude. */
  maxCurvatureAhead(distAlong, look) {
    const start = this.pointAt(distAlong, 0).index;
    const m = this.samples.length;
    let worst = 0;
    let covered = 0;
    for (let k = 0; covered < look; k += 1) {
      const s = this.samples[(start + k) % m];
      worst = Math.max(worst, Math.abs(s.curvature));
      covered += s.seg;
    }
    return worst;
  }

  /** The tightest corner on the lap: where braking boards belong. */
  hairpin() {
    let worst = this.samples[0];
    for (const s of this.samples) {
      if (Math.abs(s.curvature) > Math.abs(worst.curvature)) worst = s;
    }
    return worst;
  }

  /**
   * Corners on the lap, counted from the spline: clusters of samples
   * whose curvature passes the braking threshold, each cluster one
   * corner. The garage circuit cards print this number.
   */
  cornerCount() {
    const threshold = 0.0022;
    let corners = 0;
    let inCorner = false;
    let gap = 0;
    for (const s of this.samples) {
      if (Math.abs(s.curvature) > threshold) {
        if (!inCorner && gap >= 8) corners += 1;
        inCorner = true;
        gap = 0;
      } else {
        inCorner = false;
        gap += 1;
      }
    }
    return corners;
  }

  /** Lap length in kilometres at the game's own speed scale. */
  lapKm() {
    return (this.length * (0.56 / 3.6)) / 1000;
  }

  /** Grid slot: rows of two behind the start line, staggered. */
  gridSlot(slot) {
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -26 : 26;
    const back = 46 + row * 58 + (slot % 2) * 14;
    const p = this.pointAt(this.startDist - back, side);
    return { x: p.x, y: p.y, angle: Math.atan2(p.ty, p.tx), index: p.index };
  }
}
