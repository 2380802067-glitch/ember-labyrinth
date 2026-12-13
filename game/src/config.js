// Labyrinth of the Ember Key — level table and palette. One clear job: the numbers
// every other module reads, so a level is tuned here and nowhere else.

export const LEVELS = [
  { name: 'The Sunken Gate',  w: 13, h: 9,  sentinels: 1, gems: 5,  doors: 1, par: 75,  braid: 0.10 },
  { name: 'Hall of Echoes',   w: 15, h: 11, sentinels: 2, gems: 7,  doors: 1, par: 110, braid: 0.12 },
  { name: 'The Twin Locks',   w: 17, h: 11, sentinels: 2, gems: 8,  doors: 2, par: 150, braid: 0.12 },
  { name: 'Wraith Warren',    w: 19, h: 13, sentinels: 3, gems: 10, doors: 2, par: 190, braid: 0.14 },
  { name: 'Heart of the Deep',w: 23, h: 15, sentinels: 4, gems: 12, doors: 2, par: 260, braid: 0.14 },
];

export const PLAYER_SPEED = 4.35;      // cells per second
export const PLAYER_RADIUS = 0.30;     // cells
export const SENTINEL_SPEED = 2.05;    // + 0.16 per level
export const LANTERN_RADIUS = 4.6;     // cells of clear sight
export const MAP_RADIUS = 3.4;         // cells the map inks in around you
export const SCORE = { gem: 100, key: 150, door: 250, level: 500, heart: 200 };

export const PALETTE = {
  bg: '#0b0e1a', floorA: '#2b3157', floorB: '#232947', floorEdge: '#171b2e',
  wallTop: '#68719e', wallFace: '#414a78', wallDark: '#262c4e', wallLine: '#12162b',
  gold: '#ffc857', ember: '#ff8c42', gem: '#4be1c3', key: '#ffd166',
  portal: '#7bf1a8', wraith: '#b388ff', danger: '#ff5d73', ink: '#eef1ff',
  dim: '#9aa3c7', panel: '#12162b', panelEdge: '#2c3358',
};

export function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
