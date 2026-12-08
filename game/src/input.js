// Soccer game input — keyboard and pointer for 8-direction movement + actions
// Action flags are one-shot: queued on keydown (non-repeat), cleared after read

export const ACTION = {
  PASS: 1,       // Space - short pass / shoot
  SHOOT: 2,      // Shift+Space or long hold - power shot
  SPRINT: 4,     // Shift - sprint
  SWITCH: 8,     // S - switch controlled player
  PAUSE: 16,     // Escape / P - pause
  START: 32,     // Enter / Space on menu
};

const KEY_MAP = {
  // Movement
  ArrowLeft:  { axis: 'x', value: -1 }, KeyA: { axis: 'x', value: -1 },
  ArrowRight: { axis: 'x', value:  1 }, KeyD: { axis: 'x', value:  1 },
  ArrowUp:    { axis: 'y', value: -1 }, KeyW: { axis: 'y', value: -1 },
  ArrowDown:  { axis: 'y', value:  1 }, KeyS: { axis: 'y', value:  1 },

  // Actions
  Space:     { action: ACTION.PASS },
  ShiftLeft: { action: ACTION.SPRINT }, ShiftRight: { action: ACTION.SPRINT },
  KeyS:      { action: ACTION.SWITCH },
  Escape:    { action: ACTION.PAUSE },
  KeyP:      { action: ACTION.PAUSE },
  Enter:     { action: ACTION.START },
};

export function createInput(target) {
  const state = {
    moveX: 0,
    moveY: 0,
    actions: 0,
    sprintHeld: false,
    passHeld: false,
    passHoldTime: 0,
  };

  const pressed = new Set();

  function updateAxes() {
    state.moveX = 0;
    state.moveY = 0;
    for (const code of pressed) {
      const map = KEY_MAP[code];
      if (!map) continue;
      if (map.axis === 'x') state.moveX += map.value;
      else if (map.axis === 'y') state.moveY += map.value;
    }
    // Normalize diagonal
    if (state.moveX !== 0 && state.moveY !== 0) {
      const inv = 1 / Math.sqrt(2);
      state.moveX *= inv;
      state.moveY *= inv;
    }
  }

  window.addEventListener('keydown', (event) => {
    const code = event.code;
    if (!KEY_MAP[code]) return;

    pressed.add(code);
    const map = KEY_MAP[code];

    if (map.action !== undefined) {
      if (!event.repeat) {
        state.actions |= map.action;
        if (map.action === ACTION.SPRINT) state.sprintHeld = true;
        if (map.action === ACTION.PASS) {
          state.passHeld = true;
          state.passHoldTime = 0;
        }
      }
    }
    event.preventDefault();
    updateAxes();
  });

  window.addEventListener('keyup', (event) => {
    const code = event.code;
    if (!KEY_MAP[code]) return;

    pressed.delete(code);
    const map = KEY_MAP[code];

    if (map.action !== undefined) {
      if (map.action === ACTION.SPRINT) state.sprintHeld = false;
      if (map.action === ACTION.PASS) {
        state.passHeld = false;
        // Determine pass vs shoot by hold time
        if (state.passHoldTime > 0.35) {
          state.actions |= ACTION.SHOOT;
        }
      }
    }
    updateAxes();
  });

  window.addEventListener('blur', () => {
    pressed.clear();
    state.moveX = 0;
    state.moveY = 0;
    state.sprintHeld = false;
    state.passHeld = false;
  });

  target.addEventListener('pointerdown', () => {
    state.actions |= ACTION.START;
  });

  return {
    /** Get movement vector (-1..1, -1..1) */
    getMove() { return { x: state.moveX, y: state.moveY }; },
    /** Is sprint currently held? */
    isSprinting() { return state.sprintHeld; },
    /** Is pass button currently held? */
    isPassHeld() { return state.passHeld; },
    /** Accumulate pass hold time (call each step) */
    tickPassHold(dt) { if (state.passHeld) state.passHoldTime += dt; },
    /** Take one-shot actions since last call */
    takeActions() {
      const taken = state.actions;
      state.actions = 0;
      return taken;
    },
  };
}