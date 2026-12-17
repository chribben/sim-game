import { expect, test, type Page } from '@playwright/test';

async function openWater(page: Page) {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 960, height: 540 });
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
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  const cue = page.locator('.capture-prompt');
  const shot = async (name: string) =>
    page.screenshot({ path: test.info().outputPath(name + '.jpg') });
  const wait = (condition: string) =>
    page.waitForFunction(condition, undefined, { timeout: 65000 });
  await page.goto('/');
  return { button, cue, shot, wait, errors };
}

test('whistle, play tag and remember Pip on reload', async ({ page }) => {
  const { button, cue, shot, wait, errors } = await openWater(page);
  await expect(button('Whistle')).toBeVisible({ timeout: 35000 });
  await page.keyboard.press('k');
  await wait('sea.pip.trust>.2');
  // Skip quiet waiting on software WebGL. Use real inputs for the invitation,
  // both games, and the reload that checks browser-local memory.
  await page.evaluate('sea.pip.trust=2.8');
  await expect(button('Tag')).toBeVisible({ timeout: 18000 });
  await wait('sea.pip.age>.82');
  await shot('greeting');
  await page.keyboard.press('l');
  await expect(cue).toContainText('Tag Pip', { timeout: 15000 });
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await wait("sea.pip.mode==='escape'");
  await shot('tag');
  await wait('sea.pip.age>1.6');
  await page.evaluate('sea.pip.age=5.8');
  await expect(cue).toContainText('escaped', { timeout: 22000 });
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
  await page.reload();
  await expect(button('Call Pip')).toBeVisible({ timeout: 35000 });
  await button('Call Pip').click();
  await expect(button('Race')).toBeVisible({ timeout: 50000 });
  await expect(page.locator('.pip-wins')).toContainText('Tag 1');
  expect(errors).toEqual([]);
});

test('race Pip through the updraft and leap together', async ({ page }) => {
  await page.addInitScript(
    "localStorage.setItem('swell.pip.v1',JSON.stringify({friend:true,tags:0,races:0}))",
  );
  const { button, shot, wait, errors } = await openWater(page);
  await button('Call Pip').click({ timeout: 40000 });
  await button('Race').click({ timeout: 50000 });
  await expect(page.locator('.pip-lead')).toContainText('Swim forward', {
    timeout: 15000,
  });
  await page.keyboard.down('w');
  await wait('sea.pip.raceTime>.48');
  await page.keyboard.up('w');
  await shot('race');
  // Simulate steering between the arches without rendering every frame
  // on software WebGL. Use both actual controllers and their shared clock.
  await page.evaluate(`(async()=>{
    const {advanceCurrent,channelX,mouthZ,rings}=await import('/src/game/ocean/current.ts');
    const {updatePip}=await import('/src/game/environment/pip.ts');
    const actor=sea.guide.position.clone();
    for(let i=0;i<800 && mouthZ-sea.playerPosition.z<99;i++){
      const s=mouthZ-sea.playerPosition.z;
      const goal=rings.find(ring=>ring.s>s)?.side??0;
      const side=Math.sign(goal-sea.playerPosition.x+channelX(s));
      sea.time+=1/60;
      advanceCurrent(sea,1,side,false,false,1/60);
      updatePip(sea,1/60,actor,0,0,null,false);
    }
  })()`);
  await page.keyboard.down('Space');
  await expect(page.locator('.pip-lead')).toContainText('You won the race', {
    timeout: 30000,
  });
  await page.keyboard.up('Space');
  await wait('sea.playerPosition.y>6 && sea.guide.position.y>5');
  await shot('duet');
  await page.keyboard.press('r');
  await expect(button('Call Pip')).toBeVisible({ timeout: 15000 });
  expect(errors).toEqual([]);
});

test.describe('touch play', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 844, height: 390 },
  });
  test('calls Pip and starts tag with touch controls', async ({ page }) => {
    test.setTimeout(125000);
    const button = (name: string) =>
      page.getByRole('button', { name, exact: true });
    await page.goto('/');
    await button('Whistle').tap({ timeout: 35000 });
    await expect(button('Tag')).toBeVisible({ timeout: 75000 });
    await page.screenshot({ path: test.info().outputPath('pip-touch.jpg') });
    await button('Tag').tap();
    await expect(page.locator('.touch-location')).toContainText('Tag Pip', {
      timeout: 12000,
    });
    await button('End').tap();
    await expect(button('Call Pip')).toBeVisible({ timeout: 15000 });
  });
});
