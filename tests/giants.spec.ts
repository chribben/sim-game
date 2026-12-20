import { expect, test } from '@playwright/test';

test('swim with the humpbacks, surface, then leave the wake', async ({
  page,
}) => {
  test.setTimeout(420000);
  await page.setViewportSize({ width: 800, height: 450 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/');
  const hint = page.locator('.capture-prompt');
  await page.getByTitle('Swim with humpbacks (U)').click();
  await expect(hint).toContainText('whale song', { timeout: 35000 });
  const shot = async (name: string) =>
    page.screenshot({ path: test.info().outputPath(name + '.jpg') });
  const frames = (count: number) =>
    page.evaluate(`new Promise(resolve=>{
    let frames=0;
    function frame(){if(++frames>=${count})resolve();else requestAnimationFrame(frame)}
    requestAnimationFrame(frame);
  })`);
  await frames(4);
  await shot('listen');
  await page.keyboard.down('w');
  await expect(hint).toContainText('tail', { timeout: 20000 });
  await page.keyboard.up('w');
  await expect(hint).toContainText('Ride the wake', { timeout: 75000 });
  await shot('wake');
  await expect(hint).toContainText('rising', { timeout: 105000 });
  await expect(hint).toContainText('breach', { timeout: 75000 });
  await frames(16);
  await shot('breach');
  await expect(hint).toContainText('calf', { timeout: 60000 });
  await expect(page.locator('.brand__edition')).toHaveText('Surface', {
    timeout: 75000,
  });
  await page.keyboard.press('u');
  await expect(hint).toContainText('whale song', { timeout: 15000 });
  await page.keyboard.down('c');
  await expect(page.locator('.brand__edition')).toContainText('deep', {
    timeout: 15000,
  });
  await page.keyboard.up('c');
  expect(errors).toEqual([]);
});

test.describe('Giants on touch', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 844, height: 390 },
  });
  test('start muted, catch the wake and dive away', async ({ page }) => {
    test.setTimeout(110000);
    await page.goto('/');
    const button = (name: string) =>
      page.getByRole('button', { name, exact: true });
    await page.locator('.menu-toggle').tap();
    const audio = button('Ocean sound');
    if ((await audio.getAttribute('aria-pressed')) !== 'true')
      await audio.tap();
    await audio.tap();
    await page.getByTitle('Swim with humpbacks (U)').tap();
    const hint = page.locator('.touch-location');
    await expect(hint).toContainText('Push forward', { timeout: 35000 });
    const session = await page.context().newCDPSession(page);
    const stick = (await button('Move').boundingBox())!;
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: stick.x + stick.width / 2, y: stick.y + 8, id: 1 }],
    });
    await expect(hint).toContainText('tail', { timeout: 15000 });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    const dive = (await button('Dive').boundingBox())!;
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x: dive.x + dive.width / 2, y: dive.y + dive.height / 2, id: 2 },
      ],
    });
    await expect(page.locator('.brand__edition')).toContainText('deep', {
      timeout: 12000,
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await page.locator('.menu-toggle').tap();
    await expect(audio).toHaveAttribute('aria-pressed', 'false');
  });
});
