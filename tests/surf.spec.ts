import { expect, test } from '@playwright/test';

test('catches a wave, glides without sprint, dives and resets', async ({
  page,
}) => {
  test.setTimeout(150000);
  await page.setViewportSize({ width: 1024, height: 660 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text());
    }
  });
  await page.goto('/');
  await expect(page.locator('canvas[aria-label]')).toBeVisible({
    timeout: 15000,
  });
  const status = page.locator('.brand__edition');
  await page.keyboard.press('f');
  await expect(page.locator('.hud-footer__coordinate')).toHaveText(
    'Sunset break',
    { timeout: 30000 },
  );
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await expect(status).toContainText('Bodysurfing', { timeout: 75000 });
  await page.keyboard.up('Shift');
  await page.keyboard.down('d');
  await expect(status).toHaveText(/Bodysurfing · \d\d m/, { timeout: 45000 });
  await page.screenshot({ path: test.info().outputPath('carve.jpg') });
  await page.keyboard.up('d');
  await page.keyboard.press('t');
  await expect(status).toHaveText(/Bodysurfing · [2-9]\d m/, {
    timeout: 45000,
  });
  await page.screenshot({ path: test.info().outputPath('night-ride.jpg') });
  await page.keyboard.down('c');
  await expect(status).toContainText('deep', { timeout: 15000 });
  await page.keyboard.up('c');
  await page.keyboard.up('w');
  await page.keyboard.press('r');
  await expect(status).toHaveText('Surface', { timeout: 15000 });
  await expect(page.locator('.hud-footer__coordinate')).toHaveText(
    'Open water',
  );
  expect(errors).toEqual([]);
});

test.describe('touch', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 844, height: 390 },
  });
  test('surfs with the stick and Sprint', async ({ page }) => {
    test.setTimeout(110000);
    await page.goto('/');
    const button = (name: string) =>
      page.getByRole('button', { name, exact: true });
    await page.locator('.menu-toggle').tap();
    await button('Surf').tap();
    const session = await page.context().newCDPSession(page);
    const stick = (await button('Move').boundingBox())!;
    const sprint = (await button('Sprint').boundingBox())!;
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x: stick.x + stick.width / 2, y: stick.y + 8, id: 1 },
        {
          x: sprint.x + sprint.width / 2,
          y: sprint.y + sprint.height / 2,
          id: 2,
        },
      ],
    });
    await expect(page.locator('.touch-location')).toContainText('Steer', {
      timeout: 75000,
    });
    await page.screenshot({ path: test.info().outputPath('touch-ride.jpg') });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await expect(page.locator('.touch-location')).not.toContainText('Steer', {
      timeout: 10000,
    });
  });
});
