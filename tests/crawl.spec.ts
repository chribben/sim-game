import { test, expect } from '@playwright/test';
import { AnimationMixer, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createArmMotion } from '../src/game/player/armMotion';

test('both wrists follow a continuous crawl during recovery and transitions', async ({
  request,
}) => {
  const response = await request.get('/models/swimmer.glb');
  expect(response.ok()).toBe(true);
  const bytes = await response.body();
  const { scene, animations } = await new GLTFLoader().parseAsync(
    new Uint8Array(bytes).buffer,
    '',
  );
  const mixer = new AnimationMixer(scene);
  const [idle, crawl, dive] = ['Float', 'Crawl', 'Dive'].map((name) =>
    mixer.clipAction(animations.find((a) => a.name === name)!).play(),
  );
  const arms = createArmMotion(scene, [idle, crawl, dive]);
  const wrists = ['L', 'R'].map((side) => ({
    wrist: scene.getObjectByName('Hand' + side)!,
    elbow: scene.getObjectByName('Forearm' + side)!,
    sign: side === 'L' ? -1 : 1,
    previous: new Vector3(),
    clearance: 0,
  }));
  const point = new Vector3(),
    elbow = new Vector3();
  const dt = 1 / 120;
  let maxStep = 0,
    maxBlendStep = 0;
  // Include two cycles so the wrap back to the first pose is also measured.
  for (let i = 0; i < 960; i++) {
    const t = i * dt;
    const rest = Math.max(0, 1 - Math.abs(t - 5) * 2);
    const depth = Math.max(0, 1 - Math.abs(t - 7) * 2);
    idle.setEffectiveWeight(rest);
    crawl.setEffectiveWeight(1 - rest - depth);
    dive.setEffectiveWeight(depth);
    mixer.update(dt);
    if (t >= 4) arms(dt, false);
    for (const hand of wrists) {
      hand.wrist.getWorldPosition(point);
      if (t < 4) {
        expect(hand.sign * point.x).toBeGreaterThan(0.2);
        hand.elbow.getWorldPosition(elbow);
        hand.clearance = Math.max(hand.clearance, elbow.z - point.z);
        if (i > 0) maxStep = Math.max(maxStep, point.distanceTo(hand.previous));
      } else
        maxBlendStep = Math.max(maxBlendStep, point.distanceTo(hand.previous));
      hand.previous.copy(point);
    }
  }
  for (const hand of wrists) expect(hand.clearance).toBeGreaterThan(0.2);
  expect(maxStep).toBeLessThan(0.04);
  expect(maxBlendStep).toBeLessThan(0.1);
});
