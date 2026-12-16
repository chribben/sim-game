import { expect, test } from '@playwright/test';

test('dives through the east reef, lights the cavern and walks on the hidden strand', async ({
  page,
}) => {
  test.setTimeout(210000);
  await page.setViewportSize({ width: 960, height: 600 });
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
        'window.grotto=runtime; runtime.time += delta',
      ),
    });
  });
  await page.goto('/');
  await page.waitForFunction('window.grotto?.whaleProfile[0].y>-50');
  await page.keyboard.press('g');
  const label = page.locator('.hud-footer__coordinate');
  await expect(label).toHaveText('East reef', { timeout: 15000 });
  const settle = () =>
    page.evaluate(
      'new Promise(resolve=>{let i=0;function frame(){if(++i===13)resolve();else requestAnimationFrame(frame)}frame()})',
    );
  const frame = async (name: string) => {
    await page.keyboard.press('h');
    await settle();
    await page.screenshot({ path: test.info().outputPath(name + '.jpg') });
    await page.keyboard.press('h');
  };
  await page.screenshot({ path: test.info().outputPath('reef.jpg') });
  // Shorten the stretches between features under software WebGL. Use
  // the real controller to cross the lip, surface and step onto sand.
  await page.evaluate(
    'window.grotto.depth=6;window.grotto.playerPosition.set(36,-6,-45)',
  );
  await frame('entrance');
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await expect(label).toHaveText('Blue passage', { timeout: 40000 });
  await page.waitForFunction('window.grotto.pulse.w>0');
  await page.keyboard.up('w');
  await page.evaluate('window.grotto.playerPosition.set(36,-6,-64.5)');
  await expect(label).toHaveText('Glow cavern', { timeout: 15000 });
  await frame('jellies');
  await page.evaluate(
    'window.grotto.depth=1.5;window.grotto.playerPosition.set(36,-1.5,-70)',
  );
  await page.keyboard.down('Space');
  await page.waitForFunction(
    'window.grotto.depth===0 && !window.grotto.underwater',
  );
  await page.keyboard.up('Space');
  await frame('chamber');
  await page.evaluate('window.grotto.playerPosition.z=-81');
  await page.keyboard.down('w');
  await expect(page.locator('.brand__edition')).toHaveText('Walking', {
    timeout: 40000,
  });
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
  await expect(label).toHaveText('Moonlit strand');
  await page.evaluate(
    'window.grotto.cameraYaw=Math.PI;window.grotto.cameraPitch=.02',
  );
  await frame('strand');
  await page.keyboard.press('r');
  await expect(label).toHaveText('Open water', { timeout: 15000 });
  expect(errors).toEqual([]);
});

test.describe('touch', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 844, height: 390 },
  });
  test('finds the reef in the menu and swims through the tunnel using touch', async ({
    page,
  }) => {
    test.setTimeout(195000);
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto('/');
    const button = (name: string) =>
      page.getByRole('button', { name, exact: true });
    await page.locator('.menu-toggle').tap();
    await button('Reef').tap();
    const label = page.locator('.touch-location');
    await expect(label).toHaveText('East reef', { timeout: 20000 });
    await page.screenshot({ path: test.info().outputPath('surface.jpg') });
    const session = await page.context().newCDPSession(page);
    const point = async (name: string, id: number, offset = 0) => {
      const box = (await button(name).boundingBox())!;
      return {
        id,
        x: box.x + box.width / 2,
        y: box.y + box.height / 2 + offset,
      };
    };
    const stop = () =>
      session.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
    const sprint = await point('Sprint', 2);
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [await point('Dive', 1), sprint],
    });
    await expect(page.locator('.brand__edition')).toHaveText(/6\.\d m deep/, {
      timeout: 45000,
    });
    await stop();
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [await point('Move', 1, -42), sprint],
    });
    await expect(label).toHaveText('Blue passage', { timeout: 65000 });
    await expect(label).toHaveText('Glow cavern', { timeout: 70000 });
    await stop();
    await page.screenshot({ path: test.info().outputPath('phone-cavern.jpg') });
    expect(errors).toEqual([]);
  });
});
