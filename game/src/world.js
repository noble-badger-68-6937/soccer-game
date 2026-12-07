// Sunset Strikers — the match itself: players, ball, rules, AI, events.
// One fixed step (1/60 s) at a time; the clock runs through celebrations,
// and a match is ninety steps a second for ninety real seconds.
//
// createWorld(random) returns the world object with its methods attached
// (never a spread copy: a spread strands primitive state on a stale
// snapshot). world.state is the world itself, so the autopilot, the
// screenshot staging and the debug probes all read the live state.

import {
  BALL,
  CELEBRATE_SECONDS,
  FIELD,
  FORMATION,
  GOAL,
  MATCH_SECONDS,
  PITCH,
  PLAYER,
  SKINS,
  STEP,
  TEAMS,
} from './config.js';

/** Events step() reports, as bit flags; the loop maps them to sounds. */
export const EVENT_GOAL = 1;
export const EVENT_SAVE = 2;
export const EVENT_KICK = 4;
export const EVENT_PASS = 8;
export const EVENT_TACKLE = 16;
export const EVENT_END = 32;
export const EVENT_WHISTLE = 64;
export const EVENT_POST = 128;
export const EVENT_KICKOFF = 256;
export const EVENT_BOUNCE = 512;

/** World phases: title (formation shown), play, celebrate (after a goal), over. */
export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_CELEBRATE = 'celebrate';
export const PHASE_OVER = 'over';

/** The x of the goal a team attacks: home attacks right, away attacks left. */
export function attackGoalX(team) {
  return team === 0 ? PITCH.x + PITCH.w : PITCH.x;
}

/** The x of the goal a team defends. */
function defendGoalX(team) {
  return team === 0 ? PITCH.x : PITCH.x + PITCH.w;
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? value : value;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  const world = {
    random,
    state: null, // set to the world itself below
    players: [],
    ball: { x: 640, y: 360, z: 0, vx: 0, vy: 0, vz: 0, owner: null, shotAt: null, lastTouch: null },
    score: [0, 0],
    elapsed: 0,
    clock: MATCH_SECONDS,
    phase: PHASE_TITLE,
    celebrateT: 0,
    scorer: null,
    concedingTeam: 0,
    commentary: '',
    commentaryT: 0,
    crowd: 0.35,
    controlledIndex: 4,
    result: null,
    shots: [0, 0],
    saves: [0, 0],
    kickCooldownT: 0,
  };
  world.state = world;

  // ---- players -----------------------------------------------------------

  function makePlayer(team, slot) {
    const def = TEAMS[team].players[slot];
    const anchor = FORMATION[slot];
    const x = team === 0 ? anchor.x : FIELD.width - anchor.x;
    return {
      team,
      slot,
      num: def.num,
      name: def.name,
      role: def.role,
      x,
      y: anchor.y,
      anchorX: x,
      anchorY: anchor.y,
      vx: 0,
      vy: 0,
      fx: team === 0 ? 1 : -1,
      fy: 0,
      stamina: 100,
      stumbleT: 0,
      tackleT: 0,
      blockedT: 0,
      /** Seconds of first-touch grace: a new carrier cannot be tackled yet. */
      graceT: 0,
      holdT: 0,
      skin: SKINS[(team * 5 + slot) % SKINS.length],
    };
  }

  for (let team = 0; team < 2; team++) {
    for (let slot = 0; slot < 5; slot++) world.players.push(makePlayer(team, slot));
  }

  function keeperOf(team) {
    return world.players[team * 5];
  }

  function outfield(team) {
    return world.players.filter((p) => p.team === team && p.role !== 'GK');
  }

  // ---- commentary ----------------------------------------------------------

  function say(text) {
    world.commentary = text;
    world.commentaryT = 4;
  }

  function tickCommentary(dt) {
    if (world.commentaryT > 0) {
      world.commentaryT -= dt;
      if (world.commentaryT <= 0) world.commentary = '';
    }
  }

  // ---- setup -------------------------------------------------------------

  /** Back to the kickoff formation, title phase, clock at 00:00. */
  function reset() {
    for (const p of world.players) {
      p.x = p.anchorX;
      p.y = p.anchorY;
      p.vx = 0;
      p.vy = 0;
      p.fx = p.team === 0 ? 1 : -1;
      p.fy = 0;
      p.stamina = 100;
      p.stumbleT = 0;
      p.tackleT = 0;
      p.blockedT = 0;
      p.graceT = 0;
      p.holdT = 0;
    }
    const b = world.ball;
    b.x = 640;
    b.y = 360;
    b.z = 0;
    b.vx = 0;
    b.vy = 0;
    b.vz = 0;
    b.owner = null;
    b.shotAt = null;
    b.lastTouch = null;
    world.score = [0, 0];
    world.elapsed = 0;
    world.clock = MATCH_SECONDS;
    world.phase = PHASE_TITLE;
    world.celebrateT = 0;
    world.scorer = null;
    world.concedingTeam = 0;
    world.commentary = '';
    world.commentaryT = 0;
    world.crowd = 0.35;
    world.controlledIndex = 4;
    world.result = null;
    world.shots = [0, 0];
    world.saves = [0, 0];
    world.kickCooldownT = 0;
  }

  /**
   * Place both teams for a kickoff to `team`: their forward takes it at the
   * centre, 26 px toward their own half, and owns the ball. When `afterGoal`
   * the line notes the score instead of opening the match.
   */
  function kickoff(team, afterGoal) {
    for (const p of world.players) {
      p.x = p.anchorX;
      p.y = p.anchorY;
      p.vx = 0;
      p.vy = 0;
      p.fx = p.team === 0 ? 1 : -1;
      p.fy = 0;
      p.stumbleT = 0;
      p.tackleT = 0;
      p.blockedT = 0;
      p.graceT = 0;
      p.holdT = 0;
    }
    const taker = world.players[team * 5 + 4];
    taker.x = 640 + (team === 0 ? -26 : 26);
    taker.y = 360;
    taker.fx = team === 0 ? 1 : -1;
    taker.fy = 0;
    taker.graceT = 1.0;
    const b = world.ball;
    b.owner = taker;
    b.x = taker.x + taker.fx * 18;
    b.y = taker.y;
    b.z = 0;
    b.vx = 0;
    b.vy = 0;
    b.vz = 0;
    b.shotAt = null;
    b.lastTouch = taker;
    world.kickCooldownT = 0;
    world.phase = PHASE_PLAY;
    world.celebrateT = 0;
    world.scorer = null;
    if (afterGoal) {
      say(`${TEAMS[team].name} kick off, trailing ${world.score[0]}-${world.score[1]}.`);
    } else {
      say('Kick off! Sunset Strikers get us under way.');
    }
  }

  /** Start the match: the home team kicks off. */
  function startMatch() {
    kickoff(0, false);
  }

  /** Full time: the result line, and the whistle and fanfare follow. */
  function finishMatch() {
    world.phase = PHASE_OVER;
    const [h, a] = world.score;
    if (h > a) world.result = 'Sunset Strikers win the Golden Hour Cup!';
    else if (a > h) world.result = 'Harbour Blues take it — run it back?';
    else world.result = 'All square after ninety minutes.';
    say(`Full time: Sunset Strikers ${h}, Harbour Blues ${a}.`);
  }

  // ---- movement ------------------------------------------------------------

  /** Keep a player on the pitch plus a 40 px apron around it. */
  function clampPlayer(p) {
    p.x = clamp(p.x, PITCH.x - 40, PITCH.x + PITCH.w + 40);
    p.y = clamp(p.y, PITCH.y - 40, PITCH.y + PITCH.h + 40);
  }

  /** Run toward a point at `speed`; records velocity and facing. */
  function moveToward(p, tx, ty, speed, dt) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    const s = p.stumbleT > 0 ? speed * 0.4 : speed;
    if (d < 2) {
      p.vx = 0;
      p.vy = 0;
      return;
    }
    const stepLen = Math.min(d, s * dt);
    const ux = dx / d;
    const uy = dy / d;
    p.x += ux * stepLen;
    p.y += uy * stepLen;
    p.vx = ux * s;
    p.vy = uy * s;
    p.fx = ux;
    p.fy = uy;
    clampPlayer(p);
  }

  /** Run in a held direction at `speed`; records velocity and facing. */
  function moveDirected(p, mx, my, speed, dt) {
    const len = Math.hypot(mx, my);
    const s = p.stumbleT > 0 ? speed * 0.4 : speed;
    if (len < 0.01) {
      p.vx = 0;
      p.vy = 0;
      return;
    }
    const ux = mx / len;
    const uy = my / len;
    p.x += ux * s * dt;
    p.y += uy * s * dt;
    p.vx = ux * s;
    p.vy = uy * s;
    p.fx = ux;
    p.fy = uy;
    clampPlayer(p);
  }

  /** The controlled player is the home outfield player nearest the ball. */
  function updateControlled() {
    const b = world.ball;
    let best = null;
    let bestD = Infinity;
    for (const p of outfield(0)) {
      const d = dist(p.x, p.y, b.x, b.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) world.controlledIndex = world.players.indexOf(best);
  }

  function moveControlled(drive, dt) {
    const p = world.players[world.controlledIndex];
    const mx = drive ? drive.mx || 0 : 0;
    const my = drive ? drive.my || 0 : 0;
    const moving = Math.hypot(mx, my) > 0.01;
    const sprinting = !!drive && !!drive.sprint && p.stamina > 10 && moving;
    let speed = sprinting ? PLAYER.sprint : PLAYER.speed;
    if (world.ball.owner === p) speed *= PLAYER.dribble;
    moveDirected(p, mx, my, speed, dt);
    if (sprinting) p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
    else p.stamina = Math.min(100, p.stamina + PLAYER.staminaRegen * dt);
  }

  // ---- ball actions ---------------------------------------------------------

  /** Pass to the best teammate: alignment, openness, forwardness, distance. */
  function tryPass(passer) {
    const b = world.ball;
    if (b.owner !== passer) return 0;
    let best = null;
    let bestScore = -Infinity;
    const attackDir = passer.team === 0 ? 1 : -1;
    for (const mate of outfield(passer.team)) {
      if (mate === passer) continue;
      const dx = mate.x - passer.x;
      const dy = mate.y - passer.y;
      const d = Math.hypot(dx, dy) || 1;
      const align = (dx / d) * passer.fx + (dy / d) * passer.fy;
      let foeD = Infinity;
      for (const foe of world.players) {
        if (foe.team === passer.team) continue;
        foeD = Math.min(foeD, dist(mate.x, mate.y, foe.x, foe.y));
      }
      const open = Math.min(1, foeD / 150);
      const fwd = clamp(((mate.x - passer.x) * attackDir) / 300, 0, 1);
      const score = align * 1.6 + open * 1.2 + fwd * 1.0 - d / 900;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    if (!best) return 0;
    // Aim a quarter of a second ahead of the receiver's run.
    const tx = best.x + best.vx * 0.28;
    const ty = best.y + best.vy * 0.28;
    const dx = tx - b.x;
    const dy = ty - b.y;
    const d = Math.hypot(dx, dy) || 1;
    const speed = clamp(d * 2.1, BALL.passMin, BALL.passMax);
    b.vx = (dx / d) * speed;
    b.vy = (dy / d) * speed;
    b.vz = 0;
    b.owner = null;
    b.shotAt = null;
    b.lastTouch = passer;
    world.kickCooldownT = 0.3;
    return EVENT_PASS;
  }

  /** Shoot at the opponent goal: far corner, or a clicked point in the mouth. */
  function tryShoot(shooter, aimX, aimY) {
    const b = world.ball;
    if (b.owner !== shooter) return 0;
    const goalX = attackGoalX(shooter.team);
    let ty;
    if (aimX !== null && aimX !== undefined && aimY !== null && aimY !== undefined) {
      ty = clamp(aimY, GOAL.mouthTop + 14, GOAL.mouthBottom - 14);
    } else {
      const keeper = keeperOf(1 - shooter.team);
      ty = keeper.y <= GOAL.centreY ? GOAL.mouthBottom - 12 : GOAL.mouthTop + 12;
      ty += (random() * 2 - 1) * 12;
      ty = clamp(ty, GOAL.mouthTop + 8, GOAL.mouthBottom - 8);
    }
    const dx = goalX - b.x;
    const dy = ty - b.y;
    const d = Math.hypot(dx, dy) || 1;
    b.vx = (dx / d) * BALL.shotSpeed;
    b.vy = (dy / d) * BALL.shotSpeed;
    b.vz = BALL.shotRiseMin + random() * (BALL.shotRiseMax - BALL.shotRiseMin);
    b.owner = null;
    b.shotAt = world.elapsed;
    b.lastTouch = shooter;
    world.kickCooldownT = 0.3;
    world.shots[shooter.team] += 1;
    return EVENT_KICK;
  }

  /** A tackle pokes the ball loose and stumbles the carrier. */
  function tryTackle(tackler) {
    const b = world.ball;
    if (tackler.tackleT > 0) return 0;
    const carrier = b.owner;
    if (!carrier || carrier.team === tackler.team) return 0;
    // A carrier who has only just trapped the ball gets a first touch: the
    // tackler has to wait for the grace to run out. Without it, the
    // loose-ball chaser — already standing on the ball when it is trapped —
    // tackles in the same breath, and no possession ever lasts.
    if (carrier.graceT > 0) return 0;
    const d = dist(tackler.x, tackler.y, carrier.x, carrier.y);
    if (d > PLAYER.tackleCheck) return 0;
    const dx = carrier.x - tackler.x;
    const dy = carrier.y - tackler.y;
    const len = Math.hypot(dx, dy) || 1;
    b.owner = null;
    b.vx = (dx / len) * BALL.tacklePoke;
    b.vy = (dy / len) * BALL.tacklePoke;
    b.vz = 70;
    b.shotAt = null;
    carrier.stumbleT = 0.5;
    carrier.blockedT = 0.8;
    tackler.tackleT = PLAYER.tackleCooldown;
    b.lastTouch = tackler;
    world.kickCooldownT = 0.3;
    say(`${tackler.name} wins it back with a crunching tackle!`);
    return EVENT_TACKLE;
  }

  // ---- AI ------------------------------------------------------------------

  /** The nearest home outfield player who is not the controlled one. */
  function nearestFreeHome(targetX, targetY) {
    let best = null;
    let bestD = Infinity;
    for (const p of outfield(0)) {
      if (world.players.indexOf(p) === world.controlledIndex) continue;
      const d = dist(p.x, p.y, targetX, targetY);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  /** Home teammates: chase a loose ball, press the away carrier, or push up. */
  function moveTeammates(dt) {
    const b = world.ball;
    const carrier = b.owner;
    const chaser = !carrier ? nearestFreeHome(b.x, b.y) : null;
    const presser = carrier && carrier.team === 1 ? nearestFreeHome(carrier.x, carrier.y) : null;
    let events = 0;
    for (const p of outfield(0)) {
      if (world.players.indexOf(p) === world.controlledIndex) continue;
      if (p === chaser) {
        moveToward(p, b.x, b.y, PLAYER.aiSpeed, dt);
      } else if (p === presser) {
        moveToward(p, carrier.x, carrier.y, PLAYER.aiSpeed, dt);
        if (dist(p.x, p.y, carrier.x, carrier.y) <= PLAYER.tackleCheck) events |= tryTackle(p);
      } else if (carrier && carrier.team === 0) {
        moveToward(p, p.anchorX + 70, p.anchorY, PLAYER.aiSpeed, dt);
      } else {
        moveToward(p, p.anchorX, p.anchorY, PLAYER.aiSpeed, dt);
      }
    }
    return events;
  }

  /** The away team's shape: press, chase, or hold a spot shifted at the ball. */
  function moveOpponents(dt) {
    const b = world.ball;
    const carrier = b.owner;
    const centre = { x: FIELD.width / 2, y: GOAL.centreY };
    let presser = null;
    let chaser = null;
    if (carrier && carrier.team === 0) {
      let bestD = Infinity;
      for (const p of outfield(1)) {
        const d = dist(p.x, p.y, carrier.x, carrier.y);
        if (d < bestD) {
          bestD = d;
          presser = p;
        }
      }
    } else if (!carrier) {
      let bestD = Infinity;
      for (const p of outfield(1)) {
        const d = dist(p.x, p.y, b.x, b.y);
        if (d < bestD) {
          bestD = d;
          chaser = p;
        }
      }
    }
    let events = 0;
    for (const p of outfield(1)) {
      if (carrier === p) {
        // The away carrier dribbles at a point just in front of the goal,
        // veering around the nearest defender. The point is inside the
        // pitch: running onto the goal line would leave them shooting
        // from behind it.
        const goalX = attackGoalX(1);
        let tx = goalX + 80;
        let ty = GOAL.centreY;
        let nearest = null;
        let nd = Infinity;
        for (const foe of world.players) {
          if (foe.team !== 0) continue;
          const d = dist(p.x, p.y, foe.x, foe.y);
          if (d < nd) {
            nd = d;
            nearest = foe;
          }
        }
        const dx = goalX - p.x;
        const dy = GOAL.centreY - p.y;
        const gd = Math.hypot(dx, dy) || 1;
        if (nearest && nd < 100) {
          const cross = (dx / gd) * (nearest.y - p.y) - (dy / gd) * (nearest.x - p.x);
          const veer = cross > 0 ? -1 : 1;
          tx += (-dy / gd) * 70 * veer;
          ty += (dx / gd) * 70 * veer;
        }
        moveToward(p, tx, ty, PLAYER.aiSpeed * PLAYER.dribble, dt);
        // Pressed: slip a pass. Close in, and in front of the line: shoot.
        // The away carrier passes a little more readily than the raw
        // numbers suggest, or the home press — two tacklers on every
        // carrier — would strangle every attack before it starts.
        let foeD = Infinity;
        for (const foe of world.players) {
          if (foe.team !== 0) continue;
          foeD = Math.min(foeD, dist(p.x, p.y, foe.x, foe.y));
        }
        if (foeD < 60 && random() < 0.04) events |= tryPass(p);
        else if (gd < 250 && p.x > goalX + 30) events |= tryShoot(p, null, null);
      } else if (p === presser) {
        moveToward(p, carrier.x, carrier.y, PLAYER.aiSpeed, dt);
        if (dist(p.x, p.y, carrier.x, carrier.y) <= PLAYER.tackleCheck) events |= tryTackle(p);
      } else if (p === chaser) {
        moveToward(p, b.x, b.y, PLAYER.aiSpeed, dt);
      } else {
        const tx = clamp(p.anchorX + (b.x - centre.x) * 0.22, PITCH.x, PITCH.x + PITCH.w);
        const ty = clamp(p.anchorY + (b.y - centre.y) * 0.28, PITCH.y, PITCH.y + PITCH.h);
        moveToward(p, tx, ty, PLAYER.aiSpeed, dt);
      }
    }
    return events;
  }

  /** Both keepers: track the line, dive at a shot, or hold the ball. */
  function moveKeepers(dt) {
    const b = world.ball;
    for (let team = 0; team < 2; team++) {
      const gk = keeperOf(team);
      if (b.owner === gk) continue;
      const lineX = defendGoalX(team);
      const out = team === 0 ? 1 : -1;
      const movingAtGoal = team === 0 ? b.vx < 0 : b.vx > 0;
      const shotComing =
        !b.owner &&
        b.z < 60 &&
        movingAtGoal &&
        Math.abs(b.x - lineX) < 300 &&
        b.shotAt !== null;
      if (shotComing && world.elapsed - b.shotAt < 0.15) {
        // The reaction delay: the keeper is still reading the strike and
        // holds their ground — they neither track nor dive yet. A corner
        // shot from inside 250 px crosses the line before the keeper can
        // cover the ground to it, so a well-placed shot beats them.
        continue;
      }
      if (shotComing) {
        // Dive at where the ball will cross the line.
        const t = clamp(Math.abs(lineX - b.x) / Math.abs(b.vx || 1), 0, 1.2);
        const predY = clamp(b.y + b.vy * t, GOAL.mouthTop - 12, GOAL.mouthBottom + 12);
        moveToward(gk, lineX + out * 4, predY, PLAYER.gkDive, dt);
      } else {
        // Shuffle along the line with the ball, edging out as it nears midfield.
        const ty = clamp(GOAL.centreY + 0.4 * (b.y - GOAL.centreY), GOAL.mouthTop - 12, GOAL.mouthBottom + 12);
        const push = 8 + Math.min(30, Math.abs(b.x - lineX) * 0.03);
        moveToward(gk, lineX + out * push, ty, PLAYER.gkSpeed, dt);
      }
    }
  }

  /** A keeper who claims the ball stands still and plays it out. */
  function keeperDistribution(dt) {
    const b = world.ball;
    let events = 0;
    for (let team = 0; team < 2; team++) {
      const gk = keeperOf(team);
      if (b.owner !== gk) continue;
      gk.holdT += dt;
      let nearestFoe = Infinity;
      for (const foe of world.players) {
        if (foe.team === team) continue;
        nearestFoe = Math.min(nearestFoe, dist(gk.x, gk.y, foe.x, foe.y));
      }
      if (gk.holdT >= 1.0 || nearestFoe < 45) {
        const mates = outfield(team);
        const mate = mates[Math.floor(random() * mates.length)];
        const dx = mate.x - gk.x;
        const dy = mate.y - gk.y;
        const d = Math.hypot(dx, dy) || 1;
        b.vx = (dx / d) * 620;
        b.vy = (dy / d) * 620;
        b.vz = 150;
        b.owner = null;
        b.shotAt = null;
        b.lastTouch = gk;
        world.kickCooldownT = 0.3;
        gk.holdT = 0;
        events |= EVENT_KICK;
      }
    }
    return events;
  }

  // ---- ball ------------------------------------------------------------------

  /** A goal: score it, celebrate, and hand the kickoff to the conceding team. */
  function scoreGoal(team, lineX) {
    const b = world.ball;
    world.score[team] += 1;
    world.scorer = b.lastTouch;
    world.concedingTeam = 1 - team;
    world.phase = PHASE_CELEBRATE;
    world.celebrateT = CELEBRATE_SECONDS;
    world.crowd = 1;
    const scorerName = world.scorer ? world.scorer.name : 'An unknown hero';
    say(`GOAL! ${scorerName} scores for ${TEAMS[team].name} — ${world.score[0]}-${world.score[1]}.`);
    // The net catches the ball: it stops just past the line, nearly dead.
    b.x = lineX + (team === 0 ? 1 : -1) * GOAL.depth;
    b.vx *= 0.25;
    b.vy *= 0.25;
    b.vz = 0;
    b.shotAt = null;
  }

  /**
   * One goal line: a low ball inside the mouth scores, a ball near a post
   * pings off it, anything else (outside the mouth, or over the bar) bounces
   * back into play.
   */
  function goalLine(prevX, prevY, lineX, scoringTeam) {
    const b = world.ball;
    const dir = scoringTeam === 0 ? 1 : -1; // home scores moving right
    const crossed = dir > 0 ? prevX < lineX && b.x >= lineX : prevX > lineX && b.x <= lineX;
    if (!crossed) return 0;
    const t = (lineX - prevX) / (b.x - prevX || 1);
    const crossY = prevY + (b.y - prevY) * t;
    if (b.z < 60 && (Math.abs(crossY - GOAL.mouthTop) < 12 || Math.abs(crossY - GOAL.mouthBottom) < 12)) {
      b.x = lineX - dir;
      b.vx = -b.vx * 0.7;
      say('Off the post!');
      return EVENT_POST;
    }
    if (b.z < 60 && crossY >= GOAL.mouthTop && crossY <= GOAL.mouthBottom) {
      scoreGoal(scoringTeam, lineX);
      return EVENT_GOAL;
    }
    b.x = lineX - dir;
    b.vx = -b.vx * 0.55;
    return 0;
  }

  /** A free ball: drag, gravity, bounce, walls, posts and goals. */
  function updateBall(dt) {
    const b = world.ball;
    if (b.owner) {
      b.x = b.owner.x + b.owner.fx * 18;
      b.y = b.owner.y + b.owner.fy * 18;
      b.z = 0;
      b.vx = 0;
      b.vy = 0;
      b.vz = 0;
      return 0;
    }
    const prevX = b.x;
    const prevY = b.y;
    const fric = b.z > 0.5 ? BALL.airFriction : BALL.groundFriction;
    const drag = Math.exp(-fric * dt);
    b.vx *= drag;
    b.vy *= drag;
    if (b.z > 0 || b.vz > 0) b.vz -= BALL.gravity * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    let events = 0;
    if (b.z < 0) {
      b.z = 0;
      if (b.vz < -70) {
        b.vz = -b.vz * BALL.bounce;
        events |= EVENT_BOUNCE;
      } else {
        b.vz = 0;
      }
    }
    // Touchlines bounce the ball back.
    if (b.y < PITCH.y) {
      b.y = PITCH.y;
      b.vy = Math.abs(b.vy) * 0.55;
    } else if (b.y > PITCH.y + PITCH.h) {
      b.y = PITCH.y + PITCH.h;
      b.vy = -Math.abs(b.vy) * 0.55;
    }
    // The goal lines: home defends the left, away the right.
    events |= goalLine(prevX, prevY, PITCH.x, 1);
    if (world.phase !== PHASE_CELEBRATE) events |= goalLine(prevX, prevY, PITCH.x + PITCH.w, 0);
    return events;
  }

  /** Traps and keeper parries for a free ball. */
  function tryPickups() {
    const b = world.ball;
    if (b.owner) return 0;
    const speed = Math.hypot(b.vx, b.vy);
    // A keeper within reach of a fast ball at their own goal parries it.
    if (speed >= 520 && b.z < 55) {
      for (let team = 0; team < 2; team++) {
        const gk = keeperOf(team);
        const lineX = defendGoalX(team);
        if (Math.abs(b.x - lineX) > 320) continue;
        const toward = team === 0 ? b.vx < 0 : b.vx > 0;
        if (!toward) continue;
        if (dist(b.x, b.y, gk.x, gk.y) < 27) {
          const away = team === 0 ? 1 : -1;
          const side = random() < 0.5 ? -1 : 1;
          b.vx = away * 260 + (random() - 0.5) * 120;
          b.vy = side * 260;
          b.vz = 200;
          b.shotAt = null;
          world.saves[team] += 1;
          say(`What a save by ${gk.name}!`);
          return EVENT_SAVE;
        }
      }
    }
    // A slow, low ball within reach is trapped by the nearest player.
    if (speed < 520 && b.z < 28) {
      let best = null;
      let bestD = PLAYER.pickupRange;
      for (const p of world.players) {
        if (p === b.lastTouch && world.kickCooldownT > 0) continue;
        if (p.blockedT > 0) continue;
        const d = dist(b.x, b.y, p.x, p.y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      if (best) {
        b.owner = best;
        b.z = 0;
        b.vx = 0;
        b.vy = 0;
        b.vz = 0;
        b.shotAt = null;
        best.graceT = 1.0;
        if (best.role === 'GK') {
          best.holdT = 0;
          say(`${best.name} claims it and plays it out.`);
        }
        return 0;
      }
    }
    return 0;
  }

  // ---- the step ------------------------------------------------------------

  /**
   * Advance the match by dt. `drive` is the controlled player's input
   * ({mx, my, sprint, pass, shoot, tackle, aimX, aimY}) or null on the title
   * screen. Returns the EVENT_* flags raised this step.
   */
  function step(dt, drive) {
    if (world.phase === PHASE_TITLE || world.phase === PHASE_OVER) return 0;
    let events = 0;
    // The clock keeps running through celebrations; at 0 the match ends
    // at once, and a goal scored in the same breath still counts.
    world.elapsed += dt;
    world.clock = MATCH_SECONDS - world.elapsed;
    if (world.elapsed >= MATCH_SECONDS) {
      finishMatch();
      return EVENT_END | EVENT_WHISTLE;
    }
    if (world.phase === PHASE_CELEBRATE) {
      world.celebrateT -= dt;
      world.crowd = Math.max(0.3, world.crowd - dt * 0.25);
      tickCommentary(dt);
      if (world.celebrateT <= 0) {
        kickoff(world.concedingTeam, true);
        events |= EVENT_KICKOFF;
      }
      return events;
    }
    for (const p of world.players) {
      p.tackleT = Math.max(0, p.tackleT - dt);
      p.blockedT = Math.max(0, p.blockedT - dt);
      p.stumbleT = Math.max(0, p.stumbleT - dt);
      p.graceT = Math.max(0, p.graceT - dt);
    }
    world.kickCooldownT = Math.max(0, world.kickCooldownT - dt);
    world.crowd = Math.max(0.3, world.crowd - dt * 0.25);
    tickCommentary(dt);

    updateControlled();
    moveControlled(drive, dt);
    // The controlled player's ball actions go before the AI moves: a pass
    // leads its receiver by the receiver's velocity as of the last completed
    // step, not by a velocity the AI is about to give them this step.
    if (drive) {
      const controlled = world.players[world.controlledIndex];
      if (drive.pass) events |= tryPass(controlled);
      if (drive.shoot) events |= tryShoot(controlled, drive.aimX, drive.aimY);
      if (drive.tackle) events |= tryTackle(controlled);
    }
    events |= moveTeammates(dt);
    events |= moveOpponents(dt);
    moveKeepers(dt);
    events |= keeperDistribution(dt);
    events |= updateBall(dt);
    events |= tryPickups();
    return events;
  }

  reset();

  return {
    state: world,
    players: world.players,
    ball: world.ball,
    get score() {
      return world.score;
    },
    get elapsed() {
      return world.elapsed;
    },
    get clock() {
      return world.clock;
    },
    get phase() {
      return world.phase;
    },
    get celebrateT() {
      return world.celebrateT;
    },
    get scorer() {
      return world.scorer;
    },
    get commentary() {
      return world.commentary;
    },
    get crowd() {
      return world.crowd;
    },
    get controlledIndex() {
      return world.controlledIndex;
    },
    get result() {
      return world.result;
    },
    get shots() {
      return world.shots;
    },
    get saves() {
      return world.saves;
    },
    reset,
    startMatch,
    step,
  };
}
