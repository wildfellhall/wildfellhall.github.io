// Render the welcome crest once, so it can greet visitors before the room's
// WebGL context is ready and on devices that use the still desk.
import { copyFile, readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import opentype from 'opentype.js';
import sharp from 'sharp';

const family = new URL('../node_modules/@fontsource/mea-culpa/', import.meta.url);
const bytes = await readFile(new URL('files/mea-culpa-latin-400-normal.woff', family));
const script = opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
// Give capitals room to flourish without breaking the joins within a word.
script.charToGlyph(' ').advanceWidth += Math.round(script.unitsPerEm * .085);

function inscription(text, width, height, y) {
  const path = script.getPath(text, 0, 0, 160, { kerning: true });
  // OpenType's path serializer can emit NaN on sub-pixel rounding errors.
  for (const command of path.commands) for (const key of Object.keys(command)) {
    if (key !== 'type') command[key] = Number(command[key].toFixed(2));
  }
  const { x1, x2, y1, y2 } = path.getBoundingBox();
  const outline = path.toPathData({ flipY: false });
  if (outline.includes('NaN')) throw new Error(`Incomplete lettering for ${text}`);
  return { path: outline, cx: (x1 + x2) / 2, cy: (y1 + y2) / 2,
    scaleX: width / (x2 - x1), scaleY: height / (y2 - y1), y };
}

// Fit the full loops and descenders inside the sloping border.
const lines = [
  inscription('Welcome to', 2.06, .506, .362),
  inscription('My Study', 2.38, .602, -.295),
];

let server, browser;
try {
  server = await createServer({ server: { host: '127.0.0.1', port: 4193 } });
  await server.listen();
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage();
  await page.route('**/welcome-capture', route => route.fulfill({ contentType: 'text/html', body: '<canvas></canvas>' }));
  await page.goto(server.resolvedUrls.local[0] + 'welcome-capture');
  const data = await page.evaluate(async lines => {
    const { renderWelcome } = await import('/scripts/welcome-metalwork.js');
    return renderWelcome(document.querySelector('canvas'), lines);
  }, lines);
  await sharp(Buffer.from(data.split(',')[1], 'base64')).resize(1920).webp({ quality: 91, alphaQuality: 100, effort: 6 })
    .toFile(new URL('../public/materials/welcome-crest.webp', import.meta.url).pathname);
  await copyFile(new URL('LICENSE', family), new URL('../public/ornaments/mea-culpa-OFL.txt', import.meta.url));
} finally {
  await browser?.close();
  await server?.close();
}
