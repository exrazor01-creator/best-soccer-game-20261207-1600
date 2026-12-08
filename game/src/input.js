// Keyboard and pointer input. Held keys give movement and sprint; one-shot
// presses (pass, shoot, confirm, pause, mute, restart) are queued as bit
// flags and taken once by the loop, so a press between two frames is never
// lost or counted twice. The mouse aims too: a click shoots toward the
// pointer, and holding the button steers the active player toward it.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;
export const ACTION_PASS = 16;
export const ACTION_SHOOT = 32;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const PASS = new Set(['Space']);
const SHOOT = new Set(['KeyX', 'KeyZ']);
const CONFIRM = new Set(['Enter', 'NumpadEnter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const RESTART = new Set(['KeyR']);
const DIFF_KEYS = { Digit1: 'amateur', Digit2: 'pro', Digit3: 'legend' };

export function createInput(canvas) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let sprint = false;
  let actions = 0;
  let pointerX = null;
  let pointerY = null;
  let pointerDown = false;
  let pointerActive = false;
  let difficultyPick = null;

  function press(code) {
    if (PASS.has(code)) actions |= ACTION_PASS;
    else if (SHOOT.has(code)) actions |= ACTION_SHOOT;
    else if (CONFIRM.has(code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(code)) actions |= ACTION_PAUSE;
    else if (MUTE.has(code)) actions |= ACTION_MUTE;
    else if (RESTART.has(code)) actions |= ACTION_RESTART;
    else if (DIFF_KEYS[code]) difficultyPick = DIFF_KEYS[code];
  }

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (SPRINT.has(event.code)) sprint = true;
    else press(event.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (SPRINT.has(event.code)) sprint = false;
  });
  window.addEventListener('blur', () => {
    left = right = up = down = sprint = false;
    pointerDown = false;
  });

  function pointerPos(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  canvas.addEventListener('pointerdown', (event) => {
    const p = pointerPos(event);
    pointerX = p.x;
    pointerY = p.y;
    pointerDown = true;
    pointerActive = true;
    actions |= ACTION_SHOOT;
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!pointerDown) return;
    const p = pointerPos(event);
    pointerX = p.x;
    pointerY = p.y;
  });
  window.addEventListener('pointerup', () => {
    pointerDown = false;
  });

  return {
    /** Held movement as a unit vector (or 0,0) plus whether sprint is held. */
    move() {
      const x = (right ? 1 : 0) - (left ? 1 : 0);
      const y = (down ? 1 : 0) - (up ? 1 : 0);
      const len = Math.hypot(x, y);
      return { x: len > 0 ? x / len : 0, y: len > 0 ? y / len : 0, sprint };
    },
    pointer() {
      return pointerActive ? { x: pointerX, y: pointerY, down: pointerDown } : null;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeDifficulty() {
      const pick = difficultyPick;
      difficultyPick = null;
      return pick;
    },
    /** True while the pointer button is held (mouse steering). */
    pointerHeld() {
      return pointerDown && pointerX !== null;
    },
  };
}
