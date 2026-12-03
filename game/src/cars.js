// Car physics and the AI drivers. A car is a point with heading and velocity;
// grip kills lateral slide, drifting loosens it, grass caps speed and the
// barrier throws you back. AI rivals chase a lookahead point on the racing
// line, brake for curvature, dodge each other and rubber-band gently.

import { CAR, TRACK, clamp, angleWrap } from './config.js';

export function makeCar(livery, slot, track, isPlayer = false) {
  const g = track.gridSlot(slot);
  return {
    livery,
    slot,
    isPlayer,
    x: g.x, y: g.y, angle: g.angle,
    vx: 0, vy: 0,
    sampleIndex: g.index,
    distAlong: track.samples[g.index].dist,
    progress: 0,
    lap: 1,
    lapStart: 0,
    lapTimes: [],
    bestLap: Infinity,
    finished: false,
    finishTime: Infinity,
    position: slot + 1,
    speed: 0,
    forwardSpeed: 0,
    lateralSlip: 0,
    drifting: false,
    offTrack: false,
    nitro: 0.35,
    nitroActive: false,
    steerVisual: 0,
    aiLane: (slot % 3 - 1) * 14,
    aiWobble: slot * 1.7,
    scrapeCooldown: 0,
  };
}

/** Advance one car by dt under `control` {steer, throttle, brake, drift, nitro}. */
export function stepCar(car, control, dt, track, events) {
  const probe = track.probe(car.x, car.y, car.sampleIndex);
  car.sampleIndex = probe.index;
  // Unwrap progress so laps accumulate across the start line.
  let delta = probe.distAlong - car.distAlong;
  if (delta > track.length / 2) delta -= track.length;
  if (delta < -track.length / 2) delta += track.length;
  car.progress += delta;
  car.distAlong = probe.distAlong;
  car.lateral = probe.lateral;
  car.offTrack = Math.abs(probe.lateral) > TRACK.halfWidth + 4;

  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let fwd = car.vx * fx + car.vy * fy;
  let lat = -car.vx * fy + car.vy * fx;
  car.forwardSpeed = fwd;
  car.lateralSlip = lat;

  const wantDrift = control.drift && Math.abs(fwd) > 130;
  car.drifting = wantDrift && Math.abs(control.steer) > 0.25;
  const grip = car.drifting ? CAR.driftGrip : CAR.grip;
  lat *= Math.exp(-grip * dt);

  car.nitroActive = control.nitro && car.nitro > 0.01 && fwd > 40;
  if (car.nitroActive) car.nitro = Math.max(0, car.nitro - CAR.nitroDrain * dt);
  if (car.drifting) car.nitro = Math.min(1, car.nitro + CAR.driftChargeRate * dt);

  const top = car.offTrack ? CAR.offTrackTopSpeed : (car.nitroActive ? CAR.nitroTopSpeed : CAR.topSpeed);
  if (control.throttle > 0) {
    const power = car.nitroActive ? CAR.nitroAccel : CAR.accel;
    fwd += power * control.throttle * dt * (fwd < top ? 1 : 0.15);
  }
  if (control.brake > 0) {
    if (fwd > 8) fwd -= CAR.brake * dt;
    else fwd = Math.max(-CAR.reverseMax, fwd - CAR.accel * 0.55 * dt);
  }
  if (car.drifting) fwd -= fwd * 0.35 * dt;
  fwd -= fwd * CAR.drag * dt * (car.offTrack ? 2.6 : 1);
  if (control.throttle === 0 && control.brake === 0) {
    fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), CAR.rollingDrag * dt);
  }
  if (fwd > top) fwd -= (fwd - top) * 2.2 * dt;

  const speedFactor = clamp(Math.abs(fwd) / 130, 0, 1) * (1 - clamp(Math.abs(fwd) / 900, 0, 0.32));
  const turn = control.steer * CAR.steerRate * speedFactor * (car.drifting ? 1.45 : 1) * Math.sign(fwd || 1);
  car.angle += turn * dt;
  car.steerVisual = control.steer;

  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  car.vx = nfx * fwd - nfy * lat;
  car.vy = nfy * fwd + nfx * lat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);

  // Barrier: a soft wall beyond the runoff.
  const after = track.probe(car.x, car.y, car.sampleIndex);
  const limit = TRACK.halfWidth + TRACK.barrierGap;
  if (Math.abs(after.lateral) > limit) {
    const push = (Math.abs(after.lateral) - limit) * Math.sign(after.lateral);
    car.x -= after.sample.nx * push;
    car.y -= after.sample.ny * push;
    const outward = car.vx * after.sample.nx + car.vy * after.sample.ny;
    if (outward * Math.sign(after.lateral) > 0) {
      car.vx -= after.sample.nx * outward * 1.35;
      car.vy -= after.sample.ny * outward * 1.35;
      car.vx *= 0.72;
      car.vy *= 0.72;
      if (car.scrapeCooldown <= 0) {
        events.push({ type: 'scrape', car, x: car.x, y: car.y });
        car.scrapeCooldown = 0.25;
      }
    }
  }
  car.scrapeCooldown = Math.max(0, car.scrapeCooldown - dt);
}

/** Circle collisions between cars: shove apart, trade a little speed, spark. */
export function collideCars(cars, events) {
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CAR.radius * 2 - 4;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          a.vx += nx * rel * 0.55; a.vy += ny * rel * 0.55;
          b.vx -= nx * rel * 0.55; b.vy -= ny * rel * 0.55;
          a.vx *= 0.94; a.vy *= 0.94; b.vx *= 0.94; b.vy *= 0.94;
          events.push({ type: 'bump', car: a, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        }
      }
    }
  }
}

/** True only after a car has been near-stationary for over a second. */
export function isStuck(car, time) {
  if (car.speed >= 30) {
    car.stuckSince = null;
    return false;
  }
  if (car.stuckSince == null) car.stuckSince = time;
  return time - car.stuckSince > 1.2;
}

/** The speed a corner of this curvature can be taken at, px/s. */
export function cornerSpeed(curvature) {
  if (curvature < 0.0004) return CAR.topSpeed;
  return clamp(Math.sqrt(520 / curvature), 120, CAR.topSpeed);
}

/**
 * AI control for a rival: aim at a lookahead point on the racing line, brake
 * to the corner speed ahead, sidestep slower cars, spend nitro on straights.
 * `skill` scales pace; `gapToPlayer` (px of progress) rubber-bands gently.
 */
export function aiControl(car, track, cars, time, gapToPlayer) {
  const skill = car.livery.skill;
  const lookahead = 120 + car.speed * 0.55;
  const ahead = track.pointAt(car.distAlong + lookahead, 0);
  let lane = ahead.sample.racingOffset + car.aiLane + Math.sin(time * 0.35 + car.aiWobble) * 5;
  // Overtake: if a car is close ahead, swing to the emptier side.
  for (const other of cars) {
    if (other === car) continue;
    const gap = other.progress - car.progress;
    if (gap > 0 && gap < 90 && Math.abs((other.lateral || 0) - (car.lateral || 0)) < 26) {
      lane += (car.lateral || 0) >= (other.lateral || 0) ? 30 : -30;
    }
  }
  lane = clamp(lane, -TRACK.halfWidth + 16, TRACK.halfWidth - 16);
  const target = track.pointAt(car.distAlong + lookahead, lane);
  const desired = Math.atan2(target.y - car.y, target.x - car.x);
  const diff = angleWrap(desired - car.angle);
  // Recovery: spun or wedged — reverse out, then drive back to the line.
  if (isStuck(car, time)) {
    const rejoin = track.pointAt(car.distAlong + 90, 0);
    const rejoinDiff = angleWrap(Math.atan2(rejoin.y - car.y, rejoin.x - car.x) - car.angle);
    if (Math.abs(rejoinDiff) > 2.1) {
      return { steer: clamp(-rejoinDiff, -1, 1), throttle: 0, brake: 1, drift: false, nitro: false };
    }
    return { steer: clamp(rejoinDiff * 2.4, -1, 1), throttle: 1, brake: 0, drift: false, nitro: false };
  }
  const steer = clamp(diff * 2.4, -1, 1);

  const curvature = track.maxCurvatureAhead(car.distAlong + 40, 300 + car.speed * 0.4);
  let targetSpeed = cornerSpeed(curvature) * (0.93 + skill * 0.12);
  const band = clamp(gapToPlayer / 1800, -0.05, 0.05);
  targetSpeed *= 1 + band;
  const fwd = car.forwardSpeed;
  const straight = curvature < 0.0022;
  const nitro = straight && car.nitro > 0.25 && fwd > 210;
  // While nitro burns, the target is the nitro top speed, not the corner.
  const throttle = nitro || fwd < targetSpeed - 6 ? 1 : 0;
  const brake = !nitro && fwd > targetSpeed + 26 ? 1 : 0;
  // Drift the corners at the car, not the ones half a straight away: the
  // slide is how nitro is earned, for rivals too. Hysteresis keeps a
  // started slide alive through the corner exit.
  const hereCurvature = track.maxCurvatureAhead(car.distAlong + 10, 130);
  const drift = (car.drifting ? hereCurvature > 0.0025 : hereCurvature > 0.0035) && fwd > 195;
  return { steer: drift ? clamp(steer * 1.35, -1, 1) : steer, throttle, brake, drift, nitro };
}
