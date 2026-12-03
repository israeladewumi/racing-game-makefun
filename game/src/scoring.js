// Style score: the second race inside the race. Drifting builds a chain
// multiplier, slipstreaming pays by the second, and overtakes, perfect
// starts and clean laps pay flat bonuses. The HUD shows the arithmetic
// live — drift points times chain, plus banked bonuses — so the number
// always explains itself.

export const SCORE = {
  driftRate: 9000, // points per second of drift, before the chain multiplier
  slipRate: 5000, // points per second spent in a rival's slipstream
  overtake: 25000, // per position gained
  perfectStart: 50000,
  cleanLap: 80000, // a lap with no barrier scrape
  chainStepSeconds: 1.2, // continuous drift needed per chain step
  chainMax: 8,
  chainGrace: 2.5, // seconds without drifting before the chain resets
};

export function makeStyleScore() {
  return {
    total: 0,
    drift: 0,
    slipstream: 0,
    bonuses: 0,
    chain: 1,
    chainTime: 0,
    chainPoints: 0,
    graceLeft: 0,
    lastBonus: '',
    lastBonusPoints: 0,
    lastBonusTime: 0,
  };
}

/** Bank a flat bonus (overtake, perfect start, clean lap) and flash it. */
export function awardBonus(style, label, points) {
  style.total += points;
  style.bonuses += points;
  style.lastBonus = label;
  style.lastBonusPoints = points;
  style.lastBonusTime = 2.2;
}

/**
 * Advance the style score one step from the player's live state.
 * Drift points accrue at driftRate x chain; the chain grows one step per
 * chainStepSeconds of continuous drift and survives short gaps.
 */
export function stepStyleScore(style, car, dt) {
  if (style.lastBonusTime > 0) style.lastBonusTime -= dt;
  if (car.drifting && car.speed > 90) {
    style.chainTime += dt;
    style.graceLeft = SCORE.chainGrace;
    style.chain = Math.min(SCORE.chainMax, 1 + Math.floor(style.chainTime / SCORE.chainStepSeconds));
    const earned = SCORE.driftRate * style.chain * dt;
    style.drift += earned;
    style.chainPoints += earned;
    style.total += earned;
  } else if (style.chain > 1 || style.chainTime > 0) {
    style.graceLeft -= dt;
    if (style.graceLeft <= 0) {
      style.chain = 1;
      style.chainTime = 0;
      style.chainPoints = 0;
    }
  }
  if (car.slipstream) {
    const earned = SCORE.slipRate * dt;
    style.slipstream += earned;
    style.total += earned;
    // Drafting between corners keeps a drift chain alive: the tow is part
    // of the same run, so it refreshes the grace window without growing it.
    if (style.chain > 1) style.graceLeft = Math.max(style.graceLeft, SCORE.chainGrace * 0.6);
  }
}

/** 1,024,500 style grouping for HUD readouts. */
export function formatScore(n) {
  return Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** The live drift arithmetic, e.g. "DRIFT 3,120 x4 = 12,480". */
export function chainMath(style) {
  if (style.chain <= 1 || style.chainPoints <= 0) return '';
  const base = style.chainPoints / style.chain;
  return `DRIFT ${formatScore(base)} x${style.chain} = ${formatScore(style.chainPoints)}`;
}
