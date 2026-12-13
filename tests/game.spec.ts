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

test('dives, holds depth, resurfaces and resets', async ({ page }) => {
  test.setTimeout(100000);
  await page.setViewportSize({ width: 960, height: 640 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/');
  const depth = page.locator('.brand__edition');
  await expect(depth).toHaveText('Surface');
  await expect(page.locator('canvas')).toBeVisible();

  await expect(page.locator('canvas[aria-label]')).toBeVisible({
    timeout: 15000,
  });
  await page.evaluate(
    'new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
  );
  await page.screenshot({ path: test.info().outputPath('surface.jpg') });
  await page.keyboard.down('c');
  await expect(depth).toHaveText(/[4-9]\.\d m deep/, { timeout: 40000 });
  await page.keyboard.up('c');
  const held = await depth.innerText();
  await page.waitForTimeout(600);
  expect(await depth.innerText()).toBe(held);

  await page.screenshot({ path: test.info().outputPath('dive.jpg') });
  await page.keyboard.down('Space');
  await expect(depth).toHaveText('Surface', { timeout: 40000 });
  await page.keyboard.up('Space');
  await page.screenshot({ path: test.info().outputPath('resurface.jpg') });
  await page.keyboard.down('c');
  await expect(depth).toContainText('deep');
  await page.keyboard.up('c');
  await page.keyboard.press('r');
  await expect(depth).toHaveText('Surface');
  expect(errors).toEqual([]);
});

test('starts sound on interaction, plays the recorded song and mutes with M', async ({
  page,
}) => {
  test.setTimeout(45000);
  await page.setViewportSize({ width: 900, height: 600 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Measure the actual browser mix downstream of the master gain.
  await page.addInitScript(`
    const make=AudioContext.prototype.createDynamicsCompressor;
    AudioContext.prototype.createDynamicsCompressor=function(){
      const compressor=make.call(this);
      const meter=this.createAnalyser();
      compressor.connect(meter);
      window.signal=()=>{
        const samples=new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(samples);
        return Math.max(...samples.map(Math.abs));
      };
      return compressor;
    };
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.buffer?.duration>35)window.playingSong=true;
      return start.apply(this,args);
    };
  `);
  await page.goto('/');
  await expect(page.locator('canvas[aria-label]')).toBeVisible({
    timeout: 15000,
  });
  const sound = page.getByRole('button', { name: 'Ocean sound' });
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await sound.click();
  await page.waitForFunction('window.playingSong && window.signal()>.001');
  await page.keyboard.press('m');
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await page.waitForFunction('window.signal()<.0001');
  await page.keyboard.press('m');
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  await page.waitForFunction('window.signal()>.001');
  expect(errors).toEqual([]);
});

test('explores the reef and switches between times of day', async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1024, height: 680 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/');
  await expect(page.locator('canvas[aria-label]')).toBeVisible({
    timeout: 15000,
  });
  for (const name of ['Day', 'Cycle', 'Night']) {
    const option = page.getByRole('button', { name, exact: true });
    await option.click();
    await expect(option).toHaveAttribute('aria-pressed', 'true');
  }
  await page.keyboard.press('t');
  await expect(page.getByRole('button', { name: 'Cycle' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.keyboard.press('t');
  await page.keyboard.press('t');
  await page.keyboard.press('t');
  await expect(page.getByRole('button', { name: 'Night' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.keyboard.press('h');
  await expect(page.locator('.hud')).toHaveCount(0);
  // Advance a fixed number of frames so the gradual moonrise is visible
  // even when software rendering runs below the simulation rate.
  await page.evaluate(`new Promise(resolve => {
    let count=0;
    function frame(){ if (++count>=35) resolve(); else requestAnimationFrame(frame); }
    requestAnimationFrame(frame);
  })`);
  await page.screenshot({ path: test.info().outputPath('moon.jpg') });
  await page.keyboard.press('h');
  await page.getByRole('button', { name: 'Day', exact: true }).click();
  await page.keyboard.down('Shift');
  await page.keyboard.down('c');
  await expect(page.locator('.brand__edition')).toHaveText(
    /1[2-6]\.\d m deep/,
    { timeout: 85000 },
  );
  await page.keyboard.up('c');
  await page.keyboard.up('Shift');
  await page.keyboard.press('h');
  await page.waitForTimeout(2400);
  await page.screenshot({ path: test.info().outputPath('reef.jpg') });
  expect(errors).toEqual([]);
});
