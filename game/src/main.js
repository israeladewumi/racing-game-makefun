// SUNFALL GP boot and main loop: fixed-step simulation, screen flow
// (title → countdown → race → results), pause/help/mute, and the ?shot=
// screenshot scenes. Keyboard and mouse both drive.

import { VIEW, STEP, clamp } from './config.js';
import { World } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { RaceAudio } from './audio.js';
import { drawHud, drawTitle, drawResults, drawOverlay } from './hud.js';
import { stageShot, SCREEN_TITLE, SCREEN_RESULTS } from './shots.js';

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

if (shotName) {
  const staged = stageShot(shotName, world);
  screen = staged.screen;
  if (staged.overview) renderer.overview(VIEW.width, VIEW.height);
  else {
    renderer.camera.zoom = 1.15;
    renderer.follow(world.player, VIEW.width, VIEW.height, 0);
  }
  if (screen === SCREEN_RESULTS) { resultsDelay = 10; world.bannerTime = 0; }
} else {
  renderer.overview(VIEW.width, VIEW.height);
}

function startRace() {
  world.reset();
  screen = 'race';
  paused = false;
  resultsDelay = 0;
  renderer.camera.zoom = 1.15;
  renderer.follow(world.player, VIEW.width, VIEW.height, 0);
  audio.ensure();
  if (statusEl) statusEl.textContent = 'Race started. Three laps against five rivals.';
}

function buttonClicked(x, y, w, h) {
  return input.mouse.clicked && input.mouse.x >= x && input.mouse.x <= x + w && input.mouse.y >= y && input.mouse.y <= y + h;
}

function switchCircuit() {
  circuitIndex = (circuitIndex + 1) % 2;
  world = new World(seed, circuitIndex);
  renderer = new Renderer(world.track, seed);
  renderer.overview(VIEW.width, VIEW.height);
  if (statusEl) statusEl.textContent = `Circuit: ${world.track.circuit.name}.`;
}

function handleUi() {
  if (input.pressed('m')) audio.toggleMute();
  if (screen === SCREEN_TITLE) {
    if (input.pressed('t') || buttonClicked(VIEW.width / 2 - 210, 700, 420, 44)) switchCircuit();
    if (input.pressed('enter') || buttonClicked(VIEW.width / 2 - 150, 596, 300, 62)) startRace();
    return;
  }
  if (screen === SCREEN_RESULTS) {
    if (input.pressed('enter') || buttonClicked(VIEW.width / 2 - 160, 556, 320, 60)) startRace();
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
  drawHud(ctx, world);
  if (screen === SCREEN_RESULTS) drawResults(ctx, world);
  if (paused) {
    drawOverlay(ctx, 'PAUSED', ['Press P or ESC to resume', 'R restarts the race · M mutes']);
  } else if (helpOpen) {
    drawOverlay(ctx, 'HOW TO RACE', [
      'WASD / arrows drive · SHIFT drifts · SPACE nitro',
      'Hold the mouse to accelerate and steer',
      'Drifting charges nitro. Sit behind a rival to slipstream.',
      'Throttle just before green for a PERFECT START.',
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
