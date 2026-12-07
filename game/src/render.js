// Sunset Strikers — everything drawn, in order: stands, pitch, nets,
// players, ball, posts, scoreboard, ticker, aim reticle, screen panel,
// vignette. The canvas backing store is exactly 1280x720; CSS stretches it.

import { createRandom } from './random.js';
import { DISPLAY_FONT, FIELD, FONT, GOAL, PALETTE, PITCH, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CROWD_COLOURS = ['#e8e4d8', '#d8c9a3', '#c96f4a', '#7fb3d5', '#e0e0e0', '#f2b8c6', '#9db98a', '#5b7fa6'];

/** "MM:SS" counting up from 00:00; the fractional minute shows as seconds. */
export function clockText(elapsed) {
  const mm = Math.floor(elapsed);
  const ss = Math.floor((elapsed - mm) * 60);
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function createRenderer(canvas, seed) {
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  const ctx = canvas.getContext('2d');

  // The crowd: 620 seeded dots around the pitch, each with a jump phase.
  const crowd = [];
  const rng = createRandom(seed * 7919 + 13);
  function addDot(x, y) {
    crowd.push({
      x,
      y,
      colour: CROWD_COLOURS[Math.floor(rng() * CROWD_COLOURS.length)],
      size: 2.5 + rng() * 2.5,
      phase: rng() * Math.PI * 2,
    });
  }
  for (let i = 0; i < 200; i++) addDot(10 + rng() * 1260, 6 + rng() * 94);
  for (let i = 0; i < 200; i++) addDot(10 + rng() * 1260, 622 + rng() * 92);
  for (let i = 0; i < 110; i++) addDot(6 + rng() * 74, 120 + rng() * 480);
  for (let i = 0; i < 110; i++) addDot(1200 + rng() * 74, 120 + rng() * 480);

  function drawStands(excitement, time) {
    ctx.fillStyle = PALETTE.stands;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Floodlight glows in the top corners.
    for (const cx of [60, 1220]) {
      const glow = ctx.createRadialGradient(cx, 24, 4, cx, 24, 150);
      glow.addColorStop(0, 'rgba(255, 236, 170, 0.30)');
      glow.addColorStop(1, 'rgba(255, 236, 170, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(cx - 150, 0, 300, 150);
    }
    // Darker tier bands hugging the pitch.
    ctx.fillStyle = PALETTE.tier;
    ctx.fillRect(80, 100, 1120, 10);
    ctx.fillRect(80, 610, 1120, 10);
    ctx.fillRect(80, 110, 10, 500);
    ctx.fillRect(1190, 110, 10, 500);
    // The crowd jumps when the excitement rises.
    for (const dot of crowd) {
      const jump = Math.abs(Math.sin(time * 9 + dot.phase)) * 7 * excitement;
      ctx.fillStyle = dot.colour;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - jump, dot.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    const stripeW = PITCH.w / 11;
    for (let i = 0; i < 11; i++) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.stripeA : PALETTE.stripeB;
      ctx.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW + 1, PITCH.h);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = 0.9;
    // Boundary and halfway line.
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    ctx.beginPath();
    ctx.moveTo(640, PITCH.y);
    ctx.lineTo(640, PITCH.y + PITCH.h);
    ctx.stroke();
    // Centre circle and spot.
    ctx.beginPath();
    ctx.arc(640, 360, 70, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(640, 360, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes, spots and arcs, both ends.
    for (const side of [0, 1]) {
      const lineX = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      const boxX = side === 0 ? lineX : lineX - 150;
      ctx.strokeRect(boxX, 230, 150, 260);
      const sixX = side === 0 ? lineX : lineX - 60;
      ctx.strokeRect(sixX, 280, 60, 160);
      const spotX = side === 0 ? lineX + 100 : lineX - 100;
      ctx.beginPath();
      ctx.arc(spotX, 360, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      if (side === 0) ctx.arc(spotX, 360, 55, -Math.PI / 3, Math.PI / 3);
      else ctx.arc(spotX, 360, 55, (Math.PI * 2) / 3, (Math.PI * 4) / 3);
      ctx.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, a0, a1] of [
      [PITCH.x, PITCH.y, 0, Math.PI / 2],
      [PITCH.x + PITCH.w, PITCH.y, Math.PI / 2, Math.PI],
      [PITCH.x, PITCH.y + PITCH.h, -Math.PI / 2, 0],
      [PITCH.x + PITCH.w, PITCH.y + PITCH.h, Math.PI, (Math.PI * 3) / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 18, a0, a1);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** The net boxes, drawn before the players so the ball can sit inside. */
  function drawNets() {
    for (const side of [0, 1]) {
      const lineX = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      const x0 = side === 0 ? lineX - GOAL.depth : lineX;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
      ctx.fillRect(x0, GOAL.mouthTop, GOAL.depth, GOAL.mouthBottom - GOAL.mouthTop);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1;
      for (let gx = x0; gx <= x0 + GOAL.depth; gx += 8) {
        ctx.beginPath();
        ctx.moveTo(gx, GOAL.mouthTop);
        ctx.lineTo(gx, GOAL.mouthBottom);
        ctx.stroke();
      }
      for (let gy = GOAL.mouthTop; gy <= GOAL.mouthBottom; gy += 10) {
        ctx.beginPath();
        ctx.moveTo(x0, gy);
        ctx.lineTo(x0 + GOAL.depth, gy);
        ctx.stroke();
      }
    }
  }

  /** Posts and crossbars, drawn after the players so they sit on top. */
  function drawPosts() {
    for (const side of [0, 1]) {
      const lineX = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(lineX, GOAL.mouthTop);
      ctx.lineTo(lineX, GOAL.mouthBottom);
      ctx.stroke();
      for (const py of [GOAL.mouthTop, GOAL.mouthBottom]) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#9aa5a0';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(lineX, py, GOAL.postR + 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  function drawPlayers(world, time) {
    for (const p of world.players) {
      const team = TEAMS[p.team];
      const jump = world.phase === 'celebrate' && world.scorer === p ? Math.abs(Math.sin(time * 10)) * 12 : 0;
      const x = p.x;
      const y = p.y - jump;
      // Shadow on the grass.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 6, 12, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Goalkeepers get a white glove ring.
      if (p.role === 'GK') {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 16.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      // The controlled player: white ring, stamina bar, YOU tag.
      if (world.players.indexOf(p) === world.controlledIndex) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x, y, 19, 0, Math.PI * 2);
        ctx.stroke();
        const barW = 34;
        const frac = Math.max(0, Math.min(1, p.stamina / 100));
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.fillRect(x - barW / 2, y - 32, barW, 5);
        ctx.fillStyle = frac > 0.5 ? '#58d68d' : frac > 0.25 ? '#f2b705' : '#e5534b';
        ctx.fillRect(x - barW / 2, y - 32, barW * frac, 5);
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold 10px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText('YOU', x, y - 36);
      }
      // Shirt, trim ring, number, head, facing tick.
      ctx.fillStyle = team.shirt;
      ctx.strokeStyle = team.trim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.num), x, y + 0.5);
      const hx = x + p.fx * 9;
      const hy = y + p.fy * 9;
      ctx.fillStyle = p.skin;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(hx, hy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hx + p.fx * 5, hy + p.fy * 5);
      ctx.lineTo(hx + p.fx * 10, hy + p.fy * 10);
      ctx.stroke();
    }
  }

  function drawBall(world) {
    const b = world.ball;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + 4, 8, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = b.y - b.z * 0.45;
    const r = 7 + b.z * 0.012;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(b.x, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath();
    ctx.arc(b.x - 2.5, by - 2, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(b.x + 3, by + 2.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(world) {
    const x = 360;
    const y = 8;
    const w = 560;
    const h = 58;
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.stroke();
    ctx.textBaseline = 'alphabetic';
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = TEAMS[0].shirt;
    ctx.fillText(TEAMS[0].short, x + 16, y + 24);
    ctx.textAlign = 'right';
    ctx.fillStyle = TEAMS[1].shirt;
    ctx.fillText(TEAMS[1].short, x + w - 16, y + 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 30px ${DISPLAY_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${world.score[0]} – ${world.score[1]}`, 640, y + 32);
    ctx.font = `bold 14px ${FONT}`;
    ctx.fillStyle = PALETTE.goldBright;
    ctx.textAlign = 'right';
    ctx.fillText(clockText(world.elapsed), 630, y + 52);
    ctx.font = `11px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'left';
    ctx.fillText('GOLDEN HOUR CUP FINAL', 650, y + 52);
  }

  function drawTicker(world) {
    if (!world.commentary) return;
    ctx.font = `14px ${FONT}`;
    const textW = ctx.measureText(world.commentary).width;
    ctx.fillStyle = 'rgba(8, 14, 10, 0.80)';
    ctx.fillRect(16, 682, textW + 28, 26);
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(world.commentary, 30, 700);
  }

  function drawHint() {
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = PALETTE.hint;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('WASD / Arrows move · Space pass · K shoot · X tackle · Shift sprint · P pause', 1264, 700);
  }

  function drawAim(aim) {
    if (!aim) return;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(aim.x - 9, aim.y);
    ctx.lineTo(aim.x + 9, aim.y);
    ctx.moveTo(aim.x, aim.y - 9);
    ctx.lineTo(aim.x, aim.y + 9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(aim.x, aim.y, 4, 0, Math.PI * 2);
    ctx.stroke();
  }

  function dimOverlay() {
    ctx.fillStyle = 'rgba(6, 12, 8, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = '#0e1a12';
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.stroke();
  }

  function drawTitle(world, best) {
    dimOverlay();
    panel(300, 110, 680, 500);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = PALETTE.goldBright;
    ctx.font = `44px ${DISPLAY_FONT}`;
    ctx.fillText('SUNSET STRIKERS', 640, 190);
    ctx.fillStyle = TEAMS[0].shirt;
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText('GOLDEN HOUR CUP FINAL', 640, 224);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `16px ${FONT}`;
    ctx.fillText('Five-a-side under the floodlights —', 640, 272);
    ctx.fillText('Sunset Strikers vs Harbour Blues.', 640, 296);
    ctx.fillText('Ninety minutes in ninety seconds.', 640, 320);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `14px ${FONT}`;
    ctx.fillText('WASD / Arrows — move    Space — pass    K — shoot', 640, 372);
    ctx.fillText('X — tackle    Shift — sprint    Click — shoot at the point', 640, 396);
    ctx.fillText('P — pause    M — mute    R — restart', 640, 420);
    if (best) {
      ctx.fillStyle = PALETTE.goldBright;
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillText(`Best result: ${best}`, 640, 462);
    }
    ctx.fillStyle = PALETTE.goldBright;
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillText('Press Enter or click to kick off', 640, 540);
  }

  function drawGoalBanner(world) {
    ctx.fillStyle = 'rgba(6, 12, 8, 0.45)';
    ctx.fillRect(0, 240, FIELD.width, 180);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = PALETTE.goldBright;
    ctx.font = `72px ${DISPLAY_FONT}`;
    ctx.fillText('GOAL!', 640, 316);
    const scorer = world.scorer ? world.scorer.name : '';
    const teamName = world.scorer ? TEAMS[world.scorer.team].name : '';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText(`${scorer} • ${teamName} • ${world.score[0]} – ${world.score[1]}`, 640, 362);
  }

  function drawPaused() {
    dimOverlay();
    panel(440, 280, 400, 160);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 40px ${DISPLAY_FONT}`;
    ctx.fillText('PAUSED', 640, 348);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.fillText('Press P to resume', 640, 392);
  }

  function drawOver(world, best) {
    dimOverlay();
    panel(330, 150, 620, 420);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = PALETTE.goldBright;
    ctx.font = `40px ${DISPLAY_FONT}`;
    ctx.fillText('FULL TIME', 640, 218);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 28px ${FONT}`;
    ctx.fillText(`Sunset Strikers ${world.score[0]} – ${world.score[1]} Harbour Blues`, 640, 272);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `20px ${FONT}`;
    ctx.fillText(world.result || '', 640, 312);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `16px ${FONT}`;
    ctx.fillText(`Shots ${world.shots[0]} – ${world.shots[1]}  •  Saves ${world.saves[0]} – ${world.saves[1]}`, 640, 352);
    if (best) {
      ctx.fillStyle = PALETTE.goldBright;
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillText(`Best result: ${best}`, 640, 392);
    }
    ctx.fillStyle = PALETTE.goldBright;
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText('Press R to play again', 640, 500);
  }

  function drawVignette() {
    const grad = ctx.createRadialGradient(640, 360, 320, 640, 360, 780);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  /**
   * Paint the world on `screen` (title / play / paused / over) at render
   * time `time` (seconds; fixed at 42 for staged shots). `aim` is the
   * mouse point in field coordinates, or null.
   */
  function draw(world, screen, best, time, aim) {
    drawStands(world.crowd, time);
    drawPitch();
    drawNets();
    drawPlayers(world, time);
    drawBall(world);
    drawPosts();
    drawScoreboard(world);
    drawTicker(world);
    drawHint();
    if (screen === SCREEN_PLAY) drawAim(aim);
    if (world.phase === 'celebrate' && screen === SCREEN_PLAY) drawGoalBanner(world);
    if (screen === SCREEN_TITLE) drawTitle(world, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(world, best);
    drawVignette();
  }

  return { draw, clockText };
}
