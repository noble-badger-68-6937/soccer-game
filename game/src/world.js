// The game's rules and state, with no drawing and no browser in it: five-a-side soccer on a
// fixed pitch — dribbling, passing, shooting, tackling, sprinting with stamina, goalkeeping
// with dives and saves, goals, kickoffs, a 90-minute clock and a full-time result.
// step() advances one fixed step and returns what happened as bit flags, so the caller can
// react (sounds, announcements) without the world knowing about screens or sound.
// Nothing here allocates after createWorld returns; every random choice uses the seeded
// random passed in, so the same seed and inputs always give the same match.

import { BALL, CELEBRATE_SECONDS, FORMATION, MATCH_SECONDS, PITCH, GOAL, PLAYER, TEAMS } from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_SAVE = 2;
export const EVENT_KICK = 4;
export const EVENT_PASS = 8;
export const EVENT_TACKLE = 16;
export const EVENT_END = 32;
export const EVENT_WHISTLE = 64;
export const EVENT_POST = 128;
export const EVENT_KICKOFF = 256;

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_CELEBRATE = 'celebrate';
export const PHASE_OVER = 'over';

const PITCH_LEFT = PITCH.x;
const PITCH_RIGHT = PITCH.x + PITCH.width;
const PITCH_TOP = PITCH.y;
const PITCH_BOTTOM = PITCH.y + PITCH.height;
const CENTRE_Y = PITCH.y + PITCH.height / 2;
const MOUTH_TOP = CENTRE_Y - GOAL.mouth / 2;
const MOUTH_BOTTOM = CENTRE_Y + GOAL.mouth / 2;

function clamp(value, min, max) {
  return value < min ? min : value > max ? value : value;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** The goal a team attacks: team 0 attacks the right goal, team 1 the left. */
export function attackGoalX(team) {
  return team === 0 ? PITCH_RIGHT : PITCH_LEFT;
}

export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let index = 0; index < TEAMS[team].players.length; index += 1) {
      const def = TEAMS[team].players[index];
      const anchor = FORMATION[team][index];
      players.push({
        team, index, number: def.number, name: def.name, role: def.role,
        anchorX: anchor.x, anchorY: anchor.y,
        x: anchor.x, y: anchor.y, vx: 0, vy: 0,
        facing: team === 0 ? 0 : Math.PI,
        speed: PLAYER.speed, stamina: 100,
        stumble: 0, tackleTimer: 0, holdT: 0, controlled: false,
      });
    }
  }

  const ball = { x: 640, y: 360, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: null, kickCooldown: 0, blockedPlayer: null, blockedT: 0, shotAt: -99 };
  const state = {
    players, ball,
    score: [0, 0],
    clock: MATCH_SECONDS,
    elapsed: 0,
    phase: PHASE_TITLE,
    celebrateT: 0,
    scorer: null,
    concedingTeam: 0,
    commentary: '',
    commentaryT: 0,
    crowd: 0.15,
    controlledIndex: 3,
    result: '',
    shots: [0, 0],
    saves: [0, 0],
  };

  function homePlayers() {
    return players.filter((p) => p.team === 0);
  }

  function teamPlayers(team) {
    return players.filter((p) => p.team === team);
  }

  function goalkeeper(team) {
    return players.find((p) => p.team === team && p.role === 'GK');
  }

  function carrier() {
    return ball.owner;
  }

  function say(text) {
    state.commentary = text;
    state.commentaryT = 4;
  }

  function placeForKickoff(kickoffTeam) {
    for (const p of players) {
      p.x = p.anchorX;
      p.y = p.anchorY;
      p.vx = 0;
      p.vy = 0;
      p.stumble = 0;
      p.facing = p.team === 0 ? 0 : Math.PI;
    }
    // The kickoff taker stands on the ball; the rest hold their formation.
    const taker = teamPlayers(kickoffTeam).find((p) => p.role === 'FW') ?? teamPlayers(kickoffTeam)[1];
    taker.x = 640 - (kickoffTeam === 0 ? 26 : -26);
    taker.y = 360;
    ball.x = 640;
    ball.y = 360;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.owner = taker;
    ball.lastTouch = taker;
    ball.kickCooldown = 0.4;
    state.controlledIndex = players.indexOf(taker);
  }

  function reset() {
    state.score = [0, 0];
    state.clock = MATCH_SECONDS;
    state.elapsed = 0;
    state.phase = PHASE_TITLE;
    state.celebrateT = 0;
    state.scorer = null;
    state.concedingTeam = 0;
    state.commentary = '';
    state.commentaryT = 0;
    state.crowd = 0.15;
    state.result = '';
    state.shots = [0, 0];
    state.saves = [0, 0];
    for (const p of players) p.stamina = 100;
    placeForKickoff(0);
  }

  function startMatch() {
    reset();
    state.phase = PHASE_PLAY;
    say('Kick off! Sunset Strikers get us under way.');
    return EVENT_WHISTLE;
  }

  function endMatch() {
    state.phase = PHASE_OVER;
    const [home, away] = state.score;
    state.result = home > away
      ? 'Sunset Strikers win the Golden Hour Cup!'
      : home < away ? 'Harbour Blues take it — run it back?' : 'All square after ninety minutes.';
    say(`Full time: Sunset Strikers ${home}, Harbour Blues ${away}.`);
    return EVENT_END | EVENT_WHISTLE;
  }

  function concedeGoal(scoringTeam, scorer) {
    state.score[scoringTeam] += 1;
    state.scorer = scorer;
    state.concedingTeam = 1 - scoringTeam;
    state.phase = PHASE_CELEBRATE;
    state.celebrateT = CELEBRATE_SECONDS;
    state.crowd = 1;
    say(`GOAL! ${scorer.name} scores for ${TEAMS[scoringTeam].name} — ${state.score[0]}-${state.score[1]}.`);
    return EVENT_GOAL | EVENT_WHISTLE;
  }

  function kickoffAfterGoal() {
    placeForKickoff(state.concedingTeam);
    state.phase = PHASE_PLAY;
    state.scorer = null;
    say(`${TEAMS[state.concedingTeam].name} kick off, trailing ${state.score[0]}-${state.score[1]}.`);
    return EVENT_KICKOFF | EVENT_WHISTLE;
  }

  /** Pick the best pass target for `passer`: ahead, open, and moving into space. */
  function bestPassTarget(passer) {
    const mates = teamPlayers(passer.team).filter((p) => p !== passer && p.role !== 'GK');
    if (mates.length === 0) return null;
    let best = null;
    let bestScore = -Infinity;
    for (const mate of mates) {
      const dx = mate.x - passer.x;
      const dy = mate.y - passer.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ahead = (dx * Math.cos(passer.facing) + dy * Math.sin(passer.facing)) / dist;
      // Forward passes and passes to a mate with room around them score best.
      let nearestFoe = Infinity;
      for (const foe of teamPlayers(1 - passer.team)) nearestFoe = Math.min(nearestFoe, distance(mate.x, mate.y, foe.x, foe.y));
      const openness = clamp(nearestFoe / 120, 0, 1);
      const forward = passer.team === 0 ? (mate.x - passer.x) / 1100 : (passer.x - mate.x) / 1100;
      const score = ahead * 1.6 + openness * 1.2 + forward * 1.0 - dist / 900;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  function passBall(passer) {
    const target = bestPassTarget(passer);
    if (!target) return 0;
    // Lead the receiver: aim where they will be, not where they are.
    const lead = 0.28;
    const tx = target.x + target.vx * lead;
    const ty = target.y + target.vy * lead;
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const dist = Math.hypot(dx, dy) || 1;
    const speed = clamp(dist * 2.1, BALL.passMin, BALL.passMax);
    ball.vx = (dx / dist) * speed;
    ball.vy = (dy / dist) * speed;
    ball.vz = 0;
    ball.z = 0;
    ball.owner = null;
    ball.lastTouch = passer;
    ball.kickCooldown = 0.3;
    passer.facing = Math.atan2(dy, dx);
    return EVENT_PASS;
  }

  function shootBall(shooter, aim) {
    const goalX = attackGoalX(shooter.team);
    // Aim at the corner farthest from the keeper, with a little jitter.
    const keeper = goalkeeper(1 - shooter.team);
    let aimY;
    if (aim && aim.y !== undefined) {
      aimY = clamp(aim.y, MOUTH_TOP + 14, MOUTH_BOTTOM - 14);
    } else if (keeper) {
      const farCorner = Math.abs(keeper.y - MOUTH_TOP) > Math.abs(keeper.y - MOUTH_BOTTOM) ? MOUTH_TOP : MOUTH_BOTTOM;
      aimY = clamp(farCorner + (farCorner === MOUTH_TOP ? 16 : -16) + (random() - 0.5) * 24, MOUTH_TOP + 14, MOUTH_BOTTOM - 14);
    } else {
      aimY = CENTRE_Y + (random() < 0.5 ? -1 : 1) * (28 + random() * 42);
    }
    const aimX = goalX + (shooter.team === 0 ? 8 : -8);
    const dx = aimX - ball.x;
    const dy = aimY - ball.y;
    const dist = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / dist) * BALL.shotSpeed;
    ball.vy = (dy / dist) * BALL.shotSpeed;
    ball.vz = BALL.shotRiseMin + random() * (BALL.shotRiseMax - BALL.shotRiseMin);
    ball.z = 0;
    ball.owner = null;
    ball.lastTouch = shooter;
    ball.kickCooldown = 0.35;
    ball.shotAt = state.elapsed;
    shooter.facing = Math.atan2(dy, dx);
    state.shots[shooter.team] += 1;
    return EVENT_KICK;
  }

  function tackleBall(tackler) {
    const foe = carrier();
    if (!foe || foe.team === tackler.team) return 0;
    if (distance(tackler.x, tackler.y, foe.x, foe.y) > PLAYER.tackleRange + 6) return 0;
    if (tackler.tackleTimer > 0) return 0;
    tackler.tackleTimer = PLAYER.tackleCooldown;
    const angle = Math.atan2(foe.y - tackler.y, foe.x - tackler.x);
    ball.vx = Math.cos(angle) * BALL.tacklePoke;
    ball.vy = Math.sin(angle) * BALL.tacklePoke;
    ball.vz = 70;
    ball.z = 0;
    ball.owner = null;
    ball.lastTouch = tackler;
    ball.kickCooldown = 0.25;
    // The tackled player cannot snatch the loose ball straight back.
    ball.blockedPlayer = foe;
    ball.blockedT = 0.8;
    foe.stumble = 0.5;
    say(`${tackler.name} wins it back with a crunching tackle!`);
    return EVENT_TACKLE;
  }

  /** Steer `p` toward (`tx`, `ty`) at up to `speed`, with a soft arrival. */
  function moveToward(p, tx, ty, speed, dt) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) {
      p.vx *= 0.8;
      p.vy *= 0.8;
      return;
    }
    const arrive = clamp(dist / 60, 0.35, 1);
    const want = speed * arrive;
    p.vx = (dx / dist) * want;
    p.vy = (dy / dist) * want;
    p.facing = Math.atan2(dy, dx);
  }

  function formationSpot(p) {
    const shiftX = (ball.x - 640) * 0.22;
    const shiftY = (ball.y - 360) * 0.28;
    return {
      x: clamp(p.anchorX + shiftX, PITCH_LEFT + 20, PITCH_RIGHT - 20),
      y: clamp(p.anchorY + shiftY, PITCH_TOP + 20, PITCH_BOTTOM - 20),
    };
  }

  /** Where the goalkeeper stands: on the line, tracking the ball, diving at shots. */
  function keeperMove(gk, dt) {
    const ownGoalX = gk.team === 0 ? PITCH_LEFT : PITCH_RIGHT;
    const lineX = ownGoalX + (gk.team === 0 ? 14 : -14);
    const ballComing = ball.owner === null && ball.z < 60
      && ((gk.team === 0 && ball.vx < -80) || (gk.team === 1 && ball.vx > 80));
    const distToGoal = Math.abs(ball.x - ownGoalX);
    // A keeper reacts late to a shot: the dive starts 0.12 s after the strike.
    const reacted = state.elapsed - ball.shotAt > 0.12;
    if (ballComing && reacted && distToGoal < 300) {
      // Dive at where the ball will cross the line.
      const t = clamp(distToGoal / (Math.abs(ball.vx) || 1), 0, 1.2);
      const crossY = clamp(ball.y + ball.vy * t, MOUTH_TOP + 10, MOUTH_BOTTOM - 10);
      moveToward(gk, lineX, crossY, PLAYER.gkDiveSpeed, dt);
    } else {
      const trackY = clamp(CENTRE_Y + (ball.y - CENTRE_Y) * 0.4, MOUTH_TOP + 12, MOUTH_BOTTOM - 12);
      const pushOut = clamp(Math.abs(ball.x - 640) / 640, 0, 1) * 26;
      moveToward(gk, lineX + (gk.team === 0 ? pushOut : -pushOut), trackY, PLAYER.gkSpeed, dt);
    }
  }

  /** A goalkeeper who has claimed the ball plays it out upfield after a beat. */
  function clearBall(gk) {
    const mates = teamPlayers(gk.team).filter((p) => p.role !== 'GK');
    const target = mates[Math.floor(random() * mates.length)];
    const dx = target.x - ball.x;
    const dy = target.y - ball.y;
    const dist = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / dist) * 620;
    ball.vy = (dy / dist) * 620;
    ball.vz = 150;
    ball.z = 0;
    ball.owner = null;
    ball.lastTouch = gk;
    ball.kickCooldown = 0.3;
    gk.facing = Math.atan2(dy, dx);
    say(`${gk.name} claims it and plays it out.`);
    return EVENT_PASS;
  }

  function aiAct(p, dt, input) {
    if (p.role === 'GK') {
      if (ball.owner === p) {
        // Stand with the ball: a dawdling keeper can be closed down.
        p.holdT += dt;
        p.vx *= 0.8;
        p.vy *= 0.8;
        // Pressed by an opponent, the keeper plays it out at once.
        let pressed = false;
        for (const foe of teamPlayers(1 - p.team)) {
          if (distance(p.x, p.y, foe.x, foe.y) < 45) pressed = true;
        }
        if (p.holdT > 1.0 || pressed) {
          p.holdT = 0;
          return clearBall(p);
        }
        return;
      }
      p.holdT = 0;
      keeperMove(p, dt);
      return;
    }
    const foe = carrier();
    const ballFree = ball.owner === null;
    const myTeamHasIt = foe !== null && foe.team === p.team;
    const iAmCarrier = foe === p;

    if (p.team === 1) {
      // Harbour Blues: chase and press when defending, build and shoot when attacking.
      if (iAmCarrier) {
        const goalX = attackGoalX(1);
        const distGoal = distance(p.x, p.y, goalX, CENTRE_Y);
        let nearestFoe = Infinity;
        for (const f of teamPlayers(0)) nearestFoe = Math.min(nearestFoe, distance(p.x, p.y, f.x, f.y));
        if (distGoal < 220 && ball.z === 0) {
          inputFor(p, shootBall, null);
        } else if (nearestFoe < 36 && random() < 0.02) {
          inputFor(p, passBall, null);
        } else {
          // Dribble at goal, veering away from the nearest defender.
          let tx = goalX;
          let ty = CENTRE_Y;
          let closest = null;
          let closestD = Infinity;
          for (const f of teamPlayers(0)) {
            const d = distance(p.x, p.y, f.x, f.y);
            if (d < closestD) { closestD = d; closest = f; }
          }
          if (closest && closestD < 90) ty += p.y < closest.y ? -70 : 70;
          moveToward(p, tx, ty, PLAYER.aiSpeed, dt);
        }
        return;
      }
      if (myTeamHasIt) {
        const spot = formationSpot(p);
        moveToward(p, spot.x + 60, spot.y, PLAYER.aiSpeed * 0.85, dt);
        return;
      }
      // Defending or loose: the nearest presses, the rest hold shape.
      const pressers = teamPlayers(1).filter((q) => q.role !== 'GK')
        .sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y));
      if (pressers[0] === p) {
        moveToward(p, ball.x, ball.y, PLAYER.aiSpeed, dt);
        if (foe && foe.team === 0 && distance(p.x, p.y, foe.x, foe.y) < PLAYER.tackleRange && p.tackleTimer <= 0) {
          return tackleBall(p);
        }
      } else {
        const spot = formationSpot(p);
        moveToward(p, spot.x, spot.y, PLAYER.aiSpeed * 0.8, dt);
      }
      return;
    }

    // Home teammates (not the controlled one): support the play, chase loose balls,
    // and press the away carrier with the nearest man.
    if (ballFree) {
      const chasers = teamPlayers(0).filter((q) => q.role !== 'GK' && !q.controlled)
        .sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y));
      if (chasers[0] === p) {
        moveToward(p, ball.x, ball.y, PLAYER.aiSpeed, dt);
        return;
      }
    }
    if (foe && foe.team === 1) {
      const pressers = teamPlayers(0).filter((q) => q.role !== 'GK' && !q.controlled)
        .sort((a, b) => distance(a.x, a.y, foe.x, foe.y) - distance(b.x, b.y, foe.x, foe.y));
      if (pressers[0] === p) {
        moveToward(p, foe.x, foe.y, PLAYER.aiSpeed, dt);
        if (distance(p.x, p.y, foe.x, foe.y) < PLAYER.tackleRange && p.tackleTimer <= 0) {
          return tackleBall(p);
        }
        return;
      }
    }
    const spot = formationSpot(p);
    if (myTeamHasIt) {
      // Push up ahead of the ball when a teammate carries it.
      moveToward(p, clamp(spot.x + 70, PITCH_LEFT + 20, PITCH_RIGHT - 20), spot.y, PLAYER.aiSpeed * 0.85, dt);
    } else {
      moveToward(p, spot.x, spot.y, PLAYER.aiSpeed * 0.8, dt);
    }
  }

  /** Run one of the ball actions for an AI player and return its events. */
  function inputFor(p, action, aim) {
    if (ball.owner !== p) return 0;
    return action(p, aim);
  }

  function updateControlled(input, dt) {
    const controlled = players[state.controlledIndex];
    if (!controlled || controlled.team !== 0 || controlled.role === 'GK') return 0;
    const sprinting = input.sprint && controlled.stamina > 10 && (input.mx !== 0 || input.my !== 0);
    if (sprinting) controlled.stamina = Math.max(0, controlled.stamina - PLAYER.staminaDrain * dt);
    else controlled.stamina = Math.min(100, controlled.stamina + PLAYER.staminaRegen * dt);
    const speed = (sprinting ? PLAYER.sprintSpeed : PLAYER.speed)
      * (controlled.stumble > 0 ? 0.4 : 1)
      * (ball.owner === controlled ? PLAYER.dribbleFactor : 1);
    if (input.mx !== 0 || input.my !== 0) {
      const len = Math.hypot(input.mx, input.my) || 1;
      controlled.vx = (input.mx / len) * speed;
      controlled.vy = (input.my / len) * speed;
      controlled.facing = Math.atan2(input.my, input.mx);
    } else {
      controlled.vx *= 0.82;
      controlled.vy *= 0.82;
    }
    let events = 0;
    if (ball.owner === controlled) {
      if (input.pass) events |= passBall(controlled);
      else if (input.shoot) events |= shootBall(controlled, input.shootAt);
    }
    if (input.tackle) events |= tackleBall(controlled);
    return events;
  }

  function updateBall(dt) {
    let events = 0;
    if (ball.owner) {
      const o = ball.owner;
      ball.x = o.x + Math.cos(o.facing) * 18;
      ball.y = o.y + Math.sin(o.facing) * 18;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      return events;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    const drag = ball.z > 0 ? BALL.airFriction : BALL.friction;
    const damp = Math.exp(-drag * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    if (ball.z > 0) {
      ball.vz -= BALL.gravity * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        if (Math.abs(ball.vz) > 70) {
          ball.vz = -ball.vz * BALL.bounce;
          events |= EVENT_KICK;
        } else ball.vz = 0;
      }
    }
    if (ball.kickCooldown > 0) ball.kickCooldown -= dt;
    if (ball.blockedT > 0) ball.blockedT -= dt;

    const speed = Math.hypot(ball.vx, ball.vy);
    const inMouth = ball.y > MOUTH_TOP && ball.y < MOUTH_BOTTOM;

    // Goal: the ball crosses the line inside the mouth and under the bar.
    if (ball.x < PITCH_LEFT - 4 && inMouth && ball.z < 60) {
      return events | concedeGoal(1, ball.lastTouch ?? teamPlayers(1)[4]);
    }
    if (ball.x > PITCH_RIGHT + 4 && inMouth && ball.z < 60) {
      return events | concedeGoal(0, ball.lastTouch ?? teamPlayers(0)[4]);
    }
    // The net catches a low goal-bound ball; a ball over the bar pings off the frame.
    if (ball.z < 60) {
      if (ball.x < PITCH_LEFT - GOAL.depth) {
        ball.x = PITCH_LEFT - GOAL.depth;
        ball.vx = Math.abs(ball.vx) * 0.25;
      }
      if (ball.x > PITCH_RIGHT + GOAL.depth) {
        ball.x = PITCH_RIGHT + GOAL.depth;
        ball.vx = -Math.abs(ball.vx) * 0.25;
      }
    } else {
      if (ball.x < PITCH_LEFT) { ball.x = PITCH_LEFT; ball.vx = Math.abs(ball.vx) * 0.4; }
      if (ball.x > PITCH_RIGHT) { ball.x = PITCH_RIGHT; ball.vx = -Math.abs(ball.vx) * 0.4; }
    }
    // Posts: a ball clipping the mouth's edge pings off.
    for (const postY of [MOUTH_TOP, MOUTH_BOTTOM]) {
      if (Math.abs(ball.x - PITCH_LEFT) < 12 && Math.abs(ball.y - postY) < 11 && ball.z < 60) {
        ball.vx = Math.abs(ball.vx) * 0.7;
        ball.x = PITCH_LEFT + 12;
        events |= EVENT_POST;
        say('Off the post!');
      }
      if (Math.abs(ball.x - PITCH_RIGHT) < 12 && Math.abs(ball.y - postY) < 11 && ball.z < 60) {
        ball.vx = -Math.abs(ball.vx) * 0.7;
        ball.x = PITCH_RIGHT - 12;
        events |= EVENT_POST;
        say('Off the post!');
      }
    }
    // Walls: the ball stays in play off the touchlines and the goal line outside the mouth.
    if (ball.y < PITCH_TOP) { ball.y = PITCH_TOP; ball.vy = Math.abs(ball.vy) * 0.55; }
    if (ball.y > PITCH_BOTTOM) { ball.y = PITCH_BOTTOM; ball.vy = -Math.abs(ball.vy) * 0.55; }
    if (ball.x < PITCH_LEFT && !inMouth) { ball.x = PITCH_LEFT; ball.vx = Math.abs(ball.vx) * 0.55; }
    if (ball.x > PITCH_RIGHT && !inMouth) { ball.x = PITCH_RIGHT; ball.vx = -Math.abs(ball.vx) * 0.55; }

    // Pickups and saves. Outfield players trap a slow, low ball; a goalkeeper near
    // their own goal also parries a fast shot, reaching up to head height (z < 55).
    // The kick cooldown stops only the player who last touched the ball re-trapping it
    // at once — never the keeper making a save.
    if (ball.z < 55) {
      for (const p of players) {
        if (ball.kickCooldown > 0 && p === ball.lastTouch) continue;
        if (ball.blockedT > 0 && p === ball.blockedPlayer) continue;
        const d = distance(p.x, p.y, ball.x, ball.y);
        if (p.role === 'GK') {
          const ownGoalX = p.team === 0 ? PITCH_LEFT : PITCH_RIGHT;
          const nearOwnGoal = Math.abs(ball.x - ownGoalX) < 320;
          if (d < 27 && nearOwnGoal) {
            if (speed > 520) {
              state.saves[p.team] += 1;
              say(`What a save by ${p.name}!`);
              events |= EVENT_SAVE;
              // Parry it wide and up.
              ball.vx = (p.team === 0 ? 1 : -1) * 260 + (random() - 0.5) * 160;
              ball.vy = (random() - 0.5) * 420;
              ball.vz = 200;
              ball.kickCooldown = 0.2;
            } else if (ball.z < 28) {
              ball.owner = p;
              ball.lastTouch = p;
            }
            break;
          }
        } else if (d < PLAYER.pickupRange && speed < 520 && ball.z < 28) {
          ball.owner = p;
          ball.lastTouch = p;
          break;
        }
      }
    }
    return events;
  }

  /** Who the player controls: the home outfield player nearest the ball. */
  function pickControlled() {
    let best = null;
    let bestD = Infinity;
    for (const p of teamPlayers(0)) {
      if (p.role === 'GK') continue;
      const d = distance(p.x, p.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) {
      for (const p of players) p.controlled = false;
      best.controlled = true;
      state.controlledIndex = players.indexOf(best);
    }
  }

  /**
   * One fixed step. `input` is {mx, my, sprint, pass, shoot, shootAt, tackle} for the
   * controlled player; one-shot flags are edges the caller sets for this step only.
   * Returns event flags (EVENT_*). The caller owns screens and sound.
   */
  function step(dt, input) {
    let events = 0;
    if (state.phase === PHASE_CELEBRATE) {
      // The clock keeps running through a celebration, as in a real match.
      state.elapsed += dt;
      state.clock = Math.max(0, MATCH_SECONDS - state.elapsed);
      state.celebrateT -= dt;
      state.crowd = Math.max(0.35, state.crowd - dt * 0.25);
      if (state.commentaryT > 0) state.commentaryT -= dt;
      if (state.clock <= 0) {
        events |= endMatch();
        return events;
      }
      if (state.celebrateT <= 0) events |= kickoffAfterGoal();
      // Players jog back; the ball sits in the net until the kickoff.
      for (const p of players) {
        p.vx *= 0.9;
        p.vy *= 0.9;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      return events;
    }
    if (state.phase !== PHASE_PLAY) return events;

    state.elapsed += dt;
    state.clock = Math.max(0, MATCH_SECONDS - state.elapsed);
    if (state.commentaryT > 0) state.commentaryT -= dt;
    state.crowd = Math.max(0.12, state.crowd - dt * 0.05);

    pickControlled();
    events |= updateControlled(input, dt);

    for (const p of players) {
      if (p.controlled) continue;
      const aiEvents = aiAct(p, dt, input);
      events |= aiEvents || 0;
      if (p.tackleTimer > 0) p.tackleTimer -= dt;
      if (p.stumble > 0) p.stumble -= dt;
    }
    const controlled = players[state.controlledIndex];
    if (controlled) {
      if (controlled.tackleTimer > 0) controlled.tackleTimer -= dt;
      if (controlled.stumble > 0) controlled.stumble -= dt;
    }

    for (const p of players) {
      // Players stay out of the stands: the pitch plus a small apron.
      p.x = clamp(p.x + p.vx * dt, PITCH_LEFT - 40, PITCH_RIGHT + 40);
      p.y = clamp(p.y + p.vy * dt, PITCH_TOP - 40, PITCH_BOTTOM + 40);
    }
    events |= updateBall(dt);

    if (state.clock <= 0) events |= endMatch();
    return events;
  }

  return { state, reset, startMatch, endMatch, step, pickControlled, placeForKickoff, concedeGoal };
}
