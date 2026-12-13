// Boot and game loop: canvas sizing, screens (title / playing / pause /
// clear / game over), click-to-walk, sound events, and the ?shot= scenes.
// ?seed=N fixes the labyrinth; ?shot=1..4 stages a screenshot scene.

import { createRun, updateRun, nextLevel, restartRun, setAutoTarget } from './world.js';
import { drawGame, viewTransform } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 7;
const shot = params.get('shot');
const audio = createAudio();
let run = shot ? stageShot(shot, seed) : createRun(seed);
let W = 1280, H = 720, last = performance.now(), stepAcc = 0;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function announce() {
  status.textContent = `${run.spec.name}. ${run.objective}. `
    + `Score ${run.score}, ${run.hearts} hearts, ${run.gemsGot} gems.`;
}

function confirm() {
  audio.unlock(); audio.startDrone();
  if (run.mode === 'title') { run.mode = 'playing'; run.message = 'Find the Ember Key!'; run.messageT = 2.6; }
  else if (run.mode === 'complete') nextLevel(run);
  else if (run.mode === 'won' || run.mode === 'gameover') restartRun(run);
  else if (run.mode === 'paused') run.mode = 'playing';
  announce();
}

const input = createInput(canvas, (action) => {
  if (action === 'confirm') confirm();
  else if (action === 'pause') {
    if (run.mode === 'playing') run.mode = 'paused';
    else if (run.mode === 'paused') run.mode = 'playing';
  } else if (action === 'restart') { restartRun(run); audio.unlock(); }
  else if (action === 'map') run.showMap = !run.showMap;
  else if (action === 'mute') { run.muted = !run.muted; audio.setMuted(run.muted); }
}, (clientX, clientY) => {
  if (run.mode !== 'playing') { confirm(); return; }
  const v = viewTransform(run, W, H);
  if (clientX >= v.panelX) return;
  const cx = Math.floor((clientX - v.ox) / v.cell);
  const cy = Math.floor((clientY - v.oy) / v.cell);
  if (setAutoTarget(run, cx, cy)) audio.play('step');
});

function frame(nowMs) {
  const now = nowMs / 1000;
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  if (!shot) {
    updateRun(run, dt, input.direction());
    for (const event of run.events) audio.play(event);
    if (run.mode === 'playing' && Math.hypot(run.player.vx, run.player.vy) > 2) {
      stepAcc += dt;
      if (stepAcc > 0.34) { stepAcc = 0; audio.play('step'); }
    }
  }
  drawGame(ctx, W, H, run, shot ? 12.5 : now);
  if (shot) window.__shotReady = true;
  else requestAnimationFrame(frame);
}

announce();
requestAnimationFrame(frame);
