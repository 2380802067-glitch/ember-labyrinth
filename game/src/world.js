// The run itself: player, wraiths, keys, gates, gems, timer, steps, score
// and the map that inks in as you walk. Pure logic, no DOM — render.js draws
// this state and main.js feeds it input, so screenshot scenes can stage it.

import { LEVELS, PLAYER_SPEED, PLAYER_RADIUS, SENTINEL_SPEED, MAP_RADIUS, SCORE } from './config.js';
import { makeRng } from './random.js';
import { generateMaze, furnishMaze, bfs, pathTo, cellKey, edgeKey, DIRS } from './maze.js';

export function createRun(seed = 1) {
  const run = {
    seed, mode: 'title', levelIdx: 0, score: 0, totalTime: 0, totalSteps: 0,
    hearts: 3, showMap: false, muted: false, message: '', messageT: 0,
    shake: 0, flash: 0, events: [], levelResult: null,
  };
  loadLevel(run, 0);
  return run;
}

export function loadLevel(run, idx) {
  const spec = LEVELS[idx];
  const rng = makeRng(run.seed * 7919 + idx * 104729 + 13);
  const maze = generateMaze(rng, spec.w, spec.h, spec.braid);
  const furn = furnishMaze(rng, maze, spec);
  run.levelIdx = idx; run.spec = spec; run.maze = maze;
  run.start = furn.start; run.exit = furn.exit; run.solution = furn.solution;
  run.doors = furn.doors; run.keys = furn.keys; run.gems = furn.gems;
  run.player = {
    x: furn.start.x + 0.5, y: furn.start.y + 0.5, vx: 0, vy: 0,
    face: 1, walk: 0, invuln: 0, keysHeld: 0, keyIds: [], cell: { ...furn.start },
  };
  run.sentinels = furn.spawns.map((s, i) => ({
    x: s.x + 0.5, y: s.y + 0.5, home: s, path: [], repath: i * 0.17, phase: i * 1.7, alert: 0,
  }));
  run.explored = new Set();
  run.time = 0; run.steps = 0; run.gemsGot = 0; run.keysGot = 0;
  run.particles = []; run.autoPath = null; run.autoMark = null;
  run.objective = objectiveText(run);
  inkMap(run);
  return run;
}

export function objectiveText(run) {
  const closed = run.doors.filter((d) => !d.open).length;
  if (run.player.keysHeld > 0 && closed > 0) return 'Carry the Ember Key to the locked gate';
  if (closed > 0) return `Find the Ember Key — ${closed} gate${closed > 1 ? 's' : ''} still locked`;
  return 'The way is open — reach the green exit portal';
}

function inkMap(run) {
  const p = run.player;
  for (let y = Math.floor(p.y - MAP_RADIUS); y <= p.y + MAP_RADIUS; y++)
    for (let x = Math.floor(p.x - MAP_RADIUS); x <= p.x + MAP_RADIUS; x++) {
      if (!run.maze.at(x, y)) continue;
      const d = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y);
      if (d <= MAP_RADIUS) run.explored.add(cellKey(x, y));
    }
}

function blockedEdges(run) {
  return new Set(run.doors.filter((d) => !d.open).map((d) => edgeKey(d.x1, d.y1, d.x2, d.y2)));
}

/** Gates the player cannot pass yet: locked, and its key not in hand. */
function impassableEdges(run) {
  return new Set(run.doors
    .filter((d) => !d.open && !run.player.keyIds.includes(d.id))
    .map((d) => edgeKey(d.x1, d.y1, d.x2, d.y2)));
}

/** Click-to-walk: pathfind to a cell (mouse control), cancelled by any key. */
export function setAutoTarget(run, cx, cy) {
  if (!run.maze.at(cx, cy)) return false;
  const p = run.player, sx = Math.floor(p.x), sy = Math.floor(p.y);
  let path = pathTo(bfs(run.maze, sx, sy, impassableEdges(run)), sx, sy, cx, cy);
  if (!path) {
    // Target lies beyond a locked gate: walk to the gate's near side (the
    // key unlocks it on approach), then re-path to the real target.
    const open = pathTo(bfs(run.maze, sx, sy), sx, sy, cx, cy);
    if (!open) return false;
    const blocked = impassableEdges(run);
    let cut = open.length;
    for (let i = 1; i < open.length; i++) {
      if (blocked.has(edgeKey(open[i - 1].x, open[i - 1].y, open[i].x, open[i].y))) { cut = i; break; }
    }
    path = open.slice(0, cut);
    run.pendingAuto = { x: cx, y: cy };
    if (path.length < 2) { // already at the gate: nudge the unlock check
      run.autoPath = null; run.autoMark = { x: cx, y: cy, t: 0 };
      return true;
    }
  } else run.pendingAuto = null;
  if (path.length < 2) return false;
  run.autoPath = path.slice(1);
  run.autoMark = { x: cx, y: cy, t: 0 };
  return true;
}

function burst(run, x, y, colour, n = 16, speed = 2.4) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (run.time * 7 + i) % 0.7;
    run.particles.push({
      x, y, vx: Math.cos(a) * speed * (0.4 + (i % 5) / 6), vy: Math.sin(a) * speed * (0.4 + (i % 5) / 6) - 0.6,
      life: 0.7, max: 0.7, colour, size: 0.05 + (i % 3) * 0.025,
    });
  }
}

function say(run, text, event) {
  run.message = text; run.messageT = 2.6;
  if (event) run.events.push(event);
}

// Circle vs wall-segment collision: walls are thick lines on cell edges.
function collide(run, p) {
  const r = PLAYER_RADIUS;
  for (let iter = 0; iter < 3; iter++) {
    const cx = Math.floor(p.x), cy = Math.floor(p.y);
    for (let gy = cy - 1; gy <= cy + 1; gy++) for (let gx = cx - 1; gx <= cx + 1; gx++) {
      const c = run.maze.at(gx, gy);
      if (!c) continue;
      for (const d of DIRS) {
        const isDoor = run.doors.some((dr) => !dr.open
          && edgeKey(dr.x1, dr.y1, dr.x2, dr.y2) === edgeKey(gx, gy, gx + d.dx, gy + d.dy));
        if (!c[d.wall] && !isDoor) continue;
        // Segment endpoints on this cell edge.
        let ax, ay, bx, by;
        if (d.wall === 'n') { ax = gx; ay = gy; bx = gx + 1; by = gy; }
        else if (d.wall === 's') { ax = gx; ay = gy + 1; bx = gx + 1; by = gy + 1; }
        else if (d.wall === 'w') { ax = gx; ay = gy; bx = gx; by = gy + 1; }
        else { ax = gx + 1; ay = gy; bx = gx + 1; by = gy + 1; }
        const abx = bx - ax, aby = by - ay;
        const t = Math.max(0, Math.min(1, ((p.x - ax) * abx + (p.y - ay) * aby) / (abx * abx + aby * aby)));
        const qx = ax + abx * t, qy = ay + aby * t;
        let dx = p.x - qx, dy = p.y - qy;
        const dist = Math.hypot(dx, dy), min = r + 0.09;
        if (dist < min && dist > 0.0001) {
          dx /= dist; dy /= dist;
          p.x = qx + dx * min; p.y = qy + dy * min;
        } else if (dist <= 0.0001) { p.x += min; }
      }
    }
  }
  p.x = Math.max(r, Math.min(run.maze.w - r, p.x));
  p.y = Math.max(r, Math.min(run.maze.h - r, p.y));
}

export function updateRun(run, dt, input) {
  run.events.length = 0;
  if (run.messageT > 0) run.messageT -= dt;
  run.shake = Math.max(0, run.shake - dt * 2.2);
  run.flash = Math.max(0, run.flash - dt * 2.6);
  for (const pt of run.particles) {
    pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 3.2 * dt;
  }
  run.particles = run.particles.filter((pt) => pt.life > 0);
  if (run.mode !== 'playing') return;

  run.time += dt; run.totalTime += dt;
  const p = run.player;
  p.invuln = Math.max(0, p.invuln - dt);

  // Steering: keys win; otherwise follow the click-to-walk path.
  let mx = input.x, my = input.y;
  if (mx || my) { run.autoPath = null; run.autoMark = null; }
  else if (run.autoPath && run.autoPath.length) {
    const target = run.autoPath[0];
    const dx = target.x + 0.5 - p.x, dy = target.y + 0.5 - p.y;
    if (Math.hypot(dx, dy) < 0.12) run.autoPath.shift();
    else { const m = Math.hypot(dx, dy); mx = dx / m; my = dy / m; }
    if (!run.autoPath.length) { run.autoPath = null; run.autoMark = null; }
  }
  const mag = Math.hypot(mx, my) || 1;
  const accel = 1 - Math.exp(-dt * 14);
  p.vx += ((mx / mag) * PLAYER_SPEED * (mx || my ? 1 : 0) - p.vx) * accel;
  p.vy += ((my / mag) * PLAYER_SPEED * (mx || my ? 1 : 0) - p.vy) * accel;
  p.x += p.vx * dt; p.y += p.vy * dt;
  collide(run, p);
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > 0.4) { p.walk += dt * speed * 2.6; if (Math.abs(p.vx) > 0.3) p.face = Math.sign(p.vx); }

  const cell = { x: Math.floor(p.x), y: Math.floor(p.y) };
  if (cell.x !== p.cell.x || cell.y !== p.cell.y) {
    p.cell = cell; run.steps++; run.totalSteps++;
  }
  inkMap(run);
  if (run.autoMark) run.autoMark.t += dt;

  // Pickups.
  for (const g of run.gems) {
    if (!g.taken && Math.hypot(g.x + 0.5 - p.x, g.y + 0.5 - p.y) < 0.48) {
      g.taken = true; run.gemsGot++; run.score += SCORE.gem;
      burst(run, g.x + 0.5, g.y + 0.5, '#4be1c3', 14, 2.0);
      say(run, `Gem claimed  +${SCORE.gem}   (${run.gemsGot}/${run.gems.length})`, 'gem');
    }
  }
  for (const k of run.keys) {
    if (!k.taken && Math.hypot(k.x + 0.5 - p.x, k.y + 0.5 - p.y) < 0.52) {
      k.taken = true; run.keysGot++; p.keysHeld++; p.keyIds.push(k.id); run.score += SCORE.key;
      burst(run, k.x + 0.5, k.y + 0.5, '#ffd166', 22, 2.8);
      say(run, 'Ember Key taken — the gate will know you', 'key');
      run.objective = objectiveText(run);
    }
  }
  // Gates unlock on approach with a key in hand.
  for (const d of run.doors) {
    if (d.open) continue;
    const mxp = (d.x1 + d.x2) / 2 + 0.5, myp = (d.y1 + d.y2) / 2 + 0.5;
    if (Math.hypot(mxp - p.x, myp - p.y) < 0.85) {
      if (p.keyIds.includes(d.id)) {
        d.open = true; p.keysHeld--; p.keyIds = p.keyIds.filter((id) => id !== d.id);
        run.score += SCORE.door;
        burst(run, mxp, myp, '#ff8c42', 30, 3.2);
        say(run, `Gate unlocked  +${SCORE.door}`, 'door');
        run.objective = objectiveText(run);
        if (run.pendingAuto) {
          const t = run.pendingAuto; run.pendingAuto = null;
          setAutoTarget(run, t.x, t.y);
        }
      } else if (run.messageT <= 0) say(run, p.keysHeld > 0 ? 'This gate wants its own Ember Key.' : 'Locked. An Ember Key fits this gate.', 'locked');
    }
  }

  updateSentinels(run, dt);

  // Exit portal: sealed until every gate stands open.
  const ex = run.exit.x + 0.5, ey = run.exit.y + 0.5;
  if (Math.hypot(ex - p.x, ey - p.y) < 0.5) {
    if (run.doors.every((d) => d.open)) completeLevel(run);
    else if (run.messageT <= 0) say(run, 'The portal is sealed while a gate stands locked.', 'locked');
  }
}

function updateSentinels(run, dt) {
  const p = run.player;
  const speed = SENTINEL_SPEED + run.levelIdx * 0.16;
  for (const s of run.sentinels) {
    s.repath -= dt;
    const distP = Math.hypot(p.x - s.x, p.y - s.y);
    s.alert = distP < 5.5 ? Math.min(1, s.alert + dt * 2) : Math.max(0, s.alert - dt);
    if (s.repath <= 0) {
      s.repath = 0.45;
      // Wraiths hunt when close, patrol the far halls otherwise. They drift
      // through locked gates — only walls slow them.
      const hunting = distP < 6.5;
      const tx = hunting ? Math.floor(p.x) : s.home.x;
      const ty = hunting ? Math.floor(p.y) : s.home.y;
      const sx = Math.floor(s.x), sy = Math.floor(s.y);
      const path = pathTo(bfs(run.maze, sx, sy), sx, sy, tx, ty);
      s.path = path ? path.slice(1) : [];
    }
    if (s.path.length) {
      const t = s.path[0];
      const dx = t.x + 0.5 - s.x, dy = t.y + 0.5 - s.y, m = Math.hypot(dx, dy);
      if (m < 0.1) s.path.shift();
      else { const v = speed * (distP < 6.5 ? 1 : 0.55); s.x += (dx / m) * v * dt; s.y += (dy / m) * v * dt; }
    }
    if (distP < 0.52 && p.invuln <= 0 && run.mode === 'playing') {
      run.hearts--; p.invuln = 2.2; run.shake = 1; run.flash = 1;
      burst(run, p.x, p.y, '#ff5d73', 26, 3.4);
      s.x = s.home.x + 0.5; s.y = s.home.y + 0.5; s.path = [];
      if (run.hearts <= 0) { run.mode = 'gameover'; say(run, 'The wraiths keep the labyrinth.', 'gameover'); }
      else say(run, `A wraith strikes!  ${run.hearts} heart${run.hearts > 1 ? 's' : ''} left`, 'hit');
    }
  }
}

export function completeLevel(run) {
  const timeBonus = Math.max(0, Math.round((run.spec.par - run.time) * 5));
  const gemBonus = run.gemsGot === run.gems.length ? 300 : 0;
  const gained = SCORE.level + timeBonus + gemBonus;
  run.score += gained;
  run.levelResult = {
    level: run.levelIdx + 1, name: run.spec.name, time: run.time, par: run.spec.par,
    steps: run.steps, gems: run.gemsGot, gemsTotal: run.gems.length,
    hearts: run.hearts, timeBonus, gemBonus, gained, score: run.score,
    grade: run.time <= run.spec.par && run.hearts === 3 ? 'S'
      : run.time <= run.spec.par * 1.4 ? 'A' : run.time <= run.spec.par * 2 ? 'B' : 'C',
    last: run.levelIdx >= LEVELS.length - 1,
  };
  burst(run, run.exit.x + 0.5, run.exit.y + 0.5, '#7bf1a8', 42, 4);
  run.mode = run.levelResult.last ? 'won' : 'complete';
  run.events.push('complete');
}

export function nextLevel(run) {
  if (run.levelIdx + 1 < LEVELS.length) {
    run.hearts = Math.min(3, run.hearts + 1);
    loadLevel(run, run.levelIdx + 1);
    run.mode = 'playing';
    say(run, `Level ${run.levelIdx + 1} — ${run.spec.name}`);
  }
}

export function restartRun(run) {
  const fresh = createRun(run.seed + 1);
  Object.assign(run, fresh);
  run.mode = 'playing';
}
