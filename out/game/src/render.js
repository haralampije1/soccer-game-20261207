// Soccer game renderer — pitch, players, ball, goals, UI
import { PITCH, PALETTE, FONT, PHASE, EVENT } from './config.js';

export const SCREEN_MENU = 'menu';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_HALFTIME = 'halftime';
export const SCREEN_FULLTIME = 'fulltime';

const PANEL = { width: 520, top: 100, line: 36, bottom: 80 };

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function fmtTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function text(value, x, y, size, color, align = 'center', baseline = 'alphabetic') {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    ctx.font = fonts.get(size);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(value, x, y);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / PITCH.width, height / PITCH.height);
    view.x = (width - PITCH.width * view.scale) / 2;
    view.y = (height - PITCH.height * view.scale) / 2;
  }

  // Draw grass with stripes
  function drawPitch() {
    // Base grass
    ctx.fillStyle = PALETTE.grassDark;
    ctx.fillRect(0, 0, PITCH.width, PITCH.height);

    // Stripes (horizontal bands)
    const stripeCount = 14;
    const stripeH = PITCH.height / stripeCount;
    for (let i = 0; i < stripeCount; i += 2) {
      ctx.fillStyle = PALETTE.grassStripe1;
      ctx.fillRect(0, i * stripeH, PITCH.width, stripeH);
    }
    for (let i = 1; i < stripeCount; i += 2) {
      ctx.fillStyle = PALETTE.grassStripe2;
      ctx.fillRect(0, i * stripeH, PITCH.width, stripeH);
    }

    // Center circle
    ctx.strokeStyle = PALETTE.lineWhite;
    ctx.lineWidth = PITCH.lineWidth;
    ctx.beginPath();
    ctx.arc(PITCH.centerX, PITCH.centerY, PITCH.centerRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Center line
    ctx.beginPath();
    ctx.moveTo(PITCH.centerX, 0);
    ctx.lineTo(PITCH.centerX, PITCH.height);
    ctx.stroke();

    // Center spot
    ctx.fillStyle = PALETTE.lineWhite;
    ctx.beginPath();
    ctx.arc(PITCH.centerX, PITCH.centerY, 3, 0, Math.PI * 2);
    ctx.fill();

    // Penalty areas
    const penX = PITCH.width / 2 - PITCH.penaltyDist;
    const penY = (PITCH.height - PITCH.penaltyWidth) / 2;

    // Left penalty area
    ctx.strokeStyle = PALETTE.lineWhite;
    ctx.lineWidth = PITCH.lineWidth;
    ctx.strokeRect(-PITCH.width / 2, penY, PITCH.penaltyDist, PITCH.penaltyWidth);
    // Goal area (6-yard box)
    ctx.strokeRect(-PITCH.width / 2, PITCH.centerY - 80, 60, 160);
    // Penalty spot
    ctx.beginPath();
    ctx.arc(-PITCH.width / 2 + PITCH.penaltyDist - 110, PITCH.centerY, 3, 0, Math.PI * 2);
    ctx.fill();

    // Right penalty area
    ctx.strokeRect(PITCH.width / 2 - PITCH.penaltyDist, penY, PITCH.penaltyDist, PITCH.penaltyWidth);
    ctx.strokeRect(PITCH.width / 2 - 60, PITCH.centerY - 80, 60, 160);
    ctx.beginPath();
    ctx.arc(PITCH.width / 2 - PITCH.penaltyDist + 110, PITCH.centerY, 3, 0, Math.PI * 2);
    ctx.fill();

    // Corner arcs
    const cr = PITCH.cornerRadius;
    for (const [cx, cy, sa, ea] of [
      [-PITCH.width/2, -PITCH.height/2, -Math.PI/2, 0],
      [PITCH.width/2, -PITCH.height/2, Math.PI, Math.PI/2],
      [-PITCH.width/2, PITCH.height/2, 0, Math.PI/2],
      [PITCH.width/2, PITCH.height/2, Math.PI/2, Math.PI],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, cr, sa, ea);
      ctx.stroke();
    }
  }

  function drawGoals() {
    const goalX = PITCH.width / 2;
    const goalY = PITCH.goalWidth / 2;
    const postR = PITCH.goalPostRadius;
    const depth = PITCH.goalDepth;

    ctx.fillStyle = PALETTE.goalPost;
    ctx.lineWidth = 4;

    // Left goal (home goal - away team scores here)
    // Posts
    ctx.fillRect(-goalX, -goalY - postR, depth, postR * 2);
    ctx.fillRect(-goalX, goalY - postR, depth, postR * 2);
    // Crossbar
    ctx.fillRect(-goalX, -goalY - postR, depth, postR * 2);
    // Net (simple lines)
    ctx.strokeStyle = PALETTE.goalNet;
    ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const y = -goalY + (goalY * 2 / 8) * i;
      ctx.beginPath();
      ctx.moveTo(-goalX, y);
      ctx.lineTo(-goalX + depth, y);
      ctx.stroke();
    }
    for (let i = 0; i <= depth; i += 8) {
      ctx.beginPath();
      ctx.moveTo(-goalX + i, -goalY);
      ctx.lineTo(-goalX + i, goalY);
      ctx.stroke();
    }

    // Right goal (away goal - home team scores here)
    ctx.fillStyle = PALETTE.goalPost;
    ctx.fillRect(goalX - depth, -goalY - postR, depth, postR * 2);
    ctx.fillRect(goalX - depth, goalY - postR, depth, postR * 2);
    ctx.fillRect(goalX - depth, -goalY - postR, depth, postR * 2);
    ctx.strokeStyle = PALETTE.goalNet;
    for (let i = 0; i < 8; i++) {
      const y = -goalY + (goalY * 2 / 8) * i;
      ctx.beginPath();
      ctx.moveTo(goalX - depth, y);
      ctx.lineTo(goalX, y);
      ctx.stroke();
    }
    for (let i = 0; i <= depth; i += 8) {
      ctx.beginPath();
      ctx.moveTo(goalX - depth + i, -goalY);
      ctx.lineTo(goalX - depth + i, goalY);
      ctx.stroke();
    }
  }

  function drawBall(ball) {
    // Shadow
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 6, BALL.radius * 0.8, BALL.radius * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ball body
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL.radius, 0, Math.PI * 2);
    ctx.fill();

    // Ball panels (classic soccer ball pattern - simplified)
    ctx.fillStyle = PALETTE.ballPanel;
    // Draw 3 curved pentagons
    for (let i = 0; i < 3; i++) {
      const angle = (i * 2 * Math.PI / 3) + (Date.now() / 1000) % (Math.PI * 2);
      ctx.beginPath();
      for (let j = 0; j < 5; j++) {
        const a = angle + j * Math.PI * 2 / 5;
        const r = BALL.radius * 0.55;
        ctx.lineTo(ball.x + Math.cos(a) * r, ball.y + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawPlayer(p) {
    // Shadow
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + PLAYER.radius * 0.9, PLAYER.radius * 0.7, PLAYER.radius * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body
    const isControlled = p.controlled;
    const kitColor = p.color;

    // Jersey
    ctx.fillStyle = kitColor;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius * 0.85, 0, Math.PI * 2);
    ctx.fill();

    // Shorts
    ctx.fillStyle = PALETTE.lineWhite;
    ctx.beginPath();
    ctx.arc(p.x, p.y + PLAYER.radius * 0.3, PLAYER.radius * 0.7, 0, Math.PI * 2);
    ctx.fill();

    // Socks
    ctx.fillStyle = kitColor;
    ctx.beginPath();
    ctx.arc(p.x, p.y + PLAYER.radius * 1.1, PLAYER.radius * 0.5, 0, Math.PI * 2);
    ctx.fill();

    // Number
    ctx.fillStyle = PALETTE.lineWhite;
    text(p.number, p.x, p.y + 1, 12, PALETTE.lineWhite, 'center', 'middle');

    // Controlled indicator
    if (isControlled) {
      ctx.strokeStyle = '#ffeb3b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y - PLAYER.radius * 1.3, 8, 0, Math.PI * 2);
      ctx.stroke();
      // Triangle
      ctx.fillStyle = '#ffeb3b';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER.radius * 1.6);
      ctx.lineTo(p.x - 5, p.y - PLAYER.radius * 1.2);
      ctx.lineTo(p.x + 5, p.y - PLAYER.radius * 1.2);
      ctx.fill();
    }

    // Ball possession indicator
    if (p.hasBall) {
      ctx.strokeStyle = '#ffeb3b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (PITCH.width - PANEL.width) / 2;
    const y = (PITCH.height - height) / 2;

    // Panel background
    ctx.fillStyle = 'rgba(0, 20, 0, 0.92)';
    ctx.strokeStyle = '#4caf50';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, PANEL.width, height, 16);
    ctx.fill();
    ctx.stroke();

    ctx.textBaseline = 'alphabetic';
    text(title, PITCH.width / 2, y + 68, 40, '#4caf50', 'center');

    for (let i = 0; i < lines.length; i++) {
      text(lines[i], PITCH.width / 2, y + PANEL.top + i * PANEL.line, 20, '#c8e6c9', 'center');
    }

    text(prompt, PITCH.width / 2, y + height - 44, 22, '#ffeb3b', 'center');
  }

  const MENU_LINES = [
    'Velocity FC vs Red City',
    '7v7 soccer — 45 sec halves',
    '',
    'Arrow keys / WASD — move',
    'Space — pass / shoot (hold for power)',
    'Shift — sprint',
    'S — switch player',
    'Escape / P — pause',
  ];
  const PAUSED_LINES = ['Match paused'];
  const HALFTIME_LINES = ['Half-time', ''];
  const FULLTIME_LINES = ['', 'Press Space to play again'];

  function drawMatchUI(state) {
    // Period indicator
    const periodEl = document.getElementById('period');
    if (periodEl) {
      if (state.phase === PHASE.PLAY) {
        periodEl.textContent = state.half === 1 ? '1st Half' : '2nd Half';
      } else if (state.phase === PHASE.HALFTIME) {
        periodEl.textContent = 'Half-time';
      } else if (state.phase >= PHASE.KICKOFF_HOME) {
        periodEl.textContent = state.half === 1 ? '1st Half' : '2nd Half';
      }
    }

    // Clock
    const clockEl = document.getElementById('clock');
    if (clockEl) {
      clockEl.textContent = fmtTime(Math.max(0, state.halfTime));
    }

    // Scores
    const scoreHome = document.getElementById('score-home');
    const scoreAway = document.getElementById('score-away');
    if (scoreHome) scoreHome.textContent = state.home.score;
    if (scoreAway) scoreAway.textContent = state.away.score;

    // Message
    const msgEl = document.getElementById('message');
    const msgText = document.getElementById('message-text');
    const msgSub = document.getElementById('message-sub');
    if (msgEl && state.messageTimer > 0 && state.message) {
      msgEl.classList.add('visible');
      msgText.textContent = state.message;
      if (state.goalSide !== 0) {
        msgSub.textContent = state.goalSide === -1 ? 'Velocity FC' : 'Red City';
      } else {
        msgSub.textContent = '';
      }
    } else if (msgEl) {
      msgEl.classList.remove('visible');
    }
  }

  function draw(state, screen) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0a1a0a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    drawPitch();
    drawGoals();
    drawBall(state.ball);

    // Draw players (away first so home draws on top)
    for (const p of state.away.players) drawPlayer(p);
    for (const p of state.home.players) drawPlayer(p);

    // Draw UI via DOM
    drawMatchUI(state);

    // Panels
    if (screen === SCREEN_MENU) {
      drawPanel('Velocity FC', MENU_LINES, 'Press Space or click to kick off');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', PAUSED_LINES, 'Press Escape or P to resume');
    } else if (screen === SCREEN_HALFTIME) {
      const lines = [
        `Velocity FC ${state.home.score} — ${state.away.score} Red City`,
        'Half-time — 2nd Half starts soon',
      ];
      drawPanel('Half-time', lines, '');
    } else if (screen === SCREEN_FULLTIME) {
      let result = '';
      if (state.home.score > state.away.score) result = 'Velocity FC Wins!';
      else if (state.home.score < state.away.score) result = 'Red City Wins!';
      else result = 'Draw!';
      const lines = [
        `Final: Velocity FC ${state.home.score} — ${state.away.score} Red City`,
        result,
      ];
      drawPanel('Full-time', lines, 'Press Space to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}