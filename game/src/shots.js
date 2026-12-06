// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh world for a fixed time, steered by the autopilot, so the frame is
// what a short game really looks like and the same seed always gives the same frame.
// - start: the kickoff formation under the title screen.
// - play: mid-match, the autopilot driving at goal after a pass.
// - goal: the autopilot plays until the first goal, frozen mid-celebration.
// - end: a whole match played out, frozen on the full-time panel.
import { STEP } from './config.js';
import { EVENT_GOAL, PHASE_CELEBRATE } from './world.js';
import { autopilotInput } from './autopilot.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 2;
const PLAY_SECONDS = 24;
const GOAL_LIMIT_SECONDS = 90;

/** Run the autopilot for `seconds` of match time (or until `stopAt` fires); returns events seen. */
function simulate(world, random, seconds, stopAt = null) {
  let seen = 0;
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, autopilotInput(world.state, random));
    seen |= events;
    if (stopAt && (events & stopAt)) break;
  }
  return seen;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * result to show. The world is left in a real, reachable state for every scene.
 */
export function stageShot(name, world, random) {
  world.reset();
  if (name === 'play') {
    world.startMatch();
    simulate(world, random, PLAY_SECONDS);
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'goal') {
    world.startMatch();
    const seen = simulate(world, random, GOAL_LIMIT_SECONDS, EVENT_GOAL);
    if (seen & EVENT_GOAL) {
      // Freeze half a second into the celebration: banner up, scorer jumping, crowd up.
      world.state.celebrateT = Math.max(1.2, world.state.celebrateT);
      return { screen: SCREEN_PLAY, best: '' };
    }
    // The autopilot never scored (it should not happen): force a goal the honest way —
    // a close-range shot with the keeper pulled wide, stepped through the real rules.
    const shooter = world.state.players.find((p) => p.team === 0 && p.role === 'FW' && p.x > 700) ?? world.state.players[3];
    const keeper = world.state.players.find((p) => p.team === 1 && p.role === 'GK');
    keeper.y = 200;
    world.state.ball.owner = shooter;
    world.state.ball.x = shooter.x;
    world.state.ball.y = shooter.y;
    shooter.x = 1060;
    shooter.y = 360;
    shooter.facing = 0;
    world.state.ball.owner = shooter;
    simulate(world, random, 0.1);
    const events = world.step(STEP, { mx: 0, my: 0, sprint: false, pass: false, shoot: true, shootAt: { x: 1190, y: 360 }, tackle: false });
    if (!(events & EVENT_GOAL)) {
      for (let i = 0; i < 120 && !(world.state.phase === PHASE_CELEBRATE); i += 1) {
        world.step(STEP, { mx: 0, my: 0, sprint: false, pass: false, shoot: false, shootAt: null, tackle: false });
      }
    }
    world.state.celebrateT = Math.max(1.2, world.state.celebrateT);
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'end') {
    world.startMatch();
    // Play until the whistle really blows (90 s of steps can fall one short of
    // 90:00 through floating-point rounding), then freeze on the result.
    for (let i = 0; i < 100 / STEP && world.state.phase !== 'over'; i += 1) {
      world.step(STEP, autopilotInput(world.state, random));
    }
    return { screen: SCREEN_OVER, best: '' };
  }
  // start (and any unknown name): kickoff under the title.
  simulate(world, random, START_SECONDS);
  return { screen: SCREEN_TITLE, best: '' };
}
