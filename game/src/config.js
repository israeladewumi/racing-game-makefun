// SUNFALL GP tuning: view size, race format, car physics and the sunset palette.

export const VIEW = { width: 1280, height: 800 };
export const STEP = 1 / 60;

export const RACE = {
  laps: 3,
  carCount: 6,
  countdownSeconds: 3.4,
};

export const TRACK = {
  worldWidth: 2800,
  worldHeight: 2000,
  halfWidth: 64,
  kerbWidth: 11,
  runoffWidth: 46,
  barrierGap: 58,
  samples: 760,
};

export const CAR = {
  radius: 17,
  length: 46,
  width: 24,
  accel: 300,
  brake: 460,
  reverseMax: 95,
  topSpeed: 452,
  nitroTopSpeed: 585,
  nitroAccel: 430,
  offTrackTopSpeed: 158,
  drag: 0.55,
  rollingDrag: 14,
  steerRate: 2.75,
  grip: 9.5,
  driftGrip: 2.1,
  driftChargeRate: 0.32,
  nitroDrain: 0.42,
  kmhPerPx: 0.56,
};

export const PALETTE = {
  grassLight: '#7fae4c',
  grassDark: '#6d9c3f',
  sand: '#e8cf9a',
  asphalt: '#3d4149',
  asphaltEdge: '#2e3238',
  kerbRed: '#d93b3b',
  kerbWhite: '#f4f1e8',
  lineWhite: '#f7f5ee',
  hudPanel: 'rgba(16, 14, 30, 0.82)',
  hudPanelEdge: 'rgba(255, 190, 90, 0.55)',
  hudText: '#fff7e8',
  hudAccent: '#ffb03a',
  hudTeal: '#2ee6c8',
  danger: '#ff5d5d',
};

// Six liveries, told apart by colour and silhouette (body type 0, 1 or 2).
export const LIVERIES = [
  { name: 'YOU', driver: 'You', body: '#12c2a0', trim: '#ff8c1a', wing: '#0b6e5c', bodyType: 0, skill: 0 },
  { name: 'MARLIN', driver: 'Marlin', body: '#3f7dff', trim: '#dce9ff', wing: '#1c3f8f', bodyType: 1, skill: 0.97 },
  { name: 'VESPER', driver: 'Vesper', body: '#e83e8c', trim: '#ffd3e8', wing: '#7c1450', bodyType: 2, skill: 0.955 },
  { name: 'SOLACE', driver: 'Solace', body: '#ffc61a', trim: '#4a3200', wing: '#9c7400', bodyType: 0, skill: 0.94 },
  { name: 'ORION', driver: 'Orion', body: '#8b5cf6', trim: '#e6dbff', wing: '#45208f', bodyType: 1, skill: 0.925 },
  { name: 'BRACKEN', driver: 'Bracken', body: '#e4572e', trim: '#ffe3d3', wing: '#7c2a10', bodyType: 2, skill: 0.91 },
];

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
