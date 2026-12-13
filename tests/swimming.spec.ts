import { expect, test } from '@playwright/test';

test('arrow keys swim, combine with WASD, and leave focused sliders usable', async ({
  page,
}) => {
  test.setTimeout(125_000);
  await page.setViewportSize({ width: 960, height: 640 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.route('**/RuntimeDriver.tsx*', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      'runtime.time += delta',
      'window.swim=runtime; runtime.time += delta',
    );
    await route.fulfill({ response, body });
  });
  await page.goto('/');
  await page.waitForFunction('window.swim?.whaleProfile[0].y>-50');
  const waves = page.getByLabel('Wave height');
  await waves.fill('0.4');
  await waves.focus();
  await page.keyboard.press('ArrowRight');
  await expect(waves).toHaveValue('0.5');
  await waves.blur();
  await page.getByRole('button', { name: 'Day', exact: true }).click();
  await page.screenshot({ path: test.info().outputPath('controls.jpg') });
  await page.keyboard.press('h');
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction('window.swim.playerPosition.z<-.8');
  await page.screenshot({ path: test.info().outputPath('crawl.jpg') });
  await page.keyboard.down('w');
  await page.keyboard.up('ArrowUp');
  await page.waitForFunction('window.swim.playerPosition.z< -2.6');
  await page.screenshot({ path: test.info().outputPath('recovery.jpg') });
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(
    'window.swim.playerVelocity.x>1 && window.swim.playerVelocity.z< -1',
  );
  await page.keyboard.up('w');
  await page.keyboard.up('ArrowRight');
  await page.keyboard.down('ArrowDown');
  await page.waitForFunction('window.swim.playerVelocity.z>1');
  await page.keyboard.up('ArrowDown');
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction('window.swim.playerVelocity.x< -1');
  await page.keyboard.up('ArrowLeft');
  await page.waitForFunction('window.swim.playerSpeed<.2');
  expect(errors).toEqual([]);
});
