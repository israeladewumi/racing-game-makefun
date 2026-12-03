// Screenshot scenes behind ?shot=action|drift|championship|champion|finish.
// Each plays the real race forward with a seeded autopilot at the wheel, so
// every frame is what a genuine race looks like and the same seed gives the
// same frame. The championship scenes bank real points and medals from
// simulated rounds — nothing on screen is staged by hand.

import { STEP, clamp, angleWrap } from './config.js';
import { cornerSpeed, isStuck } from './cars.js';
import { World } from './world.js';
import { makeChampionship, startChampionship, recordRound, ROUND_CIRCUITS } from './championship.js';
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
 * championship: two rounds banked, garage catalog with points and medals.
 * champion: all four rounds banked, champion crowned with points arithmetic.
 * finish: the upgraded results screen after one full race.
 */
// Run the first two championship rounds in scratch worlds and bank
// them, so race scenes can be staged as round 3 on Ember Dunes with
// real points and medals already on the board.
function championshipContext(seed) {
  const champ = startChampionship(makeChampionship());
  const medalState = makeMedalState();
  for (const circuitIndex of ROUND_CIRCUITS.slice(0, 2)) {
    const scratch = new World(seed, circuitIndex);
    runRaceToCompletion(scratch);
    bankWorld(scratch, champ, medalState, circuitIndex);
  }
  return { champ, medalState };
}

export function stageShot(name, world, seed = 7) {
  world.reset();
  if (name === 'title') {
    return { screen: SCREEN_TITLE, overview: true };
  }
  if (name === 'championship') {
    // Two rounds banked: the garage catalog shows two DONE rows, the
    // next round up close, and a medal wall with real earnings lit.
    const { champ, medalState } = championshipContext(seed);
    return { screen: SCREEN_GARAGE, overview: true, champ, medalState };
  }
  if (name === 'champion') {
    // All four rounds banked: the first three in scratch worlds, the
    // finale in the staged world on Velvet Cliffs.
    const champ = startChampionship(makeChampionship());
    const medalState = makeMedalState();
    let styleTotal = 0;
    for (const circuitIndex of ROUND_CIRCUITS.slice(0, 3)) {
      const scratch = new World(seed, circuitIndex);
      runRaceToCompletion(scratch);
      styleTotal += bankWorld(scratch, champ, medalState, circuitIndex).style;
    }
    runRaceToCompletion(world);
    styleTotal += bankWorld(world, champ, medalState, world.circuitIndex).style;
    return {
      screen: SCREEN_CHAMPION,
      overview: true,
      champ,
      medalState,
      styleTotal,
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
  // action: the final lap, fighting through the pack at speed — rivals
  // in frame, slipstream or nitro live, style score already in six
  // figures, a drift chain still burning from the last corner. The
  // race is deterministic, so stage it twice: once to find the best
  // final-lap frame, once to land exactly on it.
  const probe = new World(seed, world.circuitIndex);
  let bestStep = -1;
  let bestScore = -Infinity;
  const probeSteps = Math.floor(300 / STEP);
  for (let i = 0; i < probeSteps; i += 1) {
    probe.step(STEP, autopilotControl(probe, 1));
    const p = probe.player;
    if (probe.phase === 'finished') break;
    if (p.lap < 3 || probe.raceTime < 25) continue;
    const near = probe.cars.filter((c) => c !== p && Math.hypot(c.x - p.x, c.y - p.y) < 430);
    if (near.length < 2) continue;
    const ahead = near.filter((c) => c.progress > p.progress).length;
    if (ahead < 1) continue;
    const score = probe.playerKmh()
      + near.length * 50 + ahead * 45
      + (p.nitroActive ? 60 : 0) + (p.slipstream ? 60 : 0)
      + (p.drifting ? 25 : 0) + probe.style.chain * 25
      - p.position * 15;
    if (score > bestScore) { bestScore = score; bestStep = i; }
  }
  if (bestStep >= 0) {
    const replay = new World(seed, world.circuitIndex);
    for (let i = 0; i <= bestStep; i += 1) {
      replay.step(STEP, autopilotControl(replay, 1));
    }
    Object.assign(world, replay);
  }
  return { screen: SCREEN_RACE, overview: false, ...championshipContext(seed) };
}
