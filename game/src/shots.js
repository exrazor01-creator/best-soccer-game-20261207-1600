// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot (chase the ball, pass upfield, shoot in range), so
// the frame is what a short game really looks like and the same seed always
// gives the same frame.
import { EVENT_GOAL, EVENT_FULLTIME } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const STEP = 1 / 60;
const START_SECONDS = 6;
const PLAY_SECONDS = 55;

/** Control the active Falcon like a decent player would. */
function autopilot(world) {
  const s = world.state;
  const active = s.teams[0].players[s.active];
  const ball = s.ball;
  const hasBall = s.possession && s.possession.team === 0 && s.possession.index === s.active;
  const goalX = 88 + 1104;
  const goalY = 96 + 528 / 2;
  let mx = 0;
  let my = 0;
  let pass = false;
  let shoot = false;
  if (hasBall) {
    const dGoal = Math.hypot(ball.x - goalX, ball.y - goalY);
    if (dGoal < 320) {
      shoot = true;
    } else {
      // Dribble upfield; pass when a defender closes in.
      let press = false;
      for (const op of s.teams[1].players) {
        if (Math.hypot(op.x - active.x, op.y - active.y) < 55) press = true;
      }
      if (press) pass = true;
      const tx = goalX - active.x;
      const ty = goalY - active.y;
      const len = Math.hypot(tx, ty) || 1;
      mx = tx / len;
      my = ty / len;
    }
  } else {
    const tx = ball.x - active.x;
    const ty = ball.y - active.y;
    const len = Math.hypot(tx, ty) || 1;
    mx = tx / len;
    my = ty / len;
  }
  return { mx, my, sprint: hasBall, pass, shoot, pointer: null };
}

function runSteps(world, seconds, control) {
  const steps = Math.floor(seconds / STEP);
  let events = 0;
  for (let i = 0; i < steps; i += 1) {
    events = world.step(STEP, control ? control(world) : { mx: 0, my: 0, sprint: false, pass: false, shoot: false, pointer: null });
    if (events & EVENT_FULLTIME) break;
    if (events & EVENT_GOAL) break;
  }
  return events;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best line to show. goal: play until someone scores (retrying from
 * kickoff up to a few times). end: play a whole match to full time.
 */
export function stageShot(name, world) {
  world.reset('pro');
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    runSteps(world, START_SECONDS, null);
    return { screen: SCREEN_TITLE, best: null };
  }
  if (name === 'play') {
    runSteps(world, PLAY_SECONDS, autopilot);
    return { screen: SCREEN_PLAY, best: null };
  }
  if (name === 'goal') {
    // Stage a real finish: the Falcons' forward is through on goal with the
    // keeper drawn to the wrong post, and the shot itself is a real kick —
    // the rules then carry the ball over the line, the crowd erupts and the
    // confetti flies. Try the top corner, then the bottom one.
    const goalX = 88 + 1104;
    const cy = 96 + 528 / 2;
    for (const corner of [cy - 34, cy + 34]) {
      const s = world.state;
      // Skip the kickoff countdown: the scene starts with the ball live.
      s.phase = 'play';
      s.phaseT = 0;
      const fw = s.teams[0].players[4];
      fw.x = goalX - 160;
      fw.y = cy + 20;
      fw.vx = 0;
      fw.vy = 0;
      s.ball.x = fw.x + 20;
      s.ball.y = fw.y;
      s.ball.vx = 0;
      s.ball.vy = 0;
      s.ball.z = 0;
      s.ball.vz = 0;
      s.possession = { team: 0, index: 4 };
      s.active = 4;
      // Keeper the wrong side of the goal.
      const gk = s.teams[1].players[0];
      gk.x = goalX - 10;
      gk.y = cy - Math.sign(corner - cy) * 44;
      // The kick: a hard, low drive into the far corner.
      const dx = goalX + 8 - s.ball.x;
      const dy = corner - s.ball.y;
      const len = Math.hypot(dx, dy) || 1;
      s.ball.vx = (dx / len) * 950;
      s.ball.vy = (dy / len) * 950;
      s.ball.vz = 40;
      s.possession = null;
      let scored = false;
      for (let i = 0; i < Math.floor(3 / STEP); i += 1) {
        const events = world.step(STEP, { mx: 0, my: 0, sprint: false, pass: false, shoot: false, pointer: null });
        if (events & EVENT_GOAL) { scored = true; break; }
      }
      if (scored) {
        // Let the celebration run ~0.9 s so the frame shows GOAL! + confetti.
        for (let i = 0; i < Math.floor(0.9 / STEP); i += 1) {
          world.step(STEP, { mx: 0, my: 0, sprint: false, pass: false, shoot: false, pointer: null });
        }
        return { screen: SCREEN_PLAY, best: null };
      }
      world.reset('pro');
    }
    runSteps(world, PLAY_SECONDS, autopilot);
    return { screen: SCREEN_PLAY, best: null };
  }
  // end: play the full match out, fast-forwarded by the fixed steps.
  let guard = 0;
  while (world.state.phase !== 'over' && guard < 40) {
    const events = runSteps(world, 20, autopilot);
    guard += 1;
    if (events & EVENT_FULLTIME) break;
    // If penalties began, let the Falcons shoot on target and hope.
    if (world.state.phase === 'penalties') {
      let penGuard = 0;
      while (world.state.phase === 'penalties' && penGuard < 200) {
        const pen = world.state.penalties;
        const ctrl = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, pointer: null };
        if (pen && pen.turn === 0 && pen.stage === 'aim') {
          ctrl.pointer = { x: 88 + 1104, y: 96 + 528 / 2 - 30, down: false };
          ctrl.shoot = true;
        }
        world.step(STEP, ctrl);
        penGuard += 1;
      }
    }
  }
  return { screen: SCREEN_OVER, best: null };
}
