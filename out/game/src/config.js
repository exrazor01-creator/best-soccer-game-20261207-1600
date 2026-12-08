// Every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** The pitch rectangle inside the stands. Goals sit on its left/right edges. */
export const PITCH = { x: 88, y: 96, w: 1104, h: 528 };
export const GOAL = { half: 46, depth: 26, post: 5 };
export const BALL_R = 9;

export const PLAYER = {
  radius: 13,
  walk: 235,
  sprint: 330,
  accel: 1500,
  friction: 5.2,
  kickPower: 620,
  shootPower: 880,
  passPower: 520,
  staminaMax: 100,
  sprintDrain: 26,
  staminaRegen: 15,
  tiredAt: 25,
};

/** A half lasts this many real seconds; the clock shows it as 45:00. */
export const HALF_SECONDS = 100;
export const EXTRA_SECONDS = 40;
export const PENALTY_ROUNDS = 5;

/** Difficulty presets picked on the title screen. */
export const DIFFICULTY = {
  amateur: { label: 'Amateur', aiSpeed: 0.82, aiReact: 0.55, aiShoot: 0.34, gk: 0.72 },
  pro: { label: 'Pro', aiSpeed: 0.95, aiReact: 0.8, aiShoot: 0.5, gk: 0.88 },
  legend: { label: 'Legend', aiSpeed: 1.06, aiReact: 1.0, aiShoot: 0.66, gk: 1.0 },
};

export const TEAMS = [
  {
    name: 'Ember Falcons',
    short: 'EMB',
    shirt: '#e5484d',
    shirtDark: '#a92e33',
    shorts: '#f5f0e6',
    socks: '#e5484d',
    skin: ['#f1c27d', '#c68642', '#8d5524', '#ffdbac'],
    accent: '#ffb703',
  },
  {
    name: 'Azure Sharks',
    short: 'AZU',
    shirt: '#2f6fd6',
    shirtDark: '#1d4a94',
    shorts: '#101820',
    socks: '#2f6fd6',
    skin: ['#f1c27d', '#c68642', '#8d5524', '#ffdbac'],
    accent: '#7dd3fc',
  },
];

export const PALETTE = {
  backdrop: '#0c1a12',
  standA: '#1d2b22',
  standB: '#243528',
  grassA: '#3f9e4d',
  grassB: '#379144',
  line: 'rgba(255,255,255,0.85)',
  lineSoft: 'rgba(255,255,255,0.35)',
  panel: 'rgba(10, 18, 13, 0.82)',
  text: '#f4f7f2',
  muted: '#a8b8a9',
  gold: '#ffb703',
  shadow: 'rgba(0,0,0,0.28)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'ember-cup.best';
