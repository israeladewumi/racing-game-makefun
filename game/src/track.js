// The circuits: closed Catmull-Rom loops. Sunset Coast and Harbour Loop
// are hand-placed; the other ten are generated from seeded parameters —
// star-convex loops whose radius is modulated by two harmonics plus
// jitter, so every generated circuit is smooth, closed and drivable,
// with its own name, surface and weather. Samples carry tangent, normal
// and curvature for physics, AI and paint. Corners are found from the
// spline's curvature clusters and every corner carries a name.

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

/** Deterministic PRNG so generated circuits are identical on every load. */
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Ten generated circuits: name, flavour, and the seed + shape parameters
// the generator turns into control points. `points` is the control-point
// count, `wobble` the radius modulation depth, `squash` the vertical
// aspect — together they set how many corners the spline produces.
const GENERATED_SPECS = [
  { name: 'EMBER DUNES', tagline: 'Fast desert sweepers — drift the long right-handers', surface: 'Dust-kissed asphalt', weather: 'Ember haze', seed: 101, points: 16, wobble: 0.34, squash: 0.78 },
  { name: 'VELVET CLIFFS', tagline: 'Cliff-edge rhythm — brake once, flow forever', surface: 'Polished stone', weather: 'Golden hour', seed: 202, points: 17, wobble: 0.38, squash: 0.84 },
  { name: 'MISTFALL PASS', tagline: 'Mountain switchbacks in the evening mist', surface: 'Damp slate', weather: 'Sea mist', seed: 303, points: 18, wobble: 0.42, squash: 0.72 },
  { name: 'SOLAR FLATS', tagline: 'Flat-out salt pan — the slipstream circuit', surface: 'Salt-white tarmac', weather: 'Blazing dusk', seed: 404, points: 14, wobble: 0.26, squash: 0.66 },
  { name: 'CINDER RIDGE', tagline: 'Volcanic ridge road — every corner bites', surface: 'Cinder grit', weather: 'Ash glow', seed: 505, points: 18, wobble: 0.44, squash: 0.8 },
  { name: 'LANTANA BAY', tagline: 'Coastal esses past the flower terraces', surface: 'Coastal asphalt', weather: 'Warm breeze', seed: 606, points: 16, wobble: 0.36, squash: 0.76 },
  { name: 'OBSIDIAN LOOP', tagline: 'Black-glass bowl — grip is a rumour here', surface: 'Obsidian gloss', weather: 'Violet dusk', seed: 707, points: 15, wobble: 0.32, squash: 0.88 },
  { name: 'THISTLE MOOR', tagline: 'Moorland rollers — blind crests, brave braking', surface: 'Moorland tar', weather: 'Low cloud', seed: 808, points: 17, wobble: 0.4, squash: 0.74 },
  { name: 'AURORA STRAND', tagline: 'Northern strand under the last light', surface: 'Frosted asphalt', weather: 'Aurora dusk', seed: 909, points: 16, wobble: 0.35, squash: 0.82 },
  { name: 'GILDED HOLLOW', tagline: 'The finale — a golden amphitheatre of corners', surface: 'Gilded stone', weather: 'Last light', seed: 1111, points: 19, wobble: 0.43, squash: 0.79 },
];

/**
 * Control points for one generated circuit: a star-convex loop around a
 * centre, radius modulated by two harmonics and seeded jitter. Points
 * stay inside the world with margin for runoff and barriers.
 */
function generatePoints(spec) {
  const rand = mulberry(spec.seed);
  const cx = 1400 + (rand() - 0.5) * 160;
  const cy = 1000 + (rand() - 0.5) * 120;
  const baseR = 820 + rand() * 90;
  const k1 = 2 + Math.floor(rand() * 2); // 2-3 big lobes
  const k2 = 4 + Math.floor(rand() * 3); // 4-6 smaller undulations
  const p1 = rand() * Math.PI * 2;
  const p2 = rand() * Math.PI * 2;
  const a1 = spec.wobble * 0.62;
  const a2 = spec.wobble * 0.38;
  const pts = [];
  for (let i = 0; i < spec.points; i += 1) {
    const ang = (i / spec.points) * Math.PI * 2;
    const jitter = 1 + (rand() - 0.5) * 0.1;
    const r = baseR * jitter * (1 + a1 * Math.sin(k1 * ang + p1) + a2 * Math.sin(k2 * ang + p2));
    const x = clamp(cx + Math.cos(ang) * r, 380, 2420);
    const y = clamp(cy + Math.sin(ang) * r * spec.squash, 280, 1720);
    pts.push([Math.round(x), Math.round(y)]);
  }
  return pts;
}

// Corner names: every curvature cluster on every circuit gets one,
// drawn without repetition from first/second name parts by a stride
// walk, so the full roster of named corners is stable and unique.
const CORNER_FIRSTS = [
  "Widow's", 'Ember', 'Velvet', 'Cinder', 'Gilded', 'Thistle', 'Aurora', 'Obsidian',
  'Lantern', 'Saffron', 'Marlin', 'Vesper', 'Solace', 'Orion', 'Bracken', 'Harbour',
  'Sunset', 'Copper', 'Juniper', 'Marble', 'Tempest', 'Willow', 'Zephyr', 'Amber',
];
const CORNER_SECONDS = [
  'Elbow', 'Needle', 'Hairpin', 'Sweep', 'Kink', 'Carousel', 'Chicane', 'Crest',
  'Hollow', 'Spiral', 'Funnel', 'Terrace', 'Vortex', 'Gateway', 'Descent', 'Climb',
  'Esses', 'Bowl', 'Narrows', 'Switchback', 'Ribbon', 'Throat', 'Crown', 'Gate',
];

function cornerName(circuitIndex, cornerIndex) {
  const slot = circuitIndex * 31 + cornerIndex * 17;
  const first = CORNER_FIRSTS[slot % CORNER_FIRSTS.length];
  const second = CORNER_SECONDS[(slot * 7 + circuitIndex) % CORNER_SECONDS.length];
  return `${first} ${second}`;
}

export const CIRCUITS = [
  { name: 'SUNSET COAST', tagline: 'Fast and flowing — brake late, drift the S-curves', surface: 'Dusk asphalt', weather: 'Golden hour', points: SUNSET_POINTS, startNear: [850, 1645] },
  { name: 'HARBOUR LOOP', tagline: 'Tight and technical — chicanes reward patience', surface: 'Harbour slate', weather: 'Sea mist', points: HARBOUR_POINTS, startNear: [950, 1560] },
  ...GENERATED_SPECS.map((spec) => {
    const points = generatePoints(spec);
    return { ...spec, points, startNear: points[0] };
  }),
];

export const CIRCUIT_COUNT = CIRCUITS.length;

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
    this.circuitIndex = ((circuitIndex % CIRCUITS.length) + CIRCUITS.length) % CIRCUITS.length;
    const circuit = CIRCUITS[this.circuitIndex];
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
    this.corners = this.findCorners();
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
   * The lap's named corners: clusters of samples whose curvature passes
   * the braking threshold, each cluster one corner, anchored at its
   * tightest sample and given a name from the roster. The garage prints
   * the names; the HUD calls the next one; medals count the ones the
   * player drifts through.
   */
  findCorners() {
    const threshold = 0.0022;
    const clusters = [];
    let current = null;
    let gap = 0;
    for (const s of this.samples) {
      if (Math.abs(s.curvature) > threshold) {
        if (!current && gap >= 8) current = { apex: s, peak: Math.abs(s.curvature) };
        if (current && Math.abs(s.curvature) > current.peak) {
          current.apex = s;
          current.peak = Math.abs(s.curvature);
        }
        gap = 0;
      } else {
        gap += 1;
        if (gap >= 8 && current) {
          clusters.push(current);
          current = null;
        }
      }
    }
    if (current) clusters.push(current);
    return clusters.map((cluster, i) => ({
      name: cornerName(this.circuitIndex, i),
      dist: cluster.apex.dist,
      index: this.samples.indexOf(cluster.apex),
      severity: cluster.peak,
    }));
  }

  cornerCount() {
    return this.corners.length;
  }

  /** The corner at a lap distance, if one sits within `window` pixels. */
  cornerAt(distAlong, window = 110) {
    let d = distAlong % this.length;
    if (d < 0) d += this.length;
    let best = null;
    let bestGap = Infinity;
    for (const corner of this.corners) {
      let gap = Math.abs(corner.dist - d);
      gap = Math.min(gap, this.length - gap);
      if (gap < bestGap) { bestGap = gap; best = corner; }
    }
    return bestGap <= window ? best : null;
  }

  /** The next named corner ahead of a lap distance (wraps the lap). */
  nextCorner(distAlong) {
    if (!this.corners.length) return null;
    let d = distAlong % this.length;
    if (d < 0) d += this.length;
    for (const corner of this.corners) {
      if (corner.dist > d + 24) return corner;
    }
    return this.corners[0];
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
