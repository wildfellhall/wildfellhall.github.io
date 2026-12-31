// Optional refresh of the view through the writing-room window. Bake only
// Pupitre's procedural landscape, so Pages never depends on the desktop app.
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { resolve } from 'node:path';
import sharp from 'sharp';

let server, browser;
try {
  server = await createServer({
    root: resolve(process.env.PUPITRE_DIR || '../DeskApp'),
    configFile: false,
    cacheDir: resolve('test-results/garden-cache'),
    server: { host: '127.0.0.1', port: 4193, strictPort: true },
  });
  await server.listen();
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
  });
  const page = await browser.newPage();
  await page.route('**/garden-preview', (route) => route.fulfill({ contentType: 'text/html', body: '<body></body>' }));
  await page.goto('http://127.0.0.1:4193/garden-preview');
  for (const light of ['day', 'twilight']) {
    const capture = await page.evaluate(async (time) => {
      const { windowLandscape } = await import('/src/scene/windowLandscape.ts');
      return windowLandscape(time).image.toDataURL();
    }, light);
    await sharp(Buffer.from(capture.split(',')[1], 'base64'))
      .resize(960)
      .webp({ quality: 91 })
      .toFile(resolve('public/materials/garden-' + light + '.webp'));
  }
} finally {
  await browser?.close();
  await server?.close();
}
