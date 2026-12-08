// Ember Cup — screenshot capture: loads each ?shot scene in headless
// Chrome, waits for window.__shotReady, saves a JPEG per shots.json.
// Assumes `node serve.ts --port 8091` is running in this entry directory.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire('/home/hatch/workspace/makefun/shot-tool/package.json');
const { chromium } = require('playwright');

const ENTRY = '/home/hatch/workspace/makefun/best-soccer-game-20261207-1600-entry';
const OUT = `${ENTRY}/screenshots`;
const shots = JSON.parse(readFileSync(`${ENTRY}/shots.json`, 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({
  executablePath: '/home/hatch/workspace/makefun/shot-tool/chrome-linux64/chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'],
});
const errors = [];
for (const shot of shots) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${shot.name}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${shot.name} PAGEERROR: ${e.message}`));
  await page.goto(`http://localhost:8091/index.html${shot.query}`, { waitUntil: 'load', timeout: 30000 });
  try {
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 90000 });
  } catch {
    errors.push(`${shot.name}: __shotReady never set`);
  }
  await sleep(300);
  await page.screenshot({ path: `${OUT}/${shot.name}`, type: 'jpeg', quality: 88 });
  console.log(shot.name, shot.query, 'saved');
  await page.close();
}
console.log('ERRORS:', JSON.stringify(errors));
await browser.close();
