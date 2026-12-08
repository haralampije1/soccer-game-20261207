// Soccer game world — physics, entities, rules, AI
// Pure simulation, no rendering, no browser APIs
import {
  PITCH, STEP, BALL, PLAYER, TEAM, MATCH, AI, PALETTE, ACTION
} from './config.js';

export const PHASE = {
  MENU: 0,
  KICKOFF_HOME: 1,
  KICKOFF_AWAY: 2,
  PLAY: 3,
  GOAL_HOME: 4,
  GOAL_AWAY: 5,
  HALFTIME: 6,
  FULLTIME: 7,
  PAUSED: 8,
};

export const EVENT = {
  GOAL_HOME: 1,
  GOAL_AWAY: 2,
  HALFTIME: 4,
  FULLTIME: 8,
  KICKOFF: 16,
};

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
function len2(x, y) { return x * x + y * y; }
function len(x, y) { return Math.sqrt(x * x + y * y); }
function normalize(x, y) { const l = len(x, y); return l > 0 ? { x: x / l, y: y / l } : { x: 0, y: 0 }; }
function dot(ax, ay, bx, by) { return ax * bx + ay * by; }
function dist2(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
function dist(ax, ay, bx, by) { return Math.sqrt(dist2(ax, ay, bx, by)); }

// Team side: -1 = home (left), +1 = away (right)
function createPlayer(side, index, formationPos) {
  const isHome = side === -1;
  const colors = isHome ? TEAM.colors.home : TEAM.colors.away;
  const startX = isHome
    ? PITCH.centerX + formationPos.x * (PITCH.width / 2 - PITCH.penaltyDist - 40)
    : PITCH.centerX + formationPos.x * (PITCH.width / 2 - PITCH.penaltyDist - 40);
  const startY = PITCH.centerY + formationPos.y * (PITCH.height / 2 - 60);

  return {
    side,
    index,
    isGK: index === 0,
    x: startX,
    y: startY,
    vx: 0,
    vy: 0,
    targetX: startX,
    targetY: startY,
    hasBall: false,
    tackleCooldown: 0,
    stamina: 1,
    controlled: false,
    // Visual
    color: colors.primary,
    number: String(index + 1),
    // AI
    aiTimer: 0,
    role: index === 0 ? 'gk' : index <= 2 ? 'def' : index <= 4 ? 'mid' : 'fwd',
  };
}

function createBall() {
  return {
    x: PITCH.centerX,
    y: PITCH.centerY,
    vx: 0,
    vy: 0,
    owner: null,    // player index (with side) who last touched
    lastTouchSide: 0,
    inAir: false,
    airTime: 0,
  };
}

function createTeam(side) {
  const formation = side === -1 ? TEAM.formation.home : TEAM.formation.away;
  const players = [];
  for (let i = 0; i < formation.length; i++) {
    players.push(createPlayer(side, i, formation[i]));
  }
  return { side, players, score: 0, controlledIndex: 0 }; // 0 = GK for now, but we'll switch
}

export function createWorld(random) {
  const home = createTeam(-1);
  const away = createTeam(1);
  const ball = createBall();

  // Find non-GK player closest to ball for initial control
  let homeControlled = 1; // LB
  let awayControlled = 1; // RB (mirrored)

  home.controlledIndex = homeControlled;
  home.players[homeControlled].controlled = true;

  // Don't control away initially (human plays home)

  const state = {
    home,
    away,
    ball,
    phase: PHASE.MENU,
    matchTime: 0,
    half: 1, // 1 or 2
    halfTime: MATCH.halfDuration,
    addedTime: 0,
    goalScorer: null,
    goalSide: 0,
    events: 0,
    kickoffTimer: 0,
    message: '',
    messageTimer: 0,
    paused: false,
  };

  function resetMatch() {
    state.matchTime = 0;
    state.half = 1;
    state.halfTime = MATCH.halfDuration;
    state.addedTime = 0;
    state.home.score = 0;
    state.away.score = 0;
    state.phase = PHASE.KICKOFF_HOME;
    state.kickoffTimer = 1.5;
    state.message = 'Kick-off — 1st Half';
    state.messageTimer = 3;
    state.goalScorer = null;
    state.goalSide = 0;
    state.events = 0;
    state.paused = false;
    resetPositions(true);
  }

  function resetPositions(kickoff) {
    const formationHome = TEAM.formation.home;
    const formationAway = TEAM.formation.away;

    for (let i = 0; i < home.players.length; i++) {
      const p = home.players[i];
      const pos = formationHome[i];
      p.x = PITCH.centerX + pos.x * (PITCH.width / 2 - PITCH.penaltyDist - 40);
      p.y = PITCH.centerY + pos.y * (PITCH.height / 2 - 60);
      p.vx = 0; p.vy = 0;
      p.hasBall = false;
      p.tackleCooldown = 0;
      p.stamina = 1;
      p.controlled = (i === home.controlledIndex);
      p.targetX = p.x;
      p.targetY = p.y;
    }
    for (let i = 0; i < away.players.length; i++) {
      const p = away.players[i];
      const pos = formationAway[i];
      p.x = PITCH.centerX + pos.x * (PITCH.width / 2 - PITCH.penaltyDist - 40);
      p.y = PITCH.centerY + pos.y * (PITCH.height / 2 - 60);
      p.vx = 0; p.vy = 0;
      p.hasBall = false;
      p.tackleCooldown = 0;
      p.stamina = 1;
      p.controlled = false;
      p.targetX = p.x;
      p.targetY = p.y;
    }

    ball.x = PITCH.centerX;
    ball.y = PITCH.centerY;
    ball.vx = 0; ball.vy = 0;
    ball.owner = null;
    ball.lastTouchSide = 0;
    ball.inAir = false;
    ball.airTime = 0;

    if (kickoff) {
      // Ball goes to kickoff team's center midfielder
      const kickoffTeam = state.phase === PHASE.KICKOFF_HOME ? home : away;
      const cmIndex = 3; // LCM
      const cm = kickoffTeam.players[cmIndex];
      ball.x = cm.x;
      ball.y = cm.y;
      ball.owner = { side: kickoffTeam.side, index: cmIndex };
      cm.hasBall = true;
    }
  }

  function switchControl(team, direction) {
    const current = team.controlledIndex;
    // Find next non-GK player
    let next = current;
    for (let i = 0; i < team.players.length - 1; i++) {
      next = (next + direction + team.players.length) % team.players.length;
      if (next !== 0) break; // skip GK
    }
    if (next !== current) {
      team.players[current].controlled = false;
      team.players[next].controlled = true;
      team.controlledIndex = next;
    }
  }

  function getControlledPlayer(team) {
    return team.players[team.controlledIndex];
  }

  function playerBallDist(player) {
    return dist(player.x, player.y, ball.x, ball.y);
  }

  function canControlBall(player) {
    return playerBallDist(player) <= PLAYER.controlRange;
  }

  function applyPlayerPhysics(p, dt, moveX, moveY, sprint) {
    const maxSpd = PLAYER.maxSpeed * (sprint ? PLAYER.sprintMultiplier : 1);
    const accel = PLAYER.acceleration;

    // Target velocity
    const tvx = moveX * maxSpd;
    const tvy = moveY * maxSpd;

    // Accelerate toward target
    const dvx = tvx - p.vx;
    const dvy = tvy - p.vy;
    const maxAcc = accel * dt;
    const accLen = Math.sqrt(dvx * dvx + dvy * dvy);
    if (accLen > maxAcc) {
      p.vx += (dvx / accLen) * maxAcc;
      p.vy += (dvy / accLen) * maxAcc;
    } else {
      p.vx = tvx;
      p.vy = tvy;
    }

    // Stamina drain when sprinting
    if (sprint && (moveX !== 0 || moveY !== 0)) {
      p.stamina = Math.max(0, p.stamina - dt * 0.15);
    } else {
      p.stamina = Math.min(1, p.stamina + dt * 0.08);
    }

    // Move
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Pitch bounds (with margin for GK in goal)
    const margin = p.isGK ? PLAYER.radius + 20 : PLAYER.radius + 8;
    const halfW = PITCH.width / 2 - margin;
    const halfH = PITCH.height / 2 - margin;
    p.x = clamp(p.x, -halfW, halfW);
    p.y = clamp(p.y, -halfH, halfH);

    // Goal area restrictions for non-GK
    if (!p.isGK) {
      const goalY = PITCH.goalWidth / 2;
      const goalX = PITCH.width / 2 - PITCH.penaltyDist - PITCH.goalDepth;
      if (p.side === -1) {
        // Home goal on left
        if (p.x < -PITCH.width / 2 + PITCH.penaltyDist + PITCH.goalDepth + PLAYER.radius &&
            Math.abs(p.y) < goalY + PLAYER.radius) {
          p.x = -PITCH.width / 2 + PITCH.penaltyDist + PITCH.goalDepth + PLAYER.radius;
        }
      } else {
        // Away goal on right
        if (p.x > PITCH.width / 2 - PITCH.penaltyDist - PITCH.goalDepth - PLAYER.radius &&
            Math.abs(p.y) < goalY + PLAYER.radius) {
          p.x = PITCH.width / 2 - PITCH.penaltyDist - PITCH.goalDepth - PLAYER.radius;
        }
      }
    }

    // Tackle cooldown
    if (p.tackleCooldown > 0) p.tackleCooldown -= dt;
  }

  function applyBallPhysics(dt) {
    // Air drag
    if (ball.inAir) {
      ball.vx *= BALL.airDrag;
      ball.vy *= BALL.airDrag;
      ball.airTime += dt;
      if (ball.airTime > 0.15 && Math.abs(ball.vx) < 50 && Math.abs(ball.vy) < 50) {
        ball.inAir = false;
        ball.airTime = 0;
      }
    } else {
      // Ground friction
      ball.vx *= BALL.friction;
      ball.vy *= BALL.friction;
    }

    // Speed cap
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    if (speed > BALL.maxSpeed) {
      ball.vx = (ball.vx / speed) * BALL.maxSpeed;
      ball.vy = (ball.vy / speed) * BALL.maxSpeed;
    }

    // Move
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    // Pitch bounds (bounce)
    const margin = BALL.radius + 2;
    const halfW = PITCH.width / 2 - margin;
    const halfH = PITCH.height / 2 - margin;

    if (ball.x < -halfW) { ball.x = -halfW; ball.vx *= -BALL.restitution; }
    else if (ball.x > halfW) { ball.x = halfW; ball.vx *= -BALL.restitution; }
    if (ball.y < -halfH) { ball.y = -halfH; ball.vy *= -BALL.restitution; }
    else if (ball.y > halfH) { ball.y = halfH; ball.vy *= -BALL.restitution; }

    // Goal detection (check before goal posts)
    const goalY = PITCH.goalWidth / 2;
    const goalLineX = PITCH.width / 2;

    // Home goal (left side)
    if (ball.x < -goalLineX + PITCH.goalDepth + BALL.radius &&
        Math.abs(ball.y) < goalY) {
      // Check if it's in the goal (past the line)
      if (ball.x < -goalLineX) {
        // GOAL for away team
        state.away.score++;
        state.phase = PHASE.GOAL_AWAY;
        state.events |= EVENT.GOAL_AWAY;
        state.goalScorer = ball.owner;
        state.goalSide = 1;
        state.message = 'GOAL! — Red City';
        state.messageTimer = 3;
        state.kickoffTimer = 2;
        return;
      }
    }

    // Away goal (right side)
    if (ball.x > goalLineX - PITCH.goalDepth - BALL.radius &&
        Math.abs(ball.y) < goalY) {
      if (ball.x > goalLineX) {
        // GOAL for home team
        state.home.score++;
        state.phase = PHASE.GOAL_HOME;
        state.events |= EVENT.GOAL_HOME;
        state.goalScorer = ball.owner;
        state.goalSide = -1;
        state.message = 'GOAL! — Velocity FC';
        state.messageTimer = 3;
        state.kickoffTimer = 2;
        return;
      }
    }

    // Goal post collisions
    const postRadius = PITCH.goalPostRadius + BALL.radius;
    const postY = goalY;
    const postX = goalLineX;

    // Left goal posts
    for (const py of [-postY, postY]) {
      const dx = ball.x - (-postX);
      const dy = ball.y - py;
      const d2 = dx * dx + dy * dy;
      if (d2 < postRadius * postRadius) {
        const d = Math.sqrt(d2) || 1;
        ball.x = -postX + (dx / d) * postRadius;
        ball.y = py + (dy / d) * postRadius;
        ball.vx = (dx / d) * Math.abs(ball.vx) * BALL.restitution;
        ball.vy = (dy / d) * Math.abs(ball.vy) * BALL.restitution;
      }
    }
    // Right goal posts
    for (const py of [-postY, postY]) {
      const dx = ball.x - postX;
      const dy = ball.y - py;
      const d2 = dx * dx + dy * dy;
      if (d2 < postRadius * postRadius) {
        const d = Math.sqrt(d2) || 1;
        ball.x = postX - (dx / d) * postRadius;
        ball.y = py + (dy / d) * postRadius;
        ball.vx = -(dx / d) * Math.abs(ball.vx) * BALL.restitution;
        ball.vy = (dy / d) * Math.abs(ball.vy) * BALL.restitution;
      }
    }
  }

  function handlePlayerBallCollision(p) {
    const dx = ball.x - p.x;
    const dy = ball.y - p.y;
    const d2 = dx * dx + dy * dy;
    const minDist = PLAYER.radius + BALL.radius;
    if (d2 < minDist * minDist && d2 > 0.01) {
      const d = Math.sqrt(d2);
      // Push ball away
      const push = (minDist - d) / d;
      ball.x += dx * push;
      ball.y += dy * push;
      // Transfer momentum
      const totalMass = PLAYER.mass + BALL.mass;
      ball.vx = (p.vx * PLAYER.mass * 2 + ball.vx * (BALL.mass - PLAYER.mass)) / totalMass;
      ball.vy = (p.vy * PLAYER.mass * 2 + ball.vy * (BALL.mass - PLAYER.mass)) / totalMass;
      ball.owner = { side: p.side, index: p.index };
      ball.lastTouchSide = p.side;
      ball.inAir = false;
      p.hasBall = true;
    }
  }

  function tryTackle(p) {
    if (p.tackleCooldown > 0) return false;
    // Check nearby opponent players
    const oppTeam = p.side === -1 ? away : home;
    for (const opp of oppTeam.players) {
      if (dist(p.x, p.y, opp.x, opp.y) < PLAYER.tackleRange && opp.hasBall) {
        // Successful tackle
        opp.hasBall = false;
        p.hasBall = true;
        ball.owner = { side: p.side, index: p.index };
        ball.lastTouchSide = p.side;
        p.tackleCooldown = PLAYER.tackleCooldown;
        // Knock ball loose
        const angle = random() * Math.PI * 2;
        ball.vx = Math.cos(angle) * 150;
        ball.vy = Math.sin(angle) * 150;
        return true;
      }
    }
    p.tackleCooldown = PLAYER.tackleCooldown * 0.5;
    return false;
  }

  function kickBall(p, power, isShoot) {
    if (!p.hasBall) return false;

    const dx = ball.x - p.x;
    const dy = ball.y - p.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const nx = dx / d;
    const ny = dy / d;

    // Determine target direction based on player facing and goal
    let targetX, targetY;
    if (isShoot) {
      // Shoot toward opponent goal
      targetX = p.side === -1 ? PITCH.width / 2 : -PITCH.width / 2;
      targetY = 0; // center of goal
    } else {
      // Pass to nearest teammate in good position
      const myTeam = p.side === -1 ? home : away;
      let bestMate = null;
      let bestScore = -Infinity;
      for (const mate of myTeam.players) {
        if (mate === p || mate.isGK) continue;
        const toMateX = mate.x - p.x;
        const toMateY = mate.y - p.y;
        const mateDist = Math.sqrt(toMateX * toMateX + toMateY * toMateY);
        if (mateDist > 200) continue;
        // Score: forward progress + openness
        const forward = p.side === -1 ? toMateX : -toMateX;
        const oppTeam = p.side === -1 ? away : home;
        let pressure = 0;
        for (const opp of oppTeam.players) {
          const d = dist(mate.x, mate.y, opp.x, opp.y);
          if (d < AI.pressDistance) pressure += (AI.pressDistance - d) / AI.pressDistance;
        }
        const score = forward * 0.8 - pressure * 0.5 - mateDist * 0.01;
        if (score > bestScore) {
          bestScore = score;
          bestMate = mate;
        }
      }
      if (bestMate) {
        targetX = bestMate.x;
        targetY = bestMate.y;
      } else {
        // No good pass, just kick forward
        targetX = p.x + nx * 100;
        targetY = p.y + ny * 100;
      }
    }

    const tx = targetX - ball.x;
    const ty = targetY - ball.y;
    const td = Math.sqrt(tx * tx + ty * ty) || 1;
    const kickVx = (tx / td) * power;
    const kickVy = (ty / td) * power;

    ball.vx = kickVx;
    ball.vy = kickVy;
    ball.inAir = isShoot || power > BALL.passPower * 1.2;
    ball.airTime = 0;
    p.hasBall = false;

    // Add some noise
    ball.vx += (random() - 0.5) * 30;
    ball.vy += (random() - 0.5) * 30;

    return true;
  }

  function aiStep(team, dt) {
    const oppTeam = team.side === -1 ? away : home;
    const myGoalX = team.side === -1 ? -PITCH.width / 2 : PITCH.width / 2;
    const oppGoalX = team.side === -1 ? PITCH.width / 2 : -PITCH.width / 2;

    for (const p of team.players) {
      if (p.controlled) continue; // human controlled

      p.aiTimer -= dt;
      if (p.aiTimer <= 0) {
        p.aiTimer = AI.reactionDelay + random() * 0.1;
      } else {
        continue;
      }

      const hasBall = p.hasBall;
      const ballDist = dist(p.x, p.y, ball.x, ball.y);
      const ballOwner = ball.owner;

      if (hasBall) {
        // Decide: shoot, pass, or dribble
        const goalDist = Math.abs(ball.x - oppGoalX);
        const angleToGoal = Math.atan2(0 - ball.y, oppGoalX - ball.x);
        const ballAngle = Math.atan2(ball.vy, ball.vx);
        const angleDiff = Math.abs(angleToGoal - ballAngle);

        // Shoot if in good position
        if (goalDist < 280 && Math.abs(ball.y) < 80 && random() < AI.shootThreshold) {
          kickBall(p, BALL.kickPower, true);
        }
        // Pass to teammate
        else if (random() < AI.passThreshold) {
          kickBall(p, BALL.passPower, false);
        }
        // Dribble forward
        else {
          p.targetX = ball.x + Math.cos(angleToGoal) * 30;
          p.targetY = ball.y + Math.sin(angleToGoal) * 30;
        }
      } else if (ballOwner && ballOwner.side === team.side) {
        // Support ball carrier
        const carrier = team.players[ballOwner.index];
        if (carrier) {
          const supportAngle = random() * Math.PI * 2;
          p.targetX = carrier.x + Math.cos(supportAngle) * AI.supportDistance;
          p.targetY = carrier.y + Math.sin(supportAngle) * AI.supportDistance;
        }
      } else if (ballOwner && ballOwner.side !== team.side) {
        // Press opponent with ball
        const carrier = oppTeam.players[ballOwner.index];
        if (carrier) {
          p.targetX = carrier.x;
          p.targetY = carrier.y;
        }
      } else {
        // Ball loose - chase or cover
        if (ballDist < AI.pressDistance) {
          p.targetX = ball.x;
          p.targetY = ball.y;
        } else {
          // Return to formation-ish position
          const formation = team.side === -1 ? TEAM.formation.home : TEAM.formation.away;
          const pos = formation[p.index];
          p.targetX = PITCH.centerX + pos.x * (PITCH.width / 2 - PITCH.penaltyDist - 40);
          p.targetY = PITCH.centerY + pos.y * (PITCH.height / 2 - 60);
        }
      }

      // Goalkeeper special behavior
      if (p.isGK) {
        const gkZone = PITCH.penaltyDist + 40;
        if (ball.x * team.side > 0 && Math.abs(ball.x) > PITCH.width / 2 - gkZone) {
          // Ball in our half near goal
          p.targetX = clamp(ball.x * 0.7, myGoalX + 30, myGoalX + gkZone);
          p.targetY = clamp(ball.y, -PITCH.goalWidth / 2 + 30, PITCH.goalWidth / 2 - 30);
          if (ballDist < AI.goalkeeperRushDistance && ballOwner && ballOwner.side !== team.side) {
            // Rush out
            p.targetX = ball.x;
            p.targetY = ball.y;
          }
        } else {
          p.targetX = myGoalX + 30;
          p.targetY = 0;
        }
      }
    }
  }

  function updateAI(dt) {
    // Home AI (only if not human controlled)
    // For now, human controls home, so only update away AI
    aiStep(away, dt);
  }

  function step(dt, input) {
    let events = 0;
    state.events = 0;

    if (state.paused) return 0;

    // Match timer
    if (state.phase === PHASE.PLAY) {
      state.matchTime += dt;
      state.halfTime -= dt;
      if (state.halfTime <= 0) {
        if (state.half === 1) {
          state.phase = PHASE.HALFTIME;
          state.events |= EVENT.HALFTIME;
          state.half = 2;
          state.halfTime = MATCH.halfDuration;
          state.message = 'Half-time';
          state.messageTimer = 3;
          state.kickoffTimer = 2;
        } else {
          state.phase = PHASE.FULLTIME;
          state.events |= EVENT.FULLTIME;
          state.message = state.home.score > state.away.score ? 'Full-time — Velocity FC Wins!' :
                         state.home.score < state.away.score ? 'Full-time — Red City Wins!' : 'Full-time — Draw!';
          state.messageTimer = 5;
        }
      }
    }

    // Phase transitions
    if (state.phase === PHASE.KICKOFF_HOME || state.phase === PHASE.KICKOFF_AWAY) {
      state.kickoffTimer -= dt;
      if (state.kickoffTimer <= 0) {
        state.phase = PHASE.PLAY;
        state.events |= EVENT.KICKOFF;
      }
    } else if (state.phase === PHASE.GOAL_HOME || state.phase === PHASE.GOAL_AWAY) {
      state.messageTimer -= dt;
      state.kickoffTimer -= dt;
      if (state.kickoffTimer <= 0) {
        // Switch kickoff team
        state.phase = state.phase === PHASE.GOAL_HOME ? PHASE.KICKOFF_AWAY : PHASE.KICKOFF_HOME;
        resetPositions(true);
      }
    } else if (state.phase === PHASE.HALFTIME) {
      state.messageTimer -= dt;
      state.kickoffTimer -= dt;
      if (state.kickoffTimer <= 0) {
        state.phase = PHASE.KICKOFF_AWAY; // Away kicks off 2nd half
        resetPositions(true);
      }
    }

    // Handle input actions
    const actions = input.takeActions();
    const move = input.getMove();
    const sprint = input.isSprinting();

    if (actions & ACTION.PAUSE) {
      state.paused = !state.paused;
      if (!state.paused && state.phase === PHASE.MENU) {
        resetMatch();
      }
    }

    if (actions & ACTION.SWITCH) {
      switchControl(home, 1);
    }

    if (actions & ACTION.START && state.phase === PHASE.MENU) {
      resetMatch();
    }

    // Human controlled player
    const controlled = getControlledPlayer(home);
    if (controlled) {
      applyPlayerPhysics(controlled, dt, move.x, move.y, sprint);

      // Ball control
      if (canControlBall(controlled)) {
        controlled.hasBall = true;
        ball.owner = { side: -1, index: controlled.index };
        ball.lastTouchSide = -1;
      } else {
        controlled.hasBall = false;
      }

      // Pass / Shoot
      if (actions & ACTION.PASS) {
        kickBall(controlled, BALL.passPower, false);
      }
      if (actions & ACTION.SHOOT) {
        kickBall(controlled, BALL.kickPower, true);
      }
      // Tackle (press pass without ball)
      if (actions & ACTION.PASS && !controlled.hasBall) {
        tryTackle(controlled);
      }
    }

    // Other home players (auto-position)
    for (const p of home.players) {
      if (p.controlled) continue;
      // Move toward target
      const dx = p.targetX - p.x;
      const dy = p.targetY - p.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 5) {
        const speed = PLAYER.maxSpeed * 0.7;
        p.vx = (dx / d) * speed;
        p.vy = (dy / d) * speed;
      } else {
        p.vx *= 0.9;
        p.vy *= 0.9;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Ball interaction
      handlePlayerBallCollision(p);
    }

    // Away team AI
    updateAI(dt);
    for (const p of away.players) {
      if (p.controlled) continue;
      const dx = p.targetX - p.x;
      const dy = p.targetY - p.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 5) {
        const speed = PLAYER.maxSpeed * 0.75;
        p.vx = (dx / d) * speed;
        p.vy = (dy / d) * speed;
      } else {
        p.vx *= 0.9;
        p.vy *= 0.9;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Ball interaction
      handlePlayerBallCollision(p);

      // Tackle if close to ball carrier
      if (ball.owner && ball.owner.side === -1 && !p.hasBall && p.tackleCooldown <= 0) {
        const carrier = home.players[ball.owner.index];
        if (carrier && dist(p.x, p.y, carrier.x, carrier.y) < PLAYER.tackleRange * 1.2) {
          if (random() < 0.3) tryTackle(p);
        }
      }
    }

    // Ball physics
    applyBallPhysics(dt);

    // Ball-player collisions (for non-possessing players)
    for (const p of [...home.players, ...away.players]) {
      if (!p.hasBall) handlePlayerBallCollision(p);
    }

    // Message timer
    if (state.messageTimer > 0) state.messageTimer -= dt;

    return state.events;
  }

  resetMatch();
  return { state, step, resetMatch, switchControl };
}