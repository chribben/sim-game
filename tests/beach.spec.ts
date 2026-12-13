import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 960, height: 640 } });

async function loadScene(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  // Skip the long stretches between landmarks on the software renderer.
  await page.route('**/RuntimeDriver.tsx*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: (await response.text()).replace(
        'runtime.time += delta',
        'window.beachRuntime=runtime; runtime.time += delta',
      ),
    });
  });
  await page.goto('/');
  await page.waitForFunction('window.beachRuntime?.whaleProfile[0].y>-50');
  return errors;
}

test('wades ashore, walks to the lookout and dives into deep water', async ({
  page,
}) => {
  test.setTimeout(155_000);
  const errors = await loadScene(page);
  await page.keyboard.press('b');
  const label = page.locator('.hud-footer__coordinate');
  const activity = page.locator('.brand__edition');
  await expect(label).toHaveText('Pearl lagoon', { timeout: 15000 });
  await page.screenshot({ path: test.info().outputPath('beach.jpg') });
  await page.evaluate('window.beachRuntime.playerPosition.z=-98.7');
  await expect(activity).toHaveText('Wading', { timeout: 15000 });
  await page.evaluate('window.beachRuntime.playerPosition.z=-100.4');
  await page.keyboard.down('w');
  await expect(activity).toHaveText('Walking', { timeout: 20000 });
  await page.evaluate('window.beachRuntime.playerPosition.set(0,9.89,-122.6)');
  await page.keyboard.up('w');
  await expect(label).toHaveText('North lookout', { timeout: 15000 });
  await expect(page.locator('.capture-prompt')).toContainText('Dive');
  await page.keyboard.down('Space');
  await expect(activity).toHaveText('Diving', { timeout: 15000 });
  await page.keyboard.up('Space');
  await page.keyboard.press('h');
  await page.waitForFunction('window.beachRuntime.landing.flight>.76');
  await page.screenshot({ path: test.info().outputPath('leap.jpg') });
  await page.waitForFunction('window.beachRuntime.depth>1.5');
  expect(
    await page.evaluate('window.beachRuntime.playerPosition.z'),
  ).toBeLessThan(-131);
  expect(
    await page.evaluate('window.beachRuntime.landing.splash'),
  ).toBeGreaterThan(0);
  await page.keyboard.press('h');
  await page.keyboard.press('r');
  await expect(activity).toHaveText('Surface', { timeout: 15000 });
  expect(errors).toEqual([]);
});

test('switches cameras, follows wildlife and saves a photo', async ({
  page,
}) => {
  test.setTimeout(125_000);
  const errors = await loadScene(page);
  await page.getByRole('button', { name: 'First person' }).click();
  const camera = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await expect(camera('First person')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('v');
  await expect(camera('Free')).toHaveAttribute('aria-pressed', 'true', {
    timeout: 15000,
  });
  await page.keyboard.press('4');
  await expect(page.locator('.brand__edition')).toHaveText('Humpback');
  await page.keyboard.press('n');
  await expect(page.locator('.brand__edition')).toHaveText('Dolphin');
  await page.keyboard.press('p');
  const panel = page.getByRole('region', { name: 'Photo mode' });
  await expect(panel).toBeVisible();
  for (const [label, value] of [
    ['Exposure', '1.14'],
    ['Lens blur', '0.45'],
    ['Focus distance', '5.5'],
    ['Field of view', '48'],
  ]) {
    const slider = panel.getByRole('slider', { name: label });
    await slider.fill(value);
    await expect(slider).toHaveValue(value);
  }
  await page.screenshot({ path: test.info().outputPath('viewfinder.jpg') });
  const saving = page.waitForEvent('download', { timeout: 30000 });
  await panel.getByRole('button', { name: /Save photo/ }).click();
  const photo = await saving;
  expect(photo.suggestedFilename()).toMatch(/^Swell-.*\.png$/);
  await photo.saveAs(test.info().outputPath('dolphin.png'));
  await page.keyboard.press('p');
  await page.keyboard.press('1');
  await expect(camera('Follow')).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});
