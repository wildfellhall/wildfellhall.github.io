// Capture the actual procedural scene for browsers without WebGL.
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import sharp from 'sharp';

// Keep each model and its shadow together in a transparent layer. Solve for
// the minimum alpha that reproduces each lit pixel over the bare tabletop.
// Identical areas (including the carvings) then disappear on smaller screens.
async function objectLayer(bare, lit, box, pixelRatio, name, width) {
  const bounds = {
    left: Math.round((box.x - box.width * .25) * pixelRatio),
    top: Math.round((box.y - box.height * .25) * pixelRatio),
    width: Math.round(box.width * width * pixelRatio),
    height: Math.round(box.height * 1.5 * pixelRatio),
  };
  const rgba = image => sharp(image).extract(bounds).ensureAlpha().raw().toBuffer();
  const [under, over] = await Promise.all([rgba(bare), rgba(lit)]);
  for (let i = 0; i < over.length; i += 4) {
    let alpha = 0;
    for (let j = i; j < i + 3; j++) {
      const change = over[j] - under[j];
      if (change) alpha = Math.max(alpha, change / (change > 0 ? 255 - under[j] : -under[j]));
    }
    if (alpha > .005) {
      alpha = Math.min(1, alpha * 1.35);
      for (let j = i; j < i + 3; j++) over[j] = Math.round(under[j] + (over[j] - under[j]) / alpha);
    } else alpha = 0;
    over[i + 3] = Math.round(alpha * 255);
  }
  await sharp(over, { raw: { width: bounds.width, height: bounds.height, channels: 4 } })
    .webp({ quality: 97 }).toFile(new URL(`../public/materials/${name}.webp`, import.meta.url).pathname);
}

const globeOnly = process.argv.includes('--globe-only');
let server, browser;
try {
  const url = process.env.CAPTURE_URL || 'http://127.0.0.1:4191/';
  if (!process.env.CAPTURE_URL) {
    server = await createServer({ server: { host: '127.0.0.1', port: 4191, strictPort: true } });
    await server.listen();
  }
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  // Capture the compact tabletop at the 3:4 camera breakpoint. object-fit:
  // cover then crops the sides around the writing surface on narrower phones.
  // The two landscape captures share the same scale and centred plaque.
  for (const [name, width, height, deviceScaleFactor] of [['desk-still', 1440, 1000, 1], ['desk-still-portrait', 630, 840, 2], ['desk-still-wide', 2560, 1080, 1]]) {
    if (globeOnly && name !== 'desk-still') continue;
    const options = { viewport: { width, height }, deviceScaleFactor: globeOnly ? 1.5 : deviceScaleFactor, reducedMotion: 'reduce' };
    const page = await browser.newPage(options);
    // The projects have separate links on the fallback, so keep the tabletop
    // beneath it bare. Place the marker before the deferred entry module runs.
    await page.addInitScript(() => {
      sessionStorage.setItem('wildfellhall:welcomed', '1');
      document.addEventListener('readystatechange', () => {
        if (document.readyState === 'interactive') document.querySelector('#room').dataset.captureBackground = '';
      });
    });
    await page.goto(url);
    await page.locator('#room.is-ready').waitFor({ timeout: 90000 });
    // Let the first rendered frame replace the previous still before capture.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    // Element screenshots include overlapping siblings. Keep controls and the
    // CSS vignette out of the still; the fallback supplies its own vignette.
    await page.addStyleTag({ content: '.desk-controls, .room-vignette { visibility: hidden !important; }' });
    const capture = await page.locator('#desk').screenshot();
    if (!globeOnly) {
      await sharp(capture).webp({ quality: 92 }).toFile(new URL(`../public/materials/${name}.webp`, import.meta.url).pathname);
      console.log(`Captured ${name}.webp`);
    }
    if (name === 'desk-still' || name === 'desk-still-portrait') {
      await page.close();
      const full = await browser.newPage(options);
      await full.addInitScript(() => sessionStorage.setItem('wildfellhall:welcomed', '1'));
      await full.goto(url);
      await full.locator('#room.is-ready').waitFor({ timeout: 90000 });
      await full.addStyleTag({ content: '.desk-controls, .room-vignette { visibility: hidden !important; }' });
      const rendered = await full.locator('#desk').screenshot();
      if (name === 'desk-still') {
        const globe = await full.locator('#pupitre-globe').boundingBox();
        await objectLayer(capture, rendered, globe, options.deviceScaleFactor, 'pupitre-desk', 2);
        console.log('Captured pupitre-desk.webp');
      }
      if (!globeOnly) {
        const vase = await full.locator('#quote-garden-vase').boundingBox();
        const layer = name === 'desk-still' ? 'quote-garden-vase' : 'quote-garden-vase-portrait';
        await objectLayer(capture, rendered, vase, options.deviceScaleFactor, layer, 2.35);
        console.log(`Captured ${layer}.webp`);
      }
      await full.close();
      continue;
    }
    await page.close();
  }
} finally {
  await browser?.close();
  await server?.close();
}
