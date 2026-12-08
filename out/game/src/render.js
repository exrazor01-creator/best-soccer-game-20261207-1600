// Paints the match on a 1280x720 logical canvas, scaled to the window.
// Stands and a bouncing crowd ring the pitch; the pitch has mowing stripes,
// marked areas and two goals with nets; players are little athletes in team
// kits with a shadow, a number and a direction tick; the ball has a shadow
// that shrinks as it rises. The HUD shows the scoreboard, clock, half,
// stamina and messages; overlays cover title, pause, goal, half time,
// penalties and full time.
import { BALL_R, FIELD, FONT, GOAL, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const NUMBERS = ['1', '2', '3', '4', '5'];

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let scale = 1;
  let offX = 0;
  let offY = 0;

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    offX = (canvas.width - FIELD.width * scale) / 2;
    offY = (canvas.height - FIELD.height * scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  function toLogical(px, py) {
    const rect = canvas.getBoundingClientRect();
    const dpr = canvas.width / rect.width;
    return {
      x: ((px * dpr) - offX) / scale,
      y: ((py * dpr) - offY) / scale,
    };
  }

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawStands(state, now) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Stands: two tiers top and bottom, two blocks left and right.
    ctx.fillStyle = PALETTE.standA;
    ctx.fillRect(0, 0, FIELD.width, PITCH.y - 8);
    ctx.fillRect(0, PITCH.y + PITCH.h + 8, FIELD.width, FIELD.height - PITCH.y - PITCH.h - 8);
    ctx.fillStyle = PALETTE.standB;
    ctx.fillRect(0, PITCH.y - 8, PITCH.x - 8, PITCH.h + 16);
    ctx.fillRect(PITCH.x + PITCH.w + 8, PITCH.y - 8, FIELD.width - PITCH.x - PITCH.w - 8, PITCH.h + 16);
    // Crowd dots, bouncing harder when the crowd is excited.
    const exc = state.excitement;
    for (const dot of state.crowd) {
      const bounce = exc > 0.05 ? Math.abs(Math.sin(now / 130 + dot.p)) * 7 * exc : 0;
      ctx.fillStyle = dot.c;
      ctx.fillRect(dot.x - 1.5, dot.y - 1.5 - bounce, 3, 3);
    }
    // Advertising boards around the pitch: a full band above the top line.
    const boards = ['EMBER CUP', 'MAKE.FUN', 'FALCONS ENERGY', 'SHARKS COLA', 'PIXEL SPORTS', 'GOAL!'];
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 6; i += 1) {
      const bx = PITCH.x + (i + 0.5) * (PITCH.w / 6);
      ctx.fillStyle = i % 2 ? '#f5f0e6' : '#14261a';
      ctx.fillRect(bx - 78, PITCH.y - 16, 156, 14);
      ctx.fillStyle = i % 2 ? '#14261a' : '#f5f0e6';
      ctx.fillText(boards[i], bx, PITCH.y - 9);
    }
  }

  function drawPitch() {
    // Mowing stripes.
    const stripes = 11;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(PITCH.x + (i * PITCH.w) / stripes, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes, spots and corner arcs, both ends.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      const dir = side === 0 ? 1 : -1;
      const cy = PITCH.y + PITCH.h / 2;
      ctx.strokeRect(side === 0 ? PITCH.x : PITCH.x + PITCH.w - 150, cy - 120, 150, 240);
      ctx.strokeRect(side === 0 ? PITCH.x : PITCH.x + PITCH.w - 62, cy - 62, 62, 124);
      ctx.beginPath();
      ctx.arc(gx + dir * 104, cy, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(gx + dir * 150, cy, 46, side === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === 0 ? Math.PI / 3 : Math.PI + Math.PI / 3);
      ctx.stroke();
      for (const top of [true, false]) {
        const cy2 = top ? PITCH.y : PITCH.y + PITCH.h;
        // Quarter circle inside the pitch: top corners sweep down from the
        // line, bottom corners sweep up from it.
        const a0 = top ? (side === 0 ? 0 : Math.PI / 2) : (side === 0 ? -Math.PI / 2 : Math.PI);
        const a1 = top ? (side === 0 ? Math.PI / 2 : Math.PI) : (side === 0 ? 0 : Math.PI * 1.5);
        ctx.beginPath();
        ctx.arc(gx, cy2, 14, a0, a1);
        ctx.stroke();
      }
    }
  }

  function drawGoal(side) {
    const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? -1 : 1;
    const cy = PITCH.y + PITCH.h / 2;
    // Net: a translucent box behind the line with a mesh.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(gx + (dir < 0 ? -GOAL.depth : 0), cy - GOAL.half, GOAL.depth, GOAL.half * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i += 1) {
      const x = gx + dir * (i * GOAL.depth) / 4;
      ctx.beginPath();
      ctx.moveTo(x, cy - GOAL.half);
      ctx.lineTo(x, cy + GOAL.half);
      ctx.stroke();
    }
    for (let i = 0; i <= 4; i += 1) {
      const y = cy - GOAL.half + (i * GOAL.half * 2) / 4;
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx + dir * GOAL.depth, y);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(gx - 3, cy - GOAL.half - 3, 6, 6);
    ctx.fillRect(gx - 3, cy + GOAL.half - 3, 6, 6);
    ctx.fillRect(gx - 3, cy - GOAL.half - 3, 6, GOAL.half * 2 + 6);
  }

  function drawPlayer(p, team, isActive, isCarrier, now) {
    const kit = TEAMS[team];
    // Shadow.
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + PLAYER.radius * 0.85, PLAYER.radius * 0.95, PLAYER.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Active-player ring.
    if (isActive) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
      // Direction tick.
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(p.face) * (PLAYER.radius + 2), p.y + Math.sin(p.face) * (PLAYER.radius + 2));
      ctx.lineTo(p.x + Math.cos(p.face) * (PLAYER.radius + 12), p.y + Math.sin(p.face) * (PLAYER.radius + 12));
      ctx.stroke();
    }
    // Body: shirt circle, shorts band, head.
    ctx.fillStyle = kit.shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = kit.shirtDark;
    ctx.beginPath();
    ctx.arc(p.x, p.y + 5, PLAYER.radius * 0.72, 0, Math.PI);
    ctx.fill();
    const skin = kit.skin[p.skin % kit.skin.length];
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(p.face) * 3, p.y + Math.sin(p.face) * 3 - 2, PLAYER.radius * 0.52, 0, Math.PI * 2);
    ctx.fill();
    // Ball carrier gets a little gold dot above.
    if (isCarrier) {
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(p.x, p.y - PLAYER.radius - 8, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    const lift = ball.z;
    const shadowScale = Math.max(0.35, 1 - lift / 260);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 4, BALL_R * shadowScale, (BALL_R * 0.45) * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    const y = ball.y - lift * 0.55;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, y, BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Pentagon patches.
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(ball.x, y, 3, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 3; i += 1) {
      const a = (i * Math.PI * 2) / 3 + 0.5;
      ctx.beginPath();
      ctx.arc(ball.x + Math.cos(a) * 6.5, y + Math.sin(a) * 6.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawConfetti(state) {
    for (const c of state.confetti) {
      ctx.fillStyle = c.c;
      ctx.fillRect(c.x - c.size / 2, c.y - c.size / 2, c.size, c.size * 0.6);
    }
  }

  function drawHUD(state, screen) {
    const w = 470;
    const x = (FIELD.width - w) / 2;
    ctx.fillStyle = PALETTE.panel;
    rr(x, 8, w, 58, 10);
    ctx.fill();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = `bold 19px ${FONT}`;
    ctx.fillStyle = TEAMS[0].accent;
    ctx.fillText(TEAMS[0].short, x + 52, 30);
    ctx.fillStyle = TEAMS[1].accent;
    ctx.fillText(TEAMS[1].short, x + w - 52, 30);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText(`${state.score[0]}  –  ${state.score[1]}`, x + w / 2, 29);
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    const halfLabel = state.phase === 'penalties' ? 'Penalties' : state.half === 1 ? '1st Half' : state.half === 2 ? '2nd Half' : 'Extra Time';
    ctx.fillText(`${clockText(state)}   ·   ${halfLabel}`, x + w / 2, 53);
    // Stamina bar of the controlled player, bottom left.
    if (screen === SCREEN_PLAY) {
      const p = state.teams[0].players[state.active];
      ctx.fillStyle = PALETTE.panel;
      rr(16, FIELD.height - 40, 210, 26, 8);
      ctx.fill();
      ctx.fillStyle = '#243528';
      rr(22, FIELD.height - 30, 130, 8, 4);
      ctx.fill();
      ctx.fillStyle = p.stamina > 25 ? '#7ddb8a' : '#e5484d';
      rr(22, FIELD.height - 30, 130 * (p.stamina / 100), 8, 4);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `12px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(`STAMINA  P${state.active + 1}`, 158, FIELD.height - 26);
      ctx.textAlign = 'right';
      ctx.font = `12px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('WASD move · Space pass · Click/X shoot · Shift sprint · P pause', FIELD.width - 16, FIELD.height - 26);
      ctx.textAlign = 'center';
    }
    // Transient message banner.
    if (state.messageT > 0 && state.message) {
      ctx.font = `bold 26px ${FONT}`;
      const tw = ctx.measureText(state.message).width + 44;
      ctx.fillStyle = PALETTE.panel;
      rr((FIELD.width - tw) / 2, 76, tw, 44, 10);
      ctx.fill();
      ctx.fillStyle = state.message.startsWith('GOAL') ? PALETTE.gold : PALETTE.text;
      ctx.textAlign = 'center';
      ctx.fillText(state.message, FIELD.width / 2, 99);
    }
  }

  function clockText(state) {
    const total = state.half === 3 ? 40 : 100;
    const shown = Math.min(1, state.clock / total) * 45;
    const m = Math.floor(shown);
    const s = Math.floor((shown - m) * 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(6, 14, 9, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = accent || PALETTE.gold;
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText(title, FIELD.width / 2, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `20px ${FONT}`;
    let y = 310;
    for (const line of lines) {
      ctx.fillText(line, FIELD.width / 2, y);
      y += 32;
    }
  }

  function drawTitle(state, best) {
    overlay('EMBER CUP', [
      'Ember Falcons  vs  Azure Sharks  —  5-a-side street soccer',
      'Move with WASD or arrows · Space to pass · Click or X to shoot · Shift to sprint',
      'First to more goals wins. Level at full time? Extra time, then penalties.',
    ]);
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('Pick a difficulty — click a card or press 1 / 2 / 3:', FIELD.width / 2, 430);
    const cards = [
      { key: 'amateur', label: 'AMATEUR', desc: 'Relaxed defending', x: FIELD.width / 2 - 330 },
      { key: 'pro', label: 'PRO', desc: 'A real contest', x: FIELD.width / 2 - 110 },
      { key: 'legend', label: 'LEGEND', desc: 'Ruthless Sharks', x: FIELD.width / 2 + 110 },
    ];
    for (const card of cards) {
      const hot = state.difficulty === card.key;
      ctx.fillStyle = hot ? 'rgba(255,183,3,0.25)' : PALETTE.panel;
      rr(card.x, 460, 200, 86, 12);
      ctx.fill();
      ctx.strokeStyle = hot ? PALETTE.gold : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = hot ? 3 : 1.5;
      rr(card.x, 460, 200, 86, 12);
      ctx.stroke();
      ctx.fillStyle = hot ? PALETTE.gold : PALETTE.text;
      ctx.font = 'bold 22px ' + FONT;
      ctx.fillText(card.label, card.x + 100, 492);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `15px ${FONT}`;
      ctx.fillText(card.desc, card.x + 100, 522);
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.fillText('Press Enter or click to kick off', FIELD.width / 2, 590);
    if (best) {
      ctx.fillText(best, FIELD.width / 2, 622);
    }
  }

  function drawPenalties(state) {
    const pen = state.penalties;
    if (!pen) return;
    const kicker = pen.turn;
    const goalX = kicker === 0 ? PITCH.x + PITCH.w : PITCH.x;
    const cy = PITCH.y + PITCH.h / 2;
    // Aim marker.
    if (pen.stage === 'aim' && kicker === 0) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pen.aim.x, pen.aim.y, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pen.aim.x - 18, pen.aim.y);
      ctx.lineTo(pen.aim.x + 18, pen.aim.y);
      ctx.moveTo(pen.aim.x, pen.aim.y - 18);
      ctx.lineTo(pen.aim.x, pen.aim.y + 18);
      ctx.stroke();
    }
    if (pen.stage === 'result' && pen.result) {
      ctx.font = `bold 44px ${FONT}`;
      ctx.fillStyle = pen.result === 'GOAL!' ? PALETTE.gold : PALETTE.text;
      ctx.textAlign = 'center';
      ctx.fillText(pen.result, FIELD.width / 2, 190);
    }
    // Kicks tally.
    ctx.font = `bold 16px ${FONT}`;
    ctx.textAlign = 'center';
    for (let t = 0; t < 2; t += 1) {
      const x0 = FIELD.width / 2 + (t === 0 ? -150 : 30);
      ctx.fillStyle = TEAMS[t].accent;
      ctx.fillText(TEAMS[t].short, x0 + 55, 660);
      for (let i = 0; i < 5; i += 1) {
        const taken = pen.kicks[t][i];
        ctx.beginPath();
        ctx.arc(x0 + i * 24, 660, 8, 0, Math.PI * 2);
        ctx.fillStyle = taken === undefined ? 'rgba(255,255,255,0.25)' : taken ? '#7ddb8a' : '#e5484d';
        ctx.fill();
      }
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = `18px ${FONT}`;
    const who = kicker === 0 ? 'Your kick — aim with the mouse, click to shoot' : 'Azure Sharks are taking their kick…';
    ctx.fillText(who, FIELD.width / 2, 620);
  }

  function drawOver(state, best) {
    const won = state.winner === 0;
    const lost = state.winner === 1;
    const title = won ? 'FALCONS WIN!' : lost ? 'SHARKS WIN' : 'DRAW';
    const lines = [
      `Full time: Ember Falcons ${state.score[0]} – ${state.score[1]} Azure Sharks`,
      `Shots ${state.stats.shots[0]} – ${state.stats.shots[1]}   ·   Passes ${state.stats.passes[0]} – ${state.stats.passes[1]}   ·   Tackles ${state.stats.tackles[0]} – ${state.stats.tackles[1]}`,
      won ? 'The cup is yours. The crowd is still singing.' : lost ? 'The Sharks take this one. Run it back.' : 'Dead level after penalties. What a match.',
      'Press R to play again',
    ];
    overlay(title, lines, won ? PALETTE.gold : PALETTE.text);
    if (best) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `15px ${FONT}`;
      ctx.fillText(best, FIELD.width / 2, 470);
    }
  }

  function draw(state, screen, best) {
    resize();
    ctx.setTransform(scale, 0, 0, scale, offX, offY);
    const now = performance.now();
    drawStands(state, now);
    drawPitch();
    drawGoal(0);
    drawGoal(1);
    // Players, ball, confetti.
    const carrier = state.possession;
    for (let t = 0; t < 2; t += 1) {
      for (let i = 0; i < state.teams[t].players.length; i += 1) {
        const p = state.teams[t].players[i];
        const isActive = t === 0 && i === state.active && screen === SCREEN_PLAY;
        const isCarrier = carrier && carrier.team === t && carrier.index === i;
        drawPlayer(p, t, isActive, isCarrier, now);
      }
    }
    drawBall(state);
    drawConfetti(state);
    drawHUD(state, screen);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) overlay('PAUSED', ['Press P or Esc to resume', 'M to mute · R to restart']);
    else if (state.phase === 'penalties' && screen === SCREEN_PLAY) drawPenalties(state);
    else if (screen === SCREEN_OVER) drawOver(state, best);
    else if (state.phase === 'goal' && screen === SCREEN_PLAY) {
      ctx.font = `bold 72px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText('GOAL!', FIELD.width / 2, 320);
    } else if (state.phase === 'half' && screen === SCREEN_PLAY) {
      overlay('HALF TIME', [`Ember Falcons ${state.score[0]} – ${state.score[1]} Azure Sharks`, 'Catch your breath — the second half starts soon.'], PALETTE.text);
    }
  }

  return { draw, toLogical };
}
