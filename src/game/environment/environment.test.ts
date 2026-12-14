import { createGameRuntime } from '../runtime';
import { createOceanSample } from '../ocean/waves';
import { approach, passable, shelter } from './coast';
import { createWeather, updateWeather } from './weather';
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import {
  breachHeight,
  breachPose,
  dolphinEscortWeight,
  faceTravel,
  track,
} from './cetacean';
import { createLight, updateLight } from './light';
import { bottom, depthLimit, TILE } from './terrain';

describe('reef clearance', () => {
  it('lets swimmers descend between the cliffs while keeping the rim clear', () => {
    expect(depthLimit(0, -12)).toBe(28);
    expect(bottom(0, -12)).toBeLessThan(-34);
    expect(bottom(-7, -12) - bottom(0, -12)).toBeGreaterThan(16);
    for (let x = -8; x < 8; x += 0.13) {
      expect(depthLimit(x, -12)).toBeLessThanOrEqual(-bottom(x, -12) - 2.5);
    }
  });
  it('repeats without seams on both axes with a deep swim channel', () => {
    expect(depthLimit(0, 0)).toBe(16);
    expect(depthLimit(-7, -9)).toBeLessThan(12);
    for (let i = -24; i <= 24; i += 0.75) {
      expect(bottom(i, -TILE / 2)).toBeCloseTo(bottom(i, TILE / 2), 10);
      expect(bottom(-TILE / 2, i)).toBeCloseTo(bottom(TILE / 2, i), 10);
      for (let j = -24; j <= 24; j += 0.75) {
        const depth = depthLimit(i, j);
        expect(depth).toBeGreaterThan(6);
        expect(bottom(i, j) + depth).toBeLessThanOrEqual(-2.499);
      }
    }
  });
});

describe('sky lighting', () => {
  it('moves smoothly between presets, preserving the phase on entry to Cycle', () => {
    const light = createLight();
    updateLight(light, 'Sunset', 0.05);
    expect(light.direction.length()).toBeCloseTo(1);
    expect(light.night).toBe(0);
    for (let i = 0; i < 80; i++) updateLight(light, 'Night', 0.05);
    expect(light.night).toBeCloseTo(1);
    updateLight(light, 'Cycle', 0.05);
    expect(light.night).toBeCloseTo(1);
    for (let i = 0; i < 1800; i++) updateLight(light, 'Cycle', 0.05);
    expect(light.day).toBeCloseTo(1);
    expect(light.night).toBe(0);
  });
});

describe('marine mammals', () => {
  it('points along the path while surfacing', () => {
    const { pitch, yaw } = faceTravel(new Vector3(0, 3, -3));
    expect(yaw).toBeCloseTo(Math.PI / 2);
    expect(pitch).toBeCloseTo(Math.PI / 4);
  });
  it('keeps pitching smoothly through the apex instead of flipping nose down', () => {
    expect(breachPose(0).pitch).toBeGreaterThan(0.55);
    expect(breachPose(0.62).roll).toBeLessThan(-1.6);
    for (let i = -300; i < 300; i++) {
      const a = breachPose(i / 100),
        b = breachPose((i + 1) / 100);
      expect(Math.abs(a.pitch - b.pitch)).toBeLessThan(0.017);
      expect(Math.abs(a.roll - b.roll)).toBeLessThan(0.017);
    }
  });
  it('joins the ballistic arc with continuous vertical speed', () => {
    const h = (t: number) => breachHeight(t, 0.34);
    const step = 0.0001;
    for (const t of [-1.86, -0.94, 0.65, 2.12]) {
      expect((h(t) - h(t - step)) / step).toBeCloseTo(
        (h(t + step) - h(t)) / step,
        2,
      );
    }
    expect((h(0.1) + h(-0.1) - 2 * h(0)) / 0.01).toBeCloseTo(-9.81, 5);
  });
});

describe('island crossings', () => {
  it('keeps the strait open from the canyon to the lagoon and stops at sand', () => {
    for (let z = 0; z >= -93; z -= 0.12) {
      expect(passable(0, 0, z)).toBe(true);
    }
    expect(passable(0, 0, -103)).toBe(false);
    expect(passable(14, 0, -67)).toBe(false);
    expect(shelter(0, -88)).toBe(1);
    expect(shelter(0, 0)).toBe(0);
  });
  it('allows swimming beneath the arch but prevents surfacing through it', () => {
    for (let z = -40; z >= -50; z -= 0.1) {
      expect(passable(0, -7, z)).toBe(true);
      expect(depthLimit(0, z)).toBeGreaterThanOrEqual(7);
    }
    expect(passable(0, -3.3, -47)).toBe(false);
    expect(passable(0, 0, -47)).toBe(true);
  });
  it('gives turtles time to breathe without leaving the water', () => {
    const r = createGameRuntime();
    const p = new Vector3(),
      sample = createOceanSample();
    track('green-sea-turtle', 0, 10.5, new Vector3(), r, sample, p);
    expect(p.y - sample.height).toBeCloseTo(-0.074);
    track('green-sea-turtle', 0, 20, new Vector3(), r, sample, p);
    expect(p.y).toBeLessThan(-5);
  });
});
describe('weather fronts', () => {
  it('starts clear, rains after the opening, then clears', () => {
    const w = createWeather();
    let lightning = false,
      thunder = false;
    for (let i = 0; i < 3000; i++) {
      updateWeather(w, 'Auto', 0.05, i * 0.05);
      if (i === 500) expect(w.cover).toBe(0);
      if (i === 1300) expect(w.rain).toBeGreaterThan(0.94);
      lightning ||= w.flash > 0.2;
      if (w.thunder > 0) {
        expect(lightning).toBe(true);
        thunder = true;
      }
    }
    expect(thunder).toBe(true);
    expect(w.rain).toBeLessThan(0.001);
    expect(w.cover).toBeLessThan(0.001);
  });
  it('suppresses lightning flashes under reduced motion and honors manual clearing', () => {
    const w = createWeather();
    for (let i = 0; i < 100; i++) {
      updateWeather(w, 'Storm', 0.05, i * 0.05, true);
      expect(w.flash).toBe(0);
    }
    expect(w.storm).toBeGreaterThan(0.9);
    for (let i = 100; i < 200; i++) updateWeather(w, 'Clear', 0.05, i * 0.05);
    expect(w.rain).toBeLessThan(0.01);
  });
});

describe('dolphin habitat', () => {
  it('keeps the pod offshore for an entire circuit when the swimmer enters the lagoon', () => {
    const runtime = createGameRuntime();
    const sample = createOceanSample();
    const centre = new Vector3(0, 0, -92);
    const position = new Vector3();
    for (let id = 0; id < 3; id++) {
      let jumped = false;
      for (let t = 0; t < 12; t += 0.1) {
        track('bottlenose-dolphin', id, t, centre, runtime, sample, position);
        expect(position.z).toBeGreaterThan(approach);
        if (position.y > 0) jumped = true;
      }
      expect(jumped).toBe(true);
    }
    expect(dolphinEscortWeight(centre.z)).toBe(0);
    expect(dolphinEscortWeight(approach)).toBe(0);
    expect(dolphinEscortWeight(0)).toBe(1);
  });
});
