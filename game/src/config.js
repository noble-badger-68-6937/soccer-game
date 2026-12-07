// Sunset Strikers — every tuning number, colour and name in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The pitch: x 90-1190, y 110-610. Goals sit on the left and right ends. */
export const PITCH = { x: 90, y: 110, w: 1100, h: 500 };

/** A goal mouth is 150 px tall (y 285-435); the net is 26 px deep behind the line. */
export const GOAL = { mouthTop: 285, mouthBottom: 435, centreY: 360, depth: 26, postR: 5 };

/** Ninety match-minutes in ninety real seconds: one real second is one match minute. */
export const MATCH_SECONDS = 90;

/** How long the GOAL! banner and the scorer's celebration last. */
export const CELEBRATE_SECONDS = 2.5;

export const PLAYER = {
  radius: 13,
  /** Base running speed, px/s. */
  speed: 232,
  /** Sprint speed while stamina lasts. */
  sprint: 322,
  /** The carrier moves at this fraction of their speed while dribbling. */
  dribble: 0.88,
  /** Speed of a player run by the AI rather than the human. */
  aiSpeed: 216,
  /** How fast a goalkeeper shuffles along the line. */
  gkSpeed: 250,
  /** How fast a goalkeeper dives at a shot. */
  gkDive: 300,
  /** A tackle lands within this range of the carrier (checked at +6). */
  tackleRange: 30,
  tackleCheck: 36,
  /** Seconds before the same player may tackle again. */
  tackleCooldown: 0.8,
  /** A slow, low ball within this range is trapped. */
  pickupRange: 21,
  /** Stamina drained per sprinting second, and regained per resting second. */
  staminaDrain: 30,
  staminaRegen: 16,
};

export const BALL = {
  radius: 7,
  /** Exponential drag per second: rolling on the grass, and in the air. */
  groundFriction: 1.45,
  airFriction: 0.22,
  /** Downward pull on a ball in the air, px/s^2. */
  gravity: 980,
  /** How much vertical speed survives a bounce. */
  bounce: 0.45,
  /** A pass travels at clamp(distance * 2.1, 380, 640) px/s. */
  passMin: 380,
  passMax: 640,
  /** A shot leaves the foot at 860 px/s. */
  shotSpeed: 860,
  /** A shot rises with this much initial vertical speed, px/s. */
  shotRiseMin: 180,
  shotRiseMax: 300,
  /** How fast a tackled ball is poked loose, px/s. */
  tacklePoke: 330,
};

/** Skin tones, cycled across the ten players. */
export const SKINS = ['#f2c9a0', '#e8b07e', '#c68642', '#8d5524', '#5c3a21'];

export const TEAMS = [
  {
    name: 'Sunset Strikers',
    short: 'SUNSET STRIKERS',
    shirt: '#ff7a3c',
    trim: '#fff3e0',
    shorts: '#ffffff',
    players: [
      { num: 1, name: 'Kip Marlowe', role: 'GK' },
      { num: 4, name: 'Dario Flint', role: 'DF' },
      { num: 7, name: 'Marlon Voss', role: 'MF' },
      { num: 9, name: 'Tess Okafor', role: 'FW' },
      { num: 11, name: 'Juno Park', role: 'FW' },
    ],
  },
  {
    name: 'Harbour Blues',
    short: 'HARBOUR BLUES',
    shirt: '#2f6fd0',
    trim: '#dbeafe',
    shorts: '#101828',
    players: [
      { num: 1, name: 'Bram Sutter', role: 'GK' },
      { num: 3, name: 'Nils Adeyemi', role: 'DF' },
      { num: 6, name: 'Petra Lind', role: 'DF' },
      { num: 8, name: 'Olu Femi', role: 'MF' },
      { num: 10, name: 'Kasper Wren', role: 'FW' },
    ],
  },
];

/**
 * Kickoff anchors, home attacks right: GK, DF, DF, MF, FW. The away team
 * mirrors them (x -> 1280 - x). The roster order maps onto these spots, so
 * Marlon Voss (MF) starts at the second DF anchor.
 */
export const FORMATION = [
  { x: 132, y: 360 },
  { x: 370, y: 220 },
  { x: 370, y: 500 },
  { x: 600, y: 360 },
  { x: 760, y: 360 },
];

export const PALETTE = {
  backdrop: '#0c1f14',
  stands: '#14301f',
  tier: '#0f2a18',
  stripeA: '#3f9e4d',
  stripeB: '#379147',
  line: '#f5f5f0',
  panel: 'rgba(8, 14, 10, 0.88)',
  gold: '#d4af37',
  goldBright: '#e8c15a',
  text: '#f2f2e8',
  muted: '#9aa5a0',
  hint: '#8fa396',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const DISPLAY_FONT = '"Arial Black", "Segoe UI", system-ui, sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-strikers.best';
