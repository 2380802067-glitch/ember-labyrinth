// Rendering: raised stone walls, a lantern's pool of light, wraiths, the
// inked-in map and every screen. Draws only from world state, so the same
// code paints the browser game and the screenshot scenes.

import { PALETTE as C, LEVELS, formatTime, LANTERN_RADIUS } from './config.js';
import { cellHash } from './random.js';
import { cellKey } from './maze.js';

const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';

export function viewTransform(run, W, H) {
  const panelW = Math.round(Math.min(320, Math.max(250, W * 0.25)));
  const playW = W - panelW;
  const cell = H / 10.2;
  // Camera follows the lantern but never leaves the maze: edges stay full
  // of stone instead of black void, and small mazes sit centred.
  const clampAxis = (want, view, mazePx) => mazePx <= view
    ? (view - mazePx) / 2
    : Math.max(view - mazePx, Math.min(0, want));
  return {
    panelW, playW, panelX: playW, cell,
    ox: clampAxis(playW / 2 - run.player.x * cell, playW, run.maze.w * cell),
    oy: clampAxis(H / 2 - run.player.y * cell, H, run.maze.h * cell),
  };
}

function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, colour, align = 'left', weight = 700, font = FONT) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = colour; ctx.fillText(str, x, y);
}

export function drawGame(ctx, W, H, run, now) {
  const v = viewTransform(run, W, H);
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, v.playW, H); ctx.clip();
  if (run.shake > 0) ctx.translate(Math.sin(now * 61) * 7 * run.shake, Math.cos(now * 53) * 6 * run.shake);
  drawMaze(ctx, W, H, run, v, now);
  drawDarkness(ctx, W, H, run, v, now);
  ctx.restore();
  drawPanel(ctx, W, H, run, v, now);
  if (run.flash > 0) { ctx.fillStyle = `rgba(255,60,80,${0.28 * run.flash})`; ctx.fillRect(0, 0, v.playW, H); }
  if (run.messageT > 0 && run.mode === 'playing') drawToast(ctx, v, H, run);
  if (run.showMap && run.mode === 'playing') drawBigMap(ctx, W, H, run);
  if (run.mode === 'title') drawTitle(ctx, v, H, run, now);
  else if (run.mode === 'paused') drawPause(ctx, v, H);
  else if (run.mode === 'complete' || run.mode === 'won') drawComplete(ctx, v, H, run);
  else if (run.mode === 'gameover') drawGameOver(ctx, v, H, run);
}

function drawMaze(ctx, W, H, run, v, now) {
  const { cell } = v, maze = run.maze;
  const x0 = Math.max(0, Math.floor(-v.ox / cell) - 1), x1 = Math.min(maze.w - 1, Math.ceil((v.playW - v.ox) / cell) + 1);
  const y0 = Math.max(0, Math.floor(-v.oy / cell) - 1), y1 = Math.min(maze.h - 1, Math.ceil((H - v.oy) / cell) + 1);
  const px = (x) => v.ox + x * cell, py = (y) => v.oy + y * cell;

  // Stone floor: chequered slabs with per-cell wear.
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const hsh = cellHash(x, y, run.levelIdx * 31);
    ctx.fillStyle = (x + y) % 2 ? C.floorA : C.floorB;
    ctx.fillRect(px(x), py(y), cell + 1, cell + 1);
    ctx.strokeStyle = C.floorEdge; ctx.lineWidth = 1;
    ctx.strokeRect(px(x) + 0.5, py(y) + 0.5, cell - 1, cell - 1);
    if (hsh > 0.72) { // worn crack
      ctx.strokeStyle = 'rgba(10,12,24,0.5)'; ctx.lineWidth = 1.4; ctx.beginPath();
      ctx.moveTo(px(x) + cell * (0.2 + hsh * 0.3), py(y) + cell * 0.25);
      ctx.lineTo(px(x) + cell * 0.55, py(y) + cell * (0.45 + hsh * 0.2));
      ctx.lineTo(px(x) + cell * 0.8, py(y) + cell * 0.7); ctx.stroke();
    }
    if (hsh < 0.14) { // gold dust glint
      ctx.fillStyle = 'rgba(255,200,87,0.35)';
      ctx.beginPath(); ctx.arc(px(x) + cell * (0.3 + hsh * 3), py(y) + cell * 0.62, 2.2, 0, 7); ctx.fill();
    }
  }
  // Start rune.
  ctx.strokeStyle = 'rgba(123,241,168,0.55)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(px(run.start.x + 0.5), py(run.start.y + 0.5), cell * 0.3, 0, 7); ctx.stroke();
  text(ctx, 'START', px(run.start.x + 0.5), py(run.start.y + 0.86), 10, 'rgba(180,255,205,0.8)', 'center');

  drawPortal(ctx, px(run.exit.x + 0.5), py(run.exit.y + 0.5), cell, now, run.doors.every((d) => d.open));
  for (const g of run.gems) if (!g.taken) drawGem(ctx, px(g.x + 0.5), py(g.y + 0.5), cell, now + g.x);
  for (const k of run.keys) if (!k.taken) drawKey(ctx, px(k.x + 0.5), py(k.y + 0.5), cell, now);
  if (run.autoMark) {
    ctx.strokeStyle = C.gold; ctx.lineWidth = 2.5;
    const r = cell * (0.16 + 0.08 * Math.sin(now * 6));
    ctx.beginPath(); ctx.arc(px(run.autoMark.x + 0.5), py(run.autoMark.y + 0.5), r, 0, 7); ctx.stroke();
  }

  // Walls: shadow, face, lit top — raised stone you can read at a glance.
  const thick = Math.max(10, cell * 0.21);
  const wallSeg = (ax, ay, bx, by) => {
    const horiz = ay === by;
    const x = px(Math.min(ax, bx)) - (horiz ? thick / 2 : thick / 2);
    const y = py(Math.min(ay, by)) - thick / 2;
    const w = horiz ? cell + thick : thick, h = horiz ? thick : cell + thick;
    ctx.fillStyle = 'rgba(4,6,14,0.55)';
    rr(ctx, x + 3, y + 6, w, h, thick * 0.42); ctx.fill();
    const grad = horiz ? ctx.createLinearGradient(0, y, 0, y + h) : ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, C.wallTop); grad.addColorStop(0.45, C.wallFace); grad.addColorStop(1, C.wallDark);
    ctx.fillStyle = grad;
    rr(ctx, x, y, w, h, thick * 0.42); ctx.fill();
    ctx.strokeStyle = C.wallLine; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.strokeStyle = 'rgba(220,228,255,0.5)'; ctx.lineWidth = 2; ctx.beginPath();
    if (horiz) { ctx.moveTo(x + 4, y + 3); ctx.lineTo(x + w - 4, y + 3); }
    else { ctx.moveTo(x + 3, y + 4); ctx.lineTo(x + 3, y + h - 4); }
    ctx.stroke();
  };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const c = maze.at(x, y);
    if (c.n) wallSeg(x, y, x + 1, y);
    if (c.w) wallSeg(x, y, x, y + 1);
    if (x === maze.w - 1 && c.e) wallSeg(x + 1, y, x + 1, y + 1);
    if (y === maze.h - 1 && c.s) wallSeg(x, y + 1, x + 1, y + 1);
  }
  for (const d of run.doors) drawDoor(ctx, run, v, d, now);
  for (const s of run.sentinels) drawWraith(ctx, px(s.x), py(s.y), cell, now + s.phase, s.alert);
  drawPlayer(ctx, run, v, now);
  for (const pt of run.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.max);
    ctx.fillStyle = pt.colour;
    ctx.beginPath(); ctx.arc(px(pt.x), py(pt.y), pt.size * cell, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawDoor(ctx, run, v, d, now) {
  const { cell } = v;
  const mx = v.ox + ((d.x1 + d.x2) / 2 + 0.5) * cell, my = v.oy + ((d.y1 + d.y2) / 2 + 0.5) * cell;
  const horiz = d.y1 === d.y2; // gate across a vertical edge
  const len = cell * 0.98, thick = cell * 0.44;
  ctx.save(); ctx.translate(mx, my); if (!horiz) ctx.rotate(Math.PI / 2);
  if (d.open) {
    ctx.fillStyle = 'rgba(255,140,66,0.16)';
    rr(ctx, -thick / 2, -len / 2, thick, len, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,170,90,0.65)'; ctx.lineWidth = 2; ctx.stroke();
  } else {
    const grad = ctx.createLinearGradient(-thick / 2, 0, thick / 2, 0);
    grad.addColorStop(0, '#6b3410'); grad.addColorStop(0.5, '#a85a1e'); grad.addColorStop(1, '#5c2c0d');
    ctx.fillStyle = grad;
    rr(ctx, -thick / 2, -len / 2, thick, len, 7); ctx.fill();
    ctx.strokeStyle = '#2c1606'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = 'rgba(30,16,4,0.85)'; ctx.lineWidth = 3;
    for (let i = -1; i <= 1; i++) { // plank seams along the gate
      ctx.beginPath(); ctx.moveTo(i * thick / 3, -len / 2 + 4); ctx.lineTo(i * thick / 3, len / 2 - 4); ctx.stroke();
    }
    ctx.fillStyle = '#3d4457'; // iron bands
    for (const fy of [-0.34, 0.34]) ctx.fillRect(-thick / 2, fy * len - 4, thick, 8);
    ctx.fillStyle = '#aab4e8';
    for (const fy of [-0.34, 0.34]) for (const fx of [-0.32, 0.32]) {
      ctx.beginPath(); ctx.arc(fx * thick, fy * len, 2.6, 0, 7); ctx.fill();
    }
    // Ember lock, pulsing until its key arrives.
    const pulse = 1 + 0.12 * Math.sin(now * 4);
    ctx.fillStyle = C.ember;
    ctx.beginPath(); ctx.arc(0, 0, cell * 0.135 * pulse, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffe3b3'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#431f04';
    ctx.beginPath(); ctx.arc(0, -cell * 0.035, cell * 0.055, 0, 7); ctx.fill();
    ctx.fillRect(-cell * 0.028, 0, cell * 0.056, cell * 0.1);
  }
  ctx.restore();
}

function drawPortal(ctx, x, y, cell, now, open) {
  const r = cell * 0.42;
  const glow = ctx.createRadialGradient(x, y, 2, x, y, r * 1.9);
  glow.addColorStop(0, open ? 'rgba(123,241,168,0.55)' : 'rgba(255,93,115,0.4)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r * 1.9, 0, 7); ctx.fill();
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = open ? `rgba(123,241,168,${0.95 - i * 0.26})` : `rgba(255,120,140,${0.9 - i * 0.25})`;
    ctx.lineWidth = 4 - i;
    ctx.beginPath();
    ctx.arc(x, y, r * (1 - i * 0.24), now * (1.4 + i * 0.5) + i * 2, now * (1.4 + i * 0.5) + i * 2 + 4.4);
    ctx.stroke();
  }
  ctx.fillStyle = open ? '#eafff1' : '#ffd9de';
  ctx.beginPath(); ctx.arc(x, y, cell * 0.09, 0, 7); ctx.fill();
  text(ctx, open ? 'EXIT ▸' : 'EXIT 🔒', x, y - r - 13, 14, open ? '#a9ffc6' : '#ffb3bc', 'center', 800);
}

function drawGem(ctx, x, y, cell, now) {
  const bob = Math.sin(now * 3.2) * cell * 0.05, s = cell * 0.21;
  const glow = ctx.createRadialGradient(x, y + bob, 1, x, y + bob, s * 2.4);
  glow.addColorStop(0, 'rgba(75,225,195,0.5)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y + bob, s * 2.4, 0, 7); ctx.fill();
  ctx.fillStyle = C.gem; ctx.strokeStyle = '#d9fff4'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x, y + bob - s); ctx.lineTo(x + s * 0.72, y + bob - s * 0.15);
  ctx.lineTo(x, y + bob + s); ctx.lineTo(x - s * 0.72, y + bob - s * 0.15);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.arc(x - s * 0.2, y + bob - s * 0.35, s * 0.16, 0, 7); ctx.fill();
}

function drawKey(ctx, x, y, cell, now) {
  const bob = Math.sin(now * 2.6) * cell * 0.06, s = cell * 0.3;
  const glow = ctx.createRadialGradient(x, y + bob, 1, x, y + bob, s * 2.1);
  glow.addColorStop(0, 'rgba(255,209,102,0.6)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y + bob, s * 2.1, 0, 7); ctx.fill();
  ctx.save(); ctx.translate(x, y + bob); ctx.rotate(-0.6 + Math.sin(now * 2.6) * 0.1);
  ctx.strokeStyle = C.key; ctx.lineWidth = cell * 0.085; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(-s * 0.55, 0, s * 0.42, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-s * 0.15, 0); ctx.lineTo(s * 0.95, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(s * 0.62, 0); ctx.lineTo(s * 0.62, s * 0.42); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(s * 0.95, 0); ctx.lineTo(s * 0.95, s * 0.55); ctx.stroke();
  ctx.restore();
  text(ctx, 'EMBER KEY', x, y + s + 12, 11, '#ffe1a1', 'center', 800);
}

function drawWraith(ctx, x, y, cell, now, alert) {
  const s = cell * 0.34, hover = Math.sin(now * 3.4) * cell * 0.05;
  const glow = ctx.createRadialGradient(x, y + hover, 2, x, y + hover, s * 2.3);
  glow.addColorStop(0, `rgba(179,136,255,${0.34 + alert * 0.3})`); glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y + hover, s * 2.3, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(52,34,92,0.94)';
  ctx.beginPath();
  ctx.arc(x, y + hover - s * 0.25, s * 0.78, Math.PI, 0);
  for (let i = 0; i <= 4; i++) {
    const wx = x + s * 0.78 - i * (s * 1.56 / 4);
    ctx.lineTo(wx, y + hover + s * (i % 2 ? 0.55 : 0.95) + Math.sin(now * 6 + i) * 2);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(205,180,255,0.8)'; ctx.lineWidth = 2; ctx.stroke();
  // Burning eyes — redder as it locks on.
  const eye = alert > 0.5 ? '#ff5d73' : '#e6d4ff';
  ctx.fillStyle = eye;
  for (const dx of [-0.3, 0.3]) {
    ctx.beginPath(); ctx.arc(x + dx * s, y + hover - s * 0.32, s * 0.13, 0, 7); ctx.fill();
  }
  ctx.strokeStyle = eye; ctx.lineWidth = 2.4; ctx.beginPath();
  ctx.arc(x, y + hover + s * 0.12, s * 0.2, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  if (alert > 0.65) text(ctx, '!', x, y + hover - s * 1.45, 22, C.danger, 'center', 900);
}

function drawPlayer(ctx, run, v, now) {
  const p = run.player, cell = v.cell;
  const x = v.ox + p.x * cell, y = v.oy + p.y * cell;
  const blink = p.invuln > 0 && Math.floor(now * 12) % 2 === 0;
  ctx.globalAlpha = blink ? 0.35 : 1;
  // Shadow + lantern pool underfoot.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(x, y + cell * 0.34, cell * 0.3, cell * 0.11, 0, 0, 7); ctx.fill();
  const bob = Math.abs(Math.sin(p.walk)) * cell * 0.045;
  const s = cell * 0.36;
  // Cloak.
  const grad = ctx.createLinearGradient(x, y - s, x, y + s * 1.15);
  grad.addColorStop(0, '#ffb35c'); grad.addColorStop(0.55, '#e86a2a'); grad.addColorStop(1, '#9c3d12');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x, y - s * 1.02 - bob);
  ctx.quadraticCurveTo(x + s * 0.92, y - s * 0.25 - bob, x + s * 0.78, y + s * 1.05);
  ctx.quadraticCurveTo(x, y + s * 0.82, x - s * 0.78, y + s * 1.05);
  ctx.quadraticCurveTo(x - s * 0.92, y - s * 0.25 - bob, x, y - s * 1.02 - bob);
  ctx.fill();
  ctx.strokeStyle = '#5c2408'; ctx.lineWidth = 2; ctx.stroke();
  // Hood + face.
  ctx.fillStyle = '#7a2f0e';
  ctx.beginPath(); ctx.arc(x, y - s * 0.62 - bob, s * 0.52, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffd9b0';
  ctx.beginPath(); ctx.arc(x + p.face * s * 0.08, y - s * 0.56 - bob, s * 0.36, 0, 7); ctx.fill();
  ctx.fillStyle = '#33200f';
  for (const dx of [-0.14, 0.14]) {
    ctx.beginPath(); ctx.arc(x + p.face * s * 0.08 + dx * s, y - s * 0.6 - bob, s * 0.055, 0, 7); ctx.fill();
  }
  ctx.strokeStyle = '#a05a2c'; ctx.lineWidth = 2; ctx.beginPath();
  ctx.arc(x + p.face * s * 0.08, y - s * 0.44 - bob, s * 0.14, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  // Scarf + belt.
  ctx.fillStyle = '#4be1c3';
  rr(ctx, x - s * 0.42, y - s * 0.22 - bob, s * 0.84, s * 0.24, s * 0.1); ctx.fill();
  ctx.fillStyle = '#4a2a10'; ctx.fillRect(x - s * 0.55, y + s * 0.42, s * 1.1, s * 0.16);
  ctx.fillStyle = C.gold; ctx.fillRect(x - s * 0.13, y + s * 0.42, s * 0.26, s * 0.16);
  // Lantern in the leading hand.
  const lx = x + p.face * s * 1.05, ly = y + s * 0.28 + Math.sin(p.walk * 2) * 2;
  const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, cell * 0.85);
  glow.addColorStop(0, 'rgba(255,190,90,0.75)'); glow.addColorStop(1, 'rgba(255,140,40,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(lx, ly, cell * 0.85, 0, 7); ctx.fill();
  ctx.strokeStyle = '#3a2a12'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x + p.face * s * 0.55, y + s * 0.1); ctx.lineTo(lx, ly - s * 0.34); ctx.stroke();
  ctx.fillStyle = '#2c1e0c'; rr(ctx, lx - s * 0.26, ly - s * 0.36, s * 0.52, s * 0.68, 4); ctx.fill();
  ctx.fillStyle = '#ffcf7d'; rr(ctx, lx - s * 0.17, ly - s * 0.26, s * 0.34, s * 0.48, 3); ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath(); ctx.arc(lx, ly, s * 0.11 + Math.sin(now * 11) * 1.2, 0, 7); ctx.fill();
  if (p.keysHeld > 0) text(ctx, '🗝', x - p.face * s * 0.95, y - s * 0.5, 20, C.key, 'center');
  ctx.globalAlpha = 1;
}

function drawDarkness(ctx, W, H, run, v, now) {
  const p = run.player;
  const x = v.ox + p.x * v.cell, y = v.oy + p.y * v.cell;
  const flicker = 1 + Math.sin(now * 9.3) * 0.02 + Math.sin(now * 23.7) * 0.012;
  const r = LANTERN_RADIUS * v.cell * flicker;
  const grad = ctx.createRadialGradient(x, y, r * 0.32, x, y, r);
  const deep = run.mode === 'title' ? 0.22 : 0.58;
  grad.addColorStop(0, 'rgba(5,7,18,0)');
  grad.addColorStop(0.72, `rgba(5,7,18,${deep * 0.45})`);
  grad.addColorStop(1, `rgba(3,4,12,${deep})`);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, v.playW, H);
  // Warm tint inside the lantern pool.
  const warm = ctx.createRadialGradient(x, y, 4, x, y, r * 0.62);
  warm.addColorStop(0, 'rgba(255,170,80,0.14)'); warm.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = warm; ctx.fillRect(0, 0, v.playW, H);
}

// ---- Side panel: timer, score, steps, hearts, the filling map, objective ----
function drawPanel(ctx, W, H, run, v, now) {
  const x = v.panelX, w = v.panelW;
  ctx.fillStyle = C.panel; ctx.fillRect(x, 0, w, H);
  ctx.strokeStyle = C.panelEdge; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x + 1, 0); ctx.lineTo(x + 1, H); ctx.stroke();
  const pad = 18, ix = x + pad, iw = w - pad * 2;
  let y = 30;
  text(ctx, '🗝  EMBER LABYRINTH', ix, y, 19, C.gold, 'left', 900, SERIF); y += 30;
  text(ctx, `LEVEL ${run.levelIdx + 1}/${LEVELS.length} · ${run.spec.name}`, ix, y, 14.5, C.ink, 'left', 800); y += 22;
  // Level pips.
  for (let i = 0; i < LEVELS.length; i++) {
    ctx.fillStyle = i < run.levelIdx ? C.portal : i === run.levelIdx ? C.gold : '#2c3358';
    rr(ctx, ix + i * 34, y - 4, 28, 8, 4); ctx.fill();
  }
  y += 26;
  const stat = (label, value, colour = C.ink) => {
    text(ctx, label, ix, y, 12.5, C.dim, 'left', 800);
    text(ctx, value, ix + iw, y, 21, colour, 'right', 900);
    y += 32;
  };
  stat('⏱  TIME', `${formatTime(run.time)}  / par ${formatTime(run.spec.par)}`,
    run.time <= run.spec.par ? C.portal : C.gold);
  stat('★  SCORE', run.score.toLocaleString('en-US'), C.gold);
  stat('👣  STEPS', String(run.steps));
  stat('◆  GEMS', `${run.gemsGot} / ${run.gems.length}`, C.gem);
  stat('🗝  EMBER KEY', run.player.keysHeld > 0 ? 'IN HAND' : run.doors.every((d) => d.open) ? 'GATE OPEN' : 'NOT FOUND',
    run.player.keysHeld > 0 ? C.key : C.dim);
  // Hearts.
  text(ctx, '♥  HEARTS', ix, y, 12.5, C.dim, 'left', 800);
  for (let i = 0; i < 3; i++)
    text(ctx, '♥', ix + iw - 52 + i * 26, y, 24, i < run.hearts ? C.danger : '#333a5e', 'center', 900);
  y += 36;

  // The map that fills as you go.
  text(ctx, 'MAP — inks in as you walk  (TAB: enlarge)', ix, y, 12, C.dim, 'left', 800); y += 14;
  const mapH = Math.min(iw * run.maze.h / run.maze.w, H - y - 196);
  drawMinimap(ctx, run, ix, y, iw, Math.max(90, mapH), now);
  y += Math.max(90, mapH) + 16;

  ctx.fillStyle = 'rgba(255,200,87,0.1)';
  rr(ctx, ix, y, iw, 68, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,200,87,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, 'OBJECTIVE', ix + 12, y + 15, 11, C.gold, 'left', 900);
  wrapText(ctx, run.objective, ix + 12, y + 36, iw - 24, 14.5, C.ink);
  y += 80;
  text(ctx, 'WASD / arrows · click a corridor to walk', ix, y, 12.5, C.dim); y += 19;
  text(ctx, 'P pause · R restart · M sound on/off', ix, y, 12.5, C.dim);
}

function wrapText(ctx, str, x, y, maxW, size, colour) {
  ctx.font = `700 ${size}px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  const words = str.split(' '); let line = '', ly = y;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxW && line) {
      ctx.fillText(line, x, ly); ly += size + 3; line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) ctx.fillText(line, x, ly);
}

export function drawMinimap(ctx, run, x, y, w, h, now) {
  const maze = run.maze;
  const cw = w / maze.w, ch = h / maze.h, s = Math.min(cw, ch);
  const ox = x + (w - s * maze.w) / 2, oy = y + (h - s * maze.h) / 2;
  ctx.fillStyle = '#0a0d1d'; rr(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = C.panelEdge; ctx.lineWidth = 1.5; ctx.stroke();
  for (let gy = 0; gy < maze.h; gy++) for (let gx = 0; gx < maze.w; gx++) {
    if (!run.explored.has(cellKey(gx, gy))) continue;
    ctx.fillStyle = '#39406b';
    ctx.fillRect(ox + gx * s + 0.5, oy + gy * s + 0.5, s - 1, s - 1);
  }
  // Walls of explored cells.
  ctx.strokeStyle = '#aab4e8'; ctx.lineWidth = Math.max(1.2, s * 0.14); ctx.lineCap = 'round';
  ctx.beginPath();
  for (let gy = 0; gy < maze.h; gy++) for (let gx = 0; gx < maze.w; gx++) {
    if (!run.explored.has(cellKey(gx, gy))) continue;
    const c = maze.at(gx, gy), X = ox + gx * s, Y = oy + gy * s;
    if (c.n) { ctx.moveTo(X, Y); ctx.lineTo(X + s, Y); }
    if (c.w) { ctx.moveTo(X, Y); ctx.lineTo(X, Y + s); }
    if (gx === maze.w - 1 && c.e) { ctx.moveTo(X + s, Y); ctx.lineTo(X + s, Y + s); }
    if (gy === maze.h - 1 && c.s) { ctx.moveTo(X, Y + s); ctx.lineTo(X + s, Y + s); }
  }
  ctx.stroke();
  const dot = (cx, cy, colour, r) => {
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(ox + (cx + 0.5) * s, oy + (cy + 0.5) * s, r, 0, 7); ctx.fill();
  };
  for (const d of run.doors) if (!d.open) dot((d.x1 + d.x2) / 2, (d.y1 + d.y2) / 2, C.ember, Math.max(3, s * 0.3));
  for (const k of run.keys) if (!k.taken && run.explored.has(cellKey(k.x, k.y))) dot(k.x, k.y, C.key, Math.max(3, s * 0.32));
  for (const g of run.gems) if (!g.taken && run.explored.has(cellKey(g.x, g.y))) dot(g.x, g.y, C.gem, Math.max(2, s * 0.2));
  // Exit: always charted as the prize, pulsing green.
  const ex = ox + (run.exit.x + 0.5) * s, ey = oy + (run.exit.y + 0.5) * s;
  ctx.fillStyle = C.portal;
  ctx.beginPath(); ctx.arc(ex, ey, Math.max(4, s * 0.36) * (1 + 0.18 * Math.sin(now * 4)), 0, 7); ctx.fill();
  ctx.strokeStyle = '#eafff1'; ctx.lineWidth = 1.6; ctx.stroke();
  text(ctx, 'EXIT', ex - Math.max(8, s * 0.55), Math.max(y + 10, ey), 10, '#a9ffc6', 'right', 900);
  // Wraiths only show when close — the map is honest, not omniscient.
  for (const sn of run.sentinels) {
    if (Math.hypot(sn.x - run.player.x, sn.y - run.player.y) < 5)
      dot(Math.floor(sn.x), Math.floor(sn.y), C.wraith, Math.max(3, s * 0.3));
  }
  const pxp = ox + run.player.x * s, pyp = oy + run.player.y * s;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(pxp, pyp, Math.max(3.5, s * 0.34), 0, 7); ctx.fill();
  ctx.strokeStyle = C.ember; ctx.lineWidth = 2.4; ctx.stroke();
  const pct = Math.round(100 * run.explored.size / (maze.w * maze.h));
  text(ctx, `${pct}% charted`, x + w - 8, y + h - 11, 11, C.dim, 'right', 800);
}

function drawToast(ctx, v, H, run) {
  ctx.font = `800 19px ${FONT}`;
  const w = ctx.measureText(run.message).width + 44;
  const x = (v.playW - w) / 2, y = H - 64;
  ctx.globalAlpha = Math.min(1, run.messageT);
  ctx.fillStyle = 'rgba(10,13,29,0.88)'; rr(ctx, x, y, w, 42, 21); ctx.fill();
  ctx.strokeStyle = C.gold; ctx.lineWidth = 1.8; ctx.stroke();
  text(ctx, run.message, v.playW / 2, y + 22, 19, C.ink, 'center', 800);
  ctx.globalAlpha = 1;
}

function overlay(ctx, v, H, w, h) {
  ctx.fillStyle = 'rgba(5,7,18,0.34)'; ctx.fillRect(0, 0, v.playW, H);
  const x = (v.playW - w) / 2, y = (H - h) / 2;
  ctx.fillStyle = 'rgba(16,20,40,0.93)'; rr(ctx, x, y, w, h, 22); ctx.fill();
  ctx.strokeStyle = C.gold; ctx.lineWidth = 2.5; ctx.stroke();
  return { x, y, cx: v.playW / 2 };
}

function drawTitle(ctx, v, H, run, now) {
  const { cx, y } = overlay(ctx, v, H, Math.min(640, v.playW - 60), 470);
  let ty = y + 58;
  drawKey(ctx, cx, ty - 6, 92, now); ty += 58;
  text(ctx, 'LABYRINTH OF', cx, ty, 30, C.dim, 'center', 800, SERIF); ty += 52;
  text(ctx, 'THE EMBER KEY', cx, ty, 54, C.gold, 'center', 900, SERIF); ty += 44;
  text(ctx, 'Five shifting mazes. One lantern. Wraiths in the dark.', cx, ty, 17, C.ink, 'center', 600); ty += 40;
  const lines = [
    '🗝  Find the Ember Key, unlock the gate, reach the EXIT portal',
    '◆  Gems are worth 100 — dead ends pay, if you dare',
    '👻  Wraiths hunt by lantern-light: a touch costs a heart',
    '🗺  Your map inks in as you walk — TAB to study it',
  ];
  for (const line of lines) { text(ctx, line, cx, ty, 16.5, '#cdd4f5', 'center', 600); ty += 30; }
  ty += 14;
  const pulse = 1 + 0.03 * Math.sin(now * 4);
  ctx.save(); ctx.translate(cx, ty); ctx.scale(pulse, pulse);
  ctx.fillStyle = C.ember; rr(ctx, -170, -27, 340, 54, 27); ctx.fill();
  text(ctx, '▶  PRESS ENTER / CLICK TO ENTER', 0, 1, 18, '#fff7ea', 'center', 900);
  ctx.restore(); ty += 52;
  text(ctx, 'WASD / arrows or click a corridor · P pause · R restart', cx, ty, 14, C.dim, 'center', 600);
}

function drawPause(ctx, v, H) {
  const { cx, y } = overlay(ctx, v, H, 420, 240);
  text(ctx, '⏸  PAUSED', cx, y + 70, 40, C.gold, 'center', 900, SERIF);
  text(ctx, 'The wraiths wait. For now.', cx, y + 118, 17, C.ink, 'center', 600);
  text(ctx, 'P / ENTER to resume · R to restart the run', cx, y + 168, 15, C.dim, 'center', 700);
}

function drawComplete(ctx, v, H, run) {
  const r = run.levelResult;
  const { cx, y } = overlay(ctx, v, H, Math.min(560, v.playW - 60), 480);
  let ty = y + 56;
  text(ctx, run.mode === 'won' ? '🏆  LABYRINTH MASTERED!' : `✦  LEVEL ${r.level} CLEAR!`, cx, ty, 38, C.portal, 'center', 900, SERIF);
  ty += 42;
  text(ctx, r.name, cx, ty, 18, C.dim, 'center', 700, SERIF); ty += 30;
  // Grade medallion.
  ctx.fillStyle = r.grade === 'S' ? C.gold : '#39406b';
  ctx.beginPath(); ctx.arc(cx, ty + 34, 38, 0, 7); ctx.fill();
  ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, r.grade, cx, ty + 36, 44, r.grade === 'S' ? '#5c3a04' : C.ink, 'center', 900, SERIF);
  ty += 96;
  const rows = [
    ['⏱  Time', `${formatTime(r.time)}  (par ${formatTime(r.par)})`],
    ['👣  Steps', String(r.steps)],
    ['◆  Gems', `${r.gems} / ${r.gemsTotal}${r.gemBonus ? '  — flawless sweep +300' : ''}`],
    ['♥  Hearts left', '♥'.repeat(r.hearts) || '—'],
    ['★  Level score', `+${r.gained.toLocaleString('en-US')}${r.timeBonus ? `  (speed bonus +${r.timeBonus})` : ''}`],
    ['★  Total score', r.score.toLocaleString('en-US')],
  ];
  for (const [label, value] of rows) {
    text(ctx, label, cx - 210, ty, 17, C.dim, 'left', 700);
    text(ctx, value, cx + 210, ty, 17, C.ink, 'right', 800);
    ty += 32;
  }
  ty += 12;
  ctx.fillStyle = C.ember; rr(ctx, cx - 190, ty - 26, 380, 52, 26); ctx.fill();
  text(ctx, run.mode === 'won' ? '▶  ENTER — NEW LABYRINTH' : `▶  ENTER — LEVEL ${r.level + 1} AWAITS`, cx, ty + 1, 18, '#fff7ea', 'center', 900);
}

function drawGameOver(ctx, v, H, run) {
  const { cx, y } = overlay(ctx, v, H, 500, 360);
  let ty = y + 72;
  text(ctx, '👻  THE WRAITHS WIN', cx, ty, 38, C.danger, 'center', 900, SERIF); ty += 52;
  text(ctx, `You fell in ${run.spec.name}, level ${run.levelIdx + 1} of ${LEVELS.length}.`, cx, ty, 17, C.ink, 'center', 600); ty += 44;
  text(ctx, `★ Score ${run.score.toLocaleString('en-US')}    ⏱ ${formatTime(run.totalTime)}    👣 ${run.totalSteps} steps`, cx, ty, 17, C.gold, 'center', 800); ty += 58;
  ctx.fillStyle = C.ember; rr(ctx, cx - 170, ty - 26, 340, 52, 26); ctx.fill();
  text(ctx, '▶  ENTER — TRY A NEW MAZE', cx, ty + 1, 18, '#fff7ea', 'center', 900);
}

function drawBigMap(ctx, W, H, run) {
  ctx.fillStyle = 'rgba(5,7,18,0.82)'; ctx.fillRect(0, 0, W, H);
  const w = Math.min(W - 160, (H - 170) * run.maze.w / run.maze.h);
  const h = w * run.maze.h / run.maze.w;
  text(ctx, `🗺  ${run.spec.name} — charted by lantern-light`, W / 2, 52, 26, C.gold, 'center', 900, SERIF);
  drawMinimap(ctx, run, (W - w) / 2, 86, w, h, 0);
  text(ctx, 'Press TAB again to return to the maze', W / 2, 86 + h + 34, 16, C.dim, 'center', 700);
}
