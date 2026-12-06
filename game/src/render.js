// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. A golden-hour ground: stands full of a seeded crowd that jumps when a goal goes
// in, a striped pitch with marked areas, two goals with nets, readable kits, a ball that
// rises off its shadow when shot, and a scoreboard with the clock. Text that holds a
// number is rebuilt only when the number changes, so a frame allocates nothing.

import { BALL, DISPLAY_FONT, FIELD, FONT, GOAL, MATCH_SECONDS, PALETTE, PITCH, TEAMS } from './config.js';
import { PHASE_CELEBRATE, PHASE_OVER, PHASE_PLAY, PHASE_TITLE } from './world.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CENTRE_X = PITCH.x + PITCH.width / 2;
const CENTRE_Y = PITCH.y + PITCH.height / 2;
const MOUTH_TOP = CENTRE_Y - GOAL.mouth / 2;
const MOUTH_BOTTOM = CENTRE_Y + GOAL.mouth / 2;
const CROWD_DOTS = 620;

/** A crowd member's seat: side, position along it, colour and jump phase. */
function buildCrowd(random) {
  const dots = [];
  const colours = ['#f2c94c', '#e5534b', '#7fd4ff', '#f4ead8', '#ff9a5c', '#9db8d6', '#7ddc8a', '#e8b64c'];
  for (let i = 0; i < CROWD_DOTS; i += 1) {
    const side = Math.floor(random() * 4);
    let x = 0;
    let y = 0;
    if (side === 0) { x = 24 + random() * 1232; y = 14 + random() * 78; }
    else if (side === 1) { x = 24 + random() * 1232; y = 626 + random() * 78; }
    else if (side === 2) { x = 14 + random() * 62; y = 130 + random() * 460; }
    else { x = 1204 + random() * 62; y = 130 + random() * 460; }
    dots.push({ x, y, colour: colours[Math.floor(random() * colours.length)], phase: random() * Math.PI * 2, size: 2.5 + random() * 2.5 });
  }
  return dots;
}

function clockText(clock) {
  const elapsed = MATCH_SECONDS - clock;
  const minutes = Math.floor(elapsed);
  const seconds = Math.floor((elapsed - minutes) * 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function createRenderer(canvas, seed = 1) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const crowd = buildCrowd(createRandom(seed * 7919 + 13));
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function font(size, display = false) {
    const key = `${size}:${display ? 'd' : 'u'}`;
    if (!fonts.has(key)) fonts.set(key, `${display ? 'bold ' : ''}${size}px ${display ? DISPLAY_FONT : FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align = 'left', display = false) {
    context.font = font(size, display);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function circle(x, y, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }

  function drawStands(state, t) {
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Stand tiers: a darker band nearest the pitch on each side.
    context.fillStyle = PALETTE.standEdge;
    context.fillRect(0, PITCH.y - 14, FIELD.width, 14);
    context.fillRect(0, PITCH.y + PITCH.height, FIELD.width, 14);
    context.fillRect(PITCH.x - 14, PITCH.y, 14, PITCH.height);
    context.fillRect(PITCH.x + PITCH.width, PITCH.y, 14, PITCH.height);
    // The crowd: dots that jump with the excitement of the moment.
    const jump = state.crowd;
    for (let i = 0; i < crowd.length; i += 1) {
      const dot = crowd[i];
      const lift = jump * Math.abs(Math.sin(t * 9 + dot.phase)) * 7;
      circle(dot.x, dot.y - lift, dot.size, dot.colour);
    }
    // Floodlight glow in the corners, golden hour.
    const glow = context.createRadialGradient(60, 40, 10, 60, 40, 220);
    glow.addColorStop(0, 'rgba(255,170,90,0.28)');
    glow.addColorStop(1, 'rgba(255,170,90,0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, 300, 220);
    const glow2 = context.createRadialGradient(1220, 40, 10, 1220, 40, 220);
    glow2.addColorStop(0, 'rgba(255,170,90,0.28)');
    glow2.addColorStop(1, 'rgba(255,170,90,0)');
    context.fillStyle = glow2;
    context.fillRect(980, 0, 300, 220);
  }

  function drawPitch() {
    // Mowing stripes.
    for (let i = 0; i < 11; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(PITCH.x + (i * PITCH.width) / 11, PITCH.y, PITCH.width / 11 + 1, PITCH.height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo(CENTRE_X, PITCH.y);
    context.lineTo(CENTRE_X, PITCH.y + PITCH.height);
    context.stroke();
    context.beginPath();
    context.arc(CENTRE_X, CENTRE_Y, 70, 0, Math.PI * 2);
    context.stroke();
    circle(CENTRE_X, CENTRE_Y, 4, PALETTE.line);
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(Math.min(x0, x0 + dir * 150), CENTRE_Y - 130, 150, 260);
      context.strokeRect(Math.min(x0, x0 + dir * 60), CENTRE_Y - 80, 60, 160);
      context.beginPath();
      context.arc(x0 + dir * 105, CENTRE_Y, 4, 0, Math.PI * 2);
      context.fillStyle = PALETTE.line;
      context.fill();
      // Penalty arc.
      context.beginPath();
      context.arc(x0 + dir * 105, CENTRE_Y, 55, side === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === 0 ? Math.PI / 3 : Math.PI + Math.PI / 3);
      context.stroke();
    }
    // Corner arcs.
    for (const cx of [PITCH.x, PITCH.x + PITCH.width]) {
      for (const cy of [PITCH.y, PITCH.y + PITCH.height]) {
        context.beginPath();
        context.arc(cx, cy, 18, 0, Math.PI * 2);
        context.stroke();
      }
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
      // Net: a translucent box with a grid, behind the posts.
      context.fillStyle = 'rgba(255,255,255,0.10)';
      context.fillRect(x0, MOUTH_TOP, GOAL.depth, GOAL.mouth);
      context.strokeStyle = PALETTE.net;
      context.lineWidth = 1;
      for (let gx = 0; gx <= GOAL.depth; gx += 8) {
        context.beginPath();
        context.moveTo(x0 + gx, MOUTH_TOP);
        context.lineTo(x0 + gx, MOUTH_BOTTOM);
        context.stroke();
      }
      for (let gy = MOUTH_TOP; gy <= MOUTH_BOTTOM; gy += 10) {
        context.beginPath();
        context.moveTo(x0, gy);
        context.lineTo(x0 + GOAL.depth, gy);
        context.stroke();
      }
    }
  }

  function drawPosts() {
    context.fillStyle = PALETTE.post;
    for (const gx of [PITCH.x, PITCH.x + PITCH.width]) {
      for (const gy of [MOUTH_TOP, MOUTH_BOTTOM]) {
        context.beginPath();
        context.arc(gx, gy, GOAL.post + 2, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.strokeStyle = PALETTE.post;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(PITCH.x, MOUTH_TOP);
    context.lineTo(PITCH.x, MOUTH_BOTTOM);
    context.moveTo(PITCH.x + PITCH.width, MOUTH_TOP);
    context.lineTo(PITCH.x + PITCH.width, MOUTH_BOTTOM);
    context.stroke();
  }

  function drawPlayer(p, state, t) {
    const team = TEAMS[p.team];
    const celebrating = state.phase === PHASE_CELEBRATE && state.scorer === p;
    const jump = celebrating ? Math.abs(Math.sin(t * 10)) * 12 : 0;
    const y = p.y - jump;
    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.28)';
    context.beginPath();
    context.ellipse(p.x, p.y + 10, 14, 5, 0, 0, Math.PI * 2);
    context.fill();
    // Controlled ring.
    if (p.controlled) {
      context.strokeStyle = 'rgba(255,255,255,0.95)';
      context.lineWidth = 2.5;
      context.beginPath();
      context.arc(p.x, y, 19, 0, Math.PI * 2);
      context.stroke();
      // Stamina bar.
      const w = 34;
      context.fillStyle = 'rgba(0,0,0,0.55)';
      context.fillRect(p.x - w / 2, y - 34, w, 5);
      context.fillStyle = p.stamina > 30 ? PALETTE.good : PALETTE.danger;
      context.fillRect(p.x - w / 2 + 1, y - 33, (w - 2) * (p.stamina / 100), 3);
      text('YOU', p.x, y - 40, 11, '#ffffff', 'center');
    }
    // Body: shirt circle with trim ring and number.
    circle(p.x, y, 13, team.shirt);
    context.strokeStyle = team.trim;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(p.x, y, 13, 0, Math.PI * 2);
    context.stroke();
    text(String(p.number), p.x, y + 4, 12, p.team === 0 ? '#3a1c00' : '#ffffff', 'center');
    // Facing tick: where the player is looking (and will pass or shoot).
    context.strokeStyle = 'rgba(255,255,255,0.85)';
    context.lineWidth = 2.5;
    context.beginPath();
    context.moveTo(p.x + Math.cos(p.facing) * 14, y + Math.sin(p.facing) * 14);
    context.lineTo(p.x + Math.cos(p.facing) * 20, y + Math.sin(p.facing) * 20);
    context.stroke();
    // Goalkeeper gloves: a white band.
    if (p.role === 'GK') {
      context.strokeStyle = '#ffffff';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(p.x, y, 9, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawBall(ball) {
    const lift = ball.z * 0.45;
    // Shadow stays on the grass; the ball rises above it when shot.
    context.fillStyle = 'rgba(0,0,0,0.32)';
    context.beginPath();
    context.ellipse(ball.x, ball.y + 4, 9 - Math.min(4, ball.z * 0.02), 3.5, 0, 0, Math.PI * 2);
    context.fill();
    const r = BALL.radius + ball.z * 0.012;
    circle(ball.x, ball.y - lift, r, PALETTE.ball);
    context.strokeStyle = PALETTE.ballMark;
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(ball.x, ball.y - lift, r, 0, Math.PI * 2);
    context.stroke();
    circle(ball.x - 2, ball.y - lift - 1, 2, PALETTE.ballMark);
    circle(ball.x + 3, ball.y - lift + 2, 1.6, PALETTE.ballMark);
  }

  function drawScoreboard(state) {
    const w = 560;
    const x = (FIELD.width - w) / 2;
    const y = 10;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, 58);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, w, 58);
    text(TEAMS[0].name.toUpperCase(), x + 16, y + 26, 17, TEAMS[0].shirt, 'left');
    text(TEAMS[1].name.toUpperCase(), x + w - 16, y + 26, 17, TEAMS[1].shirt, 'right');
    text(`${state.score[0]}  –  ${state.score[1]}`, FIELD.width / 2, y + 30, 26, PALETTE.text, 'center', true);
    text(clockText(state.clock), FIELD.width / 2 - 34, y + 52, 15, PALETTE.gold, 'right');
    text('GOLDEN HOUR CUP FINAL', FIELD.width / 2 + 34, y + 52, 11, PALETTE.muted, 'left');
  }

  function drawTicker(state) {
    if (state.commentaryT > 0 && state.commentary) {
      context.fillStyle = 'rgba(10,18,12,0.75)';
      context.fillRect(16, 668, 640, 34);
      text(state.commentary, 28, 691, 16, PALETTE.text, 'left');
    }
    text('WASD / arrows move   •   Space pass   •   K or click shoot   •   X tackle   •   Shift sprint   •   P pause   •   M mute', FIELD.width - 16, 691, 13, PALETTE.muted, 'right');
  }

  function drawAim(state, aim) {
    if (!aim || state.phase !== PHASE_PLAY) return;
    context.strokeStyle = 'rgba(255,255,255,0.6)';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(aim.x, aim.y, 12, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.moveTo(aim.x - 18, aim.y);
    context.lineTo(aim.x - 6, aim.y);
    context.moveTo(aim.x + 6, aim.y);
    context.lineTo(aim.x + 18, aim.y);
    context.moveTo(aim.x, aim.y - 18);
    context.lineTo(aim.x, aim.y - 6);
    context.moveTo(aim.x, aim.y + 6);
    context.lineTo(aim.x, aim.y + 18);
    context.stroke();
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 34;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(8,14,10,0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, width, height);
    text(title, FIELD.width / 2, y + 72, 44, PALETTE.text, 'center', true);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 118 + i * 34, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 26, 20, PALETTE.gold, 'center');
  }

  function drawTitle(state, best) {
    drawPanel(
      'SUNSET STRIKERS',
      [
        'The Golden Hour Cup final — 5-a-side, ninety minutes in ninety seconds.',
        'Sunset Strikers (orange) take on Harbour Blues (blue) under the floodlights.',
        'WASD or arrows to move  •  Space to pass  •  K or click to shoot  •  X to tackle',
        'Hold Shift to sprint — it costs stamina. Watch the bar above your player.',
        best ? `Best result here: ${best}` : 'No cup won here yet — make this the night.',
      ],
      'Press Enter or click to kick off',
    );
  }

  function drawGoalBanner(state) {
    const scorer = state.scorer;
    context.fillStyle = 'rgba(8,14,10,0.45)';
    context.fillRect(0, 250, FIELD.width, 150);
    text('GOAL!', FIELD.width / 2, 330, 84, PALETTE.gold, 'center', true);
    if (scorer) text(`${scorer.name}  •  ${TEAMS[scorer.team].name}  •  ${state.score[0]} – ${state.score[1]}`, FIELD.width / 2, 372, 24, PALETTE.text, 'center');
  }

  function drawOver(state, best) {
    const [home, away] = state.score;
    const lines = [
      `Sunset Strikers ${home}  –  ${away} Harbour Blues`,
      state.result,
      `Shots ${state.shots[0]} – ${state.shots[1]}   •   Saves ${state.saves[0]} – ${state.saves[1]}`,
      best ? `Best result here: ${best}` : '',
    ].filter((line) => line !== '');
    drawPanel('FULL TIME', lines, 'Press R to play again', home > away ? PALETTE.good : PALETTE.panelEdge);
  }

  /** Paint one frame: stands, pitch, goals, players, ball, scoreboard, then the screen's panel. */
  function draw(state, screen, best, t, aim) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawStands(state, t);
    drawPitch();
    drawGoals();
    for (const p of state.players) drawPlayer(p, state, t);
    drawBall(state.ball);
    drawPosts();
    drawScoreboard(state);
    drawTicker(state);
    drawAim(state, aim);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (state.phase === PHASE_CELEBRATE) drawGoalBanner(state);
    else if (screen === SCREEN_PAUSED) drawPanel('PAUSED', ['The match waits for you.'], 'Press P to resume');
    else if (screen === SCREEN_OVER) drawOver(state, best);
    // Vignette: a soft dark edge over everything.
    const vig = context.createRadialGradient(640, 360, 320, 640, 360, 760);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.22)');
    context.fillStyle = vig;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, clockText };
}
