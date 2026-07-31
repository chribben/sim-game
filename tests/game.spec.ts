import { expect, test } from '@playwright/test';

test('boots the WebGL experience and keeps the controls responsive', async ({
  page,
}) => {
  const runtimeErrors: string[] = [];
  page.on('pageerror', (error) => runtimeErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      runtimeErrors.push(message.text());
    }
  });

  await page.goto('/');

  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Swell' })).toBeVisible();
  await expect(page.getByLabel('Wave height')).toBeVisible();

  await page.getByLabel('Wave height').fill('3.2');
  await expect(page.locator('.wave-readout')).toContainText('3.2');

  await page.keyboard.down('KeyW');
  await page.waitForTimeout(350);
  await page.keyboard.up('KeyW');
  await page.getByRole('button', { name: 'Reset position' }).click();
  await page.waitForTimeout(700);

  expect(runtimeErrors).toEqual([]);
});
