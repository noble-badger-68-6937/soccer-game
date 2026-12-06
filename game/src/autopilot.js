// A simple autopilot that plays the home team the way a decent player would: chase the
// ball, dribble at goal, pass when pressed, shoot in range. The screenshot scenes and the
// self-test both drive the real world through this, so every staged frame is a position a
// short game really reaches — never a hand-placed tableau.

import { PITCH } from './config.js';
import { attackGoalX } from './world.js';

const CENTRE_Y = PITCH.y + PITCH.height / 2;

/**
 * The input for the controlled home player this step: {mx, my, sprint, pass, shoot,
 * shootAt, tackle}. `state` is the world's state; `random` is the world's seeded random.
 */
export function autopilotInput(state, random) {
  const ball = state.ball;
  const controlled = state.players[state.controlledIndex];
  if (!controlled) return { mx: 0, my: 0, sprint: false, pass: false, shoot: false, shootAt: null, tackle: false };
  const input = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, shootAt: null, tackle: false };
  const goalX = attackGoalX(0);
  const dx = ball.x - controlled.x;
  const dy = ball.y - controlled.y;
  const distBall = Math.hypot(dx, dy);

  const steer = (tx, ty, sprint = false) => {
    const sx = tx - controlled.x;
    const sy = ty - controlled.y;
    const len = Math.hypot(sx, sy) || 1;
    input.mx = sx / len;
    input.my = sy / len;
    input.sprint = sprint;
  };

  if (ball.owner === controlled) {
    const distGoal = Math.hypot(goalX - controlled.x, CENTRE_Y - controlled.y);
    let nearestFoe = Infinity;
    for (const p of state.players) {
      if (p.team === 1 && p.role !== 'GK') nearestFoe = Math.min(nearestFoe, Math.hypot(p.x - controlled.x, p.y - controlled.y));
    }
    if (distGoal < 250) {
      // No aim point: shootBall aims at the corner farthest from the keeper.
      input.shoot = true;
      input.shootAt = null;
      return input;
    }
    if (nearestFoe < 40 && random() < 0.1) {
      input.pass = true;
      return input;
    }
    // Dribble at goal, veering around the nearest defender.
    let ty = CENTRE_Y;
    let closest = null;
    let closestD = Infinity;
    for (const p of state.players) {
      if (p.team !== 1 || p.role === 'GK') continue;
      const d = Math.hypot(p.x - controlled.x, p.y - controlled.y);
      if (d < closestD) { closestD = d; closest = p; }
    }
    if (closest && closestD < 100) ty += controlled.y < closest.y ? -80 : 80;
    steer(goalX, ty, distGoal > 320);
    return input;
  }

  if (ball.owner && ball.owner.team === 1) {
    // Press the ball carrier.
    steer(ball.owner.x, ball.owner.y, true);
    if (distBall < 30) input.tackle = true;
    return input;
  }

  // Loose ball: chase it.
  steer(ball.x, ball.y, distBall > 120);
  return input;
}
