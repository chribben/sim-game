import { expect, test } from '@playwright/test';

test('swims through the gate, shelters in the cave and reaches the lagoon', async ({
  page,
}) => {
  test.setTimeout(155_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.setViewportSize({ width: 960, height: 620 });
  // Start close to each feature, then take actual swim strokes in the
  // unmodified controller. Avoid a multi-minute swim in software WebGL.
  await page.route('**/RuntimeDriver.tsx*', async (route) => {
    const response = await route.fetch();
    const code = await response.text();
    await route.fulfill({
      response,
      body: code.replace(
        'runtime.time += delta',
        'window.isleRuntime=runtime; runtime.time += delta',
      ),
    });
  });
  await page.goto('/');
  await page.waitForFunction('window.isleRuntime?.whaleProfile[0].y>-50');
  await page.keyboard.press('i');
  const label = page.locator('.hud-footer__coordinate');
  await expect(label).toHaveText('Coral gate', { timeout: 15000 });
  await page.keyboard.press('y');
  await expect(
    page.getByRole('button', { name: 'Clear', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Storm', exact: true }).click();
  await page.waitForFunction('window.isleRuntime.weather.rain>.48');
  await page.screenshot({ path: test.info().outputPath('shower.jpg') });
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await page.getByRole('button', { name: 'Day', exact: true }).click();
  await page.evaluate('window.isleRuntime.playerPosition.z=-55.6');
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await expect(label).toHaveText('Sun cave', { timeout: 20000 });
  await page.evaluate('window.isleRuntime.playerPosition.z=-79.8');
  await expect(label).toHaveText('Pearl lagoon', { timeout: 20000 });
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
  await page.keyboard.press('h');
  await page.evaluate(
    'new Promise(resolve=>{let i=0;function frame(){if(++i===14)resolve();else requestAnimationFrame(frame)}frame()})',
  );
  await page.screenshot({ path: test.info().outputPath('lagoon.jpg') });
  await page.keyboard.press('h');
  await page.keyboard.press('r');
  await expect(label).toHaveText('Open water', { timeout: 15000 });
  expect(errors).toEqual([]);
});
