import { Vector3 } from 'three';
import { bodysurf } from '../player/bodysurf';
import { describe, expect, it } from 'vitest';
import { createGameRuntime } from '../runtime';
import { depthLimit } from '../environment/terrain';
import {
  advanceCurrent,
  channelDepth,
  channelX,
  inSpan,
  mouthZ,
  rings,
  runLength,
  spans,
  spanPoint,
} from './current';
import { breakWeight } from './surfBreak';

function start() {
  const r = createGameRuntime();
  r.depth = channelDepth(0);
  r.playerPosition.set(channelX(0), -r.depth, mouthZ);
  return r;
}

describe('Blue Rush', () => {
  it('only carries a swimmer who enters the flow and can be exited with Dive', () => {
    const r = start();
    const step = (forward = 1, dive = false) =>
      advanceCurrent(r, forward, 0, dive, false, 0.05);
    r.depth = 0;
    expect(step()).toBe(false);
    r.depth = channelDepth(0);
    expect(step(0)).toBe(false);
    expect(r.current.cue).toBe('ready');
    expect(step()).toBe(true);
    expect(step(0)).toBe(true);
    expect(step(0, true)).toBe(false);
    expect(step()).toBe(false);
    r.time += 2;
    expect(step()).toBe(true);
  });

  it('leaves clearance along both banks and blocks swimming through stone', () => {
    for (const s of spans) {
      const rock = spanPoint(s, Math.PI / 2);
      expect(inSpan(rock.x, rock.y, mouthZ - s, 0.85)).toBe(true);
    }
    for (let s = 0; s <= runLength; s += 0.2) {
      for (const lane of [-3.15, 0, 3.15]) {
        const x = channelX(s) + lane,
          z = mouthZ - s;
        expect(
          inSpan(x, -channelDepth(s), z, 0.85),
          `rock at ${s},${lane}`,
        ).toBe(false);
        expect(depthLimit(x, z), `reef at ${s},${lane}`).toBeGreaterThan(
          channelDepth(s) + 0.2,
        );
      }
    }
  });

  it('can link a landing into a real crest at every phase of Sunset break', () => {
    const forward = new Vector3(0, 0, -1),
      desired = new Vector3();
    const dt = 1 / 30;
    for (let i = 0; i < 24; i++) {
      const r = start();
      r.time = i / 4;
      r.current.cue = 'land';
      r.current.exitAt = r.time;
      r.depth = 0;
      r.playerPosition.z = 48;
      r.playerVelocity.set(0, 0, -9);
      for (let step = 0; step < 300 && !r.surf.active; step++) {
        r.time += dt;
        advanceCurrent(r, 1, 0, false, false, dt);
        desired.set(0, 0, -2.65);
        bodysurf(r, forward, desired, r.current.cue === 'land', true, dt);
        r.playerVelocity.lerp(desired, 1 - Math.exp(-5.8 * dt));
        r.playerPosition.addScaledVector(r.playerVelocity, dt);
      }
      expect(r.surf.active).toBe(true);
    }
  });

  it.each([20, 60, 120])(
    'rewards steering and the launch kick at %i fps',
    (fps) => {
      const dt = 1 / fps;
      function run(steering: boolean, kick: boolean) {
        const r = start();
        let top = 0,
          peakSpeed = 0;
        for (let i = 0; i < fps * 25 && r.current.cue !== 'land'; i++) {
          const s = mouthZ - r.playerPosition.z;
          const goal = rings.find((ring) => ring.s > s)?.side ?? 0;
          const steer = Math.sign(goal - (r.playerPosition.x - channelX(s)));
          r.time += dt;
          advanceCurrent(
            r,
            1,
            steering ? steer : 0,
            false,
            kick && s >= 97,
            dt,
          );
          top = Math.max(top, r.playerPosition.y);
          peakSpeed = Math.max(peakSpeed, r.current.speed);
        }
        expect(r.current.cue).toBe('land');
        expect(r.impactIndex).toBe(2);
        expect(breakWeight(r.playerPosition.x, r.playerPosition.z)).toBe(1);
        expect(r.depth).toBe(0);
        return { hits: r.current.hits, top, peakSpeed };
      }
      const coast = run(false, false),
        slalom = run(true, false),
        jump = run(true, true);
      expect(coast.hits).toBe(1);
      expect(slalom.hits).toBe(rings.length);
      expect(slalom.peakSpeed).toBeGreaterThan(coast.peakSpeed);
      expect(slalom.top).toBeGreaterThan(coast.top + 2);
      expect(jump.top).toBeGreaterThan(slalom.top + 2.5);
    },
  );
});
