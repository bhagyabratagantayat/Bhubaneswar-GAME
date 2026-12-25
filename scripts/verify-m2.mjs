import http from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { chromium } from 'playwright';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const publicDir = join(process.cwd(), 'public');
const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = join(publicDir, urlPath === '/' ? 'index.html' : urlPath);
  if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
    filePath = join(publicDir, 'index.html');
  }
  const ext = extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  res.end(readFileSync(filePath));
});

await new Promise((resolve) => server.listen(4173, '127.0.0.1', resolve));
mkdirSync('screenshots', { recursive: true });

const browser = await chromium.launch({ headless: true, channel: 'msedge' });
const errors = [];

try {
  for (const playerCount of [2, 3, 4]) {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`pageerror(${playerCount}P): ${e.message}`));
    page.on('response', (res) => {
      if (res.status() >= 400) errors.push(`http ${res.status()}(${playerCount}P): ${res.url()}`);
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error(${playerCount}P): ${msg.text()}`);
    });

    await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    if (overflow) throw new Error(`Horizontal scroll detected at 375px on Home (${playerCount}P)`);

    await page.selectOption('#local-player-count', String(playerCount));
    await page.click('#btn-start-local');

    let guard = 0;
    while (guard < 120) {
      guard++;
      const resultActive = await page.locator('#screen-result.active').count();
      if (resultActive > 0) break;

      const handoffVisible = await page.locator('#handoff-overlay:not(.hidden)').count();
      if (handoffVisible > 0) {
        await page.click('#btn-handoff-ready');
        await page.waitForTimeout(50);
      }

      if (guard === 2 && playerCount === 3) {
        await page.waitForTimeout(2000);
        await page.screenshot({ path: 'screenshots/m2-375px.png' });
      }

      // Click first available move button (skip "Select P..." if there's a destination move button)
      const moveBtns = page.locator('#move-controls .move-btn');
      const count = await moveBtns.count();
      let clicked = false;
      for (let i = 0; i < count; i++) {
        const text = await moveBtns.nth(i).textContent();
        if (!text.startsWith('Select ')) {
          await moveBtns.nth(i).click();
          clicked = true;
          break;
        }
      }
      if (!clicked && count > 0) {
        await moveBtns.first().click();
      }
      await page.waitForTimeout(30);
    }

    const resultActive = await page.locator('#screen-result.active').count();
    if (resultActive === 0) {
      throw new Error(`Match for ${playerCount}P did not finish within ${guard} steps`);
    }
    const title = await page.locator('#result-title').textContent();
    const routeItems = await page.locator('#result-route-list li').count();
    console.log(`M2 ${playerCount}P match finished: "${title}", route steps: ${routeItems}`);
    await context.close();
  }

  if (errors.length > 0) {
    throw new Error(`Browser errors:\n${errors.join('\n')}`);
  }
  console.log('M2 browser verification PASSED for 2, 3, 4 players with 0 console/page errors.');
} finally {
  await browser.close();
  server.close();
}
