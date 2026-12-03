// Medals: twelve per circuit, twenty-four in all. Every medal is a
// checkable fact about a finished race — position, times, drift and
// slipstream seconds, scrapes, top speed, style score — evaluated from
// the race stats the world records. Earned medals persist between
// sessions and light up on the garage medal wall.

export const MEDALS_PER_CIRCUIT = 12;
export const MEDAL_TOTAL = 24;

export const MEDAL_DEFS = [
  { id: 'winner', name: 'WINNER', desc: 'Win the race', test: (s) => s.position === 1 },
  { id: 'podium', name: 'PODIUM', desc: 'Finish in the top 3', test: (s) => s.position <= 3 },
  { id: 'fastest-lap', name: 'FASTEST LAP', desc: 'Set the fastest lap of the race', test: (s) => s.bestLap <= s.raceBestLap + 1e-9 },
  { id: 'perfect-start', name: 'PERFECT START', desc: 'Launch on the perfect-start window', test: (s) => s.perfectStart },
  { id: 'slipstream-ace', name: 'SLIPSTREAM ACE', desc: 'Spend 8s in slipstreams', test: (s) => s.slipstreamTime >= 8 },
  { id: 'drift-king', name: 'DRIFT KING', desc: 'Drift for 12s in one race', test: (s) => s.driftTime >= 12 },
  { id: 'clean-race', name: 'CLEAN RACE', desc: 'No barrier scrapes all race', test: (s) => s.scrapes === 0 },
  { id: 'comeback', name: 'COMEBACK', desc: 'Make 5 overtakes', test: (s) => s.overtakes >= 5 },
  { id: 'photo-finish', name: 'PHOTO FINISH', desc: 'Finish within 1.5s of the winner', test: (s) => s.finished && s.finishGapToWinner <= 1.5 },
  { id: 'nitro-burner', name: 'NITRO BURNER', desc: 'Burn nitro for 10s', test: (s) => s.nitroTime >= 10 },
  { id: 'style-star', name: 'STYLE STAR', desc: 'Score 600,000 style points', test: (s) => s.styleScore >= 600000 },
  { id: 'full-send', name: 'FULL SEND', desc: 'Reach 300 km/h', test: (s) => s.maxKmh >= 300 },
];

/** Medal ids earned by one finished race's stats. */
export function evaluateMedals(stats) {
  if (!stats.finished) return [];
  return MEDAL_DEFS.filter((def) => def.test(stats)).map((def) => def.id);
}

export function makeMedalState() {
  return { byCircuit: { 0: [], 1: [] } };
}

/** Merge newly earned medal ids into the state; returns the new ones. */
export function awardMedals(state, circuitIndex, earnedIds) {
  const held = state.byCircuit[circuitIndex] || (state.byCircuit[circuitIndex] = []);
  const fresh = earnedIds.filter((id) => !held.includes(id));
  held.push(...fresh);
  return fresh;
}

export function medalCount(state) {
  return Object.values(state.byCircuit).reduce((sum, ids) => sum + ids.length, 0);
}

export function medalDef(id) {
  return MEDAL_DEFS.find((def) => def.id === id);
}

/**
 * The unearned medal closest to completion, for the HUD progress line.
 * Only medals with a numeric build-up qualify; returns null when the
 * nearest one is already earned or none has measurable progress.
 */
export function nextMedalProgress(stats, earnedIds) {
  const candidates = [
    ['drift-king', stats.driftTime, 12, 's'],
    ['slipstream-ace', stats.slipstreamTime, 8, 's'],
    ['nitro-burner', stats.nitroTime, 10, 's'],
    ['full-send', stats.maxKmh, 300, ' km/h'],
    ['comeback', stats.overtakes, 5, ' passes'],
    ['style-star', stats.styleScore, 600000, ' pts'],
  ].filter(([id]) => !earnedIds.has(id));
  let best = null;
  for (const [id, value, target, unit] of candidates) {
    const frac = value / target;
    if (frac < 1 && (!best || frac > best.frac)) {
      best = { def: medalDef(id), value, target, unit, frac };
    }
  }
  return best;
}

const STORAGE_KEY = 'sunfall-gp-medals-v1';

export function loadMedals() {
  const state = makeMedalState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      for (const key of Object.keys(state.byCircuit)) {
        if (Array.isArray(parsed.byCircuit?.[key])) state.byCircuit[key] = parsed.byCircuit[key];
      }
    }
  } catch {
    // Storage unavailable (private mode, file restrictions): play on in memory.
  }
  return state;
}

export function saveMedals(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Same fallback as load: medals still count for this session.
  }
}
