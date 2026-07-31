import { describe, expect, it } from 'vitest';

import {
  WAVE_COMPONENTS,
  WAVE_COUNT,
  createOceanSample,
  sampleOcean,
  shaderWaveCrestSharpness,
} from './waves';

describe('sampleOcean', () => {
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
