import { expect, test } from 'vitest';
import { createGameRuntime } from '../runtime';
import { advanceGiants, createGiants, giantStart } from './giants';
import { breachClock } from './cetacean';
import { depthLimit } from './terrain';

function swim(dt: number) {
  const r = createGameRuntime();
  r.giants = createGiants(true);
  r.playerPosition.copy(giantStart);
  r.depth = -giantStart.y;
  function step(forward = 0, steer = 0, exit = false) {
    r.time += dt;
    advanceGiants(r, forward, steer, exit, false, true, dt);
    r.playerPosition.addScaledVector(r.playerVelocity, dt);
    r.playerPosition.y = -r.depth;
  }
  return { r, step };
}

test.each([1 / 20, 1 / 60, 1 / 120])(
  'the wake surfaces before the breach at timestep %f',
  (dt) => {
    for (const steer of [-1, 0, 1]) {
      const { r, step } = swim(dt);
      for (let i = 0; i < 30 / dt; i++) step();
      expect(r.giants.cue).toBe('listen');
      step(1);
      const phases = new Set<string>();
      for (let i = 0; i < 18 / dt; i++) {
        step(0, steer);
        const { x, z } = r.playerPosition;
        phases.add(r.giants.cue);
        if (r.depth > depthLimit(x, z)) throw new Error('reef clearance');
        if (Math.abs(breachClock(r.time + r.giants.offset)) < dt) {
          expect(r.depth).toBe(0);
          expect(Math.hypot(x - 13.4, z - 34.7)).toBeGreaterThan(6);
        }
      }
      expect([...phases]).toEqual([
        'catch',
        'glide',
        'rise',
        'breach',
        'calf',
        '',
      ]);
    }
  },
);
test('diving releases the swimmer without restarting the whale clock', () => {
  const { r, step } = swim(1 / 60);
  step(1);
  for (let i = 0; i < 140; i++) step();
  const offset = r.giants.offset;
  step(0, 0, true);
  expect(r.giants.cue).toBe('');
  step(1);
  expect(r.giants.offset).toBe(offset);
  expect(r.giants.cue).toBe('');
});
