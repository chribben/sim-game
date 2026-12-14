import { expect, test } from '@playwright/test';

test.use({
  hasTouch: true,
  isMobile: true,
  viewport: { width: 844, height: 390 },
  deviceScaleFactor: 2,
});

test('touch swimming, menu, rotation and photo controls', async ({ page }) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/');
  const canvas = page.locator('canvas[aria-label]');
  await expect(canvas).toBeVisible({ timeout: 15000 });
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await expect(page.locator('.sea-panel')).toBeHidden();
  await page.screenshot({ path: test.info().outputPath('landscape.jpg') });
  const session = await page.context().newCDPSession(page);
  async function point(name: string, id: number) {
    const box = (await button(name).boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, id };
  }
  const stick = await point('Move', 1);
  const dive = await point('Dive', 2);
  const look = { x: 420, y: 180, id: 3 };
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [stick, dive, look],
  });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ ...stick, y: stick.y - 40 }, dive, { ...look, x: 500 }],
  });
  await expect(page.locator('.stick span')).toHaveAttribute('style', /-80%/);
  await expect(page.locator('.brand__edition')).toContainText('deep', {
    timeout: 20000,
  });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchCancel',
    touchPoints: [],
  });
  await expect(page.locator('.stick span')).toHaveAttribute(
    'style',
    /translate\(0%, 0%\)/,
  );
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [await point('Rise', 1)],
  });
  await expect(page.locator('.brand__edition')).toHaveText('Surface', {
    timeout: 20000,
  });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.menu-toggle').tap();
  await button('High').tap();
  await expect(canvas).toHaveAttribute('width', '585');
  await button('Low').tap();
  await expect(canvas).toHaveAttribute('width', '292');
  await page.screenshot({ path: test.info().outputPath('portrait.jpg') });
  await button('Wildlife').tap();
  await page.locator('.menu-toggle').tap();
  await button('Next animal →').tap();
  await expect(page.locator('.brand__edition')).toHaveText('Dolphin');
  await page.locator('.menu-toggle').tap();
  await button('Photo').tap();
  await button('Settings').tap();
  await expect(page.getByLabel('Field of view')).toBeVisible();
  await page.locator('.menu-toggle').tap();
  const download = page.waitForEvent('download');
  await button('Save photo').tap();
  expect((await download).suggestedFilename()).toMatch(/^Swell-.*\.png$/);
  await button('Exit').tap();
  await expect(button('Next animal →')).toBeVisible();
  expect(errors).toEqual([]);
});
