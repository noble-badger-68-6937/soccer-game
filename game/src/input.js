// Keyboard and pointer input. Held keys give a steering vector; one-shot presses (pass,
// shoot, tackle, pause, restart, mute, confirm) are queued as bit flags and taken once by
// the loop, so a press between two frames is never lost and never counted twice.
// A mouse click shoots toward the clicked point on the pitch (aim at the goal to score).

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const PASS = new Set(['Space']);
const SHOOT = new Set(['KeyK']);
const TACKLE = new Set(['KeyX']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false, sprint: false };
  let actions = 0;
  let passQueued = false;
  let shootQueued = false;
  let tackleQueued = false;
  let shootAt = null;

  function toField(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else if (SPRINT.has(event.code)) held.sprint = true;
    else if (PASS.has(event.code)) { if (!event.repeat) passQueued = true; }
    else if (SHOOT.has(event.code)) { if (!event.repeat) shootQueued = true; }
    else if (TACKLE.has(event.code)) { if (!event.repeat) tackleQueued = true; }
    else if (CONFIRM.has(event.code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (PAUSE.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (RESTART.has(event.code)) { if (!event.repeat) actions |= ACTION_RESTART; }
    else if (MUTE.has(event.code)) { if (!event.repeat) actions |= ACTION_MUTE; }
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
    else if (SPRINT.has(event.code)) held.sprint = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.up = false;
    held.down = false;
    held.left = false;
    held.right = false;
    held.sprint = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    const point = toField(event);
    shootAt = point;
    shootQueued = true;
    actions |= ACTION_CONFIRM;
  });
  canvas.addEventListener('pointermove', (event) => {
    shootAt = toField(event);
  });

  return {
    /** The steering vector for this frame: mx, my in -1..1, plus sprint held. */
    move() {
      return {
        mx: (held.right ? 1 : 0) - (held.left ? 1 : 0),
        my: (held.down ? 1 : 0) - (held.up ? 1 : 0),
        sprint: held.sprint,
      };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Pass / shoot / tackle edges since the last call, with the mouse aim point. */
    takeBallActions() {
      const taken = { pass: passQueued, shoot: shootQueued, tackle: tackleQueued, shootAt };
      passQueued = false;
      shootQueued = false;
      tackleQueued = false;
      return taken;
    },
    /** Where the mouse is pointing on the field right now (for the aim reticle). */
    aimPoint() {
      return shootAt;
    },
  };
}
