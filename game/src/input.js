// Keyboard and pointer input. Held keys give a steering vector; one-shot
// presses (pass, shoot, tackle, start, pause, restart, mute) are queued as
// flags and taken once by the loop, so a press between two frames is never
// lost and never counted twice.

import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const PASS = new Set(['Space']);
const SHOOT = new Set(['KeyK']);
const TACKLE = new Set(['KeyX']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let ballActions = { pass: false, shoot: false, tackle: false, aimX: null, aimY: null };
  let aim = null;

  /** A pointer position in field coordinates (the canvas is 1280x720 logical). */
  function toField(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * FIELD.width,
      y: ((event.clientY - rect.top) / rect.height) * FIELD.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code) || RIGHT.has(event.code) || UP.has(event.code) || DOWN.has(event.code)) {
      held.add(event.code);
      event.preventDefault();
    } else if (PASS.has(event.code)) {
      if (!event.repeat) ballActions.pass = true;
      event.preventDefault();
    } else if (SHOOT.has(event.code)) {
      if (!event.repeat) ballActions.shoot = true;
    } else if (TACKLE.has(event.code)) {
      if (!event.repeat) ballActions.tackle = true;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else {
      return;
    }
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
  });
  // A click shoots toward the clicked point — and also starts the game.
  canvas.addEventListener('pointerdown', (event) => {
    const point = toField(event);
    ballActions.shoot = true;
    ballActions.aimX = point.x;
    ballActions.aimY = point.y;
    actions |= ACTION_CONFIRM;
  });
  canvas.addEventListener('pointermove', (event) => {
    aim = toField(event);
  });

  return {
    /** Steering: mx/my in [-1, 1], sprint while Shift is held. */
    move() {
      let mx = (held.has('ArrowRight') || held.has('KeyD') ? 1 : 0) - (held.has('ArrowLeft') || held.has('KeyA') ? 1 : 0);
      let my = (held.has('ArrowDown') || held.has('KeyS') ? 1 : 0) - (held.has('ArrowUp') || held.has('KeyW') ? 1 : 0);
      const len = Math.hypot(mx, my);
      if (len > 1) {
        mx /= len;
        my /= len;
      }
      return { mx, my, sprint: held.has('ShiftLeft') || held.has('ShiftRight') };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The ball actions since the last call: pass, shoot, tackle, aim point. */
    takeBallActions() {
      const taken = ballActions;
      ballActions = { pass: false, shoot: false, tackle: false, aimX: null, aimY: null };
      return taken;
    },
    /** The mouse point in field coordinates, or null before the first move. */
    aimPoint() {
      return aim;
    },
  };
}
