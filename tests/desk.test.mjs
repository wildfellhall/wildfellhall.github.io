import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { createServer } from 'vite';

let server, browser;
const baseURL = process.env.TEST_URL || 'http://127.0.0.1:4187/';
// Allow a slower first shader compile under software WebGL. Interaction
// assertions retain Playwright's normal timeout.
const startupTimeout = 90000;
before(async () => {
  if (!process.env.TEST_URL) {
    server = await createServer({ server: { host: '127.0.0.1', port: 4187, strictPort: true } });
    await server.listen();
  }
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  await mkdir('test-results', { recursive: true });
});
after(async () => { await browser?.close(); await server?.close(); });

async function visitDesk(page) {
  // Most interactions start in the study after the one-time greeting.
  await page.addInitScript(() => sessionStorage.setItem('wildfellhall:welcomed', '1'));
  await page.goto(baseURL);
}

test('the welcome crest is readable without WebGL, dismissible by touch and shown once per tab', async () => {
  const page = await browser.newPage({ viewport: { width: 320, height: 620 }, hasTouch: true, reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type.startsWith('webgl') ? null : getContext.call(this, type, ...args);
    };
  });
  try {
    await page.goto(baseURL);
    const name = 'Welcome to My Study';
    const greeting = page.getByRole('dialog', { name, exact: true });
    await greeting.waitFor();
    const image = greeting.getByRole('img', { name });
    const box = await image.boundingBox();
    assert.ok(box.width > 290 && box.x >= 0 && box.x + box.width <= 320);
    assert.ok(await image.evaluate(img => img.naturalWidth >= 1600));
    assert.equal(await greeting.evaluate(d => d.getAnimations().length), 0);
    await greeting.getByRole('button', { name: 'Enter the study' }).tap();
    await greeting.waitFor({ state: 'hidden' });
    await page.reload();
    await page.locator('#room.is-fallback').waitFor();
    await page.locator('#welcome-greeting').evaluate(img => img.decode());
    await nextFrame(page);
    assert.equal(await greeting.isVisible(), false);
  } finally { await page.close(); }
});

async function drawerPoint(page, index) {
  const box = await page.locator('.drawer-hotspot').nth(index).boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
async function nextFrame(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function bookPoint(page, action) {
  const box = await page.locator(`[data-book-action="${action}"]`).boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('the leather book opens by its geometry, turns ornamented pages both ways, and closes from the keyboard', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await visitDesk(page); await page.locator('#room.is-ready').waitFor({ timeout: startupTimeout }); await nextFrame(page);
  const closed = await bookPoint(page, 'toggle');
  await page.mouse.move(closed.x, closed.y); await page.mouse.down();
  await page.mouse.move(closed.x + 30, closed.y + 12, { steps: 3 }); await page.mouse.up();
  assert.equal(await page.locator('#room').getAttribute('data-book-phase'), 'closed', 'A drag must inspect the desk without opening the book');
  const cover = await bookPoint(page, 'toggle'); await page.mouse.click(cover.x, cover.y);
  await page.locator('#room[data-book-phase="open"]').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Close The Tenant of Wildfell Hall' }).getAttribute('aria-expanded'), 'true');
  assert.equal((await page.locator('#book-controls').innerText()).trim(), '', 'Book controls must not add visible labels');
  await page.screenshot({ path: 'test-results/book-open-desktop.png' });
  // In perspective the right page and closed cover anchors are only 26px
  // apart. Keep these separate clicks outside the 340ms reader gesture.
  await page.waitForTimeout(360);
  const right = await bookPoint(page, 'next'); await page.mouse.click(right.x, right.y);
  await page.locator('#room[data-book-page="1"]').waitFor();
  const left = await bookPoint(page, 'previous'); await page.mouse.click(left.x, left.y);
  await page.locator('#room[data-book-page="0"]').waitFor();
  await page.getByRole('button', { name: 'Next page', exact: true }).focus(); await page.keyboard.press('ArrowRight');
  await page.locator('#room[data-book-page="1"]').waitFor();
  await page.keyboard.press('ArrowRight'); await page.locator('#room[data-book-page="2"]').waitFor();
  await page.screenshot({ path: 'test-results/book-pages-desktop.png' });
  await page.keyboard.press('Escape'); await page.locator('#room[data-book-phase="closed"]').waitFor();
  assert.equal(await page.locator('#room').getAttribute('data-book-page'), '0');
  await page.getByRole('button', { name: 'Open The Tenant of Wildfell Hall' }).focus(); await page.keyboard.press('Enter');
  await page.locator('#room[data-book-phase="open"]').waitFor();
  assert.deepEqual(await page.locator('.drawer-hotspot').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-expanded'))), ['false', 'false', 'false']);
  assert.deepEqual(errors, []); await page.close();
});

test('touch opens the book and turns pages while pinching remains a zoom gesture', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await visitDesk(page); await page.locator('#room.is-ready').waitFor({ timeout: startupTimeout }); await nextFrame(page);
  const cover = await bookPoint(page, 'toggle'); await page.touchscreen.tap(cover.x, cover.y);
  await page.locator('#room[data-book-phase="open"]').waitFor();
  await page.screenshot({ path: 'test-results/book-open-mobile.png' });
  const right = await bookPoint(page, 'next'); await page.touchscreen.tap(right.x, right.y);
  await page.locator('#room[data-book-page="1"]').waitFor();
  const touch = await page.context().newCDPSession(page);
  const diameter = (await page.locator('#pupitre-globe').boundingBox()).width;
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 140, y: right.y, id: 0 }, { x: 250, y: right.y, id: 1 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 95, y: right.y, id: 0 }, { x: 295, y: right.y, id: 1 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await nextFrame(page);
  assert.equal(await page.locator('#room').getAttribute('data-book-page'), '1');
  assert.ok((await page.locator('#pupitre-globe').boundingBox()).width > diameter * 1.5);
  await page.getByRole('button', { name: 'Close book', exact: true }).tap();
  await page.locator('#room[data-book-phase="closed"]').waitFor();
  await page.getByRole('button', { name: 'Reset view' }).tap(); await nextFrame(page);
  const reopened = await bookPoint(page, 'toggle'); await page.touchscreen.tap(reopened.x, reopened.y);
  await page.locator('#room[data-book-phase="open"]').waitFor();
  const next = await bookPoint(page, 'next'); await page.touchscreen.tap(next.x, next.y);
  await page.locator('#room[data-book-page="1"]').waitFor();
  const left = await bookPoint(page, 'previous'); await page.touchscreen.tap(left.x, left.y);
  await page.locator('#room[data-book-page="0"]').waitFor();
  await page.touchscreen.tap(left.x, left.y); await page.locator('#room[data-book-phase="closed"]').waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await page.close();
});

test('double-click reads the book full screen without turning a page and restores the desk view', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const passages = [
    'A quiet light rested upon the ivory desk. Beyond the window, the last roses stirred in the autumn air. The room held the warmth of an afternoon spent among books, and every turning leaf carried the soft trace of time.',
    'The garden path curved beneath the branches, where fallen petals gathered in the shade. A letter lay unwritten, its thoughts still wandering through the long, unhurried day.',
    'Evening brought a gentler light. The gilt upon the binding caught its final glow, while the open pages waited for another story to begin. Éléonore’s words remained clear upon the paper.',
  ];
  await page.route('**/book.txt', route => route.fulfill({ contentType: 'text/plain; charset=utf-8', body: `# Not printed\n${passages.join('\n---\n')}` }));
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await visitDesk(page); await page.locator('#room.is-ready').waitFor({ timeout: startupTimeout }); await nextFrame(page);
  await page.screenshot({ path: 'test-results/book-corner-desktop.png' });
  const start = await drawerPoint(page, 0), cover = await bookPoint(page, 'toggle');
  assert.ok(cover.x > 900 && cover.y < 350, 'The smaller book should sit toward the upper-right desk corner');
  await page.mouse.dblclick(cover.x, cover.y, { delay: 60 });
  await page.locator('#room[data-book-reading="true"][data-book-phase="open"]').waitFor(); await nextFrame(page);
  assert.equal(await page.evaluate(() => document.fullscreenElement?.id), 'room');
  assert.equal(await page.locator('#room').getAttribute('data-book-page'), '0');
  assert.equal(await page.locator('#book-transcript section').textContent(), passages[0]);
  assert.equal(await page.evaluate(() => [...document.fonts].some(face =>
    face.family.replaceAll('"', '') === 'Wildfell Book Fell' && face.status === 'loaded')), true);
  assert.ok(await page.evaluate(() => {
    const ctx = document.createElement('canvas').getContext('2d'); ctx.font = '34px "Wildfell Book Fell"';
    return ctx.measureText('WWWWW').width > ctx.measureText('iiiii').width * 2;
  }), 'The book must load the proportional Fell face before composing the pages');
  assert.equal(await page.locator('#drawer-controls').isVisible(), false);
  const reader = await page.screenshot({ path: 'test-results/book-reader-desktop.png' });
  const wood = await sharp(reader).extract({ left: 12, top: 180, width: 40, height: 140 }).stats();
  assert.ok(wood.channels.slice(0, 3).every(channel => channel.mean > 170), 'Fullscreen must retain the ivory wood behind the book');
  assert.ok(wood.channels[0].stdev > .25, 'The wood backdrop must retain its rendered grain and shading');
  await page.keyboard.press('ArrowRight'); await page.locator('#room[data-book-page="1"]').waitFor();
  assert.deepEqual(await page.locator('#book-transcript section').allTextContents(), passages.slice(1));
  await page.screenshot({ path: 'test-results/book-reader-turned.png' });
  await page.getByRole('button', { name: 'Return to desk', exact: true }).click();
  await page.locator('#room[data-book-reading="false"]').waitFor();
  await page.waitForFunction(() => !document.fullscreenElement); await nextFrame(page);
  assert.equal(await page.locator('#room').getAttribute('data-book-page'), '1');
  assert.deepEqual(await drawerPoint(page, 0), start, 'Leaving reading view restores the camera');
  const right = await bookPoint(page, 'next'); await page.mouse.dblclick(right.x, right.y, { delay: 60 });
  await page.locator('#room[data-book-reading="true"]').waitFor(); await nextFrame(page);
  assert.equal(await page.locator('#room').getAttribute('data-book-page'), '1', 'Double-clicking an open page must not turn it');
  // Simulate the browser's own fullscreen exit, which may consume Escape.
  await page.evaluate(() => document.exitFullscreen());
  await page.locator('#room[data-book-reading="false"]').waitFor();
  assert.equal(await page.locator('#room').getAttribute('data-book-page'), '1');
  await page.getByRole('button', { name: 'Read book full screen' }).focus(); await page.keyboard.press('Enter');
  await page.locator('#room[data-book-reading="true"]').waitFor();
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Zoom out', exact: true }).isEnabled(), true);
  await page.getByRole('button', { name: 'Fit book to screen' }).click();
  assert.equal(await page.getByRole('button', { name: 'Zoom out', exact: true }).isDisabled(), true);
  await page.getByRole('button', { name: 'Close book', exact: true }).click();
  await page.locator('#room[data-book-reading="false"][data-book-phase="closed"]').waitFor();
  assert.deepEqual(errors, []); await page.close();
});

test('double-tap opens a responsive reader when native fullscreen is unavailable', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await page.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.reject(new Error('Fullscreen unavailable')); });
  await visitDesk(page); await page.locator('#room.is-ready').waitFor({ timeout: startupTimeout }); await nextFrame(page);
  await page.screenshot({ path: 'test-results/book-corner-mobile.png' });
  const cover = await bookPoint(page, 'toggle'); await page.touchscreen.tap(cover.x, cover.y);
  await page.locator('#room[data-book-phase="open"]').waitFor();
  const right = await bookPoint(page, 'next');
  const touch = await page.context().newCDPSession(page);
  // Queue the four input events in wire order with human-speed timestamps.
  // synthesizeTapGesture waits for a rendered frame between taps, which can
  // be several seconds with software WebGL and is not a double tap.
  const now = Date.now() / 1000;
  await Promise.all([0, .06, .14, .20].map((offset, i) => touch.send('Input.dispatchTouchEvent', {
    type: i % 2 ? 'touchEnd' : 'touchStart', timestamp: now + offset,
    touchPoints: i % 2 ? [] : [{ x: right.x, y: right.y, id: 0 }],
  })));
  await page.locator('#room[data-book-reading="true"]').waitFor(); await nextFrame(page);
  assert.equal(await page.evaluate(() => document.fullscreenElement), null);
  assert.equal(await page.locator('#room').getAttribute('data-book-page'), '0');
  await page.screenshot({ path: 'test-results/book-reader-mobile.png' });
  const next = await bookPoint(page, 'next'); await page.touchscreen.tap(next.x, next.y);
  await page.locator('#room[data-book-page="1"]').waitFor();
  await page.setViewportSize({ width: 844, height: 390 }); await nextFrame(page);
  await page.screenshot({ path: 'test-results/book-reader-mobile-landscape.png' });
  for (const action of ['previous', 'next']) {
    const point = await bookPoint(page, action);
    assert.ok(point.x > 30 && point.x < 814 && point.y > 30 && point.y < 285, 'The spread must fit above the controls after rotation');
  }
  await page.getByRole('button', { name: 'Return to desk', exact: true }).tap();
  await page.locator('#room[data-book-reading="false"]').waitFor();
  assert.equal(await page.locator('#room').getAttribute('data-book-page'), '1');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.getByRole('button', { name: 'Read book full screen' }).tap();
  await page.locator('#room[data-book-reading="true"]').waitFor();
  await page.keyboard.press('Escape'); await page.locator('#room[data-book-reading="false"]').waitFor();
  assert.equal(await page.locator('#room').getAttribute('data-book-page'), '1');
  await page.close();
});

test('drawers open independently by clicking their geometry, retain their carvings, and close from the keyboard', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  await visitDesk(page);
  await page.locator('#room.is-ready').waitFor({ timeout: startupTimeout });
  const drawers = page.locator('.drawer-hotspot');
  const left = await drawerPoint(page, 0), right = await drawerPoint(page, 2);
  assert.ok(Math.abs(left.x + right.x - 1440) < 1 && Math.abs(left.y - right.y) < 1, 'The overhead view should face the drawers squarely');
  await page.mouse.click(720, 350);
  assert.deepEqual(await drawers.evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-expanded'))), ['false', 'false', 'false'], 'The desktop must occlude the closed drawers');
  for (const index of [1, 0, 2]) {
    const before = await drawerPoint(page, index);
    await page.mouse.click(before.x, before.y);
    await nextFrame(page);
    assert.equal(await drawers.nth(index).getAttribute('aria-expanded'), 'true');
    const after = await drawerPoint(page, index);
    assert.ok(after.y > before.y + 150 && Math.abs(after.x - 720) > Math.abs(before.x - 720), 'An extended drawer comes closer and moves down the screen');
  }
  await page.screenshot({ path: 'test-results/drawers-open.png' });
  const centre = await drawerPoint(page, 1);
  await page.mouse.move(centre.x, centre.y); await page.mouse.down();
  await page.mouse.move(centre.x + 80, centre.y, { steps: 4 }); await page.mouse.up();
  assert.equal(await drawers.nth(1).getAttribute('aria-expanded'), 'true', 'Dragging must not toggle a drawer');
  const openedLeft = await drawerPoint(page, 0);
  await page.mouse.click(openedLeft.x, openedLeft.y);
  await nextFrame(page);
  assert.equal(await drawers.nth(0).getAttribute('aria-expanded'), 'false', 'Clicking an open drawer must close it');
  assert.equal(await drawers.nth(1).getAttribute('aria-expanded'), 'true');
  for (const index of [1, 2]) {
    await drawers.nth(index).focus();
    await page.keyboard.press(index === 1 ? 'Space' : 'Enter');
  }
  await nextFrame(page);
  assert.deepEqual(await drawers.evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-expanded'))), ['false', 'false', 'false']);
  // In landscape on a phone the drawer is directly above the toolbar.
  await page.setViewportSize({ width: 844, height: 390 });
  await page.locator('#view-reset').click(); await nextFrame(page);
  for (const expected of ['true', 'false']) {
    const knob = await drawerPoint(page, 2);
    await page.mouse.click(knob.x, knob.y); await nextFrame(page);
    assert.equal(await drawers.nth(2).getAttribute('aria-expanded'), expected, 'The controls must leave the right knob clickable');
  }
  await page.close();
});

test('left drag circles the desk, secondary gestures pan and zoom, and Home restores the view', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  try {
    await visitDesk(page);
    await page.locator('#room.is-ready').waitFor({ timeout: startupTimeout });
    await nextFrame(page);
    const drag = async (button, dx, dy) => {
      await page.mouse.move(410, 420);
      await page.mouse.down({ button });
      await page.mouse.move(410 + dx, 420 + dy, { steps: 3 });
      await page.mouse.up({ button });
      await nextFrame(page);
    };
    const start = await drawerPoint(page, 0);
    const expectStart = async () => {
      const point = await drawerPoint(page, 0);
      assert.ok(Math.hypot(point.x - start.x, point.y - start.y) < 1);
    };
    await drag('left', 450, 0);
    const back = await drawerPoint(page, 0);
    assert.ok(back.x > (await drawerPoint(page, 2)).x, 'The order of the drawers reverses from behind');
    await page.mouse.click(back.x, back.y);
    assert.equal(await page.locator('.drawer-hotspot').first().getAttribute('aria-expanded'), 'false');
    await drag('left', 450, 0);
    await expectStart();
    await drag('right', 74, 38);
    const panned = await drawerPoint(page, 0);
    assert.ok(Math.abs(panned.x - start.x - 74) < 1 && Math.abs(panned.y - start.y - 38) < 1);
    const sizeBeforeZoom = (await page.locator('#pupitre-globe').boundingBox()).width;
    await drag('middle', 0, -80);
    assert.ok((await page.locator('#pupitre-globe').boundingBox()).width > sizeBeforeZoom * 1.5);
    await page.locator('#desk').focus();
    await page.keyboard.press('Home');
    await nextFrame(page);
    await expectStart();
    await page.keyboard.press('ArrowUp');
    await nextFrame(page);
    assert.ok(Math.abs((await drawerPoint(page, 0)).y - start.y) > 10);
    await page.keyboard.press('ArrowDown');
    await nextFrame(page);
    await expectStart();
    await drag('left', -75, 32);
    const angled = await drawerPoint(page, 0);
    const book = await bookPoint(page, 'toggle');
    await page.mouse.dblclick(book.x, book.y);
    await page.locator('#room[data-book-reading="true"]').waitFor();
    await page.getByRole('button', { name: 'Return to desk', exact: true }).click();
    await page.waitForFunction(() => !document.fullscreenElement);
    await nextFrame(page);
    assert.deepEqual(await drawerPoint(page, 0), angled, 'The reader preserves the chosen orientation');
  } finally {
    await page.close();
  }
});

test('wheel, buttons and keyboard zoom are bounded and Reset view restores the composition', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  await visitDesk(page); await page.locator('#room.is-ready').waitFor({ timeout: startupTimeout });
  const start = await drawerPoint(page, 0);
  const initialSpan = (await drawerPoint(page, 2)).x - start.x;
  const globe = page.locator('#pupitre-globe'), before = await globe.boundingBox();
  const x = before.x + before.width / 2, y = before.y + before.height / 2;
  await page.mouse.move(x, y); await page.mouse.wheel(0, -100); await nextFrame(page);
  const enlarged = await globe.boundingBox();
  assert.ok(enlarged.width > before.width && Math.abs(enlarged.x + enlarged.width / 2 - x) < 2 &&
    Math.abs(enlarged.y + enlarged.height / 2 - y) < 2, 'The first zoom step should keep the globe under the pointer');
  await page.locator('#view-reset').click(); await nextFrame(page);
  await page.mouse.move(720, 450); await page.mouse.wheel(0, -250); await nextFrame(page);
  assert.equal(await page.getByRole('button', { name: 'Zoom out', exact: true }).isEnabled(), true);
  assert.ok((await drawerPoint(page, 0)).x < start.x - 100, 'Wheel zoom must enlarge the desk');
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await page.locator('#desk').focus();
  for (let i = 0; i < 8; i++) await page.keyboard.press('+');
  assert.equal(await page.getByRole('button', { name: 'Zoom in', exact: true }).isDisabled(), true);
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowUp');
  await page.locator('.drawer-hotspot').nth(2).focus(); await nextFrame(page);
  const revealed = await drawerPoint(page, 2);
  assert.ok(revealed.x > 100 && revealed.x < 1340 && revealed.y > 100 && revealed.y < 900, 'Focusing an offscreen drawer must bring its knob into view');
  assert.equal(await page.locator('#room').evaluate(room => room.scrollLeft + room.scrollTop), 0, 'Keyboard focus must move the camera without scrolling the room');
  await page.screenshot({ path: 'test-results/zoom-carving.png' });
  await page.getByRole('button', { name: 'Reset view' }).click(); await nextFrame(page);
  assert.deepEqual(await drawerPoint(page, 0), start);
  assert.ok(await page.locator('#zoom-out').isEnabled(), 'The desk view can pull back to reveal the room');
  await page.locator('#desk').focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press('-');
  await nextFrame(page);
  const distant = await drawerPoint(page, 0);
  const distantSpan = (await drawerPoint(page, 2)).x - distant.x;
  assert.ok(Math.abs(distantSpan / initialSpan - 12.9 / 38) < .001, 'Zoom scales the space between the two outer drawer knobs');
  assert.ok(await page.locator('#zoom-out').isDisabled());
  // Compare the backdrop with a patch of wallpaper beside the window.
  async function paperColours() {
    const frame = await page.screenshot();
    const sample = async (left, top) => (await sharp(frame).extract({ left, top, width: 20, height: 20 })
      .resize(1, 1).removeAlpha().raw().toBuffer());
    const outside = await sample(125, 178), wall = await sample(495, 188);
    assert.ok(outside[0] > outside[1] + 12 && outside[0] > outside[2] + 12, 'The backdrop should have a warm blush');
    assert.ok(outside.every((v, i) => Math.abs(v - wall[i]) < 18), 'The backdrop should match the lit wallpaper');
    return outside;
  }
  const day = await paperColours();
  await page.locator('#light-toggle').click(); await nextFrame(page);
  const dusk = await paperColours();
  assert.ok(dusk[2] < day[2] - 15, 'The blush warms with the walls at dusk');
  await page.locator('#desk').focus();
  await page.keyboard.press('-'); await nextFrame(page);
  assert.deepEqual(await drawerPoint(page, 0), distant, 'The room view has a lower zoom limit');
  await page.keyboard.press('Home'); await nextFrame(page);
  assert.deepEqual(await drawerPoint(page, 0), start);
  await page.close();
});

test('drawer motion can reverse, reduced motion settles it, and graphics recovery preserves state', async () => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 }, reducedMotion: 'no-preference' });
  await page.addInitScript(() => { Element.prototype.requestFullscreen = undefined; });
  await visitDesk(page); await page.locator('#room.is-ready').waitFor({ timeout: startupTimeout });
  const drawer = page.locator('.drawer-hotspot').nth(1), start = await drawerPoint(page, 1);
  await page.mouse.click(start.x, start.y);
  await page.waitForFunction(y => document.querySelectorAll('.drawer-hotspot')[1].getBoundingClientRect().top + 22 > y + 8, start.y);
  await drawer.focus(); await page.keyboard.press('Space');
  await page.emulateMedia({ reducedMotion: 'reduce' }); await nextFrame(page);
  assert.equal(await drawer.getAttribute('aria-expanded'), 'false');
  assert.ok(Math.abs((await drawerPoint(page, 1)).y - start.y) < 1, 'Reduced motion must settle a reversing drawer');
  await page.keyboard.press('Enter'); await nextFrame(page);
  const open = await drawerPoint(page, 1);
  await page.locator('[data-book-action="toggle"]').evaluate(button => button.click()); await nextFrame(page);
  await page.locator('[data-book-action="next"]').evaluate(button => button.click()); await nextFrame(page);
  assert.equal(await page.locator('#room').getAttribute('data-book-page'), '1');
  await page.getByRole('button', { name: 'Read book full screen' }).click();
  await page.locator('#room[data-book-reading="true"]').waitFor();
  await page.evaluate(() => {
    window.recoveryExtension = document.querySelector('#desk').getContext('webgl2').getExtension('WEBGL_lose_context');
    window.recoveryExtension.loseContext();
  });
  await page.waitForFunction(() => !document.querySelector('#room').classList.contains('is-ready'));
  assert.equal(await page.locator('#drawer-controls').isVisible(), false);
  assert.equal(await page.locator('#book-controls').isVisible(), false);
  assert.equal(await page.locator('.desk-controls').isVisible(), false);
  await page.evaluate(() => { window.recoveryExtension.restoreContext(); delete window.recoveryExtension; });
  await page.locator('#room.is-ready').waitFor({ timeout: startupTimeout }); await nextFrame(page);
  assert.equal(await page.locator('#room').getAttribute('data-book-phase'), 'open');
  assert.equal(await page.locator('#room').getAttribute('data-book-page'), '1', 'Graphics recovery must preserve the open book and its current leaf');
  assert.equal(await page.locator('#room').getAttribute('data-book-reading'), 'true');
  assert.equal(await page.locator('#drawer-controls').isVisible(), false);
  await page.getByRole('button', { name: 'Return to desk', exact: true }).click(); await nextFrame(page);
  assert.equal(await drawer.getAttribute('aria-expanded'), 'true');
  assert.deepEqual(await drawerPoint(page, 1), open);
  await drawer.focus(); await page.keyboard.press('Enter'); await nextFrame(page);
  assert.equal(await drawer.getAttribute('aria-expanded'), 'false');
  // Losing the small frame context must leave the desk and its controls usable.
  await page.locator('.desk-controls.has-metal-frame').waitFor();
  await nextFrame(page);
  const frameBefore = await page.locator('#control-frame').evaluate(canvas => canvas.toDataURL());
  await page.evaluate(() => {
    window.frameRecoveryExtension = document.querySelector('#control-frame').getContext('webgl2').getExtension('WEBGL_lose_context');
    window.frameRecoveryExtension.loseContext();
  });
  await page.waitForFunction(() => !document.querySelector('.desk-controls').classList.contains('has-metal-frame'));
  assert.equal(await page.locator('#room.is-ready').count(), 1);
  assert.equal(await page.locator('.desk-controls').isVisible(), true);
  assert.equal(await page.locator('.desk-controls').evaluate(async element => {
    const url = getComputedStyle(element, '::before').backgroundImage.match(/url\("?(.*?)"?\)/)[1];
    const image = new Image(); image.src = url; await image.decode(); return image.naturalWidth;
  }), 616, 'The fallback is a matching 2x render of the actual frame');
  await page.evaluate(() => { window.frameRecoveryExtension.restoreContext(); delete window.frameRecoveryExtension; });
  await page.locator('.desk-controls.has-metal-frame').waitFor();
  assert.equal(await page.locator('#control-frame').evaluate(canvas => canvas.toDataURL()), frameBefore,
    'Context recovery must restore the metal reflections as well as the geometry');
  await page.close();
});

test('desk renders, atmosphere and close view work, and keyboard controls remain accessible', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await visitDesk(page);
  await page.locator('#room.is-ready').waitFor({ timeout: startupTimeout });
  await page.locator('.desk-controls.has-metal-frame').waitFor();
  const dayFrame = await page.locator('#control-frame').evaluate(canvas => canvas.toDataURL());
  assert.equal((await page.locator('.desk-controls').innerText()).trim(), '', 'Controls must not add visible text over the desk');
  await page.screenshot({ path: 'test-results/desktop.png' });
  await page.getByRole('button', { name: 'Change to evening light' }).click();
  assert.equal(await page.getByRole('button', { name: 'Change to afternoon light' }).getAttribute('aria-pressed'), 'true');
  await page.screenshot({ path: 'test-results/evening.png' });
  assert.notEqual(await page.locator('#control-frame').evaluate(canvas => canvas.toDataURL()), dayFrame,
    'The metal frame must respond to the room lighting');
  await page.getByRole('button', { name: 'Look closer at the desk' }).click();
  assert.equal(await page.getByRole('button', { name: 'Return to the whole desk' }).getAttribute('aria-pressed'), 'true');
  await page.screenshot({ path: 'test-results/close.png' });
  await page.getByRole('button', { name: 'Return to the whole desk' }).focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.getByRole('button', { name: 'Look closer at the desk' }).getAttribute('aria-pressed'), 'false');
  assert.deepEqual(errors, []);
  await page.close();
});

test('portrait layout supports touch inspection, keyboard recentering, and both controls', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await visitDesk(page);
  await page.locator('#room.is-ready').waitFor({ timeout: startupTimeout });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await page.screenshot({ path: 'test-results/mobile.png' });
  const centered = await page.locator('#desk').screenshot();
  const touch = await page.context().newCDPSession(page);
  for (let i = 0; i < 2; i++) {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 320, y: 430 }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 50, y: 430 }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  assert.notDeepEqual(await page.locator('#desk').screenshot(), centered, 'Dragging must reveal a different part of the furniture');
  await page.screenshot({ path: 'test-results/mobile-carving.png' });
  await page.locator('#desk').focus();
  await page.keyboard.press('Home');
  await page.locator('#desk').evaluate(canvas => canvas.blur());
  assert.deepEqual(await page.locator('#desk').screenshot(), centered, 'Home must restore the original composition');
  const centreKnob = await drawerPoint(page, 1);
  await page.touchscreen.tap(centreKnob.x, centreKnob.y); await nextFrame(page);
  assert.equal(await page.locator('.drawer-hotspot').nth(1).getAttribute('aria-expanded'), 'true', 'A tap must open the drawer');
  await page.screenshot({ path: 'test-results/mobile-drawer.png' });
  const openKnob = await drawerPoint(page, 1);
  await page.touchscreen.tap(openKnob.x, openKnob.y); await nextFrame(page);
  assert.equal(await page.locator('.drawer-hotspot').nth(1).getAttribute('aria-expanded'), 'false');
  const diameter = (await page.locator('#pupitre-globe').boundingBox()).width;
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 135, y: 420, id: 0 }, { x: 255, y: 420, id: 1 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 55, y: 420, id: 0 }, { x: 335, y: 420, id: 1 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await nextFrame(page);
  assert.ok((await page.locator('#pupitre-globe').boundingBox()).width > diameter * 2, 'Pinching apart must zoom into the desk');
  assert.deepEqual(await page.locator('.drawer-hotspot').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-expanded'))), ['false', 'false', 'false'], 'Pinching must not open drawers');
  await page.getByRole('button', { name: 'Reset view' }).tap(); await nextFrame(page);
  assert.deepEqual(await drawerPoint(page, 1), centreKnob);
  await page.getByRole('button', { name: 'Change to evening light' }).tap();
  await page.getByRole('button', { name: 'Look closer at the desk' }).tap();
  assert.equal(await page.getByRole('button', { name: 'Return to the whole desk' }).getAttribute('aria-pressed'), 'true');
  await page.close();
});

test('a texture loading failure keeps the fallback visible and removes inactive controls', async () => {
  const page = await browser.newPage();
  await page.route('**/materials/ivory-color.webp?v=*', route => route.abort());
  await visitDesk(page);
  await page.locator('#room.is-fallback').waitFor();
  assert.equal(await page.locator('#desk-fallback').isVisible(), true);
  assert.equal(await page.locator('#desk-fallback img').evaluate(async image => { await image.decode(); return image.naturalWidth > 0; }), true);
  assert.equal(await page.locator('.desk-controls').isVisible(), false);
  assert.equal(await page.locator('#drawer-controls').isVisible(), false);
  await page.close();
});

test('browsers without WebGL show the matching still desk', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await page.route('**/book.txt', route => route.fulfill({ contentType: 'text/plain', body: '# Editor note\nThis book text remains accessible without WebGL.\n\n<script>Literal words, never executable markup.</script>' }));
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return /webgl/i.test(type) ? null : getContext.call(this, type, ...args);
    };
  });
  await visitDesk(page);
  await page.locator('#room.is-fallback').waitFor();
  await page.waitForFunction(() => document.querySelector('#book-transcript').textContent.includes('accessible without WebGL'));
  assert.equal(await page.locator('#book-transcript').getAttribute('hidden'), null);
  assert.equal(await page.locator('#book-transcript script').count(), 0);
  assert.equal(await page.locator('#book-transcript p').count(), 2);
  const still = await page.locator('#desk-fallback img').evaluate(async image => {
    await image.decode();
    return { width: image.naturalWidth, source: image.currentSrc };
  });
  assert.ok(still.width > 0);
  assert.match(still.source, /desk-still-portrait\.webp\?v=quill-2$/);
  assert.equal(await page.locator('.desk-controls').isVisible(), false);
  assert.equal(await page.locator('#drawer-controls').isVisible(), false);
  assert.equal(await page.locator('#book-controls').isVisible(), false);
  assert.equal(await page.locator('#desk').evaluate(canvas => getComputedStyle(canvas).pointerEvents), 'none', 'The inactive canvas must not intercept fallback touch gestures');
  await page.screenshot({ path: 'test-results/fallback.png' });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForFunction(() => document.querySelector('#desk-fallback img').currentSrc.includes('desk-still-wide.webp'));
  assert.match(await page.locator('#desk-fallback img').evaluate(async image => {
    await image.decode(); return image.currentSrc;
  }), /desk-still-wide\.webp\?v=quill-2$/);
  await page.screenshot({ path: 'test-results/fallback-wide.png' });
  await page.close();
});


test('Gazette unfolds on the desk, reads separately, and switches dated issues without losing a failed load', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  const original = (await readFile('public/gazette/template.txt', 'utf8'))
    .replace('date: YYYY-MM-DD', 'date: 2026-10-29').replace(/^byline:$/m, 'byline: A correspondent');
  await page.route('**/gazette/issues/2026-10-29.txt', route => route.fulfill({ body: original, contentType: 'text/plain' }));
  const older = original.replaceAll('2026-10-29', '2026-10-28').replace(/\[article-1\]\ntitle:[^\n]*\n(?:subtitle:[^\n]*\n)?byline:[^\n]*\n/,
    '[article-1]\ntitle: An archived letter\nsubtitle: From the reading room\nbyline: A reader\n\n' + 'An entirely editable newspaper article. '.repeat(160) + '\n\n');
  await page.route('**/gazette/index.json', route => route.fulfill({json: [
    { date: '2026-10-29', label: '29 October 2026' }, { date: '2026-10-28', label: '28 October 2026' },
  ]}));
  let requests = 0;
  await page.route('**/gazette/issues/2026-10-28.txt', route => ++requests === 1
    ? route.fulfill({status: 503, body: 'Unavailable'}) : route.fulfill({body: older, contentType: 'text/plain'}));
  await visitDesk(page); await page.locator('#room.is-ready').waitFor({ timeout: startupTimeout }); await nextFrame(page);
  await page.screenshot({path: 'test-results/gazette-folded-desktop.png'});
  const box = await page.locator('#gazette-hotspot').boundingBox(); await page.mouse.click(box.x + 22, box.y + 22);
  await page.locator('#room[data-gazette-phase="open"]').waitFor();
  assert.equal(await page.locator('#room').getAttribute('data-gazette-reading'), 'false');
  assert.equal(await page.locator('#room').getAttribute('data-gazette-page'), '1', 'Unfolding must reveal the inside, not repeat the outside cover');
  assert.equal(await page.locator('#gazette-transcript h3').count(), 6);
  const suppliedBylines = [...original.matchAll(/^byline: *(.+)$/gm)].map(match => match[1]);
  assert.deepEqual(await page.locator('#gazette-transcript p').allTextContents(), suppliedBylines, 'Preserve supplied bylines without inventing article prose');
  await page.screenshot({path: 'test-results/gazette-unfolded-desktop.png'});
  await page.getByRole('button', {name: 'Read Gazette full screen', exact: true}).click();
  await page.locator('#room[data-gazette-reading="true"]').waitFor();
  assert.equal(await page.evaluate(() => [...document.fonts].filter(face => face.status === 'loaded' && face.family.includes('Gazette')).length), 4);
  await page.screenshot({path: 'test-results/gazette-reader-desktop.png'});
  assert.equal(await page.locator('#room').getAttribute('data-gazette-pages'), '4');
  assert.equal(await page.locator('#room').getAttribute('data-gazette-page'), '1', 'Reading view must preserve the unfolded page');
  await page.getByRole('button', {name: 'Previous Gazette sheet'}).click();
  await page.locator('#room[data-gazette-page="0"]').waitFor();
  assert.equal(await page.getByRole('button', {name: 'Previous Gazette sheet'}).isDisabled(), true);
  await page.screenshot({path: 'test-results/gazette-front-page-desktop.png'});
  await page.keyboard.press('Escape');
  await page.locator('#room[data-gazette-reading="false"]').waitFor();
  await page.getByRole('button', {name: 'Read Gazette full screen', exact: true}).click();
  await page.locator('#room[data-gazette-reading="true"][data-gazette-page="0"]').waitFor();
  for (let number = 1; number < 4; number++) {
    await page.getByRole('button', {name: 'Next Gazette sheet'}).click();
    await page.locator(`#room[data-gazette-page="${number}"]`).waitFor();
  }
  assert.equal(await page.getByRole('button', {name: 'Next Gazette sheet'}).isDisabled(), true);
  await page.screenshot({path: 'test-results/gazette-fourth-page.png'});
  await page.getByRole('button', {name: 'Browse Gazette by date'}).click();
  await page.locator('#gazette-archive.has-metal-frame').waitFor();
  await page.screenshot({path: 'test-results/gazette-archive-desktop.png'});
  await page.getByRole('button', {name: '28 October 2026', exact: true}).click();
  await page.getByText('This issue could not be loaded. Please try again.', {exact: true}).waitFor();
  assert.equal(await page.locator('#room').getAttribute('data-gazette-date'), '2026-10-29');
  await page.getByRole('button', {name: '28 October 2026', exact: true}).click();
  await page.locator('#gazette-archive').waitFor({state: 'hidden'});
  await page.locator('#room[data-gazette-date="2026-10-28"]').waitFor();
  assert.ok(Number(await page.locator('#room').getAttribute('data-gazette-pages')) > 1);
  assert.match(await page.locator('#gazette-transcript').textContent(), /An archived letter/);
  assert.match(await page.locator('#gazette-transcript').textContent(), /From the reading room/);
  assert.equal(await page.locator('#room').getAttribute('data-gazette-page'), '1', 'A different issue must also open at its first inside page');
  await page.getByRole('button', {name: 'Next Gazette sheet'}).click();
  await page.locator('#room[data-gazette-page="2"]').waitFor();
  await page.locator('#desk').focus(); await page.keyboard.press('ArrowLeft');
  await page.locator('#room[data-gazette-page="1"]').waitFor();
  await page.locator('#desk').focus(); await page.keyboard.press('ArrowLeft');
  await page.locator('#room[data-gazette-page="0"]').waitFor();
  await page.screenshot({path: 'test-results/gazette-populated-fixture.png'});
  await page.getByRole('button', {name: 'Browse Gazette by date'}).click();
  await page.getByRole('button', {name: '29 October 2026', exact: true}).waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#room').getAttribute('data-gazette-reading'), 'true', 'Escape dismisses the date list before leaving reading');
  await page.keyboard.press('Escape'); await page.locator('#room[data-gazette-reading="false"]').waitFor();
  assert.equal(await page.locator('#room').getAttribute('data-gazette-date'), '2026-10-28');
  await page.getByRole('button', {name: 'Fold Gazette', exact: true}).click();
  await page.locator('#room[data-gazette-phase="closed"]').waitFor();
  assert.equal(await page.locator('#room').getAttribute('data-gazette-page'), '0', 'The folded issue displays the outside cover');
  const folded = await page.locator('#gazette-hotspot').boundingBox();
  await page.mouse.click(folded.x + 22, folded.y + 22);
  await page.locator('#room[data-gazette-phase="open"][data-gazette-page="1"]').waitFor();
  assert.deepEqual(errors, []); await page.close();
});

test('touch unfolds the loose Gazette, enters reading only with its control, and restores the desk', async () => {
  const page = await browser.newPage({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, hasTouch: true, isMobile: true, reducedMotion: 'reduce'});
  await visitDesk(page); await page.locator('#room.is-ready').waitFor({timeout: startupTimeout}); await nextFrame(page);
  await page.screenshot({path: 'test-results/gazette-folded-mobile.png'});
  const box = await page.locator('#gazette-hotspot').boundingBox(); await page.touchscreen.tap(box.x + 22, box.y + 22);
  await page.locator('#room[data-gazette-phase="open"]').waitFor();
  assert.equal(await page.locator('#room').getAttribute('data-gazette-reading'), 'false');
  assert.equal(await page.locator('#room').getAttribute('data-gazette-page'), '1');
  await page.getByRole('button', {name: 'Read Gazette full screen', exact: true}).tap();
  await page.locator('#room[data-gazette-reading="true"]').waitFor();
  await page.screenshot({path: 'test-results/gazette-reader-mobile.png'});
  await page.getByRole('button', {name: 'Zoom in', exact: true}).tap();
  await page.getByRole('button', {name: 'Browse Gazette by date'}).tap();
  await page.locator('#gazette-archive.has-metal-frame').waitFor();
  await page.screenshot({path: 'test-results/gazette-archive-mobile.png'});
  assert.equal(await page.locator('#gazette-archive').evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth), true);
  await page.locator('#gazette-dates button').first().tap();
  await page.getByRole('button', {name: 'Return to desk', exact: true}).tap();
  await page.locator('#room[data-gazette-reading="false"]').waitFor();
  await page.getByRole('button', {name: 'Fold Gazette', exact: true}).tap();
  await page.locator('#room[data-gazette-phase="closed"]').waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.close();
});

test('the Gazette date archive and readable sections work without WebGL', async () => {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) { return type.startsWith('webgl') ? null : original.call(this, type, ...args); };
  });
  await visitDesk(page); await page.locator('#room.is-fallback').waitFor();
  await page.getByRole('button', {name: 'Browse Gazette by date'}).click();
  await page.locator('#gazette-dates button').first().click();
  await page.locator('#gazette-fallback-text h3').first().waitFor();
  assert.equal(await page.locator('#gazette-fallback-text h3').count(), 6);
  assert.equal(await page.locator('#gazette-archive').evaluate(dialog => dialog.classList.contains('has-metal-frame')), false);
  await page.screenshot({path: 'test-results/gazette-archive-fallback.png'});
  await page.keyboard.press('Escape'); assert.equal(await page.locator('#gazette-archive').isVisible(), false);
  await page.close();
});

test('the window, curtains and daylight share the centre of the back wall', async () => {
  const page = await browser.newPage();
  try {
    await page.route(baseURL, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
    await page.goto(baseURL);
    const { centres, width, height } = await page.evaluate(async () => {
      const { createWritingRoom } = await import('/src/writing-room.js');
      const { group } = await createWritingRoom(0);
      const back = group.getObjectByName('back');
      const centre = mesh => {
        mesh.geometry.computeBoundingBox();
        const { min, max } = mesh.geometry.boundingBox;
        return (min.x + max.x) / 2;
      };
      const glass = back.children.find(part => part.material.uniforms?.glass);
      const centres = [
        centre(back.children.find(part => part.material.vertexColors)),
        centre(glass),
        centre(back.children.find(part => part.material.sheen > 0)),
        group.children.find(part => part.isSpotLight).position.x,
      ];
      const { min, max } = glass.geometry.boundingBox;
      return { centres, width: max.x - min.x, height: max.y - min.y };
    });
    assert.ok(width > 6.5 && height > 7.1, 'The enlarged pointed glazing fills the space behind the desk');
    for (const x of centres) assert.ok(Math.abs(x) < 1e-5, 'The desk centreline is at x = 0');
  } finally {
    await page.close();
  }
});

test('the upholstered armchair tucks under the desktop and stays in place during an orbit', async () => {
  const page = await browser.newPage();
  try {
    await page.route(baseURL, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
    await page.goto(baseURL);
    const proof = await page.evaluate(async () => {
      const THREE = await import('/node_modules/three/build/three.module.js');
      const { DESK } = await import('/src/desk.js');
      const { createWritingRoom } = await import('/src/writing-room.js');
      const room = await createWritingRoom(DESK.floorY);
      const chair = room.group.getObjectByName('rose-velvet-armchair');
      const curtain = room.group.getObjectByName('back').children.find(part => part.material.sheen > 0);
      room.group.updateMatrixWorld(true);
      const { min, max } = new THREE.Box3().setFromObject(chair);
      const curtains = new THREE.Box3().setFromObject(curtain);
      const hit = (x, z, direction) => new THREE.Raycaster(
        new THREE.Vector3(x, DESK.floorY + 5.1, z), new THREE.Vector3(0, 0, direction),
      ).intersectObject(chair)[0];
      const edge = -DESK.depth / 2;
      const centre = hit(0, 0, -1);
      const arms = [-2.05, 2.05].map(x => hit(x, 0, -1).point.z);
      const reverse = hit(0, -10, 1);
      // Only the upholstery passes beneath the lip at apron height.
      // The carved feet and the seat rail have more room below it.
      const tucked = new THREE.Box3();
      const point = new THREE.Vector3();
      for (const part of chair.children) {
        if (!part.material.sheen) continue;
        const p = part.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
          point.fromBufferAttribute(p, i).applyMatrix4(part.matrixWorld);
          if (point.z > edge) tucked.expandByPoint(point);
        }
      }
      const visible = [24, -24].map(z => {
        room.cutaway({x: 0, y: 7, z});
        let found = false;
        room.group.traverseVisible(part => { if (part === chair) found = true; });
        return found;
      });
      return {
        centred: Math.abs(min.x + max.x) < .01,
        // The underside is at -0.40 and the apron relief reaches z = -3.582.
        clearance: min.z > curtains.max.z && tucked.max.y < -.40 && tucked.max.z < -3.582,
        underlap: arms.map(z => z - edge),
        grounded: Math.abs(min.y - DESK.floorY) < .001 && max.y > DESK.surfaceY,
        arms: arms.every(z => z > centre.point.z + 2) && Math.abs(arms[0] - arms[1]) < .01,
        front: centre.object.material.name,
        reverse: reverse.object.material.name,
        visible,
      };
    });
    assert.ok(proof.centred && proof.clearance && proof.grounded, JSON.stringify(proof));
    assert.ok(proof.arms && proof.underlap.every(depth => depth > .1));
    assert.equal(proof.front, 'diamond-tufted-rose-velvet');
    assert.equal(proof.reverse, 'rose-damask-chair-back');
    assert.deepEqual(proof.visible, [true, true]);
  } finally {
    await page.close();
  }
});

test('the carved door faces the window and the brass grip projects clear of the door and wall trim', async () => {
  const page = await browser.newPage();
  try {
    await page.route(baseURL, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
    await page.goto(baseURL);
    const proof = await page.evaluate(async () => {
      const THREE = await import('/node_modules/three/build/three.module.js');
      const { createWritingRoom } = await import('/src/writing-room.js');
      const room = await createWritingRoom(0);
      const wall = room.group.getObjectByName('front');
      const door = wall.getObjectByName('carved-ivory-door');
      const knob = door.getObjectByName('chased-brass-doorknob-and-keyhole');
      const glass = room.group.getObjectByName('back').children.find(part => part.material.uniforms?.glass);
      room.group.updateMatrixWorld(true);
      const centre = part => new THREE.Box3().setFromObject(part).getCenter(new THREE.Vector3());
      const axis = door.getWorldDirection(new THREE.Vector3());
      const anchor = knob.getWorldPosition(new THREE.Vector3());
      const ray = new THREE.Raycaster(new THREE.Vector3(anchor.x, anchor.y, 0), axis.clone().negate());
      const grip = ray.intersectObject(wall)[0];
      // On the centreline the chair rail should stop at the casing on each side.
      ray.ray.origin.set(0, 3.22, 0);
      const leaf = ray.intersectObject(wall)[0].object;
      const visibleFrom = z => {
        room.cutaway({ x: 0, y: 10, z });
        let visible = false;
        room.group.traverseVisible(part => { if (part === knob) visible = true; });
        return visible;
      };
      return {
        aligned: Math.abs(centre(door).x - centre(glass).x) < 1e-4,
        opposite: centre(glass).z < 0 && centre(door).z > 0 && axis.z < -.99,
        timber: leaf.parent === door && !!leaf.geometry.attributes.woodPosition,
        brass: grip.object.parent === knob && grip.object.material.metalness > .9,
        projection: anchor.z - grip.point.z,
        visible: [visibleFrom(24), visibleFrom(-24), visibleFrom(24)],
      };
    });
    assert.ok(proof.aligned && proof.opposite);
    assert.ok(proof.timber && proof.brass);
    assert.ok(proof.projection > .5, 'The turned knob must stand clear of its backplate');
    assert.deepEqual(proof.visible, [false, true, false]);
  } finally {
    await page.close();
  }
});

test('Gazette printed outside and inside faces stay distinct through opening, reading and refolding', async () => {
  const page = await browser.newPage();
  await page.route(baseURL, route => route.fulfill({contentType: 'text/html', body: '<!doctype html><title>Gazette face proof</title>'}));
  await page.goto(baseURL);
  const proof = await page.evaluate(async () => {
    const THREE = await import('/node_modules/three/build/three.module.js');
    const { createGazette } = await import('/src/gazette.js');
    const gazette = await createGazette(0);
    gazette.group.position.set(0, 0, 0); gazette.group.rotation.set(0, 0, 0); gazette.group.scale.setScalar(1);
    const faces = gazette.leaves.flatMap(leaf => [leaf.front, leaf.back]);
    const visible = () => {
      gazette.group.updateMatrixWorld(true);
      const ray = new THREE.Raycaster(new THREE.Vector3(0, 10, -1), new THREE.Vector3(0, -1, 0));
      return ray.intersectObjects(faces)[0].object.material.name;
    };
    const states = [{page: gazette.page, face: visible()}];
    gazette.activate('open'); gazette.animate(0, true);
    states.push({page: gazette.page, face: visible()});
    gazette.activate('previous'); gazette.activate('open');
    states.push({page: gazette.page, face: visible()});
    gazette.activate('close'); gazette.animate(0, true);
    states.push({page: gazette.page, face: visible()});
    gazette.activate('toggle'); gazette.animate(0, true);
    states.push({page: gazette.page, face: visible()});
    gazette.activate('next'); gazette.activate('open');
    states.push({page: gazette.page, face: visible()});
    return {date: gazette.issue.date, states};
  });
  const material = number => `gazette-${proof.date}-${number}`;
  assert.deepEqual(proof.states, [
    {page: 0, face: `${material(1)}-reverse`},
    {page: 1, face: material(2)},
    {page: 0, face: material(1)},
    {page: 0, face: `${material(1)}-reverse`},
    {page: 1, face: material(2)},
    {page: 2, face: material(3)},
  ], 'The actual topmost printed mesh must show the cover outside and a different page inside');
  await page.close();
});

test('turning printed leaves retain the ink-compressed paper surface on both faces', async () => {
  const page = await browser.newPage();
  await page.route(baseURL, route => route.fulfill({contentType: 'text/html', body: '<!doctype html><title>Paper material proof</title>'}));
  await page.goto(baseURL);
  const proof = await page.evaluate(async () => {
    const { createBook } = await import('/src/book.js');
    const book = await createBook(0, 'A printed recto.\n---\nA printed verso.');
    book.motion.open(); book.animate(0, true); book.activate('next'); book.animate(.15, false);
    const front = book.group.getObjectByName('curling-paper-leaf'), back = book.group.getObjectByName('curling-paper-verso');
    const printed = [front, back].every(face => face.material.normalMap === null && face.material.bumpMap.isCanvasTexture
      && face.material.roughnessMap.isCanvasTexture && face.material.map.isCanvasTexture);
    book.animate(0, true); book.activate('next'); book.animate(.15, false);
    const stock = book.group.getObjectByName('folded-endpaper-hinge').material;
    const blank = [front, back].every(face => face.material.normalMap === null && face.material.bumpMap.isCanvasTexture
      && face.material.roughnessMap.isCanvasTexture && face.material.sheen === stock.sheen
      && face.material.bumpScale === stock.bumpScale && face.material.specularIntensity === stock.specularIntensity);
    return { printed, blank };
  });
  assert.deepEqual(proof, {printed: true, blank: true}); await page.close();
});

async function checkProjectPaper(dialog) {
  const paper = await dialog.evaluate(async element => {
    const heading = element.querySelector('h2');
    const content = element.querySelector('.project-insert, .quill-paper');
    await document.fonts.ready;
    return {
      title: getComputedStyle(heading).fontFamily,
      script: document.fonts.check('40px "Imperial Script"'),
      serif: document.fonts.check('19px "Archive Pica"'),
      fits: [element, content].every(node => node.scrollWidth <= node.clientWidth),
    };
  });
  assert.match(paper.title, /^"Imperial Script"/);
  assert.ok(paper.script && paper.serif && paper.fits, JSON.stringify(paper));
}

async function checkProjectPreview(info, scene) {
  const picture = info.getByRole('img');
  await picture.waitFor();
  const src = await picture.evaluate(async img => {
    await img.decode();
    return img.currentSrc;
  });
  assert.ok(new URL(src).pathname.includes(scene));
  assert.equal(await info.locator('canvas').count(), 0);
  await checkProjectPaper(info);
}

test('the Pupitre globe opens one tab and shows the matching app screenshot on click, Enter or tap', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 }, hasTouch: true, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const url = 'https://pupitre-desk.vercel.app/';
  await page.context().route(url, route => route.fulfill({ contentType: 'text/html', body: '<title>Pupitre</title>' }));
  await visitDesk(page); await page.locator('#room.is-ready').waitFor({ timeout: startupTimeout }); await nextFrame(page);
  const link = page.getByRole('link', { name: /Pupitre snow globe/ }), info = page.locator('#pupitre-info');
  const globe = await link.boundingBox(), x = globe.x + globe.width / 2, y = globe.y + globe.height / 2;
  assert.ok(x > 900 && Math.abs(globe.width - 97) < 2, 'The globe stays small in the right corner');
  await page.screenshot({ path: 'test-results/pupitre-desktop.png' });
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 18, y); await page.mouse.up();
  assert.equal(await info.isVisible(), false);
  assert.equal(page.context().pages().length, 1);

  async function open(activate, scene = 'romantic-desk') {
    const [tab] = await Promise.all([page.waitForEvent('popup'), activate()]);
    await tab.waitForURL(url);
    assert.equal(page.context().pages().length, 2);
    assert.equal(await tab.evaluate(() => window.opener === null), true);
    await tab.close(); await page.bringToFront();
    await checkProjectPreview(info, scene);
    assert.match(await info.innerText(), /six design collections/);
    assert.equal(await info.locator('a').getAttribute('href'), url);
  }
  await nextFrame(page);
  const rotated = await link.boundingBox();
  assert.ok(Math.hypot(rotated.x - globe.x, rotated.y - globe.y) > 5, 'A drag over the globe changes the viewing angle');
  await open(() => page.mouse.click(rotated.x + rotated.width / 2, rotated.y + rotated.height / 2));
  await page.screenshot({ path: 'test-results/pupitre-info.png' });
  await page.keyboard.press('Escape'); await info.waitFor({ state: 'hidden' });
  await page.locator('#light-toggle').click();
  await link.focus(); await open(() => page.keyboard.press('Enter'), 'winter-evening');
  await info.screenshot({ path: 'test-results/pupitre-evening-info.png' });
  await page.locator('#pupitre-close').click();
  assert.equal(await link.evaluate(a => a === document.activeElement), true);

  await page.locator('#light-toggle').click();
  // The desktop drag deliberately persists across resizes. Use the original
  // composition to check the compact layout and its touch target.
  await page.locator('#view-reset').click();
  await page.setViewportSize({ width: 390, height: 844 }); await nextFrame(page);
  const phone = await link.boundingBox();
  assert.ok(Math.abs(phone.width - 52) < 2 && phone.x > 300 && phone.y > 0 && phone.x + phone.width < 390);
  await page.screenshot({ path: 'test-results/pupitre-phone.png' });
  await open(() => page.touchscreen.tap(phone.x + phone.width / 2, phone.y + phone.height * .84));
  await page.screenshot({ path: 'test-results/pupitre-phone-info.png' });
  await page.locator('#pupitre-close').tap();
  await page.locator('[data-book-action="toggle"]').evaluate(button => button.click());
  await page.locator('#book-read').tap();
  await page.locator('#room[data-book-reading="true"]').waitFor();
  assert.equal(await link.isVisible(), false);
  assert.deepEqual(errors, []); await page.close();
});

test('the Quote Garden bouquet and porcelain vase open the project by mouse, keyboard and touch', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 }, hasTouch: true, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const url = 'https://quote-garden-fawn.vercel.app/';
  await page.context().route(url, route => route.fulfill({ contentType: 'text/html', body: '<title>Quote Garden</title>' }));
  await visitDesk(page); await page.locator('#room.is-ready').waitFor({ timeout: startupTimeout }); await nextFrame(page);
  const link = page.getByRole('link', { name: /Quote Garden flower vase/ });
  const info = page.getByRole('dialog', { name: 'Quote Garden' });
  async function visit(activate, scene = 'backyard-preview') {
    const [tab] = await Promise.all([page.waitForEvent('popup', { timeout: 5000 }), activate()]);
    await tab.waitForURL(url);
    assert.equal(page.context().pages().length, 2);
    assert.ok(await tab.evaluate(() => window.opener === null));
    await tab.close(); await page.bringToFront();
    await checkProjectPreview(info, scene);
    assert.match(await info.innerText(), /literary quotation/);
    assert.equal(await info.locator('a').getAttribute('href'), url);
    assert.equal(await page.locator('#pupitre-info').isVisible(), false);
  }
  const box = await link.boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
  assert.ok(box.x > 0 && box.x + box.width < 320 && box.y > 270);
  await visit(() => page.mouse.click(x, y));
  await page.screenshot({ path: 'test-results/quote-garden-info.png' });
  await page.keyboard.press('Escape'); await info.waitFor({ state: 'hidden' });
  // A drag from a flower should orbit without following the link. From
  // the lowered camera the porcelain body is visible below the flowers.
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 149, { steps: 4 });
  await page.mouse.up(); await nextFrame(page);
  assert.equal(page.context().pages().length, 1);
  assert.equal(await info.isVisible(), false);
  const low = await link.boundingBox();
  await visit(() => page.mouse.click(low.x + low.width / 2, low.y + 1.06 * low.height));
  await page.locator('#quote-garden-close').click();
  await page.locator('#light-toggle').click();
  await link.focus(); await visit(() => page.keyboard.press('Enter'), 'wisteria-arch');
  await info.screenshot({ path: 'test-results/quote-garden-evening.png' });
  await page.locator('#quote-garden-close').click();
  assert.ok(await link.evaluate(node => document.activeElement === node));
  await page.locator('#light-toggle').click(); await page.locator('#view-reset').click();
  await page.setViewportSize({ width: 390, height: 844 }); await nextFrame(page);
  const phone = await link.boundingBox();
  assert.ok(phone.x > 0 && phone.x + phone.width < 110 && phone.y > 0);
  await visit(() => page.touchscreen.tap(phone.x + phone.width / 2, phone.y + phone.height / 2));
  await page.screenshot({ path: 'test-results/quote-garden-phone.png' });
  await page.locator('#quote-garden-close').tap();
  await page.locator('[data-book-action="toggle"]').evaluate(button => button.click());
  await page.locator('#book-read').tap();
  await page.locator('#room[data-book-reading="true"]').waitFor();
  assert.equal(await link.isVisible(), false);
  assert.deepEqual(errors, []);
  await page.close();
});

test('the quill streams both models without browser downloads and keeps separate drafts', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, hasTouch: true, reducedMotion: 'reduce' });
  const errors = [], downloads = [], requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.context().on('request', request => {
    const url = new URL(request.url());
    if (/\/(models|checkpoints)\/|\.(bin|safetensors|onnx)$|quill-worker/.test(url.pathname)) downloads.push(url);
    if (url.pathname === '/api/write' && request.method() === 'POST') {
      assert.equal(url.search, '');
      requests.push(request.postDataJSON());
    }
  });
  await visitDesk(page);
  await page.locator('#room.is-ready').waitFor({ timeout: startupTimeout }); await nextFrame(page);
  const quill = page.locator('#quill-pen'), dialog = page.getByRole('dialog', { name: 'The Poet’s Quill' });
  const write = page.locator('#quill-write'), prompt = page.locator('#quill-prompt');
  const result = page.locator('#quill-continuation'), source = page.locator('#quill-source');
  async function writeVerse() {
    await write.click();
    await page.locator('#quill-leaf[aria-busy="false"]').waitFor();
    assert.match(await page.locator('#quill-status').innerText(), /verse is ready/);
    assert.match(await result.textContent(), /\S/);
  }
  const box = await quill.boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
  assert.ok(y < 180 && y > 0 && x > 800, 'The quill sits at the back of the desk beside the crest');
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x + 32, y - 15, { steps: 3 }); await page.mouse.up(); await nextFrame(page);
  assert.equal(await dialog.isVisible(), false, 'Dragging the quill should orbit the camera');
  await page.locator('#view-reset').click(); await nextFrame(page);
  await page.mouse.click(x, y); await dialog.waitFor();
  await checkProjectPaper(dialog);
  assert.deepEqual(downloads, []);
  assert.deepEqual(requests, []);
  assert.equal(await source.getAttribute('href'), 'https://huggingface.co/wildfellhall/shakespeare-plays-poems-and-sonnets-5m');
  await prompt.fill('ROMEO:\nWhat light');
  await writeVerse();
  const first = await result.textContent();
  assert.deepEqual(requests, [{ model: 'shakespeare', prompt: 'ROMEO:\nWhat light' }]);
  await page.keyboard.press('Escape');
  await page.mouse.click(853, 231); // Inside the gilt collar of the porcelain ink pot.
  await dialog.waitFor();
  await page.getByRole('radio', { name: /Public Poetry/ }).check();
  assert.equal(await source.getAttribute('href'), 'https://huggingface.co/wildfellhall/public-poetry-50m');
  assert.equal(requests.length, 1, 'Selecting a model does not send a prompt');
  await page.locator('#quill-title').fill('The Garden');
  await prompt.fill('Beneath the rose');
  await write.click(); await page.getByRole('button', { name: 'Stop', exact: true }).click();
  assert.equal(await page.locator('#quill-status').innerText(), 'Stopped.');
  await writeVerse();
  assert.deepEqual(requests.at(-1), {
    model: 'poetry', title: 'The Garden', author: 'John Keats', prompt: 'Beneath the rose',
  });
  assert.deepEqual(downloads, []);
  assert.equal(await page.locator('#quill-beginning').textContent(), 'Beneath the rose');
  await page.getByRole('radio', { name: /Shakespeare/ }).check();
  assert.equal(await prompt.inputValue(), 'ROMEO:\nWhat light');
  assert.equal(await result.textContent(), first);
  await page.route('**/api/write', route => route.fulfill({ status: 429 }), { times: 1 });
  await write.click();
  await page.getByText(/try again in a minute/).waitFor();
  assert.equal(await result.textContent(), first, 'A busy server should leave the last draft intact');
  await page.keyboard.press('Escape');
  await quill.focus(); await page.keyboard.press('Enter'); await dialog.waitFor();
  await dialog.locator('.project-close').click();
  assert.ok(await quill.evaluate(element => document.activeElement === element));
  // Keyboard focus can pan the camera to reveal the elevated feather.
  // Check both phone targets from the opening view.
  await page.locator('#view-reset').click(); await nextFrame(page);
  await page.setViewportSize({ width: 390, height: 844 }); await nextFrame(page);
  const phone = await quill.boundingBox();
  await page.touchscreen.tap(phone.x + phone.width / 2, phone.y + phone.height / 2);
  await dialog.waitFor();
  await checkProjectPaper(dialog);
  await dialog.locator('.project-close').tap();
  await page.touchscreen.tap(258, 183);
  await dialog.waitFor();
  assert.deepEqual(errors, []);
  await page.close();
});

test('the still Pupitre globe, Quote Garden vase and quill work without WebGL', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type.startsWith('webgl') ? null : getContext.call(this, type, ...args);
    };
  });
  const url = 'https://pupitre-desk.vercel.app/';
  await page.context().route(url, route => route.fulfill({ body: 'Pupitre' }));
  await visitDesk(page); await page.locator('#room.is-fallback').waitFor();
  const link = page.locator('#pupitre-globe');
  assert.ok(Math.abs((await link.boundingBox()).width - 52) < 2, 'The fallback matches the physical globe');
  assert.match(await link.evaluate(a => getComputedStyle(a, '::before').backgroundImage), /pupitre-desk\.webp/);
  const [tab] = await Promise.all([page.waitForEvent('popup'), link.tap()]);
  await tab.waitForURL(url); await tab.close();
  assert.equal(await page.getByRole('dialog', { name: 'Pupitre' }).isVisible(), true);
  await checkProjectPreview(page.locator('#pupitre-info'), 'romantic-desk');
  await page.keyboard.press('Escape');
  assert.equal(await link.isVisible(), true);
  const garden = 'https://quote-garden-fawn.vercel.app/';
  await page.context().route(garden, route => route.fulfill({ body: 'Quote Garden' }));
  const vase = page.locator('#quote-garden-vase');
  assert.match(await vase.evaluate(a => getComputedStyle(a, '::before').backgroundImage), /quote-garden-vase-portrait\.webp/);
  const [gardenTab] = await Promise.all([page.waitForEvent('popup'), vase.tap()]);
  await gardenTab.waitForURL(garden); await gardenTab.close();
  await checkProjectPreview(page.getByRole('dialog', { name: 'Quote Garden' }), 'backyard-preview');
  await page.keyboard.press('Escape');
  await page.touchscreen.tap(258, 183);
  await page.locator('#quill-info[open]').waitFor();
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1440, height: 1000 }); await nextFrame(page);
  assert.match(await vase.evaluate(a => getComputedStyle(a, '::before').backgroundImage), /quote-garden-vase\.webp/);
  assert.ok((await vase.boundingBox()).x > 0);
  await page.mouse.click(853, 231);
  await page.locator('#quill-info[open]').waitFor();
  await page.close();
});
