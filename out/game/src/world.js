// The match: 5v5 soccer on a fixed pitch. Team 0 (Ember Falcons, red) is the
// player's team and attacks right; team 1 (Azure Sharks, blue) is AI and
// attacks left. Fixed 1/60 s steps; the renderer only paints state.
//
// Phases: 'kickoff' (brief countdown) -> 'play' -> 'goal' (celebration) ->
// 'play' ... half time -> 'play' (2nd half) -> 'fulltime' (extra time if
// tied) -> 'penalties' -> 'over'. The ball carries a z height for shots;
// players cannot trap a ball flying above their heads.
import { BALL_R, DIFFICULTY, EXTRA_SECONDS, FIELD, GOAL, HALF_SECONDS, PENALTY_ROUNDS, PITCH, PLAYER, STEP } from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_HALF = 2;
export const EVENT_FULLTIME = 4;
export const EVENT_SAVE = 8;
export const EVENT_POST = 16;
export const EVENT_WHISTLE = 32;
export const EVENT_KICKOFF = 64;
export const EVENT_PENALTY_GOAL = 128;
export const EVENT_PENALTY_SAVE = 256;

const FORMATION = [
  { role: 'GK', fx: 0.05, fy: 0.5 },
  { role: 'DF', fx: 0.2, fy: 0.26 },
  { role: 'DF', fx: 0.2, fy: 0.74 },
  { role: 'MF', fx: 0.42, fy: 0.5 },
  { role: 'FW', fx: 0.6, fy: 0.5 },
];

function homePos(team, i) {
  const f = FORMATION[i];
  const x = team === 0 ? PITCH.x + f.fx * PITCH.w : PITCH.x + (1 - f.fx) * PITCH.w;
  return { x, y: PITCH.y + f.fy * PITCH.h };
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  const state = {
    teams: [],
    ball: { x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0 },
    score: [0, 0],
    clock: 0,
    half: 1,
    phase: 'kickoff',
    phaseT: 0,
    kickoffTeam: 0,
    possession: null, // {team, index} or null while the ball is loose
    lastTouch: 0,
    active: 2, // index of the controlled Falcon (team 0)
    difficulty: 'pro',
    diff: DIFFICULTY.pro,
    crowd: [],
    confetti: [],
    excitement: 0,
    message: '',
    messageT: 0,
    stats: { shots: [0, 0], passes: [0, 0], tackles: [0, 0] },
    penalties: null,
    winner: -1,
    seed: 0,
  };

  function makeCrowd() {
    state.crowd = [];
    const cols = ['#f4f7f2', '#ffb703', '#e5484d', '#7dd3fc', '#f2c94c', '#c084fc', '#fdba74'];
    for (let i = 0; i < 520; i += 1) {
      const side = i % 4;
      let x;
      let y;
      if (side === 0) { x = random.range(16, FIELD.width - 16); y = random.range(14, PITCH.y - 18); }
      else if (side === 1) { x = random.range(16, FIELD.width - 16); y = random.range(PITCH.y + PITCH.h + 18, FIELD.height - 14); }
      else if (side === 2) { x = random.range(14, PITCH.x - 18); y = random.range(PITCH.y, PITCH.y + PITCH.h); }
      else { x = random.range(PITCH.x + PITCH.w + 18, FIELD.width - 14); y = random.range(PITCH.y, PITCH.y + PITCH.h); }
      state.crowd.push({ x, y, c: cols[Math.floor(random.next() * cols.length)], p: random.next() * Math.PI * 2 });
    }
  }

  function makePlayers() {
    state.teams = [0, 1].map((team) => {
      const players = [];
      for (let i = 0; i < 5; i += 1) {
        const home = homePos(team, i);
        players.push({
          x: home.x, y: home.y, vx: 0, vy: 0,
          role: FORMATION[i].role, home,
          stamina: PLAYER.staminaMax,
          face: team === 0 ? 0 : Math.PI,
          tackleCd: 0, passCd: 0, shootCd: 0, aiT: random.next(),
          skin: team === 0 ? 0 : 0,
        });
      }
      return { players };
    });
  }

  function resetPositions(kickoffTeam) {
    for (let t = 0; t < 2; t += 1) {
      for (let i = 0; i < 5; i += 1) {
        const p = state.teams[t].players[i];
        p.x = p.home.x;
        p.y = p.home.y;
        p.vx = 0;
        p.vy = 0;
        p.stamina = PLAYER.staminaMax;
        p.face = t === 0 ? 0 : Math.PI;
      }
    }
    state.ball.x = PITCH.x + PITCH.w / 2;
    state.ball.y = PITCH.y + PITCH.h / 2;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.z = 0;
    state.ball.vz = 0;
    // Kickoff: the FW of the kicking team starts on the ball.
    const fw = state.teams[kickoffTeam].players[4];
    fw.x = state.ball.x - (kickoffTeam === 0 ? 18 : -18);
    fw.y = state.ball.y;
    state.possession = { team: kickoffTeam, index: 4 };
    state.lastTouch = kickoffTeam;
    state.active = 4;
  }

  function setPhase(phase, t = 0) {
    state.phase = phase;
    state.phaseT = t;
  }

  function showMessage(text, seconds = 2) {
    state.message = text;
    state.messageT = seconds;
  }

  function spawnConfetti(x, y) {
    const cols = ['#ffb703', '#e5484d', '#7dd3fc', '#f2c94c', '#ffffff'];
    for (let i = 0; i < 90; i += 1) {
      state.confetti.push({
        x, y,
        vx: random.range(-160, 160), vy: random.range(-260, -40),
        c: cols[Math.floor(random.next() * cols.length)],
        life: random.range(0.9, 1.8), size: random.range(3, 7),
      });
    }
  }

  function goalScored(team) {
    state.score[team] += 1;
    state.excitement = 1;
    const gx = team === 0 ? PITCH.x + PITCH.w : PITCH.x;
    spawnConfetti(gx, PITCH.y + PITCH.h / 2);
    showMessage(team === 0 ? 'GOAL! Ember Falcons score!' : 'GOAL! Azure Sharks score!', 2.5);
    setPhase('goal', 2.6);
    if (state.half === 3) {
      // Golden goal in extra time ends the match at once.
      setPhase('goal', 2.6);
      state.penalties = null;
      state.goldenGoal = true;
    }
    return EVENT_GOAL | EVENT_WHISTLE;
  }

  function startPenalties() {
    state.penalties = {
      round: 0, // 0..4, each round both teams kick once
      turn: 0, // 0 = Falcons kick, 1 = Sharks kick
      kicks: [[], []],
      aim: { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2 },
      stage: 'aim', // aim -> kicked -> result
      stageT: 0,
      gkDive: 0,
      result: '',
    };
    setPhase('penalties', 0);
    showMessage('Penalty shootout!', 2);
  }

  function endMatch() {
    state.winner = state.score[0] === state.score[1] ? -1 : state.score[0] > state.score[1] ? 0 : 1;
    setPhase('over', 0);
    return EVENT_FULLTIME | EVENT_WHISTLE;
  }

  function halfLabel() {
    if (state.half === 1) return '1st Half';
    if (state.half === 2) return '2nd Half';
    return 'Extra Time';
  }

  function clockText() {
    const total = state.half === 3 ? EXTRA_SECONDS : HALF_SECONDS;
    const shown = Math.min(1, state.clock / total) * 45;
    const m = Math.floor(shown);
    const s = Math.floor((shown - m) * 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // ---- ball helpers -------------------------------------------------------

  function ballTo(player, strength) {
    const p = state.teams[player.team].players[player.index];
    state.ball.x = p.x + Math.cos(p.face) * 20;
    state.ball.y = p.y + Math.sin(p.face) * 20;
    state.ball.z = 0;
    void strength;
  }

  function kickBall(from, tx, ty, power, lift) {
    const dx = tx - state.ball.x;
    const dy = ty - state.ball.y;
    const len = Math.hypot(dx, dy) || 1;
    state.ball.vx = (dx / len) * power;
    state.ball.vy = (dy / len) * power;
    state.ball.vz = lift;
    state.possession = null;
    state.lastTouch = from.team;
  }

  function bestPassTarget(team, fromIdx, dirX, dirY) {
    const players = state.teams[team].players;
    let best = null;
    let bestScore = -Infinity;
    for (let i = 0; i < players.length; i += 1) {
      if (i === fromIdx) continue;
      const p = players[i];
      const dx = p.x - state.ball.x;
      const dy = p.y - state.ball.y;
      const d = Math.hypot(dx, dy);
      if (d < 30) continue;
      const align = (dx * dirX + dy * dirY) / (d || 1);
      // Prefer a teammate ahead in the aimed direction, not too far, with
      // space around them (fewer opponents nearby).
      let nearOpp = 0;
      for (const op of state.teams[1 - team].players) {
        if (dist(p.x, p.y, op.x, op.y) < 70) nearOpp += 1;
      }
      const score = align * 2 - d / 420 - nearOpp * 0.55 + (p.role === 'FW' ? 0.25 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    return best;
  }

  function doPass(team, idx, dirX, dirY) {
    const p = state.teams[team].players[idx];
    if (p.passCd > 0) return false;
    const target = bestPassTarget(team, idx, dirX, dirY);
    if (target === null) return false;
    const tp = state.teams[team].players[target];
    const lead = 0.35;
    kickBall({ team }, tp.x + (tp.vx * lead), tp.y + (tp.vy * lead), PLAYER.passPower, 0);
    p.passCd = 0.5;
    p.face = Math.atan2(tp.y - p.y, tp.x - p.x);
    state.stats.passes[team] += 1;
    return true;
  }

  function doShoot(team, idx, tx, ty) {
    const p = state.teams[team].players[idx];
    if (p.shootCd > 0) return false;
    const goalX = team === 0 ? PITCH.x + PITCH.w : PITCH.x;
    const gy = PITCH.y + PITCH.h / 2;
    const aimY = ty !== undefined && ty !== null ? ty : gy + random.range(-GOAL.half * 0.8, GOAL.half * 0.8);
    const aimX = tx !== undefined && tx !== null ? tx : goalX;
    const d = dist(state.ball.x, state.ball.y, goalX, gy);
    const power = Math.min(PLAYER.shootPower, 560 + d * 0.55);
    const spread = random.range(-14, 14);
    kickBall({ team }, aimX, aimY + spread, power, random.range(60, 170));
    p.shootCd = 0.7;
    p.face = Math.atan2(aimY - p.y, aimX - p.x);
    state.stats.shots[team] += 1;
    return true;
  }

  function tryTackle(team, idx) {
    const p = state.teams[team].players[idx];
    if (p.tackleCd > 0 || !state.possession) return false;
    if (state.possession.team === team) return false;
    const carrier = state.teams[state.possession.team].players[state.possession.index];
    if (dist(p.x, p.y, carrier.x, carrier.y) > 34) return false;
    p.tackleCd = 0.9;
    state.stats.tackles[team] += 1;
    if (random.next() < 0.62) {
      state.possession = { team, index: idx };
      state.lastTouch = team;
      state.ball.vx = 0;
      state.ball.vy = 0;
      return true;
    }
    return false;
  }

  // ---- movement -----------------------------------------------------------

  function movePlayer(p, tx, ty, speed, dt) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 2) {
      p.vx *= Math.max(0, 1 - PLAYER.friction * dt);
      p.vy *= Math.max(0, 1 - PLAYER.friction * dt);
    } else {
      const want = Math.min(speed, (d / dt) * 0.6);
      p.vx += (dx / d) * PLAYER.accel * dt;
      p.vy += (dy / d) * PLAYER.accel * dt;
      const sp = Math.hypot(p.vx, p.vy);
      const cap = Math.max(want, 60);
      if (sp > cap) {
        p.vx = (p.vx / sp) * cap;
        p.vy = (p.vy / sp) * cap;
      }
      p.face = Math.atan2(p.vy, p.vx);
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    // Keep players on the pitch (goalkeepers may step into the goal mouth).
    const m = PLAYER.radius;
    p.x = Math.min(PITCH.x + PITCH.w + (p.role === 'GK' ? GOAL.depth : 0) - m, Math.max(PITCH.x - (p.role === 'GK' ? GOAL.depth : 0) + m, p.x));
    p.y = Math.min(PITCH.y + PITCH.h - m, Math.max(PITCH.y + m, p.y));
    // Separate overlapping players a little.
    for (let t = 0; t < 2; t += 1) {
      for (const q of state.teams[t].players) {
        if (q === p) continue;
        const dd = dist(p.x, p.y, q.x, q.y);
        if (dd > 0.01 && dd < PLAYER.radius * 2) {
          const push = (PLAYER.radius * 2 - dd) / 2;
          const nx = (p.x - q.x) / dd;
          const ny = (p.y - q.y) / dd;
          p.x += nx * push;
          p.y += ny * push;
        }
      }
    }
  }

  function gkTarget(team) {
    const gk = state.teams[team].players[0];
    const ownX = team === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const ball = state.ball;
    const tx = ownX + (team === 0 ? 10 : -10);
    const ty = PITCH.y + PITCH.h / 2 + (ball.y - (PITCH.y + PITCH.h / 2)) * 0.45;
    const danger = state.possession && state.possession.team !== team && Math.abs(ball.x - ownX) < 260;
    return { x: tx, y: ty, speed: danger ? PLAYER.sprint * 0.9 : PLAYER.walk * 0.7, dive: danger };
  }

  // ---- AI -----------------------------------------------------------------

  function aiThink(team, idx, dt) {
    const p = state.teams[team].players[idx];
    p.aiT -= dt;
    const ball = state.ball;
    const hasBall = state.possession && state.possession.team === team && state.possession.index === idx;
    const oppGoalX = team === 0 ? PITCH.x + PITCH.w : PITCH.x;
    const ownGoalX = team === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const diff = team === 1 ? state.diff : { aiSpeed: 1, aiReact: 1, aiShoot: 1, gk: 1 };
    const speedScale = team === 1 ? diff.aiSpeed : 1;

    if (p.role === 'GK') {
      const g = gkTarget(team);
      movePlayer(p, g.x, g.y, g.speed * speedScale, dt);
      // A diving keeper smothers a slow ball near the line.
      if (state.possession === null && ball.z < 24 && dist(p.x, p.y, ball.x, ball.y) < 26 && Math.abs(ball.vx) > 60) {
        if (random.next() < 0.55 * diff.gk) {
          state.possession = { team, index: idx };
          state.lastTouch = team;
          ball.vx = 0;
          ball.vy = 0;
          ball.vz = 0;
          return EVENT_SAVE;
        }
      }
      return 0;
    }

    if (hasBall) {
      // Carrier: dribble upfield, pass if pressed, shoot in range.
      const dGoal = dist(ball.x, ball.y, oppGoalX, PITCH.y + PITCH.h / 2);
      let press = 0;
      for (const op of state.teams[1 - team].players) {
        if (dist(p.x, p.y, op.x, op.y) < 60) press += 1;
      }
      if (p.aiT <= 0) {
        p.aiT = 0.35 / diff.aiReact;
        if (dGoal < 300 && random.next() < diff.aiShoot) {
          doShoot(team, idx);
          return 0;
        }
        if (press >= 1 && random.next() < 0.75) {
          const tx = oppGoalX - ball.x;
          const ty = (PITCH.y + PITCH.h / 2) - ball.y;
          const len = Math.hypot(tx, ty) || 1;
          doPass(team, idx, tx / len, ty / len);
          return 0;
        }
      }
      // Dribble: toward goal, steering around the nearest defender.
      let tx = oppGoalX;
      let ty = PITCH.y + PITCH.h / 2;
      let nearest = null;
      let nd = Infinity;
      for (const op of state.teams[1 - team].players) {
        const d = dist(p.x, p.y, op.x, op.y);
        if (d < nd) { nd = d; nearest = op; }
      }
      if (nearest && nd < 90) {
        const away = Math.atan2(p.y - nearest.y, p.x - nearest.x);
        tx = p.x + Math.cos(away) * 120 + (oppGoalX - p.x) * 0.3;
        ty = p.y + Math.sin(away) * 120;
      }
      movePlayer(p, tx, ty, PLAYER.walk * 0.92 * speedScale, dt);
      return 0;
    }

    if (state.possession && state.possession.team !== team) {
      // Defending: the closest outfielder presses the carrier.
      let closest = null;
      let cd = Infinity;
      for (let i = 1; i < 5; i += 1) {
        const q = state.teams[team].players[i];
        const d = dist(q.x, q.y, ball.x, ball.y);
        if (d < cd) { cd = d; closest = i; }
      }
      if (closest === idx) {
        movePlayer(p, ball.x, ball.y, PLAYER.sprint * 0.94 * speedScale, dt);
        if (cd < 34) tryTackle(team, idx);
        return 0;
      }
      // Others: goal-side of the ball, holding shape.
      const home = p.home;
      const tx = home.x + (ball.x - (PITCH.x + PITCH.w / 2)) * 0.22;
      const ty = home.y + (ball.y - (PITCH.y + PITCH.h / 2)) * 0.3;
      movePlayer(p, tx, ty, PLAYER.walk * 0.85 * speedScale, dt);
      return 0;
    }

    if (state.possession && state.possession.team === team) {
      // Attacking off the ball: spread out, make runs upfield.
      const mate = state.teams[team].players[state.possession.index];
      const home = p.home;
      const push = team === 0 ? 1 : -1;
      const tx = home.x + push * 60 + (ball.x - (PITCH.x + PITCH.w / 2)) * 0.25;
      const ty = home.y + (ball.y - (PITCH.y + PITCH.h / 2)) * 0.3 + (mate.y - home.y) * 0.1;
      movePlayer(p, tx, ty, PLAYER.walk * 0.85 * speedScale, dt);
      return 0;
    }

    // Loose ball: nearest outfielder chases it.
    let closest = null;
    let cd = Infinity;
    for (let i = 1; i < 5; i += 1) {
      const q = state.teams[team].players[i];
      const d = dist(q.x, q.y, ball.x, ball.y);
      if (d < cd) { cd = d; closest = i; }
    }
    if (closest === idx) {
      movePlayer(p, ball.x, ball.y, PLAYER.sprint * 0.95 * speedScale, dt);
    } else {
      movePlayer(p, p.home.x, p.home.y, PLAYER.walk * 0.8, dt);
    }
    return 0;
  }

  // ---- ball physics --------------------------------------------------------

  function stepBall(dt) {
    const ball = state.ball;
    if (state.possession) {
      const c = state.teams[state.possession.team].players[state.possession.index];
      ball.x = c.x + Math.cos(c.face) * 20;
      ball.y = c.y + Math.sin(c.face) * 20;
      ball.vx = 0;
      ball.vy = 0;
      ball.z = 0;
      ball.vz = 0;
      return 0;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    if (ball.z > 0) ball.vz -= 900 * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (ball.vz < -120) ball.vz = -ball.vz * 0.35;
      else ball.vz = 0;
    }
    const fr = ball.z > 0 ? 0.55 : 1.6;
    ball.vx *= Math.max(0, 1 - fr * dt);
    ball.vy *= Math.max(0, 1 - fr * dt);
    if (Math.abs(ball.vx) < 4) ball.vx = 0;
    if (Math.abs(ball.vy) < 4) ball.vy = 0;

    const cy = PITCH.y + PITCH.h / 2;
    const inMouth = Math.abs(ball.y - cy) < GOAL.half;
    // Goal: crosses the line inside the mouth, low enough to count.
    if (ball.x < PITCH.x - 2 && inMouth && ball.z < 60) return goalScored(1);
    if (ball.x > PITCH.x + PITCH.w + 2 && inMouth && ball.z < 60) return goalScored(0);
    // Posts: bounce off the mouth edges.
    if ((ball.x < PITCH.x + 4 || ball.x > PITCH.x + PITCH.w - 4) && Math.abs(Math.abs(ball.y - cy) - GOAL.half) < BALL_R + 3 && ball.z < 40) {
      ball.vx = -ball.vx * 0.6;
      ball.x = Math.min(Math.max(ball.x, PITCH.x + 6), PITCH.x + PITCH.w - 6);
      return EVENT_POST;
    }
    // Side walls (behind the goals) and touchlines: dead ball restarts.
    // The goal kick goes to the team defending the goal the ball went out behind.
    if (ball.x < PITCH.x - GOAL.depth) {
      restartDeadBall(0, 'goal');
      return EVENT_WHISTLE;
    }
    if (ball.x > PITCH.x + PITCH.w + GOAL.depth) {
      restartDeadBall(1, 'goal');
      return EVENT_WHISTLE;
    }
    if (ball.y < PITCH.y - 2 || ball.y > PITCH.y + PITCH.h + 2) {
      restartDeadBall(state.lastTouch === 0 ? 1 : 0, 'throw');
      return EVENT_WHISTLE;
    }
    // A player traps a loose ball that rolls into them.
    if (ball.z < 26) {
      for (let t = 0; t < 2; t += 1) {
        for (let i = 0; i < 5; i += 1) {
          const p = state.teams[t].players[i];
          const d = dist(p.x, p.y, ball.x, ball.y);
          const speed = Math.hypot(ball.vx, ball.vy);
          if (d < 24 && (speed < 480 || p.role === 'GK')) {
            if (p.role === 'GK' && speed >= 480 && random.next() < 0.5) {
              ball.vx = -ball.vx * 0.3;
              ball.vy = -ball.vy * 0.3 + random.range(-80, 80);
              ball.vz = 120;
              return EVENT_SAVE;
            }
            state.possession = { team: t, index: i };
            state.lastTouch = t;
            ball.vx = 0;
            ball.vy = 0;
            ball.vz = 0;
            return 0;
          }
        }
      }
    }
    return 0;
  }

  function restartDeadBall(team, kind) {
    const ball = state.ball;
    if (kind === 'goal') {
      // Goal kick: keeper's team restarts from its own box.
      const gx = team === 0 ? PITCH.x + 130 : PITCH.x + PITCH.w - 130;
      ball.x = gx;
      ball.y = PITCH.y + PITCH.h / 2;
      const df = state.teams[team].players[1];
      df.x = gx;
      df.y = ball.y;
      state.possession = { team, index: 1 };
    } else {
      // Throw-in: nearest outfielder of the team takes it from the line.
      ball.y = Math.min(Math.max(ball.y, PITCH.y + 20), PITCH.y + PITCH.h - 20);
      ball.x = Math.min(Math.max(ball.x, PITCH.x + 40), PITCH.x + PITCH.w - 40);
      let best = 1;
      let bd = Infinity;
      for (let i = 1; i < 5; i += 1) {
        const p = state.teams[team].players[i];
        const d = dist(p.x, p.y, ball.x, ball.y);
        if (d < bd) { bd = d; best = i; }
      }
      const p = state.teams[team].players[best];
      p.x = ball.x;
      p.y = ball.y;
      state.possession = { team, index: best };
    }
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
    state.lastTouch = team;
    showMessage(kind === 'goal' ? 'Goal kick' : 'Throw-in', 1.2);
  }

  // ---- penalties -----------------------------------------------------------

  function penaltyKick(aimX, aimY) {
    const pen = state.penalties;
    const kicker = pen.turn; // 0 Falcons, 1 Sharks
    const goalX = kicker === 0 ? PITCH.x + PITCH.w : PITCH.x;
    const cy = PITCH.y + PITCH.h / 2;
    // Goalkeeper picks a dive spot; better keepers read the aim more often.
    const gkSkill = kicker === 0 ? state.diff.gk : 1;
    const reads = random.next() < 0.45 + 0.35 * gkSkill;
    const diveY = reads
      ? aimY + random.range(-14, 14)
      : cy + random.range(-GOAL.half, GOAL.half) * (random.next() < 0.5 ? -1 : 1);
    const diveReach = 34;
    const offTarget = Math.abs(aimY - cy) > GOAL.half - 4 || aimX === null;
    let scored = false;
    let result = '';
    if (offTarget) {
      result = 'OFF TARGET — wide!';
    } else if (Math.abs(diveY - aimY) < diveReach && random.next() < 0.9) {
      result = 'SAVED by the keeper!';
    } else {
      scored = true;
      result = 'GOAL!';
    }
    pen.kicks[kicker].push(scored);
    pen.result = result;
    pen.stage = 'result';
    pen.stageT = 1.6;
    pen.gkDive = diveY;
    if (scored) {
      state.score[kicker] += 1;
      state.excitement = 1;
      spawnConfetti(goalX, cy);
    }
    return scored ? EVENT_PENALTY_GOAL : EVENT_PENALTY_SAVE;
  }

  function penaltyDecided() {
    const pen = state.penalties;
    const a = pen.kicks[0].filter(Boolean).length;
    const b = pen.kicks[1].filter(Boolean).length;
    const n0 = pen.kicks[0].length;
    const n1 = pen.kicks[1].length;
    // Sudden death: once both have taken five, the round is decided as soon
    // as one round ends with different scores.
    if (n0 === n1 && n0 >= PENALTY_ROUNDS) return a !== b;
    const ra = PENALTY_ROUNDS - n0;
    const rb = PENALTY_ROUNDS - n1;
    if (a > b + rb) return true;
    if (b > a + ra) return true;
    return false;
  }

  function stepPenalties(ctrl, dt) {
    const pen = state.penalties;
    pen.stageT -= dt;
    const kicker = pen.turn;
    const goalX = kicker === 0 ? PITCH.x + PITCH.w : PITCH.x;
    const cy = PITCH.y + PITCH.h / 2;
    if (pen.stage === 'aim') {
      // The kicker aims with the pointer (or arrow keys); the keeper shuffles.
      if (kicker === 0) {
        if (ctrl.pointer) {
          pen.aim.x = Math.min(Math.max(ctrl.pointer.x, goalX - 30), goalX + 30);
          pen.aim.y = Math.min(Math.max(ctrl.pointer.y, cy - GOAL.half), cy + GOAL.half);
        } else {
          pen.aim.y += ctrl.my * 260 * dt;
          pen.aim.y = Math.min(Math.max(pen.aim.y, cy - GOAL.half), cy + GOAL.half);
        }
        if (ctrl.shoot) return penaltyKick(pen.aim.x, pen.aim.y);
      } else {
        // Sharks aim: mostly on target, sometimes wide.
        pen.stageT = Math.min(pen.stageT, 0.9);
        if (pen.stageT <= 0) {
          const wide = random.next() < 0.12;
          const ay = wide ? cy + (GOAL.half + 14) * (random.next() < 0.5 ? -1 : 1) : cy + random.range(-GOAL.half + 6, GOAL.half - 6);
          return penaltyKick(goalX, ay);
        }
      }
      return 0;
    }
    if (pen.stage === 'result' && pen.stageT <= 0) {
      if (penaltyDecided()) {
        return endMatch();
      }
      pen.turn = 1 - pen.turn;
      if (pen.turn === 0) pen.round += 1;
      pen.stage = 'aim';
      pen.stageT = kicker === 1 ? 1.4 : 0;
      pen.aim = { x: goalX, y: cy };
      pen.result = '';
    }
    return 0;
  }

  // ---- main step -----------------------------------------------------------

  function reset(difficulty) {
    state.difficulty = difficulty || 'pro';
    state.diff = DIFFICULTY[state.difficulty];
    state.score = [0, 0];
    state.clock = 0;
    state.half = 1;
    state.kickoffTeam = 0;
    state.stats = { shots: [0, 0], passes: [0, 0], tackles: [0, 0] };
    state.confetti = [];
    state.excitement = 0;
    state.penalties = null;
    state.winner = -1;
    state.goldenGoal = false;
    makeCrowd();
    makePlayers();
    resetPositions(0);
    setPhase('kickoff', 1.6);
    showMessage('Kickoff — Ember Falcons vs Azure Sharks', 2);
  }

  function step(dt, ctrl) {
    let events = 0;
    state.phaseT -= dt;
    if (state.messageT > 0) state.messageT -= dt;
    state.excitement = Math.max(0, state.excitement - dt * 0.25);
    for (let i = state.confetti.length - 1; i >= 0; i -= 1) {
      const c = state.confetti[i];
      c.vy += 300 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.life -= dt;
      if (c.life <= 0) state.confetti.splice(i, 1);
    }
    for (let t = 0; t < 2; t += 1) {
      for (const p of state.teams[t].players) {
        if (p.tackleCd > 0) p.tackleCd -= dt;
        if (p.passCd > 0) p.passCd -= dt;
        if (p.shootCd > 0) p.shootCd -= dt;
      }
    }

    if (state.phase === 'penalties') {
      return stepPenalties(ctrl, dt);
    }
    if (state.phase === 'over') return 0;

    if (state.phase === 'kickoff') {
      if (state.phaseT <= 0) {
        setPhase('play', 0);
        events |= EVENT_KICKOFF;
      }
      return events;
    }

    if (state.phase === 'goal') {
      // The ball settles in the net: decay it and clamp it inside the goal
      // mouth instead of running the full ball step (which would call a
      // dead-ball restart while the crowd is still celebrating).
      const ball = state.ball;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.vx *= Math.max(0, 1 - 2.5 * dt);
      ball.vy *= Math.max(0, 1 - 2.5 * dt);
      ball.x = Math.min(Math.max(ball.x, PITCH.x - GOAL.depth + 4), PITCH.x + PITCH.w + GOAL.depth - 4);
      if (state.phaseT <= 0) {
        if (state.goldenGoal) return endMatch();
        if (state.half === 3) return endMatch();
        state.kickoffTeam = 1 - state.kickoffTeam;
        resetPositions(state.kickoffTeam);
        setPhase('kickoff', 1.4);
        showMessage(state.half === 3 ? 'Extra time — golden goal!' : 'Kickoff', 1.4);
      }
      return events;
    }

    if (state.phase === 'half') {
      if (state.phaseT <= 0) {
        state.half = 2;
        state.clock = 0;
        state.kickoffTeam = 1;
        resetPositions(1);
        setPhase('kickoff', 1.6);
        showMessage('2nd Half', 2);
      }
      return events;
    }

    // phase 'play': the clock runs and everyone moves.
    state.clock += dt;
    const halfLen = state.half === 3 ? EXTRA_SECONDS : HALF_SECONDS;
    if (state.clock >= halfLen) {
      if (state.half === 1) {
        setPhase('half', 3);
        showMessage('Half time', 3);
        return events | EVENT_HALF | EVENT_WHISTLE;
      }
      if (state.half === 2) {
        if (state.score[0] === state.score[1]) {
          state.half = 3;
          state.clock = 0;
          state.kickoffTeam = 0;
          resetPositions(0);
          setPhase('kickoff', 1.6);
          showMessage('Extra time — next goal wins!', 2.5);
          return events | EVENT_WHISTLE;
        }
        return endMatch();
      }
      // Extra time ended level: penalties.
      startPenalties();
      return events | EVENT_WHISTLE;
    }

    // Controlled Falcon: move, sprint, pass, shoot, tackle.
    const active = state.teams[0].players[state.active];
    const hasBall = state.possession && state.possession.team === 0 && state.possession.index === state.active;
    let speed = PLAYER.walk;
    if (ctrl.sprint && active.stamina > 0) {
      speed = PLAYER.sprint;
      active.stamina = Math.max(0, active.stamina - PLAYER.sprintDrain * dt);
    } else {
      active.stamina = Math.min(PLAYER.staminaMax, active.stamina + PLAYER.staminaRegen * dt);
    }
    if (active.stamina < PLAYER.tiredAt) speed *= 0.88;
    if (hasBall) speed *= 0.94;
    let tx = active.x + ctrl.mx * 60;
    let ty = active.y + ctrl.my * 60;
    if (ctrl.pointer && ctrl.pointer.down) {
      // Mouse steering: run toward the pointer.
      tx = ctrl.pointer.x;
      ty = ctrl.pointer.y;
    }
    movePlayer(active, tx, ty, speed, dt);

    if (ctrl.pass) {
      if (hasBall) {
        let dx = Math.cos(active.face);
        let dy = Math.sin(active.face);
        if (ctrl.pointer) {
          const px = ctrl.pointer.x - active.x;
          const py = ctrl.pointer.y - active.y;
          const len = Math.hypot(px, py) || 1;
          dx = px / len;
          dy = py / len;
        }
        if (doPass(0, state.active, dx, dy)) events |= 0;
      } else {
        tryTackle(0, state.active);
      }
    }
    if (ctrl.shoot) {
      if (hasBall) {
        let tx2 = null;
        let ty2 = null;
        if (ctrl.pointer) {
          tx2 = ctrl.pointer.x;
          ty2 = ctrl.pointer.y;
        }
        doShoot(0, state.active, tx2, ty2);
      }
    }

    // Everyone else thinks.
    for (let t = 0; t < 2; t += 1) {
      for (let i = 0; i < 5; i += 1) {
        if (t === 0 && i === state.active) continue;
        const ev = aiThink(t, i, dt);
        events |= ev;
        if (events & EVENT_GOAL) return events;
      }
    }

    // Auto-switch control to the Falcon nearest the ball when defending.
    if (!state.possession || state.possession.team !== 0) {
      let best = 1;
      let bd = Infinity;
      for (let i = 1; i < 5; i += 1) {
        const p = state.teams[0].players[i];
        const d = dist(p.x, p.y, state.ball.x, state.ball.y);
        if (d < bd) { bd = d; best = i; }
      }
      if (state.possession && state.possession.team === 0) state.active = state.possession.index;
      else if (bd < 320) state.active = best;
    } else {
      state.active = state.possession.index;
    }

    events |= stepBall(dt);
    return events;
  }

  reset('pro');

  return {
    state,
    reset,
    step,
    clockText,
    halfLabel,
    /** A snapshot the HUD and tests read. */
    summary() {
      return {
        score: [...state.score],
        clock: clockText(),
        half: halfLabel(),
        phase: state.phase,
        possession: state.possession ? { ...state.possession } : null,
        active: state.active,
        winner: state.winner,
        stats: JSON.parse(JSON.stringify(state.stats)),
      };
    },
  };
}
