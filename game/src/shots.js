// Screenshot scenes behind ?shot=1..4 — real runs of the real rules, staged
// at the moments that show the game: title over a lit maze, a wraith closing
// on the Ember Key, the locked gate with key in hand, and a level-clear
// tally. Deterministic for a given seed.

import { createRun, loadLevel, objectiveText } from './world.js';
import { cellKey } from './maze.js';

function place(run, cell) {
  run.player.x = cell.x + 0.5; run.player.y = cell.y + 0.5;
  run.player.cell = { ...cell }; run.player.walk = 2.2; run.player.face = 1;
}

function inkAlong(run, upto) {
  run.explored.clear();
  for (let i = 0; i <= Math.min(upto, run.solution.length - 1); i++) {
    const c = run.solution[i];
    for (let y = c.y - 3; y <= c.y + 3; y++) for (let x = c.x - 3; x <= c.x + 3; x++)
      if (run.maze.at(x, y) && Math.hypot(x - c.x, y - c.y) <= 3.4)
        run.explored.add(cellKey(x, y));
  }
}

function sparkle(run, x, y, colour) {
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2;
    run.particles.push({
      x: x + Math.cos(a) * 0.3, y: y + Math.sin(a) * 0.3,
      vx: Math.cos(a) * 1.6, vy: Math.sin(a) * 1.6 - 0.5,
      life: 0.55, max: 0.7, colour, size: 0.055,
    });
  }
}

function stats(run, time, steps, score, gemsGot) {
  run.time = time; run.totalTime = time; run.steps = steps; run.totalSteps = steps;
  run.score = score; run.gemsGot = gemsGot;
  run.gems.forEach((g, i) => { g.taken = i < gemsGot; });
}

export function stageShot(name, seed = 7) {
  const run = createRun(seed);
  if (name === '1' || name === 'start') {
    loadLevel(run, 0);
    const idx = Math.floor(run.solution.length * 0.34);
    place(run, run.solution[idx]); inkAlong(run, idx);
    stats(run, 42, 38, 450, 2);
    run.sentinels[0].x = run.solution[Math.min(run.solution.length - 1, idx + 6)].x + 0.5;
    run.sentinels[0].y = run.solution[Math.min(run.solution.length - 1, idx + 6)].y + 0.5;
    run.mode = 'title';
  } else if (name === '2' || name === 'play') {
    loadLevel(run, 1);
    const key = run.keys[0];
    // Stand a corridor away from the key, wraith closing from behind.
    const near = run.solution.reduce((best, c, i) =>
      Math.abs(c.x - key.x) + Math.abs(c.y - key.y) < Math.abs(best.c.x - key.x) + Math.abs(best.c.y - key.y)
        ? { c, i } : best, { c: run.solution[0], i: 0 });
    place(run, near.c); inkAlong(run, near.i);
    for (let y = key.y - 3; y <= key.y + 3; y++) for (let x = key.x - 3; x <= key.x + 3; x++)
      if (run.maze.at(x, y)) run.explored.add(cellKey(x, y));
    const behind = run.solution[Math.max(0, near.i - 4)];
    run.sentinels[0].x = behind.x + 0.5; run.sentinels[0].y = behind.y + 0.5;
    run.sentinels[0].alert = 1;
    stats(run, 78, 96, 1250, 3);
    run.message = 'The Ember Key glints ahead — a wraith has your scent!';
    run.messageT = 2.6;
    run.mode = 'playing';
  } else if (name === '3' || name === 'gate') {
    loadLevel(run, 2);
    const door = run.doors[0];
    run.keys[0].taken = true; run.keysGot = 1; run.player.keysHeld = 1; run.player.keyIds = [0];
    const idx = run.solution.findIndex((c) => c.x === door.x1 && c.y === door.y1);
    place(run, run.solution[Math.max(0, idx - 1)]); inkAlong(run, idx + 4);
    const behind = run.solution[Math.max(0, idx - 5)];
    run.sentinels[0].x = behind.x + 0.5; run.sentinels[0].y = behind.y + 0.5;
    run.sentinels[0].alert = 0.8;
    stats(run, 96, 121, 2100, 5);
    run.objective = objectiveText(run);
    sparkle(run, (door.x1 + door.x2) / 2 + 0.5, (door.y1 + door.y2) / 2 + 0.5, '#ff8c42');
    run.message = 'Key in hand — the ember gate awaits';
    run.messageT = 2.6;
    run.mode = 'playing';
  } else {
    loadLevel(run, 1);
    const idx = run.solution.length - 2;
    place(run, run.solution[idx]); inkAlong(run, run.solution.length - 1);
    run.doors.forEach((d) => { d.open = true; });
    run.keys.forEach((k) => { k.taken = true; });
    stats(run, 94, 132, 2850, 6);
    run.levelResult = {
      level: 2, name: run.spec.name, time: 94, par: run.spec.par, steps: 132,
      gems: 6, gemsTotal: run.gems.length, hearts: 3, timeBonus: 80,
      gemBonus: 0, gained: 880, score: 2850, grade: 'S', last: false,
    };
    run.objective = objectiveText(run);
    sparkle(run, run.exit.x + 0.5, run.exit.y + 0.5, '#7bf1a8');
    run.mode = 'complete';
  }
  return run;
}
