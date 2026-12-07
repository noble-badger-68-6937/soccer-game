// The autopilot: drives the controlled home player for the screenshot
// staging and the self-test. Never used by the live game.
//
// With the ball it dribbles at the goal, veering around the nearest
// defender, shooting inside 250 px (no aim point, so the far-corner rule
// applies) and passing when pressed. Against the ball it presses the
// carrier — tackling inside 30 px — or chases a loose ball, sprinting
// when far away.

import { GOAL } from './config.js';
import { attackGoalX } from './world.js';

function steer(drive, me, tx, ty, sprint) {
  const dx = tx - me.x;
  const dy = ty - me.y;
  const d = Math.hypot(dx, dy);
  if (d < 8) {
    drive.mx = 0;
    drive.my = 0;
    drive.sprint = false;
    return d;
  }
  drive.mx = dx / d;
  drive.my = dy / d;
  drive.sprint = sprint;
  return d;
}

export function autopilotInput(state, random) {
  const drive = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, tackle: false, aimX: null, aimY: null };
  const me = state.players[state.controlledIndex];
  if (!me) return drive;
  const ball = state.ball;
  const carrier = ball.owner;
  const goalX = attackGoalX(0);

  if (carrier === me) {
    // Dribble at a point just in front of the goal, veering around the
    // nearest defender. The point is inside the pitch: running onto the
    // goal line itself would leave the carrier shooting from behind it.
    let tx = goalX - 80;
    let ty = GOAL.centreY;
    let nearest = null;
    let nd = Infinity;
    for (const p of state.players) {
      if (p.team !== 1) continue;
      const d = Math.hypot(p.x - me.x, p.y - me.y);
      if (d < nd) {
        nd = d;
        nearest = p;
      }
    }
    const dx = goalX - me.x;
    const dy = GOAL.centreY - me.y;
    const gd = Math.hypot(dx, dy) || 1;
    if (nearest && nd < 100) {
      const cross = (dx / gd) * (nearest.y - me.y) - (dy / gd) * (nearest.x - me.x);
      const veer = cross > 0 ? -1 : 1;
      tx += (-dy / gd) * 80 * veer;
      ty += (dx / gd) * 80 * veer;
    }
    steer(drive, me, tx, ty, gd > 150);
    if (gd < 250 && me.x < goalX - 30) drive.shoot = true;
    if (nd < 40 && random() < 0.1) drive.pass = true;
  } else if (carrier && carrier.team === 0) {
    // A teammate has it: push up to support.
    steer(drive, me, me.anchorX + 70, me.anchorY, false);
  } else if (carrier) {
    // Press the away carrier; tackle when close.
    const d = steer(drive, me, carrier.x, carrier.y, Math.hypot(carrier.x - me.x, carrier.y - me.y) > 150);
    if (d < 30) drive.tackle = true;
  } else {
    // Chase a loose ball.
    steer(drive, me, ball.x, ball.y, Math.hypot(ball.x - me.x, ball.y - me.y) > 150);
  }
  return drive;
}
