// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and game over.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. ?selftest=1 runs a scripted
// playthrough through update() directly and writes SELFTEST PASS/FAIL into
// document.title.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_BOUNCE,
  EVENT_END,
  EVENT_GOAL,
  EVENT_KICK,
  EVENT_KICKOFF,
  EVENT_PASS,
  EVENT_POST,
  EVENT_SAVE,
  EVENT_TACKLE,
  EVENT_WHISTLE,
  createWorld,
} from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { autopilotInput } from './autopilot.js';
import { createAudio } from './audio.js';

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
const input = createInput(canvas);

let screen = SCREEN_TITLE;
let best = readBest();
let accumulator = 0;
let last = 0;
let lastAnnounced = '';

window.__gameErrors = [];
window.addEventListener('error', (event) => {
  window.__gameErrors.push(String(event.message || event.error));
  document.title = `GAME ERROR: ${event.message || event.error}`;
});
window.addEventListener('unhandledrejection', (event) => {
  window.__gameErrors.push(String(event.reason));
  document.title = `GAME ERROR: ${event.reason}`;
});
window.__game = { world, state: world.state, get screen() { return screen; } };

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) || '';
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

// Screen readers (and anyone watching the page's text) hear the screen changes and each event.
function announce(message) {
  if (message === lastAnnounced) return;
  lastAnnounced = message;
  status.textContent = message;
}

function startGame() {
  world.reset();
  world.startMatch();
  screen = SCREEN_PLAY;
  audio.unlock();
  audio.startCrowd();
  audio.whistle(false);
  announce('Playing. Sunset Strikers kick off.');
}

function endGame() {
  screen = SCREEN_OVER;
  if (world.state.score[0] > world.state.score[1]) {
    best = `Won ${world.state.score[0]}–${world.state.score[1]} vs Harbour Blues`;
    saveBest(best);
  }
  announce(`Full time. ${world.state.result || ''}`);
}

/** Map the events a step raised onto sounds. */
function playEvents(events) {
  if (events & EVENT_KICK) audio.kick();
  if (events & EVENT_PASS) audio.pass();
  if (events & EVENT_TACKLE) audio.tackle();
  if (events & EVENT_SAVE) audio.save();
  if (events & EVENT_POST) audio.post();
  if (events & EVENT_BOUNCE) audio.bounce();
  if (events & EVENT_GOAL) audio.cheer();
  if (events & EVENT_KICKOFF) audio.whistle(false);
  if (events & EVENT_WHISTLE) audio.whistle(true);
  if (events & EVENT_END) audio.fanfare();
}

/**
 * One update: handle the one-shot actions, then step the world when the
 * match is running. `drive` carries movement, ball actions and actions;
 * on the title screen the world is not stepped, so the drive is ignored
 * except for the confirm that kicks off.
 */
function update(dt, drive) {
  const actions = drive ? drive.actions || 0 : 0;
  if (actions & ACTION_MUTE) audio.setMuted(!audio.isMuted());
  if (screen === SCREEN_TITLE) {
    if (actions & ACTION_CONFIRM) startGame();
    return;
  }
  if (screen === SCREEN_PLAY) {
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (actions & ACTION_RESTART) {
      startGame();
      return;
    }
    const events = world.step(dt, drive);
    if (events) playEvents(events);
    if (world.state.phase === 'over') endGame();
    else if (world.state.commentary) announce(world.state.commentary);
    return;
  }
  if (screen === SCREEN_PAUSED) {
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    } else if (actions & ACTION_RESTART) {
      startGame();
    }
    return;
  }
  if (screen === SCREEN_OVER) {
    if (actions & (ACTION_RESTART | ACTION_CONFIRM)) startGame();
  }
}

function runShot(name) {
  const scene = stageShot(name, world, random);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best, scene.time, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

/**
 * The scripted playthrough, driven through update() directly (not rAF:
 * under a headless virtual-time budget the frame clock may not advance
 * with the timers). Phases: A kickoff and win possession; B a staged clean
 * pass; C dribble and shoot; D a close-range goal; E fast-forward to full
 * time. Writes SELFTEST PASS or SELFTEST FAIL into document.title.
 */
function runSelfTest() {
  const idle = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, tackle: false, aimX: null, aimY: null, actions: 0 };
  const auto = () => ({ ...autopilotInput(world.state, random), actions: 0 });
  const fail = (why) => {
    document.title = `SELFTEST FAIL: ${why}`;
  };

  update(STEP, { ...idle, actions: ACTION_CONFIRM });
  if (screen !== SCREEN_PLAY) return fail('did not start from title');

  // A: kickoff, and win possession within 12 s.
  let possessed = false;
  for (let i = 0; i < 12 / STEP; i++) {
    update(STEP, auto());
    if (world.state.ball.owner && world.state.ball.owner.team === 0) {
      possessed = true;
      break;
    }
  }
  if (!possessed) return fail('A: no home possession in 12s');

  // B: a staged clean pass — passer facing east, receiver straight ahead,
  // opponents and other mates kept out of the lane.
  const passer = world.state.players[1];
  const receiver = world.state.players[4];
  passer.x = 500;
  passer.y = 200;
  passer.fx = 1;
  passer.fy = 0;
  passer.vx = 0;
  passer.vy = 0;
  receiver.x = 720;
  receiver.y = 200;
  receiver.vx = 0;
  receiver.vy = 0;
  const ball = world.state.ball;
  ball.owner = passer;
  ball.x = passer.x + 18;
  ball.y = passer.y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  const foeSpots = [[300, 520], [350, 560], [400, 520], [250, 580], [380, 600]];
  for (let i = 0; i < 5; i++) {
    world.state.players[5 + i].x = foeSpots[i][0];
    world.state.players[5 + i].y = foeSpots[i][1];
    world.state.players[5 + i].vx = 0;
    world.state.players[5 + i].vy = 0;
  }
  for (const mate of [world.state.players[0], world.state.players[2], world.state.players[3]]) {
    mate.x = 200;
    mate.y = 500;
    mate.vx = 0;
    mate.vy = 0;
  }
  let passFired = false;
  let received = false;
  for (let i = 0; i < 4 / STEP; i++) {
    // The autopilot steers the controlled player onto the loose ball, as a
    // human would; the pass itself is pressed on the first step.
    const drive = i === 0 ? { ...auto(), pass: true } : auto();
    update(STEP, drive);
    if (i === 0 && world.state.ball.owner !== passer) passFired = true;
    if (world.state.ball.owner === receiver) {
      received = true;
      break;
    }
  }
  if (!received) return fail(`B: pass did not reach the receiver (fired=${passFired})`);

  // C: dribble upfield and take a shot within 20 s.
  const shotsBefore = world.state.shots[0];
  let shotTaken = false;
  for (let i = 0; i < 20 / STEP; i++) {
    update(STEP, auto());
    if (world.state.shots[0] > shotsBefore) {
      shotTaken = true;
      break;
    }
  }
  if (!shotTaken) return fail('C: no home shot in 20s');

  // D: a goal must be possible — keeper pulled wide, shooter close in.
  for (let i = 0; i < 3 / STEP && world.state.phase === 'celebrate'; i++) update(STEP, idle);
  if (world.state.phase === 'over') return fail('D: match over before the goal test');
  const scoreBefore = world.state.score[0];
  const keeper = world.state.players[5];
  const shooter = world.state.players[4];
  let scored = false;
  for (let i = 0; i < 3 / STEP; i++) {
    if (world.state.phase === 'celebrate') break;
    const b = world.state.ball;
    const flyingAtGoal = !b.owner && b.vx > 0 && b.x > 900;
    if (b.owner !== shooter && !flyingAtGoal) {
      keeper.x = 1150;
      keeper.y = 200;
      shooter.x = 1040;
      shooter.y = 360;
      shooter.fx = 1;
      shooter.fy = 0;
      shooter.vx = 0;
      shooter.vy = 0;
      b.owner = shooter;
      b.x = shooter.x + 18;
      b.y = shooter.y;
      b.z = 0;
      b.vx = 0;
      b.vy = 0;
      b.vz = 0;
    }
    update(STEP, { ...idle, shoot: world.state.ball.owner === shooter });
    if (world.state.score[0] > scoreBefore) {
      scored = true;
      break;
    }
    if (world.state.phase === 'over') break;
  }
  if (!scored) return fail('D: no goal in 3s');

  // E: fast-forward to full time, and a result line must appear.
  world.state.elapsed = 89.5;
  world.state.clock = 0.5;
  let ended = false;
  for (let i = 0; i < 5 / STEP; i++) {
    update(STEP, auto());
    if (world.state.phase === 'over') {
      ended = true;
      break;
    }
  }
  if (!ended) return fail('E: no full time');
  if (!world.state.result) return fail('E: no result line');
  document.title = `SELFTEST PASS: possession, pass, shot, goal, full time ${world.state.score[0]}-${world.state.score[1]}`;
}

function runGame() {
  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const mv = input.move();
    // One-shot presses are taken only when a step is about to run: taking
    // them every frame would drop a press on any frame that does not step
    // (a fast display can run several frames per step), so a K pressed
    // between steps would never reach the world.
    let first = true;
    let actions = 0;
    let ba = null;
    while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
      if (first) {
        actions = input.takeActions();
        ba = input.takeBallActions();
      }
      update(STEP, {
        mx: mv.mx,
        my: mv.my,
        sprint: mv.sprint,
        pass: first && ba.pass,
        shoot: first && ba.shoot,
        tackle: first && ba.tackle,
        aimX: ba.aimX,
        aimY: ba.aimY,
        actions: first ? actions : 0,
      });
      first = false;
      accumulator -= STEP;
    }
    if (screen === SCREEN_PAUSED || screen === SCREEN_OVER) {
      const acts = input.takeActions();
      input.takeBallActions(); // a pass or shot pressed while paused means nothing on resume
      if (acts) {
        update(0, { mx: 0, my: 0, sprint: false, pass: false, shoot: false, tackle: false, aimX: null, aimY: null, actions: acts });
      }
      accumulator = 0;
    }
    audio.setCrowd(world.state.crowd);
    renderer.draw(world, screen, best, now / 1000, screen === SCREEN_PLAY ? input.aimPoint() : null);
  }

  // Leaving the tab pauses a running game rather than letting it play unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunset Strikers. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (selftest) runSelfTest();
else if (shot) runShot(shot);
else runGame();
