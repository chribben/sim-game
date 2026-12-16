import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { BREAK_X, crestDistance, surfStartZ } from '../ocean/surfBreak';
import { sampleOcean } from '../ocean/waves';
import { createGameRuntime } from '../runtime';
import { bodysurf } from './bodysurf';

describe('Sunset break', () => {
  it('starts ahead of a real crest at any time', () => {
    for (const t of [0, 0.1, 3.25, 16, 280.5]) {
      const z = surfStartZ(t);
      expect(crestDistance(BREAK_X, z, t)).toBeCloseTo(-14);
      expect(sampleOcean(BREAK_X, z, t + 1.75, 1.35).height).toBeGreaterThan(
        0.55,
      );
    }
  });

  it('matches surface derivatives on the face and fading shoulders', () => {
    for (const [x, z, t] of [
      [-38, -2, 0],
      [-59, -35, 4.25],
      [-20, 77, 2.4],
    ]) {
      const water = sampleOcean(x, z, t, 1.35);
      const h = (a: number, b: number, c: number) =>
        sampleOcean(a, b, c, 1.35).height;
      const e = 0.00001;
      expect(-water.normal.x / water.normal.y).toBeCloseTo(
        (h(x + e, z, t) - h(x - e, z, t)) / (2 * e),
        6,
      );
      expect(-water.normal.z / water.normal.y).toBeCloseTo(
        (h(x, z + e, t) - h(x, z - e, t)) / (2 * e),
        6,
      );
      expect(water.verticalVelocity).toBeCloseTo(
        (h(x, z, t + e) - h(x, z, t - e)) / (2 * e),
        6,
      );
    }
  });
});

describe('bodysurfing', () => {
  const forward = new Vector3(0, 0, -1);
  function setup() {
    const r = createGameRuntime();
    r.playerPosition.set(BREAK_X, 0, -2.5);
    r.playerVelocity.set(0, 0, -4);
    return r;
  }

  it('needs a sprint stroke with the wave at the surface', () => {
    for (const preset of [
      { depth: 1 },
      { waveScale: 0.2 },
      { playerVelocity: new Vector3() },
      { playerPosition: new Vector3(BREAK_X, 0, 2) },
    ]) {
      const r = setup();
      Object.assign(r, preset);
      bodysurf(r, forward, new Vector3(), true, true, 0.05);
      expect(r.surf.active).toBe(false);
    }
    const r = setup();
    bodysurf(r, forward, new Vector3(), false, true, 0.05);
    expect(r.surf.active).toBe(false);
    bodysurf(r, forward.clone().negate(), new Vector3(), true, true, 0.05);
    expect(r.surf.active).toBe(false);
    r.landing.flight = 1;
    bodysurf(r, forward, new Vector3(), true, true, 0.05);
    expect(r.surf.active).toBe(false);
  });

  it.each([20, 60, 120])(
    'tracks the face while carving at %i fps, then releases',
    (fps) => {
      const r = setup();
      r.playerPosition.z = surfStartZ(0);
      r.playerVelocity.setScalar(0);
      const dt = 1 / fps;
      const target = new Vector3();
      const right = new Vector3(1, 0, -1).normalize();
      for (let i = 0; i < 5 * fps; i++) {
        r.time += dt;
        const move = r.time > 3 ? right : forward;
        target.copy(move).multiplyScalar(4.35);
        bodysurf(r, move, target, r.time < 3, true, dt);
        r.playerVelocity.lerp(target, 1 - Math.exp(-5.8 * dt));
        r.playerPosition.addScaledVector(r.playerVelocity, dt);
        if (r.time > 3) expect(r.surf.active).toBe(true);
      }
      expect(r.playerPosition.x).toBeGreaterThan(BREAK_X + 7);
      expect(
        crestDistance(r.playerPosition.x, r.playerPosition.z, r.time),
      ).toBeCloseTo(-2.45, 0);
      bodysurf(r, forward, target, true, false, dt);
      expect(r.surf.active).toBe(false);
    },
  );

  it('catches a wind swell at the default wave height and drops off when released', () => {
    const r = setup();
    r.time = 12;
    r.playerPosition.setScalar(0);
    const east = new Vector3(1, 0, 0);
    r.playerVelocity.set(4, 0, 0);
    const target = new Vector3();
    bodysurf(r, east, target, true, true, 0.05);
    expect(r.surf.active).toBe(true);
    expect(target.x).toBeGreaterThan(6);
    bodysurf(r, new Vector3(), target, false, true, 0.05);
    expect(r.surf.active).toBe(false);
  });

  it('can catch the outward face of a breach even on a flat sea', () => {
    const r = setup();
    r.waveScale = 0;
    r.swells.emit('breach', 0, -15.3, 0, 0);
    r.swells.update(2.85);
    r.playerPosition.set(0, 0, 0);
    r.playerVelocity.set(0, 0, 3);
    const desired = new Vector3();
    bodysurf(r, forward.clone().negate(), desired, true, true, 0.05);
    expect(r.surf.active).toBe(true);
    expect(desired.z).toBeGreaterThan(4.35);
  });
});
