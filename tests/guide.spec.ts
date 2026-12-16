import { expect, test, type Page } from '@playwright/test';

async function launch(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.route('**/RuntimeDriver.tsx*', async (route) => {
    const response = await route.fetch();
    const code = await response.text();
    await route.fulfill({
      response,
      body: code.replace(
        'runtime.time += delta',
        'window.sea=runtime; runtime.time += delta',
      ),
    });
  });
  await page.goto('/');
  await page.waitForFunction('window.sea?.dolphins[1].y>-50');
  return errors;
}

test('a calm swimmer can follow the dolphin and dive to the Marigold', async ({
  page,
}) => {
  test.setTimeout(215000);
  await page.setViewportSize({ width: 960, height: 600 });
  const errors = await launch(page);
  const prompt = page.locator('.capture-prompt');
  const shot = async (name: string) =>
    page.screenshot({ path: test.info().outputPath(name + '.jpg') });
  const settle = () =>
    page.evaluate(
      'new Promise(resolve=>{let i=0;function frame(){if(++i===14)resolve();else requestAnimationFrame(frame)}frame()})',
    );
  // Skip the breach and part of the approach under software WebGL.
  await page.evaluate('sea.time=sea.encounterStart+10;sea.guide.calm=2.4');
  await expect(prompt).toContainText('curious dolphin', { timeout: 15000 });
  await page.evaluate('sea.guide.age=1.6');
  await expect(prompt).toContainText('Follow the dolphin ↗', {
    timeout: 60000,
  });
  await shot('invite');
  await page.keyboard.down('w');
  await page.keyboard.down('d');
  await page.waitForFunction('sea.playerPosition.x>1');
  await page.evaluate('sea.playerPosition.set(9,0,-9)');
  await expect(prompt).toContainText('Dive with the dolphin', {
    timeout: 30000,
  });
  await page.keyboard.up('w');
  await page.keyboard.up('d');
  await page.keyboard.down('c');
  await page.waitForFunction('sea.depth>1');
  await page.evaluate('sea.depth=8;sea.playerPosition.y=-8');
  await expect(prompt).toContainText('Shipwreck discovered', {
    timeout: 30000,
  });
  await page.waitForFunction('sea.depth>=10');
  await page.keyboard.up('c');
  await expect(page.locator('.hud-footer__coordinate')).toHaveText(
    'The Marigold',
  );
  await settle();
  expect(await page.evaluate('sea.cameraYaw')).toBeGreaterThan(0.75);
  await shot('discovery');
  await page.keyboard.press('h');
  await page.evaluate('sea.depth=11');
  await settle();
  await shot('ship');
  await page.evaluate('sea.depth=12; sea.cameraPitch=.03; sea.cameraYaw=1.02');
  await settle();
  await shot('wheel');
  await page.keyboard.press('h');
  await page.keyboard.press('r');
  await expect(page.locator('.hud-footer__coordinate')).toHaveText(
    'Open water',
    { timeout: 15000 },
  );
  await expect(prompt).not.toContainText('dolphin');
  expect(errors).toEqual([]);
});

test.describe('touch', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 844, height: 390 },
  });
  test('the stick and Dive follow the same route', async ({ page }) => {
    test.setTimeout(135000);
    const errors = await launch(page);
    const cue = page.locator('.touch-location');
    await page.evaluate('sea.time=sea.encounterStart+10;sea.guide.calm=2.4');
    await expect(cue).toContainText('curious dolphin', { timeout: 15000 });
    await page.evaluate('sea.guide.age=3.6;sea.guide.position.set(1,0,-4)');
    await expect(cue).toContainText('Follow the dolphin ↗', { timeout: 15000 });
    const session = await page.context().newCDPSession(page);
    const hold = async (name: string, offset = 0) => {
      const box = (await page
        .getByRole('button', { name, exact: true })
        .boundingBox())!;
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [
          {
            id: 1,
            x: box.x + box.width / 2 + offset,
            y: box.y + box.height / 2 - offset,
          },
        ],
      });
    };
    const stop = () =>
      session.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
    await page.evaluate('sea.playerPosition.set(9.7,0,-9.7)');
    await hold('Move', 32);
    await expect(cue).toContainText('Dive with the dolphin', {
      timeout: 20000,
    });
    await stop();
    await page.evaluate('sea.depth=8;sea.playerPosition.y=-8');
    await hold('Dive');
    await expect(cue).toContainText('Shipwreck discovered', { timeout: 25000 });
    await stop();
    await page.screenshot({ path: test.info().outputPath('touch-ship.jpg') });
    expect(errors).toEqual([]);
  });
});
