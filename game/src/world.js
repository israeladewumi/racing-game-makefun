// Race state: grid, countdown, laps and timing, positions, particles, skid
// marks and the finish. The world steps at a fixed rate and emits events the
// presentation layer turns into sound and sparks.

import { LIVERIES, RACE, CAR, clamp } from './config.js';
import { Track } from './track.js';
import { makeCar, stepCar, collideCars, aiControl } from './cars.js';
import { makeRng } from './rng.js';
import { SCORE, makeStyleScore, stepStyleScore, awardBonus } from './scoring.js';

export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_FINISHED = 'finished';

const IDLE = { steer: 0, throttle: 0, brake: 0, drift: false, nitro: false };

export class World {
  constructor(seed, circuitIndex = 0) {
    this.circuitIndex = circuitIndex;
    this.track = new Track(circuitIndex);
    this.rng = makeRng(seed);
    this.reset();
  }

  reset() {
    // The player starts fourth on the grid: there is a race to win, not a parade.
    const gridOrder = [3, 0, 1, 2, 4, 5];
    this.cars = LIVERIES.map((livery, i) => makeCar(livery, gridOrder[i], this.track, i === 0));
    // Grid slots sit behind the line: seed progress so the first crossing starts lap 1 cleanly.
    for (const car of this.cars) {
      car.progress = -(46 + Math.floor(car.slot / 2) * 58 + (car.slot % 2) * 14);
      car.lap = 1;
      car.lapStart = 0;
    }
    this.player = this.cars[0];
    this.phase = PHASE_COUNTDOWN;
    this.countdown = RACE.countdownSeconds;
    this.countdownStage = 0;
    this.time = 0;
    this.raceTime = 0;
    this.particles = [];
    this.skidMarks = [];
    this.events = [];
    this.banner = '';
    this.bannerTime = 0;
    this.posFlash = '';
    this.posFlashTime = 0;
    this.lastPlayerPosition = this.player.position;
    this.startState = 'waiting'; // waiting | perfect | jumped
    this.jumpHold = 0;
    // Style score and the race stats medals are judged from.
    this.style = makeStyleScore();
    this.cornersDriftedSet = new Set();
    this.stats = {
      driftTime: 0,
      slipstreamTime: 0,
      nitroTime: 0,
      scrapes: 0,
      overtakes: 0,
      maxKmh: 0,
      maxChain: 1,
      cornersDrifted: 0,
      bestPosition: this.player.position,
      perfectStart: false,
      cleanLaps: 0,
    };
    this.scrapesThisLap = 0;
    for (const car of this.cars) {
      car.startDelay = car.isPlayer ? 0 : 0.04 + this.rng() * 0.26;
      car.slipstream = false;
    }
    this.updatePositions();
  }

  get playerLap() {
    return clamp(this.player.lap, 1, RACE.laps);
  }

  updatePositions() {
    const sorted = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach((car, i) => { car.position = i + 1; });
    this.standings = sorted;
  }

  spawnParticles(x, y, count, kind, spread, baseAngle) {
    for (let i = 0; i < count; i += 1) {
      const a = baseAngle + (this.rng() - 0.5) * spread;
      const speed = 30 + this.rng() * 130;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life: 0,
        maxLife: kind === 'smoke' ? 0.9 + this.rng() * 0.7 : 0.35 + this.rng() * 0.4,
        kind,
        size: kind === 'smoke' ? 7 + this.rng() * 10 : 2 + this.rng() * 3,
      });
    }
    if (this.particles.length > 900) this.particles.splice(0, this.particles.length - 900);
  }

  handleEvents() {
    for (const ev of this.events) {
      if (ev.type === 'scrape') {
        this.spawnParticles(ev.x, ev.y, 7, 'spark', 2.4, ev.car.angle + Math.PI);
        if (ev.car.isPlayer) {
          this.stats.scrapes += 1;
          this.scrapesThisLap += 1;
        }
      }
      if (ev.type === 'bump') this.spawnParticles(ev.x, ev.y, 6, 'spark', 3.2, 0);
    }
  }

  /** playerControl drives car 0; rivals drive themselves. Returns events for audio. */
  step(dt, playerControl) {
    this.events = [];
    this.time += dt;
    if (this.bannerTime > 0) this.bannerTime -= dt;

    if (this.phase === PHASE_COUNTDOWN) {
      this.countdown -= dt;
      // The start is a skill: press the throttle in the last breath before
      // green for a perfect start; press it early and you sit out a hold.
      if (playerControl && playerControl.throttle > 0 && this.startState === 'waiting') {
        this.startState = this.countdown < 0.35 ? 'perfect' : 'jumped';
      }
      const stage = this.countdown > 2.4 ? 0 : this.countdown > 1.6 ? 1 : this.countdown > 0.8 ? 2 : this.countdown > 0 ? 3 : 4;
      if (stage !== this.countdownStage) {
        this.countdownStage = stage;
        if (stage >= 1 && stage <= 3) this.events.push({ type: 'countTick', final: false });
        if (stage === 4) this.events.push({ type: 'countTick', final: true });
      }
      if (this.countdown <= 0) {
        this.phase = PHASE_RACE;
        if (this.startState === 'perfect') {
          this.player.nitro = Math.min(1, this.player.nitro + 0.3);
          this.banner = 'PERFECT START!';
          this.stats.perfectStart = true;
          awardBonus(this.style, 'PERFECT START', SCORE.perfectStart);
          this.events.push({ type: 'lap' });
        } else if (this.startState === 'jumped') {
          this.jumpHold = 1.0;
          this.banner = 'JUMP START!';
        } else {
          this.banner = 'GO!';
        }
        this.bannerTime = 1.3;
        for (const car of this.cars) car.lapStart = 0;
      }
      this.updateFx(dt);
      return this.events;
    }

    this.raceTime += dt;
    const playerProgress = this.player.progress;
    for (const car of this.cars) {
      let control;
      if (car.finished) {
        control = aiControl(car, this.track, this.cars, this.time, 0);
        control.throttle = car.forwardSpeed < 190 ? 1 : 0;
        control.nitro = false;
      } else if (car.isPlayer) {
        control = playerControl || IDLE;
        if (this.jumpHold > 0) {
          this.jumpHold -= dt;
          control = { ...control, throttle: 0, nitro: false };
        }
      } else {
        control = aiControl(car, this.track, this.cars, this.time, car.progress - playerProgress);
        if (this.raceTime < car.startDelay) control = { ...control, throttle: 0 };
      }
      stepCar(car, control, dt, this.track, this.events);
      this.trackLap(car);
      this.carFx(car, dt);
    }
    collideCars(this.cars, this.events);
    this.applySlipstreams(dt);
    this.handleEvents();
    // Player stats and style score accumulate from live car state.
    if (this.player.drifting) {
      this.stats.driftTime += dt;
      // Drifting through a named corner collects it for the corner medals.
      const corner = this.track.cornerAt(this.player.distAlong, 110);
      if (corner && !this.cornersDriftedSet.has(corner.name)) {
        this.cornersDriftedSet.add(corner.name);
        this.stats.cornersDrifted = this.cornersDriftedSet.size;
      }
    }
    if (this.player.slipstream) this.stats.slipstreamTime += dt;
    if (this.player.nitroActive) this.stats.nitroTime += dt;
    this.stats.maxKmh = Math.max(this.stats.maxKmh, this.playerKmh());
    stepStyleScore(this.style, this.player, dt);
    this.stats.maxChain = Math.max(this.stats.maxChain, this.style.chain);
    this.updatePositions();
    this.stats.bestPosition = Math.min(this.stats.bestPosition, this.player.position);
    if (this.player.position !== this.lastPlayerPosition && this.phase === PHASE_RACE) {
      const gained = this.lastPlayerPosition - this.player.position;
      this.posFlash = gained > 0 ? `▲ P${this.player.position}` : `▼ P${this.player.position}`;
      this.posFlashTime = 1.4;
      if (gained > 0) {
        this.stats.overtakes += gained;
        awardBonus(this.style, 'OVERTAKE', SCORE.overtake * gained);
      }
      this.lastPlayerPosition = this.player.position;
    }
    if (this.posFlashTime > 0) this.posFlashTime -= dt;
    this.updateFx(dt);
    return this.events;
  }

  /** Drafting: sit close behind a rival and the air pulls you along. */
  applySlipstreams(dt) {
    for (const car of this.cars) {
      car.slipstream = false;
      if (car.finished || car.speed < 150) continue;
      for (const other of this.cars) {
        if (other === car) continue;
        const gap = other.progress - car.progress;
        if (gap > 18 && gap < 85 && Math.abs((other.lateral || 0) - (car.lateral || 0)) < 20) {
          car.slipstream = true;
          car.vx += Math.cos(car.angle) * 150 * dt;
          car.vy += Math.sin(car.angle) * 150 * dt;
          if (this.rng() < 0.35) {
            this.spawnParticles(car.x, car.y, 1, 'wind', 0.3, car.angle + Math.PI);
          }
          break;
        }
      }
    }
  }

  trackLap(car) {
    if (car.finished) return;
    const lapIndex = Math.floor(car.progress / this.track.length) + 1;
    if (lapIndex > car.lap) {
      const lapTime = this.raceTime - car.lapStart;
      if (car.lap >= 1 && lapTime > 5) {
        car.lapTimes.push(lapTime);
        car.bestLap = Math.min(car.bestLap, lapTime);
        if (car.isPlayer && this.scrapesThisLap === 0) {
          this.stats.cleanLaps += 1;
          awardBonus(this.style, 'CLEAN LAP', SCORE.cleanLap);
        }
      }
      if (car.isPlayer) this.scrapesThisLap = 0;
      car.lap = lapIndex;
      car.lapStart = this.raceTime;
      if (car.lap > RACE.laps) {
        car.finished = true;
        car.finishTime = this.raceTime;
        if (car.isPlayer) {
          this.phase = PHASE_FINISHED;
          this.banner = 'FINISH!';
          this.bannerTime = 2.2;
          this.events.push({ type: 'finish' });
          this.celebrate(car);
        }
      } else if (car.isPlayer) {
        this.banner = car.lap === RACE.laps ? 'FINAL LAP' : `LAP ${car.lap}`;
        this.bannerTime = 1.6;
        this.events.push({ type: 'lap' });
      }
    }
  }

  celebrate(car) {
    for (let i = 0; i < 90; i += 1) {
      this.particles.push({
        x: car.x + (this.rng() - 0.5) * 120,
        y: car.y + (this.rng() - 0.5) * 120,
        vx: (this.rng() - 0.5) * 160,
        vy: (this.rng() - 0.5) * 160 - 40,
        life: 0,
        maxLife: 1.4 + this.rng(),
        kind: 'confetti',
        size: 3 + this.rng() * 4,
        hue: Math.floor(this.rng() * 360),
      });
    }
  }

  carFx(car, dt) {
    const rearX = car.x - Math.cos(car.angle) * 16;
    const rearY = car.y - Math.sin(car.angle) * 16;
    const slipping = Math.abs(car.lateralSlip) > 30 && car.speed > 100;
    if (car.drifting || slipping) {
      this.spawnParticles(rearX, rearY, 2, 'smoke', 0.8, car.angle + Math.PI);
      const px = -Math.sin(car.angle);
      const py = Math.cos(car.angle);
      this.skidMarks.push({
        x1: rearX + px * 8, y1: rearY + py * 8,
        x2: rearX - px * 8, y2: rearY - py * 8,
        age: 0,
      });
      if (this.skidMarks.length > 1400) this.skidMarks.splice(0, this.skidMarks.length - 1400);
    }
    if (car.offTrack && car.speed > 60) {
      this.spawnParticles(rearX, rearY, 2, 'dust', 1.2, car.angle + Math.PI);
    }
    if (car.nitroActive) {
      this.spawnParticles(rearX, rearY, 3, 'flame', 0.35, car.angle + Math.PI);
    }
    void dt;
  }

  updateFx(dt) {
    for (const p of this.particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-2.2 * dt);
      p.vy *= Math.exp(-2.2 * dt);
      if (p.kind === 'smoke' || p.kind === 'dust') p.size += 14 * dt;
    }
    this.particles = this.particles.filter((p) => p.life < p.maxLife);
    for (const mark of this.skidMarks) mark.age += dt;
    this.skidMarks = this.skidMarks.filter((m) => m.age < 26);
  }

  /** Gap in seconds from a car to the leader, estimated from progress and pace. */
  gapSeconds(car) {
    const leader = this.standings[0];
    if (car === leader) return 0;
    if (car.finished && leader.finished) return car.finishTime - leader.finishTime;
    const pace = Math.max(120, leader.speed || 300);
    return (leader.progress - car.progress) / pace;
  }

  playerKmh() {
    return Math.abs(this.player.forwardSpeed) * CAR.kmhPerPx;
  }

  /**
   * The finished race as medal facts: position, laps, style score and the
   * accumulated driving stats, with the winner's marks for comparison.
   */
  raceStats() {
    const p = this.player;
    const winner = this.standings[0];
    const raceBestLap = Math.min(...this.cars.map((c) => c.bestLap));
    let finishGapToWinner = Infinity;
    if (p.finished && winner.finished) {
      finishGapToWinner = p === winner
        ? (this.standings[1].finished ? this.standings[1].finishTime - p.finishTime : Infinity)
        : p.finishTime - winner.finishTime;
    }
    return {
      ...this.stats,
      position: p.position,
      finished: p.finished,
      finishTime: p.finishTime,
      bestLap: p.bestLap,
      raceBestLap,
      finishGapToWinner,
      cornersOnCircuit: this.track.corners.length,
      styleScore: this.style.total,
      style: this.style,
    };
  }
}
