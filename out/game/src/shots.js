// Soccer game screenshot scenes for ?shot=start|play|end
// Runs real simulation with simple autopilot to stage representative frames

import { STEP, PHASE } from './config.js';
import { SCREEN_MENU, SCREEN_PLAY, SCREEN_HALFTIME, SCREEN_FULLTIME } from './render.js';

const START_SECONDS = 3;
const PLAY_SECONDS = 15;
const END_SECONDS = 35;

// Simple autopilot for screenshots
function autopilot(state) {
  const ball = state.ball;
  const controlled = state.home.players.find(p => p.controlled);
  if (!controlled) return { x: 0, y: 0 };

  // Move toward ball
  const dx = ball.x - controlled.x;
  const dy = ball.y - controlled.y;
  const dist = Math.sqrt(dx * dx + dy * dy) || 1;

  return { x: dx / dist, y: dy / dist };
}

export function stageShot(name, world) {
  world.resetMatch();

  if (name !== 'play' && name !== 'end') {
    // Start screen - just at kickoff
    for (let i = 0; i < START_SECONDS / STEP; i++) {
      world.step(STEP, { takeActions: () => 0, getMove: () => ({ x: 0, y: 0 }), isSprinting: () => false, isPassHeld: () => false, tickPassHold: () => {} });
    }
    return { screen: SCREEN_MENU, best: 0 };
  }

  const limit = name === 'end' ? END_SECONDS : PLAY_SECONDS;

  for (let i = 0; i < limit / STEP; i++) {
    const move = autopilot(world.state);
    const inputObj = {
      takeActions: () => 0,
      getMove: () => move,
      isSprinting: () => true,
      isPassHeld: () => false,
      tickPassHold: () => {},
    };
    world.step(STEP, inputObj);
  }

  let screen;
  switch (world.state.phase) {
    case PHASE.HALFTIME: screen = SCREEN_HALFTIME; break;
    case PHASE.FULLTIME: screen = SCREEN_FULLTIME; break;
    default: screen = SCREEN_PLAY;
  }

  return { screen, best: 0 };
}