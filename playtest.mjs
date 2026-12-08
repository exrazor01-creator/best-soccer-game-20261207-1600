// Ember Cup — live play-test in headless Chrome: real keyboard/mouse
// against the running game, checking the loop end to end. Headless rendering
// runs well below 60 fps, so every wait polls for its condition instead of
// assuming a fixed number of frames.
import { createRequire } from 'node:module';
const require = createRequire('/home/hatch/workspace/makefun/shot-tool/package.json');
const { chromium } = require('playwright');

const browser = await chromium.launch({
  executablePath: '/home/hatch/workspace/makefun/shot-tool/chrome-linux64/chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
await page.goto('http://localhost:8091/index.html?seed=20261208', { waitUntil: 'load', timeout: 20000 });
await page.waitForTimeout(1000);
const ev = (expr) => page.evaluate(expr);
const waitFor = async (expr, timeout = 30000) => {
  try {
    await page.waitForFunction(expr, null, { timeout });
    return true;
  } catch {
    return false;
  }
};
const checks = [];
const check = (name, ok) => { checks.push(`${ok ? 'PASS' : 'FAIL'} ${name}`); };

// 1. Title shows; Enter starts the match (keyboard path).
check('title screen', (await ev(`window.__game.screen`)) === 'title');
await page.keyboard.press('Enter');
check('Enter starts match', await waitFor(`window.__game.screen === 'play'`, 15000));
check('kickoff phase passes to play', await waitFor(`window.__game.state.phase === 'play'`, 15000));

// 2. The clock advances and the ball is live.
const c0 = await ev(`window.__game.state.clock`);
await page.waitForTimeout(2000);
const c1 = await ev(`window.__game.state.clock`);
check('match clock advances', c1 > c0);

// 3. Move a set player with keys: pin the MF with the ball mid-pitch and
// park the Sharks far away, so the check measures the key, not a tackle.
await ev(`(() => {
  const g = window.__game;
  const p = g.state.teams[0].players[2];
  p.x = 640; p.y = 360; p.vx = 0; p.vy = 0;
  g.state.possession = { team: 0, index: 2 };
  g.state.active = 2;
  g.state.ball.x = 660; g.state.ball.y = 360;
  g.state.teams[1].players.forEach((q, i) => { q.x = 220 + i * 20; q.y = 200 + i * 60; });
})()`);
const p0 = await ev(`window.__game.state.teams[0].players[2].x`);
await page.keyboard.down('KeyD');
await page.waitForTimeout(900);
await page.keyboard.up('KeyD');
const p1 = await ev(`window.__game.state.teams[0].players[2].x`);
check('D key moves player right', p1 > p0 + 10);

// 4. Sprint drains stamina.
await page.keyboard.down('ShiftLeft');
await page.keyboard.down('KeyW');
await page.waitForTimeout(1200);
await page.keyboard.up('KeyW');
await page.keyboard.up('ShiftLeft');
const stam = await ev(`window.__game.state.teams[0].players[window.__game.state.active].stamina`);
check('sprint drains stamina', stam < 100);

// 5. A forced goal is detected and celebrated: put the ball in the net.
await ev(`(() => {
  const g = window.__game;
  g.state.ball.x = 88 + 1104 - 4;
  g.state.ball.y = 96 + 528 / 2;
  g.state.ball.vx = 300; g.state.ball.vy = 0; g.state.ball.z = 0;
  g.state.possession = null;
})()`);
check('goal detected', await waitFor(`window.__game.state.phase === 'goal'`, 15000));
check('score is 1-0', (await ev(`window.__game.state.score[0]`)) === 1);

// 6. Kickoff resumes after the celebration.
check('kickoff resumes', await waitFor(`window.__game.state.phase === 'play'`, 20000));

// 7. Fast-forward to full time: set the clock near the end of the 2nd half.
await ev(`(() => {
  const g = window.__game;
  g.state.half = 2;
  g.state.clock = 99.2;
  g.state.score = [2, 1];
})()`);
check('full time reached', await waitFor(`window.__game.screen === 'over'`, 30000));
check('winner is Falcons', (await ev(`window.__game.state.winner`)) === 0);

// 8. Restart from the over screen.
await page.keyboard.press('KeyR');
check('R restarts match', await waitFor(`window.__game.screen === 'play'`, 15000));

console.log(checks.join('\n'));
console.log('ERRORS:', JSON.stringify(errors));
await browser.close();
