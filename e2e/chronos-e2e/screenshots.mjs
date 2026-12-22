// Takes the screenshots in docs/screenshots from the built demo: scripts/build-site.sh first.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const out = (name) => fileURLToPath(new URL(`../../docs/screenshots/${name}.png`, import.meta.url));
const shots = [
  ['gantt', 'projects/prj-l3u/gantt'],
  ['gantt-dark', 'projects/prj-l3u/gantt', { colorScheme: 'dark' }],
  ['board', 'boards?boardId=brd-l3u'],
  ['availability', 'availability'],
  ['leave', 'leave'],
  ['project-load', 'project-load'],
  ['phone', 'projects', { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }]
];

const server = spawn(process.execPath, [fileURLToPath(new URL('serve-site.mjs', import.meta.url))]);
const browser = await chromium.launch();
try {
  for (const [name, route, options] of shots) {
    const page = await browser.newPage({ viewport: { width: 1360, height: 816 }, deviceScaleFactor: 2, colorScheme: 'light', ...options });
    await page.goto(`http://localhost:4300/Chronos/demo/#/${route}`, { waitUntil: 'networkidle' });
    await page.locator('main h1').waitFor();
    // Waits out the demo's answers, then hides what isn't part of the app.
    await page.waitForTimeout(600);
    await page.addStyleTag({ content: '.demo-box { display: none !important; }' });
    await page.screenshot({ path: out(name) });
    await page.close();
  }
} finally {
  await browser.close();
  server.kill();
}
