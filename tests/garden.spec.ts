import { expect, test, type Page } from '@playwright/test';

async function loadIsland(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.route('**/RuntimeDriver.tsx*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: (await response.text()).replace(
        'runtime.time += delta',
        'window.isle=runtime;runtime.time += delta',
      ),
    });
  });
  await page.goto('/');
  await page.waitForFunction(
    'window.isle?.obstacles && window.isle?.whaleProfile[0].y>-50',
  );
  return errors;
}

test('explores the hanging garden, beach and palm trail', async ({ page }) => {
  test.setTimeout(230000);
  await page.setViewportSize({ width: 980, height: 620 });
  const errors = await loadIsland(page);
  await page.getByRole('button', { name: 'Day', exact: true }).click();
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await page.keyboard.press('b');
  await expect(page.locator('.hud-footer__coordinate')).toHaveText(
    'Pearl lagoon',
    { timeout: 15000 },
  );
  await page.keyboard.press('h');
  const view = async (name: string, pose: string) => {
    await page.evaluate(pose);
    await page.evaluate(
      'new Promise(resolve=>{let i=0;function frame(){if(++i===14)resolve();else requestAnimationFrame(frame)}frame()})',
    );
    await page.screenshot({ path: test.info().outputPath(name + '.jpg') });
    expect(errors).toEqual([]);
  };
  await view('beach', 'isle.light.phase=-1');
  await view(
    'path',
    'isle.playerPosition.set(0,1.58,-103);isle.cameraPitch=-.08',
  );
  await view(
    'lagoon',
    'isle.playerPosition.set(0,4.96,-111);isle.cameraYaw=Math.PI;isle.cameraPitch=.15',
  );
  await page.keyboard.press('t');
  await page.keyboard.press('t');
  await view(
    'fireflies',
    'isle.light.phase=1;isle.playerPosition.set(0,2.6,-106);isle.cameraYaw=0;isle.cameraPitch=.11',
  );
  await page.keyboard.press('t');
  await page.keyboard.press('t');
  await page.keyboard.press('2');
  await view(
    'flowers',
    'isle.light.phase=-1;isle.playerPosition.set(0,2.2,-105);isle.cameraYaw=1.22;isle.cameraPitch=.17',
  );
  await page.keyboard.press('i');
  await page.waitForFunction('isle.playerPosition.z===-32');
  await view('vines', 'isle.playerPosition.z=-52;isle.cameraPitch=-.08');
  await page.keyboard.press('h');
  await expect(page.locator('.hud-footer__coordinate')).toHaveText(
    'Coral gate',
  );
});

test.describe('mobile island lighting', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 844, height: 390 },
  });
  test('walks onto the moonlit trail on Low graphics', async ({ page }) => {
    test.setTimeout(110000);
    const errors = await loadIsland(page);
    const tap = (name: string) =>
      page.getByRole('button', { name, exact: true }).tap();
    await page.locator('.menu-toggle').tap();
    await tap('Low');
    await tap('Night');
    await tap('Clear');
    await tap('Beach');
    const label = page.locator('.touch-location');
    await expect(label).toHaveText('Pearl lagoon', { timeout: 15000 });
    await page.evaluate(
      'isle.light.phase=1;isle.playerPosition.set(0,2.1,-104.6);isle.cameraPitch=.02',
    );
    const session = await page.context().newCDPSession(page);
    const stick = (await page
      .getByRole('button', { name: 'Move' })
      .boundingBox())!;
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        {
          id: 1,
          x: stick.x + stick.width / 2,
          y: stick.y + stick.height / 2 - 40,
        },
      ],
    });
    await expect(label).toHaveText('Palm trail', { timeout: 20000 });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await page.waitForFunction(
      'isle.light.night>.97 && isle.landing.upright>.99',
    );
    await page.screenshot({ path: test.info().outputPath('night-walk.jpg') });
    await page.keyboard.press('h');
    await page.screenshot({ path: test.info().outputPath('moonlight.jpg') });
    expect(errors).toEqual([]);
  });
});
