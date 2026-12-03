// Screenshot scenes behind ?shot=action|title|finish|drift. Each plays the
// real race forward with a seeded autopilot at the wheel, so every frame is
// what a genuine race looks like and the same seed gives the same frame.

import { STEP, clamp, angleWrap } from './config.js';
import { cornerSpeed, isStuck } from './cars.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_RACE = 'race';
export const SCREEN_RESULTS = 'results';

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
  return {
    steer: clamp(diff * 2.8, -1, 1),
    throttle: fwd < targetSpeed - 4 ? 1 : 0,
    brake: fwd > targetSpeed + 30 ? 1 : 0,
    drift: Math.abs(diff) > 0.42 && fwd > 240 && curvature > 0.0035,
    nitro: curvature < 0.0012 && car.nitro > 0.4 && fwd > 230,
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

/**
 * Stage the named scene in `world` and return the screen to draw.
 * action: lap 2, mid-pack, at speed (the cover). title: the start screen
 * over the whole circuit. finish: the results after a full race.
 * drift: mid-slide through a fast corner, smoke and skid marks flying.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'title') {
    return { screen: SCREEN_TITLE, overview: true };
  }
  if (name === 'finish') {
    playForward(world, 900, (w) => w.phase === 'finished');
    // Let the field stream home so the table shows real finish times.
    playForward(world, 40, (w) => w.cars.every((c) => c.finished));
    return { screen: SCREEN_RESULTS, overview: false };
  }
  if (name === 'drift') {
    // A showboat pilot: throws the car sideways at every real corner and
    // holds the slide, so the frame catches smoke, skid marks and angle.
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
      const closeField = world.raceTime < 40 || world.gapSeconds(p) < 9 || world.raceTime > 55;
      if (driftTime > 0.3 && world.skidMarks.length > 20 && closeField) break;
      if (world.phase === 'finished') break;
    }
    return { screen: SCREEN_RACE, overview: false };
  }
  // action: race into lap 2 and freeze on a busy frame — rivals in view, at
  // speed, and the field still close enough that the standings tell a story.
  playForward(world, 300, (w) => {
    const p = w.player;
    if (w.playerLap < 2 || w.raceTime < 30) return false;
    const near = w.cars.filter((c) => c !== p && Math.hypot(c.x - p.x, c.y - p.y) < 460);
    const ahead = near.filter((c) => c.progress > p.progress).length;
    if (near.length >= 2 && ahead >= 1 && p.speed > 330 && w.gapSeconds(p) < 6.5) return true;
    return w.raceTime > 56 && near.length >= 2 && p.speed > 295;
  });
  return { screen: SCREEN_RACE, overview: false };
}
