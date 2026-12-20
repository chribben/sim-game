import { test, expect } from '@playwright/test';

test('dive through the Tide Dial, pause, reopen and keep the discovery', async ({
  page,
}) => {
  test.setTimeout(150000);
  await page.setViewportSize({ width: 960, height: 600 });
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
        'window.sea=runtime;runtime.time += delta',
      ),
    });
  });
  await page.goto('/');
  const shot = (name: string) =>
    page.screenshot({ path: test.info().outputPath(name + '.jpg') });
  const book = page.getByRole('dialog');
  await page.waitForFunction('window.sea?.time>.2', undefined, {
    timeout: 40000,
  });
  await shot('menu');
  await page.evaluate(
    'sea.depth=23;sea.playerPosition.set(0,-23,-10);sea.cameraPitch=-.19;sea.cameraYaw=0',
  );
  await page.waitForFunction('sea.underwater&&sea.depth>22');
  await page.evaluate('window.started=sea.time');
  await page.waitForFunction('sea.time-started>.65');
  await page.keyboard.press('h');
  await shot('dial');
  await page.keyboard.press('h');
  await page.keyboard.down('w');
  await expect(page.locator('.discovery')).toContainText('Tide Dial', {
    timeout: 55000,
  });
  await page.keyboard.up('w');
  await page.keyboard.press('q');
  await expect(book).toBeVisible();
  await expect(book).toContainText('1 of 6');
  await page.setViewportSize({ width: 1152, height: 900 });
  await shot('notes');
  await page.evaluate('window.paused=sea.time');
  await page.keyboard.press('r');
  await expect(book).toBeVisible();
  expect(await page.evaluate('sea.time===paused')).toBe(true);
  await page.keyboard.press('Escape');
  await expect(book).toBeHidden();
  await page.waitForFunction('sea.time>paused');
  await page.reload();
  await page.getByRole('button', { name: 'Ocean Journal' }).click();
  await expect(book).toContainText('The Tide Dial');
  await expect(book).toContainText('1 of 6');
  await page.getByRole('button', { name: 'Back to swimming' }).click();
  await expect(book).toBeHidden();
  expect(errors).toEqual([]);
});

test.describe('mobile journal', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  test('read clues and return to touch controls', async ({ page }) => {
    test.setTimeout(70000);
    await page.goto('/');
    await page.locator('.menu-toggle').tap();
    await page.getByRole('button', { name: 'Ocean Journal' }).tap();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('0 of 6');
    await page.screenshot({
      path: test.info().outputPath('journal-touch.jpg'),
    });
    await page.getByRole('button', { name: 'Back to swimming' }).tap();
    await expect(page.getByRole('button', { name: 'Move' })).toBeVisible();
  });
});

test('the nighttime manta completes a five-stamp collection', async ({
  page,
}) => {
  test.setTimeout(110000);
  await page.setViewportSize({ width: 1100, height: 840 });
  await page.addInitScript(
    "localStorage.setItem('swell.journal.v1',JSON.stringify(['dial','wreck','pair','grotto','spring']))",
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Night', exact: true }).click();
  await page.getByRole("button", { name: "Whistle" }).waitFor({timeout:40000});
  await page.keyboard.down('c');
  await expect(page.locator('.brand__edition')).toContainText(
    /[456]\.\d m deep/,
    { timeout: 65000 },
  );
  await page.keyboard.up('c');
  await expect(page.locator('.discovery')).toContainText('Moonveil', {
    timeout: 35000,
  });
  await page.locator('.discovery').click();
  await expect(page.getByRole('dialog')).toContainText('Master explorer');
  await expect(page.locator('.charted')).toHaveCount(6);
  await page.screenshot({ path: test.info().outputPath('completed.jpg') });
});
