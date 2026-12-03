// Screenshot scenes behind ?shot=action|drift|championship|champion|finish.
// Each plays the real race forward with a seeded autopilot at the wheel, so
// every frame is what a genuine race looks like and the same seed gives the
// same frame. The championship scenes bank real points and medals from
// simulated rounds — nothing on screen is staged by hand.

import { STEP, clamp, angleWrap } from './config.js';
import { cornerSpeed, isStuck } from './cars.js';
import { World } from './world.js';
import { makeChampionship, startChampionship, recordRound } from './championship.js';
import { makeMedalState, evaluateMedals, awardMedals } from './medals.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_RACE = 'race';
export const SCREEN_RESULTS = 'results';
export const SCREEN_GARAGE = 'garage';
export const SCREEN_CHAMPION = 'champion';

/** A competent pilot for the player's car: racing line, corner braking, nitro on straights. */
export function autopilotControl(world, aggression = 1) {
  const car = world.player;
  const track = world.track;
  if (world.phase === 'countdown') {
    // Feathers the throttle in the last breath before green: a perfect start.
    return { steer: 0, throttle: world.countdown < 0.3 ? 1 : 0, brake: 0, drift: false, nitro: false };
  }
  const lookahead = 110 + car.speed * 0.5;
  const ahead = track.pointAt(car.distAlong + lookahead, 0);
  let lane = ahead.sample.racingOffset;
  for (const other of world.cars) {
    if (other === car) continue;
    const gap = other.progress - car.progress;
    if (gap > 0 && gap < 85 && Math.abs((other.lateral || 0) - (car.lateral || 0)) < 24) {
      lane += (car.lateral || 0) >= (other.lateral || 0) ? 28 : -28;
    }
  }
  lane = clamp(lane, -46, 46);
  const target = track.pointAt(car.distAlong + lookahead, lane);
  const desired = Math.atan2(target.y - car.y, target.x - car.x);
  const diff = angleWrap(desired - car.angle);
  // Recovery: spun or wedged against the barrier — reverse out and rejoin.
  if (isStuck(car, world.time)) {
    const rejoin = track.pointAt(car.distAlong + 90, 0);
    const rejoinDiff = angleWrap(Math.atan2(rejoin.y - car.y, rejoin.x - car.x) - car.angle);
    if (Math.abs(rejoinDiff) > 2.1) {
      return { steer: clamp(-rejoinDiff, -1, 1), throttle: 0, brake: 1, drift: false, nitro: false };
    }
    return { steer: clamp(rejoinDiff * 2.8, -1, 1), throttle: 1, brake: 0, drift: false, nitro: false };
  }
  const curvature = track.maxCurvatureAhead(car.distAlong + 40, 300 + car.speed * 0.4);
  const targetSpeed = cornerSpeed(curvature) * (0.96 + aggression * 0.1);
  const fwd = car.forwardSpeed;
  // Drift the corners at the car to charge nitro — the slide is the
  // throttle. Hysteresis keeps a started slide alive through the exit.
  const hereCurvature = track.maxCurvatureAhead(car.distAlong + 10, 130);
  const drift = (car.drifting ? hereCurvature > 0.0025 : hereCurvature > 0.0035) && fwd > 195;
  const nitro = curvature < 0.0022 && car.nitro > 0.25 && fwd > 210;
  return {
    steer: clamp(diff * (drift ? 3.8 : 2.8), -1, 1),
    // While nitro burns, stay on the throttle toward the nitro top speed.
    throttle: nitro || fwd < targetSpeed - 4 ? 1 : 0,
    brake: !nitro && fwd > targetSpeed + 30 ? 1 : 0,
    drift,
    nitro,
  };
}

function playForward(world, seconds, stopWhen) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, autopilotControl(world, 1));
    if (stopWhen && stopWhen(world)) break;
    if (world.phase === 'finished') break;
  }
}

/** Run a whole race until every car is home, so tables show real times. */
function runRaceToCompletion(world) {
  const steps = Math.floor(900 / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, autopilotControl(world, 1));
    if (world.cars.every((c) => c.finished)) break;
  }
}

/** Bank a finished world into championship + medal state. Returns style. */
function bankWorld(world, champ, medalState, circuitIndex) {
  const stats = world.raceStats();
  const earned = awardMedals(medalState, circuitIndex, evaluateMedals(stats));
  recordRound(champ, world.standings);
  return { earned, style: world.style.total };
}

/**
 * Stage the named scene in `world` and return the screen to draw.
 * action: final lap, lead battle, nitro or slipstream live (the cover).
 * drift: lap 2+ mid-slide with a ×3+ drift chain burning.
 * championship: round 1 banked, garage catalog with points and medals.
 * champion: both rounds banked, champion crowned with points arithmetic.
 * finish: the upgraded results screen after one full race.
 */
// Run a full first round on Sunset Coast in a scratch world and bank it,
// so race scenes can be staged as championship round 2 with real points
// and medals already on the board.
function championshipContext(seed) {
  const scratch = new World(seed, 0);
  runRaceToCompletion(scratch);
  const champ = startChampionship(makeChampionship());
  const medalState = makeMedalState();
  bankWorld(scratch, champ, medalState, 0);
  return { champ, medalState };
}

export function stageShot(name, world, seed = 7) {
  world.reset();
  if (name === 'title') {
    return { screen: SCREEN_TITLE, overview: true };
  }
  if (name === 'championship') {
    const champ = startChampionship(makeChampionship());
    const medalState = makeMedalState();
    runRaceToCompletion(world);
    bankWorld(world, champ, medalState, world.circuitIndex);
    return { screen: SCREEN_GARAGE, overview: true, champ, medalState };
  }
  if (name === 'champion') {
    const champ = startChampionship(makeChampionship());
    const medalState = makeMedalState();
    const round1 = new World(seed, 0);
    runRaceToCompletion(round1);
    const first = bankWorld(round1, champ, medalState, 0);
    runRaceToCompletion(world);
    const second = bankWorld(world, champ, medalState, world.circuitIndex);
    return {
      screen: SCREEN_CHAMPION,
      overview: true,
      champ,
      medalState,
      styleTotal: first.style + second.style,
    };
  }
  if (name === 'finish') {
    const champ = startChampionship(makeChampionship());
    const medalState = makeMedalState();
    runRaceToCompletion(world);
    const { earned } = bankWorld(world, champ, medalState, world.circuitIndex);
    world.bannerTime = 0;
    return { screen: SCREEN_RESULTS, overview: false, champ, medalState, medalsEarned: earned };
  }
  if (name === 'drift') {
    // A showboat pilot: throws the car sideways at every real corner and
    // holds the slide, so the frame catches smoke, skid marks, angle —
    // and a drift chain worth printing.
    let driftTime = 0;
    const steps = Math.floor(300 / STEP);
    for (let i = 0; i < steps; i += 1) {
      const control = autopilotControl(world, 1);
      const p = world.player;
      const curvature = world.track.maxCurvatureAhead(p.distAlong + 30, 220);
      if (curvature > 0.0032 && p.forwardSpeed > 185 && world.phase === 'race') {
        control.drift = true;
        control.throttle = 1;
        control.brake = 0;
        control.steer = clamp(control.steer * 1.5, -1, 1);
      }
      world.step(STEP, control);
      if (p.drifting && p.speed > 175) driftTime += STEP;
      else driftTime = 0;
      const lateEnough = p.lap >= 2 && world.style.chain >= 3;
      const fallback = world.raceTime > 70 && world.style.chain >= 2;
      if (driftTime > 0.3 && world.skidMarks.length > 30 && (lateEnough || fallback)) break;
      if (world.phase === 'finished') break;
    }
    return { screen: SCREEN_RACE, overview: false, ...championshipContext(seed) };
  }
  // action: the final lap, fighting for the lead at full speed — rivals in
  // frame, slipstream or nitro live, style score already in six figures.
  playForward(world, 300, (w) => {
    const p = w.player;
    if (p.lap < 3 || w.raceTime < 40) return false;
    const near = w.cars.filter((c) => c !== p && Math.hypot(c.x - p.x, c.y - p.y) < 540);
    const ahead = near.filter((c) => c.progress > p.progress).length;
    const boosted = p.slipstream || p.nitroActive;
    if (p.position <= 3 && near.length >= 2 && ahead >= 1 && p.speed > 350 && boosted) return true;
    if (w.raceTime > 75 && near.length >= 2 && p.speed > 320 && boosted) return true;
    return w.raceTime > 95 && near.length >= 2 && p.speed > 300;
  });
  return { screen: SCREEN_RACE, overview: false, ...championshipContext(seed) };
}
