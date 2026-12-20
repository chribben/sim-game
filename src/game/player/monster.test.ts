import { describe, it, expect } from 'vitest';
import { Vector3 } from 'three';
import {
  OUTER_X,
  outerStartZ,
  crestDistance,
  breakWeight,
  swellAmplitude,
  BREAK_X,
} from '../ocean/surfBreak';
import { sampleOcean } from '../ocean/waves';
import { createGameRuntime } from '../runtime';
import { bodysurf, advanceAir } from './bodysurf';

describe('Monster swells', () => {
  it('starts on the approaching face and gives a full ride at every phase', () => {
    for (const t of [0, 0.5, 4, 8.2, 38, 77, 2222]) {
      const z = outerStartZ(t);
      expect(crestDistance(OUTER_X, z, t)).toBeCloseTo(-14);
      expect(breakWeight(OUTER_X, z)).toBe(1);
      expect(z).toBeGreaterThan(80);
      expect(sampleOcean(OUTER_X, z, t + 28 / 12, 1.35).height).toBeGreaterThan(
        4.5,
      );
    }
  });
  it('raises every third Sunset crest in heavy weather without changing calm sets', () => {
    expect(swellAmplitude(BREAK_X, 0, 18, 2.4)).toBeGreaterThan(5);
    expect(swellAmplitude(BREAK_X, 0, 12, 2.4)).toBeCloseTo(2.35);
    expect(swellAmplitude(BREAK_X, 0, 18, 1)).toBeCloseTo(1.24);
  });
  it('keeps the normal and water speed consistent with the new wave shape', () => {
    for (const [x, z, t] of [
      [OUTER_X, 54, 0],
      [OUTER_X + 41, 208, 3.8],
      [OUTER_X - 35, -14, 5.6],
      [BREAK_X, -2, 18],
    ]) {
      const s = sampleOcean(x, z, t, 2.7),
        e = 0.00001;
      const h = (dx: number, dz: number, dt: number) =>
        sampleOcean(x + dx, z + dz, t + dt, 2.7).height;
      expect(-s.normal.x / s.normal.y).toBeCloseTo(
        (h(e, 0, 0) - h(-e, 0, 0)) / (2 * e),
        6,
      );
      expect(-s.normal.z / s.normal.y).toBeCloseTo(
        (h(0, e, 0) - h(0, -e, 0)) / (2 * e),
        6,
      );
      expect(s.verticalVelocity).toBeCloseTo(
        (h(0, 0, e) - h(0, 0, -e)) / (2 * e),
        6,
      );
    }
  });
  it.each([20, 60, 120])(
    'rewards sustained opposite turns, launches and lands at %i fps',
    (fps) => {
      const r = createGameRuntime(),
        s = r.surf;
      const p = r.playerPosition,
        v = r.playerVelocity;
      p.set(OUTER_X, 0, outerStartZ(0));
      const direction = new Vector3(),
        target = new Vector3();
      const dt = 1 / fps;
      let height = 0;
      function step(side: number, kick = false) {
        r.time += dt;
        direction.set(side, 0, -1).normalize();
        target.copy(direction).multiplyScalar(4.35);
        bodysurf(r, direction, target, !s.active, true, dt, kick);
        v.lerp(target, 1 - Math.exp(-5.8 * dt));
        p.x += v.x * dt;
        p.z += v.z * dt;
        const water = sampleOcean(p.x, p.z, r.time, r.waveScale).height;
        if (s.air) advanceAir(r, water, dt);
        else p.y = water;
        height = Math.max(height, p.y - water);
      }
      for (let i = 0; i < 3 * fps; i++) step(0);
      expect(s.active).toBe(true);
      for (let i = 0; i < fps; i++) step(1);
      expect(s.carves).toBe(1);
      step(1, true);
      expect(s.air).toBe(0);
      for (let i = 0; i < fps; i++) step(-1);
      expect(s.ready).toBe(true);
      step(0, true);
      expect(s.air).toBeGreaterThan(0);
      for (let i = 0; i < 2 * fps; i++) step(0, true);
      expect(s.airs).toBe(1);
      expect(s.ready).toBe(false);
      expect(height).toBeGreaterThan(1);
      expect(s.active).toBe(true);
    },
  );
  it('a dive clears the lip, floating underneath the crest triggers a wipeout', () => {
    for (const dive of [true, false]) {
      const r = createGameRuntime();
      r.time = 0.05;
      r.playerPosition.set(OUTER_X, 0, 57.8);
      bodysurf(r, new Vector3(), new Vector3(), false, !dive, 0.05);
      expect(r.landing.plunge > 0).toBe(!dive);
      expect(r.surf.cue === 'wash').toBe(!dive);
    }
  });
});
