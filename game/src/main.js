// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between three screens:
// title, play and game over (with pause inside play).
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, DIFFICULTY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_HALF, EVENT_PENALTY_GOAL, EVENT_PENALTY_SAVE, EVENT_SAVE, EVENT_WHISTLE } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART, ACTION_SHOOT, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) || null;
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best then lasts this visit.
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
  const audio = createAudio();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let celebration = false;

  // Screen readers (and anyone watching the page's text) hear the screen
  // changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function bestLine() {
    return best ? `Best result: ${best}` : null;
  }

  function startGame() {
    world.reset(world.state.difficulty);
    accumulator = 0;
    screen = SCREEN_PLAY;
    celebration = false;
    announce(`Kickoff. Ember Falcons versus Azure Sharks, ${world.state.difficulty}.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    const s = world.state;
    const line = `Falcons ${s.score[0]} – ${s.score[1]} Sharks (${s.difficulty})`;
    if (!best) {
      best = line;
      saveBest(line);
    }
    announce(`Full time. ${line}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_GOAL) {
      audio.cheerStart();
      audio.horn();
      celebration = true;
      const s = world.state;
      announce(`Goal! Falcons ${s.score[0]}, Sharks ${s.score[1]}.`);
    }
    if (events & EVENT_HALF) audio.whistle(true);
    if (events & EVENT_FULLTIME) {
      audio.whistle(true);
      audio.cheerStop();
      endGame();
    }
    if (events & EVENT_SAVE) audio.cheerStart();
    if (events & EVENT_WHISTLE) audio.whistle(false);
    if (events & EVENT_PENALTY_GOAL) {
      audio.cheerStart();
      audio.horn();
    }
    if (events & EVENT_PENALTY_SAVE) audio.cheerStart();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    // Difficulty picks and mute work on every screen.
    const pick = input.takeDifficulty();
    if (pick) {
      world.state.difficulty = pick;
      world.state.diff = DIFFICULTY[pick];
      audio.click();
    }
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Muted.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) {
        audio.unlock();
        startGame();
      }
    } else if (screen === SCREEN_OVER) {
      if (actions & (ACTION_CONFIRM | ACTION_RESTART)) startGame();
    } else if (actions & ACTION_PAUSE) {
      screen = screen === SCREEN_PLAY ? SCREEN_PAUSED : SCREEN_PLAY;
      announce(screen === SCREEN_PAUSED ? 'Paused.' : 'Playing.');
    } else if (screen === SCREEN_PAUSED) {
      // Frozen: no steps while paused.
    } else if (actions & ACTION_RESTART) {
      startGame();
    } else if (screen === SCREEN_PLAY) {
      // Read the control once per frame; one-shot actions fire on the first
      // sub-step only, so a pass or shot is never repeated by catch-up steps.
      const move = input.move();
      const rawPointer = input.pointer();
      const pointer = rawPointer ? { ...renderer.toLogical(rawPointer.x, rawPointer.y), down: rawPointer.down } : null;
      const ctrl = {
        mx: move.x,
        my: move.y,
        sprint: move.sprint,
        pass: Boolean(actions & ACTION_PASS),
        shoot: Boolean(actions & ACTION_SHOOT),
        pointer,
      };
      let first = true;
      let guard = 0;
      while (accumulator >= STEP && screen === SCREEN_PLAY && guard < 8) {
        const events = world.step(STEP, ctrl);
        handleEvents(events);
        accumulator -= STEP;
        guard += 1;
        if (first) {
          ctrl.pass = false;
          ctrl.shoot = false;
          first = false;
        }
        if (celebration && world.state.phase !== 'goal') {
          audio.cheerStop();
          celebration = false;
        }
        if (screen === SCREEN_OVER) break;
      }
      if (guard >= 8) accumulator = 0;
    }
    renderer.draw(world.state, screen, bestLine());
  }

  // Leaving the tab pauses a running game rather than letting it play unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // Clicking the title screen starts the match (the click also counts as a
  // shoot action, which the title screen ignores).
  canvas.addEventListener('pointerdown', () => {
    if (screen === SCREEN_TITLE) {
      audio.unlock();
      startGame();
    }
  });

  window.__game = {
    world,
    state: world.state,
    get screen() {
      return screen;
    },
    start: startGame,
  };

  announce('Ember Cup. Pick a difficulty, then press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
