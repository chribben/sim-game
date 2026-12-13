import { describe, expect, it } from 'vitest';

import { ImpactWaves } from './impactWaves';
import {
  WAVE_COMPONENTS,
  WAVE_COUNT,
  createOceanSample,
  sampleOcean,
  shaderWaveCrestSharpness,
} from './waves';

describe('sampleOcean', () => {
  it('includes the shoreline wash in the vertical velocity', () => {
    const sample = (t: number) => sampleOcean(0, -98.6, t, 0.4);
    const dt = 0.00001;
    const velocity = (sample(4 + dt).height - sample(4 - dt).height) / (2 * dt);
    expect(sample(4).verticalVelocity).toBeCloseTo(velocity, 5);
    expect(sample(4).normal.length()).toBeCloseTo(1);
  });
  it('returns a flat surface when wave scale is zero', () => {
    const sample = sampleOcean(13, -8, 19, 0);

    expect(sample.height).toBe(0);
    expect(sample.verticalVelocity).toBe(0);
    expect(sample.normal.toArray()).toEqual([0, 1, 0]);
  });

  it('is deterministic for identical input', () => {
    const first = sampleOcean(8.25, -4.5, 12.75, 1.4);
    const second = sampleOcean(8.25, -4.5, 12.75, 1.4);

    expect(second.height).toBe(first.height);
    expect(second.verticalVelocity).toBe(first.verticalVelocity);
    expect(second.normal.toArray()).toEqual(first.normal.toArray());
  });

  it('scales height linearly', () => {
    const base = sampleOcean(2, 7, 3.5, 1);
    const doubled = sampleOcean(2, 7, 3.5, 2);

    expect(doubled.height).toBeCloseTo(base.height * 2, 12);
  });

  it('uses a normalized, directionally coherent swell spectrum', () => {
    const dominantDirection = WAVE_COMPONENTS[0].direction;

    expect(WAVE_COMPONENTS).toHaveLength(WAVE_COUNT);
    expect(shaderWaveCrestSharpness).toHaveLength(WAVE_COUNT);

    for (const wave of WAVE_COMPONENTS) {
      expect(Math.hypot(...wave.direction)).toBeCloseTo(1, 5);
      expect(
        wave.direction[0] * dominantDirection[0] +
          wave.direction[1] * dominantDirection[1],
      ).toBeGreaterThan(0.75);
    }
  });

  it('writes into a reusable finite normalized sample', () => {
    const reusable = createOceanSample();

    for (let index = 0; index < 200; index += 1) {
      const sample = sampleOcean(
        index * 3.71,
        index * -1.19,
        index / 17,
        4,
        reusable,
      );

      expect(sample).toBe(reusable);
      expect(Number.isFinite(sample.height)).toBe(true);
      expect(Number.isFinite(sample.verticalVelocity)).toBe(true);
      expect(sample.normal.length()).toBeCloseTo(1, 10);
    }
  });

  it('returns a normal matching finite-difference surface derivatives', () => {
    const x = 17.2;
    const z = -9.4;
    const time = 6.8;
    const scale = 2.3;
    const epsilon = 0.001;
    const sample = sampleOcean(x, z, time, scale);
    const derivativeX =
      (sampleOcean(x + epsilon, z, time, scale).height -
        sampleOcean(x - epsilon, z, time, scale).height) /
      (epsilon * 2);
    const derivativeZ =
      (sampleOcean(x, z + epsilon, time, scale).height -
        sampleOcean(x, z - epsilon, time, scale).height) /
      (epsilon * 2);
    const expectedLength = Math.hypot(derivativeX, 1, derivativeZ);

    expect(sample.normal.x).toBeCloseTo(-derivativeX / expectedLength, 5);
    expect(sample.normal.y).toBeCloseTo(1 / expectedLength, 5);
    expect(sample.normal.z).toBeCloseTo(-derivativeZ / expectedLength, 5);
  });

  it('returns vertical velocity matching a finite time derivative', () => {
    const x = -14.6;
    const z = 31.3;
    const time = 4.9;
    const scale = 3.1;
    const epsilon = 0.0001;
    const sample = sampleOcean(x, z, time, scale);
    const finiteVelocity =
      (sampleOcean(x, z, time + epsilon, scale).height -
        sampleOcean(x, z, time - epsilon, scale).height) /
      (epsilon * 2);

    expect(sample.verticalVelocity).toBeCloseTo(finiteVelocity, 5);
  });
});

describe('wildlife impact waves', () => {
  function surface(swells: ImpactWaves, x: number, z: number, time: number) {
    swells.update(time);
    return sampleOcean(x, z, time, 0, createOceanSample(), swells);
  }

  it('carries a broadside crest, trough and secondary wave out to the swimmer', () => {
    const swells = new ImpactWaves();
    swells.emit('breach', 0, -15.3, 0, 0);
    expect(surface(swells, 0, -12, 0.55).height).toBeGreaterThan(1);
    expect(surface(swells, 0, -18.6, 0.55).height).toBeLessThan(0.65);
    expect(surface(swells, 0, 0, 0.55).height).toBe(0);
    expect(surface(swells, 0, 0, 3.1).height).toBeGreaterThan(0.5);
    expect(surface(swells, 0, 0, 4).height).toBeLessThan(-0.12);
    expect(surface(swells, 0, 0, 5).height).toBeGreaterThan(0.05);
    expect(surface(swells, 0, 0, 8).height).toBe(0);
    expect(swells.uniforms.uImpactCount.value).toBe(0);
  });

  it('keeps dolphin ripples low and lets them fade within two seconds', () => {
    const swells = new ImpactWaves();
    swells.emit('leap', 0, 0, 0, 0);
    const takeoff = surface(swells, 0, 0.58, 0.2).height;
    expect(takeoff).toBeGreaterThan(0.02);
    expect(takeoff).toBeLessThan(0.04);
    swells.emit('dive', 4, 0, 0, 0.8);
    surface(swells, 4, 0, 2.8);
    expect(swells.uniforms.uImpactCount.value).toBe(0);
  });

  it('lets dolphin wakes overlap and clears active and pending waves on reset', () => {
    const swells = new ImpactWaves();
    swells.emit('dive', 0, 0, 0, 1);
    const one = surface(swells, 0, 1.08, 1.38).height;
    expect(one).toBeGreaterThan(0.03);
    expect(one).toBeLessThan(0.07);
    swells.emit('dive', 0, 0, 0, 1);
    expect(surface(swells, 0, 1.08, 1.38).height).toBeCloseTo(2 * one, 8);
    swells.emit('breach', 0, 0, 0, 2);
    swells.clear();
    expect(surface(swells, 0, 1.08, 1.38).height).toBeCloseTo(0, 10);
    expect(surface(swells, 0, 3.3, 2.55).height).toBeCloseTo(0, 10);
  });

  it('keeps slope and vertical velocity consistent during growth and decay', () => {
    const swells = new ImpactWaves();
    swells.emit('breach', 1, -2, 0.37, 0);
    const d = 0.00001;
    for (const [x, z, t] of [
      [2, -0.3, 0.28],
      [4, 2, 1.1],
      [12, 20, 5.25],
    ]) {
      const sample = surface(swells, x, z, t);
      const h = (a: number, b: number, c: number) =>
        surface(swells, a, b, c).height;
      const dx = (h(x + d, z, t) - h(x - d, z, t)) / (2 * d);
      const dz = (h(x, z + d, t) - h(x, z - d, t)) / (2 * d);
      const dt = (h(x, z, t + d) - h(x, z, t - d)) / (2 * d);
      expect(-sample.normal.x / sample.normal.y).toBeCloseTo(dx, 6);
      expect(-sample.normal.z / sample.normal.y).toBeCloseTo(dz, 6);
      expect(sample.verticalVelocity).toBeCloseTo(dt, 6);
    }
  });
});
