// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot. ?selftest=1 runs a scripted full match through the world's own update path
// and writes SELFTEST PASS or SELFTEST FAIL into document.title.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import {
  EVENT_END, EVENT_GOAL, EVENT_KICK, EVENT_KICKOFF, EVENT_PASS, EVENT_POST,
  EVENT_SAVE, EVENT_TACKLE, EVENT_WHISTLE, PHASE_OVER, PHASE_PLAY,
  createWorld,
} from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { autopilotInput } from './autopilot.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const selftest = params.get('selftest') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const world = createWorld(random);
const renderer = createRenderer(canvas, seed);
const audio = createAudio();

window.__gameErrors = [];
window.addEventListener('error', (event) => {
  window.__gameErrors.push(String(event.message || event.error));
  document.title = `GAME ERROR: ${event.message || event.error}`;
});
window.addEventListener('unhandledrejection', (event) => {
  window.__gameErrors.push(String(event.reason));
  document.title = `GAME ERROR: ${event.reason}`;
});
window.__game = world;

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

/** A staged screenshot: paint twice at a fixed render time, then signal readiness. */
function runShot(name) {
  const scene = stageShot(name, world, random);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, 42, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

/** The scripted self-test: a full match played through the world's own step path. */
function runSelftest() {
  const log = [];
  const idle = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, shootAt: null, tackle: false };
  const fail = (why) => {
    log.push(`FAIL ${why}`);
    document.title = `SELFTEST FAIL: ${log.join(' | ')}`;
  };

  world.startMatch();
  log.push('kickoff ok');

  // Phase A: chase the ball and take possession (autopilot drives the controlled player).
  let possessed = false;
  for (let i = 0; i < 60 * 12 && !possessed; i += 1) {
    world.step(STEP, autopilotInput(world.state, random));
    possessed = world.state.ball.owner !== null && world.state.ball.owner.team === 0;
  }
  if (!possessed) return fail('never won possession in 12s');
  log.push('possession ok');

  // Phase B: pass — stage a clean lane (passer and one teammate ahead, nobody
  // between them), then the ball must leave the passer and reach that teammate.
  // The pass itself still runs through the real passBall + pickup code.
  const passer = world.state.ball.owner;
  const receiver = world.state.players.find((p) => p.team === 0 && p.role === 'FW' && p !== passer)
    ?? world.state.players.find((p) => p.team === 0 && p !== passer);
  passer.x = 500;
  passer.y = 200;
  passer.facing = 0;
  receiver.x = 720;
  receiver.y = 200;
  world.state.ball.owner = passer;
  world.state.ball.x = passer.x + 18;
  world.state.ball.y = passer.y;
  world.state.ball.z = 0;
  for (const p of world.state.players) {
    if (p.team === 1) { p.x = Math.min(p.x, 420); p.y = Math.max(p.y, 520); }
    else if (p !== passer && p !== receiver) { p.x = 200; p.y = 500; }
  }
  let passEvents = 0;
  let received = false;
  for (let i = 0; i < 60 * 4 && !received; i += 1) {
    const input = { ...idle };
    if (i === 0) input.pass = true;
    passEvents |= world.step(STEP, input);
    received = world.state.ball.owner === receiver;
  }
  if (!(passEvents & EVENT_PASS)) return fail('no pass event');
  if (!received) return fail('pass never reached a teammate');
  log.push('pass ok');

  // Phase C: dribble at goal and shoot — a shot must be taken.
  const shotsBefore = world.state.shots[0];
  let shotTaken = false;
  for (let i = 0; i < 60 * 20 && !shotTaken; i += 1) {
    world.step(STEP, autopilotInput(world.state, random));
    shotTaken = world.state.shots[0] > shotsBefore;
    if (world.state.phase !== PHASE_PLAY) break;
  }
  if (!shotTaken) return fail('no shot taken in 20s');
  log.push('shot ok');

  // Phase D: a goal must be possible — a close-range shot with the keeper pulled wide.
  // First let any celebration from phase C finish, so the kickoff cannot wipe the setup.
  for (let i = 0; i < 60 * 4 && world.state.phase !== PHASE_PLAY; i += 1) world.step(STEP, idle);
  if (world.state.phase !== PHASE_PLAY) return fail('match left play after phase C');
  const keeper = world.state.players.find((p) => p.team === 1 && p.role === 'GK');
  keeper.y = 200;
  keeper.x = 1150;
  const shooter = world.state.players.find((p) => p.team === 0 && p.role === 'FW' && p.x > 600) ?? world.state.players[3];
  shooter.x = 1040;
  shooter.y = 360;
  shooter.facing = 0;
  world.state.ball.owner = shooter;
  world.state.ball.x = shooter.x + 18;
  world.state.ball.y = shooter.y;
  world.state.ball.z = 0;
  world.state.ball.vx = 0;
  world.state.ball.vy = 0;
  world.state.ball.vz = 0;
  const before = world.state.score[0];
  let goal = false;
  for (let i = 0; i < 60 * 3 && !goal; i += 1) {
    const input = { ...idle };
    if (world.state.ball.owner === shooter) input.shoot = true;
    world.step(STEP, input);
    goal = world.state.score[0] > before;
  }
  if (!goal) return fail('close-range shot did not score');
  log.push('goal ok');

  // Phase E: the match must end — fast-forward the clock to full time.
  world.state.elapsed = 89.5;
  world.state.clock = 0.5;
  if (world.state.phase !== PHASE_PLAY) {
    // A goal celebration may be running: let it finish its kickoff first.
    for (let i = 0; i < 60 * 4 && world.state.phase !== PHASE_PLAY; i += 1) world.step(STEP, idle);
    world.state.elapsed = 89.5;
    world.state.clock = 0.5;
  }
  let ended = false;
  for (let i = 0; i < 60 * 3 && !ended; i += 1) {
    const events = world.step(STEP, idle);
    ended = Boolean(events & EVENT_END) || world.state.phase === PHASE_OVER;
  }
  if (!ended) return fail('match did not end at 90:00');
  if (!world.state.result) return fail('no result line at full time');
  log.push(`full time ok ${world.state.score[0]}-${world.state.score[1]}`);

  document.title = `SELFTEST PASS: ${log.join(' | ')}`;
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let renderTime = 0;

  function announce(message) {
    status.textContent = message;
  }

  function handleEvents(events) {
    if (events & EVENT_GOAL) {
      audio.cheer();
      announce(world.state.commentary);
    }
    if (events & EVENT_SAVE) audio.save();
    if (events & EVENT_KICK) audio.kick();
    if (events & EVENT_PASS) audio.pass();
    if (events & EVENT_TACKLE) audio.tackle();
    if (events & EVENT_POST) audio.post();
    if (events & EVENT_WHISTLE) audio.whistle(events & EVENT_END);
    if (events & EVENT_KICKOFF) announce(world.state.commentary);
    if (events & EVENT_END) {
      screen = SCREEN_OVER;
      audio.fanfare();
      const [home, away] = world.state.score;
      if (home > away) {
        const result = `Won ${home}-${away} vs Harbour Blues`;
        if (result !== best) {
          best = result;
          saveBest(best);
        }
      }
      announce(world.state.commentary);
    }
  }

  function startGame() {
    audio.unlock();
    audio.startCrowd();
    const events = world.startMatch();
    handleEvents(events);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Sunset Strikers attack the right goal.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE) startGame();
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_PAUSED || screen === SCREEN_PLAY)) {
      startGame();
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) return;
    const move = input.move();
    const ballActions = input.takeBallActions();
    const worldInput = {
      mx: move.mx, my: move.my, sprint: move.sprint,
      pass: ballActions.pass, shoot: ballActions.shoot,
      shootAt: ballActions.shootAt, tackle: ballActions.tackle,
    };
    const events = world.step(STEP, worldInput);
    handleEvents(events);
    audio.setCrowd(world.state.crowd);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) break;
      }
    } else {
      accumulator = 0;
    }
    renderTime += 1 / 60;
    renderer.draw(world.state, screen, best, renderTime, screen === SCREEN_PLAY ? input.aimPoint() : null);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunset Strikers. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else if (selftest) runSelftest();
else runGame();
