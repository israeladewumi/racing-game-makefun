// Medals: forty-eight in twelve families of four — winning, drifting,
// chains, slipstreams, nitro, speed, overtakes, style, cleanliness,
// lap craft, named corners and championship combos. Every medal is a
// checkable fact about a finished race, evaluated from the race stats
// the world records. Earned medals persist between sessions and light
// up on the garage medal wall.

export const MEDAL_FAMILIES = [
  'WINNING', 'DRIFT', 'CHAINS', 'SLIPSTREAM', 'NITRO', 'SPEED',
  'OVERTAKES', 'STYLE', 'CLEAN', 'LAP CRAFT', 'CORNERS', 'COMBOS',
];

export const MEDAL_DEFS = [
  // Winning.
  { id: 'podium', name: 'PODIUM', desc: 'Finish in the top 3', test: (s) => s.position <= 3 },
  { id: 'winner', name: 'WINNER', desc: 'Win the race', test: (s) => s.position === 1 },
  { id: 'flawless-win', name: 'FLAWLESS WIN', desc: 'Win with no barrier scrapes', test: (s) => s.position === 1 && s.scrapes === 0 },
  { id: 'double-crown', name: 'DOUBLE CROWN', desc: 'Win with 600,000 style points', test: (s) => s.position === 1 && s.styleScore >= 600000 },
  // Drift.
  { id: 'drift-star', name: 'DRIFT STAR', desc: 'Drift for 6s in one race', test: (s) => s.driftTime >= 6 },
  { id: 'drift-king', name: 'DRIFT KING', desc: 'Drift for 12s in one race', test: (s) => s.driftTime >= 12 },
  { id: 'drift-royalty', name: 'DRIFT ROYALTY', desc: 'Drift for 20s in one race', test: (s) => s.driftTime >= 20 },
  { id: 'drift-legend', name: 'DRIFT LEGEND', desc: 'Drift for 30s in one race', test: (s) => s.driftTime >= 30 },
  // Drift chains.
  { id: 'chain-3', name: 'CHAIN x3', desc: 'Build a x3 drift chain', test: (s) => s.maxChain >= 3 },
  { id: 'chain-5', name: 'CHAIN x5', desc: 'Build a x5 drift chain', test: (s) => s.maxChain >= 5 },
  { id: 'chain-7', name: 'CHAIN x7', desc: 'Build a x7 drift chain', test: (s) => s.maxChain >= 7 },
  { id: 'chain-8', name: 'CHAIN x8', desc: 'Build a x8 drift chain', test: (s) => s.maxChain >= 8 },
  // Slipstream.
  { id: 'drafter', name: 'DRAFTER', desc: 'Spend 4s in slipstreams', test: (s) => s.slipstreamTime >= 4 },
  { id: 'slipstream-ace', name: 'SLIPSTREAM ACE', desc: 'Spend 8s in slipstreams', test: (s) => s.slipstreamTime >= 8 },
  { id: 'wake-rider', name: 'WAKE RIDER', desc: 'Spend 14s in slipstreams', test: (s) => s.slipstreamTime >= 14 },
  { id: 'slipstream-royalty', name: 'SLIPSTREAM ROYALTY', desc: 'Spend 20s in slipstreams', test: (s) => s.slipstreamTime >= 20 },
  // Nitro.
  { id: 'booster', name: 'BOOSTER', desc: 'Burn nitro for 5s', test: (s) => s.nitroTime >= 5 },
  { id: 'nitro-burner', name: 'NITRO BURNER', desc: 'Burn nitro for 10s', test: (s) => s.nitroTime >= 10 },
  { id: 'afterburner', name: 'AFTERBURNER', desc: 'Burn nitro for 15s', test: (s) => s.nitroTime >= 15 },
  { id: 'nitro-royalty', name: 'NITRO ROYALTY', desc: 'Burn nitro for 20s', test: (s) => s.nitroTime >= 20 },
  // Speed.
  { id: 'velocity', name: 'VELOCITY', desc: 'Reach 280 km/h', test: (s) => s.maxKmh >= 280 },
  { id: 'full-send', name: 'FULL SEND', desc: 'Reach 300 km/h', test: (s) => s.maxKmh >= 300 },
  { id: 'terminal', name: 'TERMINAL', desc: 'Reach 320 km/h', test: (s) => s.maxKmh >= 320 },
  { id: 'lightspeed', name: 'LIGHTSPEED', desc: 'Reach 340 km/h', test: (s) => s.maxKmh >= 340 },
  // Overtakes.
  { id: 'charger', name: 'CHARGER', desc: 'Make 3 overtakes', test: (s) => s.overtakes >= 3 },
  { id: 'comeback', name: 'COMEBACK', desc: 'Make 5 overtakes', test: (s) => s.overtakes >= 5 },
  { id: 'rampage', name: 'RAMPAGE', desc: 'Make 8 overtakes', test: (s) => s.overtakes >= 8 },
  { id: 'phoenix', name: 'PHOENIX', desc: 'Make 10 overtakes', test: (s) => s.overtakes >= 10 },
  // Style score.
  { id: 'showman', name: 'SHOWMAN', desc: 'Score 300,000 style points', test: (s) => s.styleScore >= 300000 },
  { id: 'style-star', name: 'STYLE STAR', desc: 'Score 600,000 style points', test: (s) => s.styleScore >= 600000 },
  { id: 'style-legend', name: 'STYLE LEGEND', desc: 'Score 1,000,000 style points', test: (s) => s.styleScore >= 1000000 },
  { id: 'style-myth', name: 'STYLE MYTH', desc: 'Score 1,400,000 style points', test: (s) => s.styleScore >= 1400000 },
  // Clean driving.
  { id: 'silk-touch', name: 'SILK TOUCH', desc: 'At most 2 barrier scrapes', test: (s) => s.scrapes <= 2 },
  { id: 'clean-race', name: 'CLEAN RACE', desc: 'No barrier scrapes all race', test: (s) => s.scrapes === 0 },
  { id: 'clean-sweep', name: 'CLEAN SWEEP', desc: 'Three clean laps', test: (s) => s.cleanLaps >= 3 },
  { id: 'spotless', name: 'SPOTLESS', desc: 'Podium with no scrapes', test: (s) => s.position <= 3 && s.scrapes === 0 },
  // Lap craft.
  { id: 'perfect-start', name: 'PERFECT START', desc: 'Launch on the perfect-start window', test: (s) => s.perfectStart },
  { id: 'fastest-lap', name: 'FASTEST LAP', desc: 'Set the fastest lap of the race', test: (s) => s.bestLap <= s.raceBestLap + 1e-9 },
  { id: 'lap-record', name: 'LAP RECORD', desc: 'Beat the field best lap by 1.5%', test: (s) => s.bestLap <= s.raceBestLap * 0.985 },
  { id: 'photo-finish', name: 'PHOTO FINISH', desc: 'Finish within 1.5s of the winner', test: (s) => s.finished && s.finishGapToWinner <= 1.5 },
  // Named corners drifted.
  { id: 'corner-taster', name: 'CORNER TASTER', desc: 'Drift 3 named corners', test: (s) => s.cornersDrifted >= 3 },
  { id: 'corner-collector', name: 'CORNER COLLECTOR', desc: 'Drift 6 named corners', test: (s) => s.cornersDrifted >= 6 },
  { id: 'corner-connoisseur', name: 'CORNER CONNOISSEUR', desc: 'Drift 9 named corners', test: (s) => s.cornersDrifted >= 9 },
  { id: 'corner-cartographer', name: 'CORNER CARTOGRAPHER', desc: 'Drift every named corner', test: (s) => s.cornersOnCircuit > 0 && s.cornersDrifted >= s.cornersOnCircuit },
  // Championship combos: win it with flair.
  { id: 'drift-champion', name: 'DRIFT CHAMPION', desc: 'Win with 12s of drift', test: (s) => s.position === 1 && s.driftTime >= 12 },
  { id: 'style-champion', name: 'STYLE CHAMPION', desc: 'Win with 900,000 style points', test: (s) => s.position === 1 && s.styleScore >= 900000 },
  { id: 'draft-champion', name: 'DRAFT CHAMPION', desc: 'Win with 8s of slipstream', test: (s) => s.position === 1 && s.slipstreamTime >= 8 },
  { id: 'speed-champion', name: 'SPEED CHAMPION', desc: 'Win after reaching 320 km/h', test: (s) => s.position === 1 && s.maxKmh >= 320 },
];

export const MEDAL_TOTAL = MEDAL_DEFS.length;

/** Medal ids earned by one finished race's stats. */
export function evaluateMedals(stats) {
  if (!stats.finished) return [];
  return MEDAL_DEFS.filter((def) => def.test(stats)).map((def) => def.id);
}

export function makeMedalState() {
  return { earned: [], byCircuit: {} };
}

/** Merge newly earned medal ids into the state; returns the new ones. */
export function awardMedals(state, circuitIndex, earnedIds) {
  const held = state.byCircuit[circuitIndex] || (state.byCircuit[circuitIndex] = []);
  for (const id of earnedIds) {
    if (!held.includes(id)) held.push(id);
  }
  const fresh = earnedIds.filter((id) => !state.earned.includes(id));
  state.earned.push(...fresh);
  return fresh;
}

export function medalCount(state) {
  return state.earned.length;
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
    ['drift-star', stats.driftTime, 6, 's'],
    ['drift-king', stats.driftTime, 12, 's'],
    ['drift-royalty', stats.driftTime, 20, 's'],
    ['chain-5', stats.maxChain, 5, 'x'],
    ['chain-7', stats.maxChain, 7, 'x'],
    ['drafter', stats.slipstreamTime, 4, 's'],
    ['slipstream-ace', stats.slipstreamTime, 8, 's'],
    ['wake-rider', stats.slipstreamTime, 14, 's'],
    ['booster', stats.nitroTime, 5, 's'],
    ['nitro-burner', stats.nitroTime, 10, 's'],
    ['afterburner', stats.nitroTime, 15, 's'],
    ['velocity', stats.maxKmh, 280, ' km/h'],
    ['full-send', stats.maxKmh, 300, ' km/h'],
    ['terminal', stats.maxKmh, 320, ' km/h'],
    ['charger', stats.overtakes, 3, ' passes'],
    ['comeback', stats.overtakes, 5, ' passes'],
    ['rampage', stats.overtakes, 8, ' passes'],
    ['showman', stats.styleScore, 300000, ' pts'],
    ['style-star', stats.styleScore, 600000, ' pts'],
    ['style-legend', stats.styleScore, 1000000, ' pts'],
    ['corner-taster', stats.cornersDrifted, 3, ' corners'],
    ['corner-collector', stats.cornersDrifted, 6, ' corners'],
    ['corner-connoisseur', stats.cornersDrifted, 9, ' corners'],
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

const STORAGE_KEY = 'sunfall-gp-medals-v2';
const LEGACY_KEY = 'sunfall-gp-medals-v1';

export function loadMedals() {
  const state = makeMedalState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.earned)) {
        state.earned = parsed.earned.filter((id) => medalDef(id));
      }
      if (parsed.byCircuit) {
        for (const key of Object.keys(parsed.byCircuit)) {
          if (Array.isArray(parsed.byCircuit[key])) {
            state.byCircuit[key] = parsed.byCircuit[key];
            // Legacy saves kept medals per circuit; fold them into the wall.
            for (const id of parsed.byCircuit[key]) {
              if (medalDef(id) && !state.earned.includes(id)) state.earned.push(id);
            }
          }
        }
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
