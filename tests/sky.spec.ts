import { test, expect } from '@playwright/test';

test('preview the sky, photograph all three events and restore the forecast', async ({
  page,
}) => {
  test.setTimeout(215000);
  await page.setViewportSize({ width: 960, height: 540 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  const shot = async (name: string) => {
    await page.keyboard.press('h');
    await page.screenshot({ path: test.info().outputPath(name + '.jpg') });
    await page.keyboard.press('h');
  };
  const waitFrames = (count: number) =>
    page.evaluate(
      `new Promise(resolve=>{let n=0;function frame(){if(++n>=${count})resolve();else requestAnimationFrame(frame)}requestAnimationFrame(frame)})`,
    );
  await page.goto('/');
  await expect(button('Whistle')).toBeVisible({ timeout: 40000 });
  await button('Aurora').click();
  await expect(button('Night')).toHaveAttribute('aria-pressed', 'true');
  await expect(button('Clear')).toHaveAttribute('aria-pressed', 'true');
  await waitFrames(38);
  await shot('aurora');
  await page.keyboard.press('z');
  await expect(button('Meteors')).toHaveAttribute('aria-pressed', 'true');
  await waitFrames(41);
  await shot('meteors');
  await button('Halo').click();
  await waitFrames(36);
  await shot('halo');
  await button('Natural').click();
  await expect(button('Sunset')).toHaveAttribute('aria-pressed', 'true');
  await expect(button('Auto')).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test.describe('sky on touch', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 844, height: 390 },
  });
  test('a sky preview leaves the stick available and a weather change ends it', async ({
    page,
  }) => {
    test.setTimeout(80000);
    await page.goto('/');
    const button = (name: string) =>
      page.getByRole('button', { name, exact: true });
    await page.locator('.menu-toggle').tap();
    await button('Aurora').tap();
    await expect(button('Move')).toBeVisible();
    await page.evaluate(
      `new Promise(resolve=>{let n=0;function frame(){if(++n>=36)resolve();else requestAnimationFrame(frame)}requestAnimationFrame(frame)})`,
    );
    await page.screenshot({ path: test.info().outputPath('sky-touch.jpg') });
    await page.locator('.menu-toggle').tap();
    await button('Storm').tap();
    await expect(button('Natural')).toHaveAttribute('aria-pressed', 'true');
    await expect(button('Storm')).toHaveAttribute('aria-pressed', 'true');
  });
});
