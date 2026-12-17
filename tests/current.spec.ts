import { expect, test } from '@playwright/test';

test('ride Blue Rush, score, launch, splash down and exit early', async ({
  page,
}) => {
  test.setTimeout(420000);
  await page.setViewportSize({ width: 960, height: 540 });
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/');
  const status = page.locator('.brand__edition');
  const prompt = page.locator('.capture-prompt');
  const shot = async (name: string) =>
    page.screenshot({ path: test.info().outputPath(name + '.jpg') });
  await page.getByTitle('Ride the Blue Rush current (J)').click();
  await expect(prompt).toContainText('Catch the current', { timeout: 45000 });
  await expect(status).toContainText('7.1 m deep');
  await shot('mouth');
  await page.keyboard.down('w');
  await expect(status).toContainText('Rings · 0/5', { timeout: 15000 });
  await page.keyboard.up('w');
  await shot('stream');
  await expect(status).toContainText('Rings · 1/5', { timeout: 45000 });
  for (const [i, key] of ['a', 'd', 'a', 'd'].entries()) {
    await expect(prompt).toContainText(
      key === 'a' ? 'Left ring' : 'Right ring',
    );
    await page.keyboard.down(key);
    if (i === 0) await shot('arch');
    if (i === 1) await shot('school');
    await expect(status).toContainText(`Rings · ${i + 2}/5`, {
      timeout: 90000,
    });
    await page.keyboard.up(key);
  }
  await expect(prompt).toContainText('higher launch', { timeout: 30000 });
  await page.keyboard.down('Space');
  await expect(status).toContainText('Launch · 5/5', { timeout: 45000 });
  await page.keyboard.up('Space');
  // Give the updraft time to clear the surface before framing the jump.
  await page.evaluate(`new Promise(resolve=>{
    let frames=0;
    function frame(){if(++frames>=21)resolve();else requestAnimationFrame(frame)}
    requestAnimationFrame(frame);
  })`);
  await shot('lift');
  await expect(status).toContainText('Finish · 5/5', { timeout: 90000 });
  await shot('splash');
  await page.keyboard.press('j');
  await expect(prompt).toContainText('Catch the current', { timeout: 15000 });
  await page.keyboard.down('w');
  await expect(status).toContainText('Rings · 0/5', { timeout: 15000 });
  await page.keyboard.down('c');
  await expect(status).toContainText('deep', { timeout: 15000 });
  await page.keyboard.up('c');
  await page.keyboard.up('w');
  await page.keyboard.press('r');
  await expect(status).toHaveText('Surface', { timeout: 15000 });
  expect(errors).toEqual([]);
});

test.describe('Blue Rush on touch', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 844, height: 390 },
  });
  test('starts with the stick and exits with Dive', async ({ page }) => {
    test.setTimeout(80000);
    const button = (name: string) =>
      page.getByRole('button', { name, exact: true });
    await page.goto('/');
    await page.locator('.menu-toggle').tap();
    await button('Rush').tap();
    const hint = page.locator('.touch-location');
    await expect(hint).toContainText('Push forward', { timeout: 35000 });
    const session = await page.context().newCDPSession(page);
    const stick = (await button('Move').boundingBox())!;
    const dive = (await button('Dive').boundingBox())!;
    const forward = { x: stick.x + stick.width / 2, y: stick.y + 8, id: 1 };
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [forward],
    });
    await expect(hint).toContainText('Steer', { timeout: 12000 });
    await page.screenshot({ path: test.info().outputPath('rush-touch.jpg') });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        forward,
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
  });
});
