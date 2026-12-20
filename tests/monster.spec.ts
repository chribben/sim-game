import { test, expect } from '@playwright/test';

test('link cutbacks, launch and land on the Outer Reef wave', async ({
  page,
}) => {
  test.setTimeout(290000);
  await page.setViewportSize({ width: 960, height: 540 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/');
  const shot = (name: string) =>
    page.screenshot({ path: test.info().outputPath(name + '.jpg') });
  const status = page.locator('.brand__edition');
  const stats = page.locator('.surf-stats');
  await page.getByTitle('Ride Monster Swells at Outer Reef (X)').click();
  await expect(page.locator('.hud-footer__coordinate')).toHaveText(
    'Outer Reef',
    { timeout: 40000 },
  );
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await expect(status).toContainText('Monster swell', { timeout: 90000 });
  await page.keyboard.up('Shift');
  await page.keyboard.down('d');
  await expect(stats).toContainText('1 carve', { timeout: 25000 });
  await shot('wall');
  await page.keyboard.up('d');
  await page.keyboard.down('a');
  await expect(stats).toContainText('Launch ready', { timeout: 25000 });
  await page.keyboard.up('a');
  await page.keyboard.down('Space');
  await expect(stats).toContainText('In flight', { timeout: 18000 });
  await page.keyboard.up('Space');
  await page.evaluate(
    `new Promise(resolve=>{let n=0;function frame(){if(++n>=10)resolve();else requestAnimationFrame(frame)}requestAnimationFrame(frame)})`,
  );
  await shot('air');
  await expect(stats).toContainText('1 landed', { timeout: 45000 });
  await shot('landing');
  await page.keyboard.down('c');
  await expect(status).toContainText('deep', { timeout: 18000 });
  await page.keyboard.up('c');
  await page.keyboard.up('w');
  await page.keyboard.press('r');
  await expect(status).toHaveText('Surface', { timeout: 15000 });
  expect(errors).toEqual([]);
});

test.describe('Monster Swells on touch', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 844, height: 390 },
  });
  test('bank in both directions and hold a turn through takeoff for a roll', async ({
    page,
  }) => {
    test.setTimeout(175000);
    const button = (name: string) =>
      page.getByRole('button', { name, exact: true });
    await page.goto('/');
    await page.locator('.menu-toggle').tap();
    await button('Monster Swells').tap();
    await expect(page.locator('.touch-location')).toContainText('Sprint', {
      timeout: 35000,
    });
    const session = await page.context().newCDPSession(page);
    const stick = (await button('Move').boundingBox())!;
    const sprint = (await button('Sprint').boundingBox())!;
    const rise = (await button('Rise').boundingBox())!;
    const forward = { x: stick.x + stick.width / 2, y: stick.y + 8, id: 1 };
    const turn = { ...forward, x: forward.x + 30 };
    const back = { ...forward, x: forward.x - 30 };
    const press = { x: sprint.x + 28, y: sprint.y + 28, id: 2 };
    const send = (
      type: 'touchStart' | 'touchMove' | 'touchEnd',
      touchPoints: (typeof forward)[],
    ) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
    const stats = page.locator('.surf-stats');
    await send('touchStart', [forward, press]);
    await expect(stats).toBeVisible({ timeout: 80000 });
    await send('touchMove', [turn, press]);
    await expect(stats).toContainText('1 carve', { timeout: 30000 });
    await send('touchMove', [back, press]);
    await expect(stats).toContainText('Launch ready', { timeout: 30000 });
    await send('touchStart', [
      back,
      press,
      { x: rise.x + 28, y: rise.y + 28, id: 3 },
    ]);
    await expect(stats).toContainText('Barrel roll', { timeout: 15000 });
    await page.screenshot({ path: test.info().outputPath('roll.jpg') });
    await send('touchMove', [
      forward,
      press,
      { x: rise.x + 28, y: rise.y + 28, id: 3 },
    ]);
    await expect(stats).toContainText('1 landed', { timeout: 40000 });
    await send('touchEnd', []);
  });
});

test('missing a big crest pulls the swimmer under and Rise frees them', async ({
  page,
}) => {
  test.setTimeout(155000);
  await page.setViewportSize({ width: 800, height: 450 });
  await page.goto('/');
  await expect(page.locator('canvas[aria-label]')).toBeVisible({
    timeout: 30000,
  });
  await page.keyboard.press('x');
  await expect(page.locator('.hud-footer__coordinate')).toHaveText(
    'Outer Reef',
    { timeout: 30000 },
  );
  const hint = page.locator('.capture-prompt');
  await expect(hint).toContainText('Wipeout', { timeout: 85000 });
  await page.keyboard.down('Space');
  await expect(page.locator('.brand__edition')).toContainText('deep', {
    timeout: 20000,
  });
  await expect(page.locator('.brand__edition')).toHaveText('Surface', {
    timeout: 40000,
  });
  await page.keyboard.up('Space');
});
