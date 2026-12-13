// Maze generation and pathfinding. A maze is a grid of cells, each with four
// walls; the generator carves a spanning tree (recursive backtracker), then
// knocks out a few extra walls so loops exist and a wrong turn is a choice,
// not a death sentence. Keys, locked gates and the exit are placed so the
// level is always solvable in order: key k is reachable before gate k.

import { shuffle } from './random.js';

export const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opp: 's' },
  { dx: 1, dy: 0, wall: 'e', opp: 'w' },
  { dx: 0, dy: 1, wall: 's', opp: 'n' },
  { dx: -1, dy: 0, wall: 'w', opp: 'e' },
];

export function cellKey(x, y) { return `${x},${y}`; }

export function generateMaze(rng, w, h, braid) {
  const cells = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    cells.push({ x, y, n: true, e: true, s: true, w: true, seen: false });
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? null : cells[y * w + x];

  // Recursive backtracker (iterative): carve a perfect maze.
  const stack = [at(0, h - 1)];
  stack[0].seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const next = shuffle(rng, DIRS)
      .map((d) => ({ d, c: at(cur.x + d.dx, cur.y + d.dy) }))
      .filter(({ c }) => c && !c.seen);
    if (!next.length) { stack.pop(); continue; }
    const { d, c } = next[0];
    cur[d.wall] = false; c[d.opp] = false; c.seen = true;
    stack.push(c);
  }
  // Braid: remove some dead-end walls to create loops.
  for (const c of cells) {
    const walls = DIRS.filter((d) => c[d.wall] && at(c.x + d.dx, c.y + d.dy));
    const open = 4 - DIRS.filter((d) => c[d.wall]).length;
    if (open === 1 && walls.length && rng() < braid * 4) {
      const d = walls[Math.floor(rng() * walls.length)];
      c[d.wall] = false; at(c.x + d.dx, c.y + d.dy)[d.opp] = false;
    }
  }
  return { w, h, cells, at };
}

/** Neighbours reachable from (x,y). `blocked` is a Set of "x,y>x,y" gate edges. */
export function neighbours(maze, x, y, blocked = null) {
  const c = maze.at(x, y), out = [];
  for (const d of DIRS) {
    if (c[d.wall]) continue;
    const nx = x + d.dx, ny = y + d.dy;
    if (!maze.at(nx, ny)) continue;
    if (blocked && blocked.has(edgeKey(x, y, nx, ny))) continue;
    out.push({ x: nx, y: ny });
  }
  return out;
}

export function edgeKey(x1, y1, x2, y2) {
  return (x1 < x2 || (x1 === x2 && y1 < y2)) ? `${x1},${y1}>${x2},${y2}` : `${x2},${y2}>${x1},${y1}`;
}

/** Breadth-first distances (and parents) from a cell. */
export function bfs(maze, sx, sy, blocked = null) {
  const dist = new Map([[cellKey(sx, sy), 0]]);
  const parent = new Map();
  const queue = [{ x: sx, y: sy }];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i], d = dist.get(cellKey(cur.x, cur.y));
    for (const n of neighbours(maze, cur.x, cur.y, blocked)) {
      const k = cellKey(n.x, n.y);
      if (dist.has(k)) continue;
      dist.set(k, d + 1); parent.set(k, cur); queue.push(n);
    }
  }
  return { dist, parent };
}

export function pathTo(bfsResult, sx, sy, tx, ty) {
  if (!bfsResult.dist.has(cellKey(tx, ty))) return null;
  const path = [{ x: tx, y: ty }];
  let cur = { x: tx, y: ty };
  while (!(cur.x === sx && cur.y === sy)) {
    cur = bfsResult.parent.get(cellKey(cur.x, cur.y));
    if (!cur) return null;
    path.push(cur);
  }
  return path.reverse();
}

function deadEnds(maze) {
  return maze.cells.filter((c) => DIRS.filter((d) => !c[d.wall]).length === 1);
}

/**
 * Place start, exit, gates, keys, gems and wraith spawns.
 * Gates sit on the solution path; key k hides in the region reachable
 * before gate k (preferring a dead end far off the path), so the order
 * find-key -> open-gate -> advance is always possible.
 */
export function furnishMaze(rng, maze, spec) {
  const start = { x: 0, y: maze.h - 1 };
  const exit = { x: maze.w - 1, y: 0 };
  const solution = pathTo(bfs(maze, start.x, start.y), start.x, start.y, exit.x, exit.y);
  const onPath = new Set(solution.map((c) => cellKey(c.x, c.y)));

  // Gates first, all of them: a key must be reachable with EVERY gate
  // locked, in the region before its own gate, or the level cannot be won.
  const fractions = spec.doors === 2 ? [0.42, 0.74] : [0.62];
  const doors = fractions.map((f, i) => {
    const idx = Math.min(solution.length - 2, Math.max(2, Math.floor(solution.length * f)));
    const a = solution[idx], b = solution[idx + 1];
    return { x1: a.x, y1: a.y, x2: b.x, y2: b.y, open: false, id: i };
  });
  const blocked = new Set(doors.map((d) => edgeKey(d.x1, d.y1, d.x2, d.y2)));
  const keys = [];
  let regionStart = start;
  for (const door of doors) {
    // Key: farthest reachable dead end (or cell) before this gate, off-path first.
    const reach = bfs(maze, regionStart.x, regionStart.y, blocked);
    const cands = maze.cells
      .filter((c) => reach.dist.has(cellKey(c.x, c.y))
        && !(c.x === start.x && c.y === start.y) && !(c.x === exit.x && c.y === exit.y)
        && !keys.some((k) => k.x === c.x && k.y === c.y))
      .map((c) => ({
        c, d: reach.dist.get(cellKey(c.x, c.y)),
        dead: DIRS.filter((dd) => !c[dd.wall]).length === 1 ? 1 : 0,
        off: onPath.has(cellKey(c.x, c.y)) ? 0 : 1,
      }))
      .sort((p, q) => (q.off * 1000 + q.dead * 500 + q.d) - (p.off * 1000 + p.dead * 500 + p.d));
    const spot = cands[Math.min(cands.length - 1, Math.floor(rng() * Math.min(4, cands.length)))].c;
    keys.push({ x: spot.x, y: spot.y, taken: false, id: door.id });
    regionStart = { x: door.x2, y: door.y2 };
  }

  const taken = new Set([cellKey(start.x, start.y), cellKey(exit.x, exit.y),
    ...keys.map((k) => cellKey(k.x, k.y))]);
  const fromStart = bfs(maze, start.x, start.y).dist;
  const gemSpots = shuffle(rng, deadEnds(maze).filter((c) => !taken.has(cellKey(c.x, c.y))))
    .concat(shuffle(rng, maze.cells.filter((c) => !taken.has(cellKey(c.x, c.y)))));
  const gems = [];
  for (const c of gemSpots) {
    if (gems.length >= spec.gems) break;
    if (taken.has(cellKey(c.x, c.y))) continue;
    taken.add(cellKey(c.x, c.y));
    gems.push({ x: c.x, y: c.y, taken: false });
  }
  const far = maze.cells
    .filter((c) => (fromStart.get(cellKey(c.x, c.y)) || 0) > solution.length * 0.45
      && !(c.x === exit.x && c.y === exit.y))
    .sort((a, b) => (fromStart.get(cellKey(b.x, b.y)) || 0) - (fromStart.get(cellKey(a.x, a.y)) || 0));
  const spawns = [];
  for (const c of shuffle(rng, far.slice(0, Math.max(8, far.length >> 1)))) {
    if (spawns.length >= spec.sentinels) break;
    if (spawns.some((s) => Math.abs(s.x - c.x) + Math.abs(s.y - c.y) < 5)) continue;
    spawns.push({ x: c.x, y: c.y });
  }
  while (spawns.length < spec.sentinels) spawns.push({ x: maze.w - 1, y: maze.h - 1 });
  return { start, exit, doors, keys, gems, spawns, solution };
}
