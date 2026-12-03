// SUNFALL GP boot and main loop: fixed-step simulation, screen flow
// (title → countdown → race → results), pause/help/mute, and the ?shot=
// screenshot scenes. Keyboard and mouse both drive.

import { VIEW, STEP, clamp } from './config.js';
import { World } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { RaceAudio } from './audio.js';
import {
  drawHud, drawTitle, drawResults, drawOverlay, drawGarage, drawChampion,
  TITLE_BUTTONS, RESULTS_BUTTON, CHAMPION_BUTTON,
} from './hud.js';
import { stageShot, SCREEN_TITLE, SCREEN_RESULTS, SCREEN_GARAGE, SCREEN_CHAMPION } from './shots.js';
import {
  makeChampionship, startChampionship, recordRound, championshipComplete, ROUND_CIRCUITS, CHAMPIONSHIP_ROUNDS,
} from './championship.js';
import { CIRCUITS } from './track.js';
import { loadMedals, saveMedals, evaluateMedals, awardMedals, medalCount } from './medals.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shotName = params.get('shot');
let circuitIndex = Number(params.get('track') || 0);

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

let world = new World(seed, circuitIndex);
let renderer = new Renderer(world.track, seed);
const input = new Input(canvas);
const audio = new RaceAudio();

let screen = SCREEN_TITLE;
let paused = false;
let helpOpen = false;
let bestLapEver = Infinity;
let resultsDelay = 0;
let champ = makeChampionship();
let medalState = loadMedals();
let lastMedalsEarned = [];
let champStyleTotal = 0;
let resultsBanked = false;

/** Mirror championship and medal state onto the world for the HUD. */
function refreshHudInfo() {
  world.hudInfo = {
    champActive: champ.active,
    champRound: champ.round,
    champPoints: champ.points.You || 0,
    medalCount: medalCount(medalState),
    circuitMedals: new Set(medalState.earned),
  };
}

if (shotName) {
  const staged = stageShot(shotName, world, seed);
  screen = staged.screen;
  if (staged.champ) champ = staged.champ;
  if (staged.medalState) medalState = staged.medalState;
  if (staged.styleTotal !== undefined) champStyleTotal = staged.styleTotal;
  if (staged.medalsEarned) lastMedalsEarned = staged.medalsEarned;
  if (staged.overview) renderer.overview(VIEW.width, VIEW.height);
  else {
    renderer.camera.zoom = 1.15;
    renderer.follow(world.player, VIEW.width, VIEW.height, 0);
  }
  if (screen === SCREEN_RESULTS) { resultsDelay = 10; world.bannerTime = 0; }
} else {
  renderer.overview(VIEW.width, VIEW.height);
}
refreshHudInfo();

function startRace() {
  world.reset();
  refreshHudInfo();
  screen = 'race';
  paused = false;
  resultsDelay = 0;
  resultsBanked = false;
  lastMedalsEarned = [];
  renderer.camera.zoom = 1.15;
  renderer.follow(world.player, VIEW.width, VIEW.height, 0);
  audio.ensure();
  if (statusEl) statusEl.textContent = 'Race started. Three laps against five rivals.';
}

function rebuildWorld(index) {
  circuitIndex = index;
  world = new World(seed, circuitIndex);
  renderer = new Renderer(world.track, seed);
  refreshHudInfo();
}

function startChampionshipFlow() {
  champ = startChampionship(makeChampionship());
  champStyleTotal = 0;
  rebuildWorld(ROUND_CIRCUITS[0]);
  startRace();
  if (statusEl) statusEl.textContent = `Championship round 1 of ${CHAMPIONSHIP_ROUNDS}: ${world.track.circuit.name}.`;
}

function nextRound() {
  rebuildWorld(ROUND_CIRCUITS[champ.round]);
  startRace();
  if (statusEl) statusEl.textContent = `Championship round ${champ.round + 1} of ${CHAMPIONSHIP_ROUNDS}: ${world.track.circuit.name}.`;
}

function showGarage() {
  screen = SCREEN_GARAGE;
  renderer.overview(VIEW.width, VIEW.height);
}

function backToTitle() {
  screen = SCREEN_TITLE;
  renderer.overview(VIEW.width, VIEW.height);
}

/** Bank medals and championship points the moment a race finishes. */
function bankResults() {
  if (resultsBanked) return;
  resultsBanked = true;
  const stats = world.raceStats();
  lastMedalsEarned = awardMedals(medalState, circuitIndex, evaluateMedals(stats));
  saveMedals(medalState);
  if (champ.active) {
    recordRound(champ, world.standings);
    champStyleTotal += world.style.total;
  }
  refreshHudInfo();
}

function buttonClicked(x, y, w, h) {
  return input.mouse.clicked && input.mouse.x >= x && input.mouse.x <= x + w && input.mouse.y >= y && input.mouse.y <= y + h;
}

function switchCircuit() {
  rebuildWorld((circuitIndex + 1) % CIRCUITS.length);
  renderer.overview(VIEW.width, VIEW.height);
  if (statusEl) statusEl.textContent = `Circuit: ${world.track.circuit.name}.`;
}

function handleUi() {
  if (input.pressed('m')) audio.toggleMute();
  if (screen === SCREEN_TITLE) {
    if (input.pressed('t') || buttonClicked(TITLE_BUTTONS.circuit.x, TITLE_BUTTONS.circuit.y, TITLE_BUTTONS.circuit.w, TITLE_BUTTONS.circuit.h)) switchCircuit();
    if (input.pressed('c') || buttonClicked(TITLE_BUTTONS.championship.x, TITLE_BUTTONS.championship.y, TITLE_BUTTONS.championship.w, TITLE_BUTTONS.championship.h)) startChampionshipFlow();
    else if (input.pressed('g') || buttonClicked(TITLE_BUTTONS.garage.x, TITLE_BUTTONS.garage.y, TITLE_BUTTONS.garage.w, TITLE_BUTTONS.garage.h)) showGarage();
    else if (input.pressed('enter') || buttonClicked(TITLE_BUTTONS.start.x, TITLE_BUTTONS.start.y, TITLE_BUTTONS.start.w, TITLE_BUTTONS.start.h)) startRace();
    return;
  }
  if (screen === SCREEN_GARAGE) {
    if (input.pressed('t')) { switchCircuit(); }
    else if (input.pressed('c')) startChampionshipFlow();
    else if (input.pressed('enter')) startRace();
    else if (input.pressed('g') || input.pressed('escape')) backToTitle();
    return;
  }
  if (screen === SCREEN_CHAMPION) {
    if (input.pressed('enter') || buttonClicked(CHAMPION_BUTTON.x, CHAMPION_BUTTON.y, CHAMPION_BUTTON.w, CHAMPION_BUTTON.h)) {
      champ = makeChampionship();
      backToTitle();
    }
    return;
  }
  if (screen === SCREEN_RESULTS) {
    if (input.pressed('enter') || buttonClicked(RESULTS_BUTTON.x, RESULTS_BUTTON.y, RESULTS_BUTTON.w, RESULTS_BUTTON.h)) {
      if (champ.active && championshipComplete(champ)) screen = SCREEN_CHAMPION;
      else if (champ.active) nextRound();
      else startRace();
    }
    return;
  }
  if (input.pressed('p') || input.pressed('escape')) paused = !paused;
  if (input.pressed('h')) helpOpen = !helpOpen;
  if (input.pressed('r')) startRace();
}

function stepWorld() {
  if (screen !== 'race' || paused || helpOpen) return;
  const carScreenX = (world.player.x - renderer.camera.x) * renderer.camera.zoom;
  const control = input.drive(carScreenX);
  const events = world.step(STEP, control);
  for (const ev of events) {
    if (ev.type === 'countTick') audio.countdownTick(ev.final);
    if (ev.type === 'scrape' && ev.car.isPlayer) audio.scrape();
    if (ev.type === 'bump') audio.scrape();
    if (ev.type === 'lap') audio.lapChime();
    if (ev.type === 'finish') {
      audio.finishJingle();
      bestLapEver = Math.min(bestLapEver, world.player.bestLap);
      if (statusEl) statusEl.textContent = `Finished ${world.player.position} of 6.`;
    }
  }
  if (world.phase === 'finished') {
    bankResults();
    resultsDelay += STEP;
    if (resultsDelay > 2.4) { screen = SCREEN_RESULTS; world.bannerTime = 0; }
  }
  renderer.follow(world.player, VIEW.width, VIEW.height, STEP);
  const revs = clamp(Math.abs(world.player.forwardSpeed) / 500, 0, 1);
  const skid = world.player.drifting ? 1 : clamp(Math.abs(world.player.lateralSlip) / 160, 0, 1);
  audio.update(revs, skid, world.phase !== 'countdown' || world.countdown < 1);
}

function draw() {
  renderer.draw(ctx, world, VIEW.width, VIEW.height);
  if (screen === SCREEN_TITLE) {
    drawTitle(ctx, world, bestLapEver);
    return;
  }
  if (screen === SCREEN_GARAGE) {
    drawGarage(ctx, world, champ, medalState);
    return;
  }
  if (screen === SCREEN_CHAMPION) {
    drawChampion(ctx, world, champ, medalState, champStyleTotal);
    return;
  }
  drawHud(ctx, world);
  if (screen === SCREEN_RESULTS) {
    drawResults(ctx, world, {
      champ,
      medalsEarned: lastMedalsEarned,
      medalTotal: medalCount(medalState),
    });
  }
  if (paused) {
    drawOverlay(ctx, 'PAUSED', ['Press P or ESC to resume', 'R restarts the race · M mutes']);
  } else if (helpOpen) {
    drawOverlay(ctx, 'HOW TO RACE', [
      'WASD / arrows drive · SHIFT drifts · SPACE nitro',
      'Hold the mouse to accelerate and steer',
      'DRIFT = NITRO: the slide charges your boost.',
      'Drift chains, slipstreams and overtakes score style points.',
      'Throttle just before green for a PERFECT START (+50,000).',
      'Grass is slow, kerbs are grippy. Brake before the hairpin.',
      'Finish 3 laps ahead of Marlin, Vesper, Solace, Orion and Bracken.',
      'Press H to close',
    ]);
  }
}

let last = performance.now();
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  handleUi();
  if (!shotName) {
    accumulator += elapsed;
    while (accumulator >= STEP) {
      stepWorld();
      accumulator -= STEP;
    }
  }
  draw();
  input.clearEdges();
}
requestAnimationFrame(frame);
