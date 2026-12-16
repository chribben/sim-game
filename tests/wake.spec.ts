import { expect, test } from '@playwright/test';

test('ordinary swimming in rain at night leaves no bright cyan sheet', async ({
  page,
}) => {
  test.setTimeout(135000);
  await page.setViewportSize({ width: 960, height: 480 });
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
  await page.waitForFunction('window.sea?.dolphins[1].y>-50');
  await page.getByLabel('Wave height').fill('0.4');
  await page.getByRole('button', { name: 'Night', exact: true }).click();
  await page.getByRole('button', { name: 'Shower', exact: true }).click();
  await page.keyboard.press('h');
  // Face out to sea, away from the cave, moon and the opening dolphin leaps.
  await page.evaluate(
    'sea.cameraYaw=Math.PI;sea.cameraPitch=.02;sea.light.phase=1;sea.weather.rain=.67;sea.weather.cover=.67',
  );
  await page.keyboard.down('w');
  await page.waitForFunction('sea.playerPosition.z>3.5 && sea.light.night>.99');
  const capture = async (name: string) => {
    const png = await page.screenshot({
      path: test.info().outputPath(name + '.png'),
    });
    // Count saturated turquoise pixels in the water around the swimmer.
    // Check softer light too, including a halo that used to persist at rest.
    const bright = await page.evaluate<number>(`(async()=>{
      const img=new Image();
      img.src='data:image/png;base64,${png.toString('base64')}';
      await img.decode();
      const c=document.createElement('canvas');
      c.width=img.width;c.height=img.height;
      const ctx=c.getContext('2d');
      ctx.drawImage(img,0,0);
      const data=ctx.getImageData(180,265,600,215).data;
      let count=0;
      for(let i=0;i<data.length;i+=4)
        if(data[i+1]>62 && data[i+2]>90 && data[i+2]-data[i]>42)count++;
      return count;
    })()`);
    expect.soft(bright).toBeLessThan(400);
  };
  await capture('swimming');
  await page.keyboard.up('w');
  await page.waitForFunction('sea.playerSpeed<.01');
  await capture('resting');
  expect(errors).toEqual([]);
});
