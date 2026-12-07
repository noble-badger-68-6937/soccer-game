// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the
// real rules forward from a fresh world, steered by the autopilot, so the
// frame is what a short game really looks like and the same seed always
// gives the same frame. Staged shots are real, reachable game states, never
// hand-placed tableaus — except the goal shot's fallback, which stages a
// close-range shot and still steps it through the real rules until the
// goal fires.

import { STEP } from './config.js';
import { EVENT_GOAL } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { autopilotInput } from './autopilot.js';

const START_SECONDS = 2;
const PLAY_SECONDS = 24;
const GOAL_LIMIT_SECONDS = 90;
const END_LIMIT_SECONDS = 100;

/** The drive used when nobody is steering: stand still, do nothing. */
const IDLE = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, tackle: false, aimX: null, aimY: null };

/** Step the celebration until at least 1.2 s of it is still showing. */
function freezeCelebration(world) {
  for (let i = 0; i < 2 / STEP && world.state.celebrateT > 1.3; i++) {
    world.step(STEP, IDLE);
  }
}

/**
 * Set `world` to the named scene (start, play, goal or end) and return the
 * screen to draw over it, the best result to show, and the render time.
 * Staged shots render at a fixed t = 42 so the crowd is mid-jump.
 */
export function stageShot(name, world, random) {
  world.reset();
  if (name === 'start') {
    for (let i = 0; i < START_SECONDS / STEP; i++) world.step(STEP, IDLE);
    return { screen: SCREEN_TITLE, best: '', time: 42 };
  }
  world.startMatch();
  if (name === 'play') {
    for (let i = 0; i < PLAY_SECONDS / STEP; i++) {
      world.step(STEP, autopilotInput(world.state, random));
    }
    return { screen: SCREEN_PLAY, best: '', time: 42 };
  }
  if (name === 'goal') {
    let scored = false;
    for (let i = 0; i < GOAL_LIMIT_SECONDS / STEP; i++) {
      const events = world.step(STEP, autopilotInput(world.state, random));
      if (events & EVENT_GOAL) {
        scored = true;
        break;
      }
      if (world.state.phase === 'over') break;
    }
    if (!scored) {
      // Fallback: a fresh match, a close-range shot, the keeper pulled wide.
      world.reset();
      world.startMatch();
      const keeper = world.state.players[5];
      keeper.x = 1150;
      keeper.y = 200;
      const shooter = world.state.players[4];
      shooter.x = 1040;
      shooter.y = 360;
      shooter.fx = 1;
      shooter.fy = 0;
      shooter.vx = 0;
      shooter.vy = 0;
      const ball = world.state.ball;
      ball.owner = shooter;
      ball.x = shooter.x + 18;
      ball.y = shooter.y;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      for (let i = 0; i < 5 / STEP; i++) {
        const drive = { ...IDLE, shoot: world.state.ball.owner === shooter };
        const events = world.step(STEP, drive);
        if (events & EVENT_GOAL) break;
        if (world.state.phase === 'celebrate') break;
        // If the shot missed and the ball came back, stage it again.
        if (!world.state.ball.owner && !(world.state.ball.vx > 0 && world.state.ball.x > 900)) {
          shooter.x = 1040;
          shooter.y = 360;
          shooter.fx = 1;
          shooter.fy = 0;
          ball.owner = shooter;
          ball.x = shooter.x + 18;
          ball.y = shooter.y;
          ball.z = 0;
          ball.vx = 0;
          ball.vy = 0;
          ball.vz = 0;
        }
      }
    }
    freezeCelebration(world);
    return { screen: SCREEN_PLAY, best: '', time: 42 };
  }
  // end: play until the clock runs out.
  for (let i = 0; i < END_LIMIT_SECONDS / STEP; i++) {
    world.step(STEP, autopilotInput(world.state, random));
    if (world.state.phase === 'over') break;
  }
  return { screen: SCREEN_OVER, best: '', time: 42 };
}
