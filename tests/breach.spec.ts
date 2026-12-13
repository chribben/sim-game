import { expect, test } from '@playwright/test';

test('renders dolphin wakes and carries the whale landing wave past the swimmer', async ({
  page,
}) => {
  test.setTimeout(110000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.setViewportSize({ width: 960, height: 640 });
  // Control the simulation clock only in this test, leaving rendering and
  // animation code intact. The launch takes less than a second in real time.
  await page.route('**/RuntimeDriver.tsx*', async (route) => {
    const response = await route.fetch();
    const code = await response.text();
    expect(code).toContain('runtime.time += delta');
    await route.fulfill({
      response,
      body: code.replace(
        'runtime.time += delta',
        'window.testRuntime = runtime; runtime.time = window.testTime || 0',
      ),
    });
  });
  const ready = Promise.all(
    ['humpback-whale', 'bottlenose-dolphin'].map((name) =>
      page.waitForResponse(
        (r) => r.url().endsWith('/' + name + '.glb') && r.ok(),
      ),
    ),
  );
  await page.goto('/');
  await ready;
  await expect(page.locator('canvas[aria-label]')).toBeVisible({
    timeout: 15000,
  });
  // Wait for the loaded rig to publish its first profile before stepping
  // through the jump. A successful download can precede texture decoding.
  await page.waitForFunction('window.testRuntime?.whaleProfile[0].y > -50');
  await page.keyboard.press('h');
  for (const time of [
    0, 0.76, 1.18, 1.58, 2.32, 5.25, 5.9, 6.2, 6.7, 7.05, 7.28, 7.65, 8.05,
    8.85, 9.55, 10.1, 11.15,
  ]) {
    await page.evaluate(`new Promise(resolve=>{
      window.testTime=${time};
      requestAnimationFrame(()=>requestAnimationFrame(resolve));
    })`);
    await page.screenshot({
      path: test.info().outputPath('breach-' + time + '.jpg'),
    });
    if (time === 1.58) {
      expect(
        await page.evaluate(
          'window.testRuntime.swells.uniforms.uImpactCount.value',
        ),
      ).toBeGreaterThan(1);
      // Check spray strength independently of the traveling water waves.
      const spray = await page.evaluate(
        'Math.max(...window.testRuntime.impacts.map(p => p.w))',
      );
      expect(spray).toBeGreaterThan(0.3);
      expect(spray).toBeLessThan(0.4);
    }
    if (time === 6.7) {
      expect(
        await page.evaluate('window.testRuntime.whaleProfile[0].y'),
      ).toBeGreaterThan(3);
    }
    if (time === 7.65) {
      const impacts = await page.evaluate(
        'window.testRuntime.impacts.filter(p => p.w > 1.3).length',
      );
      expect(impacts).toBeGreaterThan(4);
    }
    if (time === 8.85) {
      expect(
        await page.evaluate(
          'window.testRuntime.whaleProfile.every(p => p.w === 0)',
        ),
      ).toBe(true);
    }
    if (time === 10.1) {
      // Isolate the landing wave from the ocean's background motion.
      const lift = await page.evaluate(`(() => {
        const water = { height:0, verticalVelocity:0, normal:{x:0, y:1, z:0} };
        window.testRuntime.swells.apply(0, 0, water);
        return water.height;
      })()`);
      expect(lift).toBeGreaterThan(0.4);
    }
  }
  await page.keyboard.press('r');
  await page.waitForFunction(
    'window.testRuntime.swells.uniforms.uImpactCount.value === 0 && window.testRuntime.impacts.every(p => p.w === 0)',
  );
  expect(errors).toEqual([]);
});
