// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.
// The pitch sits inside a ring of stands; the two goals stand on its left and right ends.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The pitch, in field coordinates. Goals stand on its left (home defends) and right ends. */
export const PITCH = { x: 90, y: 110, width: 1100, height: 500 };

/** The goal mouth, centred on the pitch's middle line; the net is GOAL_DEPTH deep. */
export const GOAL = { mouth: 150, depth: 26, post: 5 };

/** A match lasts 90 match-minutes, played in 90 real seconds: one second is one minute. */
export const MATCH_SECONDS = 90;

/** How long the GOAL! celebration lasts before the conceding team kicks off again. */
export const CELEBRATE_SECONDS = 2.5;

export const PLAYER = {
  radius: 13,
  speed: 232,
  sprintSpeed: 322,
  dribbleFactor: 0.88,
  aiSpeed: 216,
  gkSpeed: 250,
  gkDiveSpeed: 300,
  tackleRange: 30,
  tackleCooldown: 0.8,
  pickupRange: 21,
  staminaDrain: 30,
  staminaRegen: 16,
};

export const BALL = {
  radius: 7,
  friction: 1.45,
  airFriction: 0.22,
  gravity: 980,
  bounce: 0.45,
  passMin: 380,
  passMax: 640,
  shotSpeed: 860,
  shotRiseMin: 180,
  shotRiseMax: 300,
  tacklePoke: 330,
};

export const TEAMS = [
  {
    name: 'Sunset Strikers',
    short: 'SUN',
    shirt: '#ff7a3c',
    trim: '#fff3e0',
    shorts: '#ffffff',
    skin: ['#f2c89b', '#c98d5f', '#8a5a3b', '#f7d7b0', '#6e4426'],
    players: [
      { number: 1, name: 'Kip Marlowe', role: 'GK' },
      { number: 4, name: 'Dario Flint', role: 'DF' },
      { number: 7, name: 'Marlon Voss', role: 'MF' },
      { number: 9, name: 'Tess Okafor', role: 'FW' },
      { number: 11, name: 'Juno Park', role: 'FW' },
    ],
  },
  {
    name: 'Harbour Blues',
    short: 'HAR',
    shirt: '#2f6fd0',
    trim: '#dbeafe',
    shorts: '#101828',
    skin: ['#f2c89b', '#c98d5f', '#8a5a3b', '#f7d7b0', '#6e4426'],
    players: [
      { number: 1, name: 'Bram Sutter', role: 'GK' },
      { number: 3, name: 'Nils Adeyemi', role: 'DF' },
      { number: 6, name: 'Petra Lind', role: 'DF' },
      { number: 8, name: 'Olu Femi', role: 'MF' },
      { number: 10, name: 'Kasper Wren', role: 'FW' },
    ],
  },
];

/** Kickoff formation anchors, in field coordinates: home attacks the right goal. */
export const FORMATION = [
  [
    { x: 132, y: 360 },
    { x: 370, y: 220 },
    { x: 370, y: 500 },
    { x: 600, y: 360 },
    { x: 760, y: 360 },
  ],
  [
    { x: 1148, y: 360 },
    { x: 910, y: 220 },
    { x: 910, y: 500 },
    { x: 680, y: 360 },
    { x: 520, y: 360 },
  ],
];

export const PALETTE = {
  backdrop: '#0c1f14',
  stand: '#14261a',
  standEdge: '#1e3a28',
  grassA: '#3f9e4d',
  grassB: '#379147',
  grassEdge: '#2c7a3c',
  line: 'rgba(255,255,255,0.92)',
  lineSoft: 'rgba(255,255,255,0.55)',
  net: 'rgba(255,255,255,0.85)',
  post: '#f8fafc',
  ball: '#f8fafc',
  ballMark: '#1f2937',
  panel: 'rgba(10,18,12,0.88)',
  panelEdge: '#e8b64c',
  text: '#f4ead8',
  muted: '#b8c4ae',
  gold: '#e8b64c',
  good: '#7ddc8a',
  danger: '#e5534b',
  sky: '#ff9a5c',
  skyTop: '#2b3a67',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const DISPLAY_FONT = 'Georgia, "Times New Roman", serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-strikers.best';
