import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { shore } from '../environment/coast';
import { plantsAndRocks } from '../environment/Islands';
import { depthLimit } from '../environment/terrain';
import { createGameRuntime } from '../runtime';
import {
  advanceGait,
  activityAt,
  beachStart,
  canLaunch,
  canStep,
  createLanding,
  divePoint,
  placeName,
} from './landing';
import { createCameraRig, specialCamera } from './camera';

describe('the path out of Pearl lagoon', () => {
  it('permits a continuous walk from the water through the sand to the lookout', () => {
    const { obstacles, stone, trees, detail } = plantsAndRocks();
    detail.dispose();
    stone.dispose();
    trees.dispose();
    const activities = new Set<string>(),
      places = new Set<string>();
    for (let n = 0; n < 310; n++) {
      const z = beachStart - 0.1 * n,
        ground = shore(0, z);
      expect(canStep(0, z, 0, z - 0.1, 0, obstacles)).toBe(true);
      activities.add(activityAt(0, z, ground, false));
      places.add(placeName(0, z, ground));
    }
    // Walking sideways off the trail should meet solid vegetation
    // on terrain that would otherwise be walkable.
    let blocked = false;
    for (let z = -107; z > -121; z--) {
      for (let x = 0; x < 4; x += 0.1) {
        if (!canStep(x, z, x + 0.1, z, 0)) break;
        if (!canStep(x, z, x + 0.1, z, 0, obstacles)) {
          blocked = true;
          break;
        }
      }
    }
    expect(blocked).toBe(true);
    expect([...activities]).toEqual(['Swimming', 'Wading', 'Walking']);
    expect([...places]).toEqual([
      'Pearl lagoon',
      'White sand',
      'Palm trail',
      'North lookout',
    ]);
  });
  it('keeps walkers on the cliff and swimmers clear of the arch', () => {
    expect(canStep(0, -124.7, 0, -124.8, 0)).toBe(false);
    expect(canStep(0, -47, 0, -47.1, 3.4)).toBe(false);
    expect(canStep(0, -47, 0, -47.1, 7)).toBe(true);
    expect(canLaunch(0, -118)).toBe(false);
    expect(canLaunch(3, -123)).toBe(false);
  });
  it('clears the cliff and has room for a submerged entry at both ends of the ledge', () => {
    for (const x of [-2.3, 0, 2.3])
      for (const z of [-121.3, -123, -124.2]) {
        expect(canLaunch(x, z)).toBe(true);
        const start = new Vector3(x, shore(x, z) + 0.816, z);
        const position = new Vector3();
        for (let step = 0; step < 40; step++) {
          divePoint(start, step / 20, position);
          expect(position.y).toBeGreaterThan(
            shore(position.x, position.z) + 0.4,
          );
          if (position.y <= 0) break;
        }
        expect(position.y).toBeLessThanOrEqual(0);
        expect(depthLimit(position.x, position.z)).toBeGreaterThan(3);
      }
  });
  it('plants the feet, dries the suit and returns to a swim when leaving land', () => {
    const state = createLanding();
    state.ground = 1;
    for (let frame = 0; frame < 60; frame++)
      advanceGait(state, 1.72, 1 / 60, 0);
    expect(state.upright).toBeGreaterThan(0.99);
    expect(state.stride).toBeGreaterThan(2 * Math.PI);
    expect(state.wet).toBeLessThan(1);
    state.ground = -3;
    for (let frame = 0; frame < 60; frame++) advanceGait(state, 0, 1 / 60, 1);
    expect(state.upright).toBeLessThan(0.01);
    expect(state.wet).toBe(1);
  });
});
describe('view controls', () => {
  it('moves a free camera independently and restores the first person viewpoint', () => {
    const r = createGameRuntime(),
      camera = new PerspectiveCamera(),
      rig = createCameraRig();
    camera.position.set(0, 4, 0);
    for (let i = 0; i < 30; i++)
      specialCamera(
        r,
        camera,
        rig,
        new Set(['KeyW', 'Space']),
        0.05,
        'Free',
        0,
      );
    expect(camera.position.z).toBeLessThan(-3);
    expect(camera.position.y).toBeGreaterThan(7);
    expect(r.playerPosition.length()).toBe(0);
    r.playerPosition.set(0, 9.89, -123);
    r.landing.upright = 1;
    specialCamera(r, camera, rig, new Set(), 0.05, 'First person', 0);
    expect(camera.position.y - r.playerPosition.y).toBeCloseTo(0.805);
    expect(specialCamera(r, camera, rig, new Set(), 0.05, 'Follow', 0)).toBe(
      false,
    );
  });
  it('frames each wildlife target after its position becomes available', () => {
    const r = createGameRuntime(),
      camera = new PerspectiveCamera(),
      rig = createCameraRig();
    const targets = [r.whaleProfile[3], r.dolphins[1], r.turtles[0], r.manta];
    for (const [index, target] of targets.entries()) {
      specialCamera(r, camera, rig, new Set(), 0.05, 'Wildlife', index);
      target.x = 3 * index;
      target.y = -6;
      target.z = 4;
      specialCamera(r, camera, rig, new Set(), 0.05, 'Wildlife', index);
      const v = new Vector3(target.x, target.y, target.z)
        .sub(camera.position)
        .normalize();
      expect(camera.getWorldDirection(new Vector3()).dot(v)).toBeCloseTo(1);
      expect(r.underwater).toBe(true);
    }
  });
});
