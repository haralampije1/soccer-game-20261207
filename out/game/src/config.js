// Soccer game configuration — all tuning in one place
// Logical pitch: 1280x720, renderer scales to window

export const PITCH = {
  width: 1280,
  height: 720,
  // Pitch markings (in logical coords)
  centerX: 640,
  centerY: 360,
  centerRadius: 100,
  penaltyDist: 168,
  penaltyWidth: 432,
  goalWidth: 160,
  goalDepth: 32,
  goalPostRadius: 6,
  cornerRadius: 32,
  lineWidth: 4,
};

export const STEP = 1 / 60; // fixed 60 Hz simulation

export const BALL = {
  radius: 12,
  mass: 1,
  restitution: 0.65,
  friction: 0.985,      // per-step ground friction
  airDrag: 0.995,       // per-step air drag
  maxSpeed: 1200,
  kickPower: 850,
  passPower: 550,
};

export const PLAYER = {
  radius: 18,
  mass: 2,
  maxSpeed: 380,
  sprintMultiplier: 1.45,
  acceleration: 1800,
  turnRate: 14,         // radians/sec
  tackleRange: 38,
  tackleCooldown: 0.45,
  controlRange: 140,    // ball control distance
};

export const TEAM = {
  players: 7,           // 7v7 (small-sided for better gameplay)
  formation: {
    // positions relative to team half center (x: -1 left, +1 right)
    home: [
      { x: -0.85, y: 0.00 },  // GK
      { x: -0.45, y: -0.35 }, // LB
      { x: -0.45, y:  0.35 }, // RB
      { x: -0.10, y: -0.25 }, // LCM
      { x: -0.10, y:  0.25 }, // RCM
      { x:  0.25, y: -0.18 }, // LW
      { x:  0.25, y:  0.18 }, // RW
    ],
    away: [
      { x:  0.85, y:  0.00 },  // GK
      { x:  0.45, y:  0.35 },  // RB (mirrored)
      { x:  0.45, y: -0.35 },  // LB
      { x:  0.10, y:  0.25 },  // RCM
      { x:  0.10, y: -0.25 },  // LCM
      { x: -0.25, y:  0.18 },  // RW (mirrored)
      { x: -0.25, y: -0.18 },  // LW
    ],
  },
  colors: {
    home: { primary: '#1a73e8', secondary: '#ffffff', accent: '#64b5f6' },
    away: { primary: '#e83e1a', secondary: '#ffffff', accent: '#ef9a9a' },
  },
};

export const MATCH = {
  halfDuration: 45,      // seconds per half (simulated 45 min)
  extraTime: 0,
  maxGoals: 99,
};

export const AI = {
  reactionDelay: 0.12,
  positionNoise: 18,
  passThreshold: 0.65,
  shootThreshold: 0.72,
  pressDistance: 180,
  supportDistance: 120,
  goalkeeperRushDistance: 120,
};

export const PALETTE = {
  grassDark: '#0d4a0d',
  grassLight: '#1a5c1a',
  grassStripe1: '#145214',
  grassStripe2: '#1a5c1a',
  lineWhite: '#ffffff',
  lineWidth: 4,
  ball: '#ffffff',
  ballPanel: '#1a1a1a',
  shadow: 'rgba(0,0,0,0.35)',
  uiBg: 'rgba(0,0,0,0.6)',
  homeKit: '#1a73e8',
  awayKit: '#e83e1a',
  homeNumber: '#ffffff',
  awayNumber: '#ffffff',
  goalPost: '#ffffff',
  goalNet: 'rgba(255,255,255,0.15)',
  crowd: ['#1a3a1a', '#1a4a1a', '#0d3a0d', '#1a421a'],
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const SFX = {
  enabled: true,
  volume: 0.45,
};

// Input action names
export const ACTIONS = {
  LEFT: 'left',
  RIGHT: 'right',
  UP: 'up',
  DOWN: 'down',
  PASS: 'pass',
  SHOOT: 'shoot',
  SPRINT: 'sprint',
  SWITCH: 'switch',
};