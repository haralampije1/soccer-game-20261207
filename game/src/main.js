// Soccer game boot and main loop
// Fixed 60 Hz simulation, variable render, screen management

import { STEP, PHASE, SFX } from './config.js';
import { createRandom } from './random.js';
import { createWorld, PHASE as WORLD_PHASE } from './world.js';
import { createInput, ACTION } from './input.js';
import { createRenderer, SCREEN_MENU, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_HALFTIME, SCREEN_FULLTIME } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

// Screen <-> phase mapping
function phaseToScreen(phase) {
  switch (phase) {
    case WORLD_PHASE.MENU: return SCREEN_MENU;
    case WORLD_PHASE.PLAY: return SCREEN_PLAY;
    case WORLD_PHASE.KICKOFF_HOME:
    case WORLD_PHASE.KICKOFF_AWAY: return SCREEN_PLAY;
    case WORLD_PHASE.HALFTIME: return SCREEN_HALFTIME;
    case WORLD_PHASE.FULLTIME: return SCREEN_FULLTIME;
    case WORLD_PHASE.PAUSED: return SCREEN_PAUSED;
    default: return SCREEN_PLAY;
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_MENU;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function handleActions() {
    const actions = input.takeActions();

    // Start from menu
    if (actions & ACTION.START && screen === SCREEN_MENU) {
      screen = SCREEN_PLAY;
      announce('Kick-off!');
    }

    // Pause
    if (actions & ACTION.PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        world.state.paused = true;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        world.state.paused = false;
        announce('Playing.');
      }
    }

    // Restart from fulltime
    if (actions & ACTION.START && screen === SCREEN_FULLTIME) {
      world.resetMatch();
      screen = SCREEN_PLAY;
      announce('New match!');
    }
  }

  function step() {
    if (screen === SCREEN_MENU) {
      // Run harmless simulation for menu backdrop
      world.step(STEP, { takeActions: () => 0, getMove: () => ({ x: 0, y: 0 }), isSprinting: () => false, isPassHeld: () => false, tickPassHold: () => {} });
      return;
    }

    // Build input object for world.step
    const inputObj = {
      takeActions: () => input.takeActions(),
      getMove: () => input.getMove(),
      isSprinting: () => input.isSprinting(),
      isPassHeld: () => input.isPassHeld(),
      tickPassHold: (dt) => input.tickPassHold(dt),
    };

    const events = world.step(STEP, inputObj);

    // Update screen based on phase
    screen = phaseToScreen(world.state.phase);

    // Announce events
    if (events & EVENT.GOAL_HOME) {
      announce(`GOAL! Velocity FC ${world.state.home.score} — ${world.state.away.score} Red City`);
    } else if (events & EVENT.GOAL_AWAY) {
      announce(`GOAL! Velocity FC ${world.state.home.score} — ${world.state.away.score} Red City`);
    } else if (events & EVENT.HALFTIME) {
      announce('Half-time');
    } else if (events & EVENT.FULLTIME) {
      const winner = world.state.home.score > world.state.away.score ? 'Velocity FC wins!' :
                     world.state.home.score < world.state.away.score ? 'Red City wins!' : 'Draw!';
      announce(`Full-time! ${winner}`);
    } else if (events & EVENT.KICKOFF) {
      announce('Kick-off!');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += dt;

    handleActions();

    if (screen === SCREEN_MENU || screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }

    renderer.draw(world.state, screen);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      world.state.paused = true;
      announce('Paused.');
    }
  });

  announce('Velocity FC vs Red City — Press Space to kick off');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();