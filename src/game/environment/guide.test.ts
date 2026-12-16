import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { createGameRuntime } from '../runtime';
import { createOceanSample } from '../ocean/waves';
import { track } from './cetacean';
import { guideDolphin } from './guide';
import { inWreck, wreck, wreckRange } from './wreck';
import { canStep } from '../player/landing';

function swim(fps = 30) {
  const r = createGameRuntime();
  const pos = new Vector3();
  const sample = createOceanSample();
  const previous = new Vector3();
  const advance = (seconds: number, watching = false) => {
    let cue = '';
    for (let i = 0; i < Math.round(seconds * fps); i++) {
      previous.copy(pos);
      r.time += 1 / fps;
      r.playerPosition.addScaledVector(r.playerVelocity, 1 / fps);
      r.depth = -r.playerPosition.y;
      r.playerSpeed = Math.hypot(r.playerVelocity.x, r.playerVelocity.z);
      track('bottlenose-dolphin', 0, r.time, r.playerPosition, r, sample, pos);
      cue = guideDolphin(r, 1 / fps, watching, pos, 0, 0);
      if (r.guide.phase !== 'pod')
        expect(pos.distanceTo(previous)).toBeLessThanOrEqual(11 / fps + 1e-6);
      expect(pos.z).toBeGreaterThan(-32);
    }
    return cue;
  };
  return { r, pos, advance };
}

describe('dolphin encounter', () => {
  it.each([20, 60])('rewards following and diving at %i fps', (fps) => {
    const { r, advance, pos } = swim(fps);
    expect(advance(9.8)).toBe('');
    expect(advance(2)).toContain('curious');
    expect(advance(3)).toContain('↗');
    r.cameraYaw = Math.PI / 4;
    expect(advance(6)).toContain('↑');
    expect(pos.distanceTo(r.playerPosition)).toBeLessThan(7);
    r.playerVelocity.set(1, 0, -1).setLength(2.65);
    expect(advance(5.8)).toContain('Dive');
    r.playerVelocity.set(0, -2.65, 0);
    expect(advance(4)).toContain('discovered');
    r.playerVelocity.setScalar(0);
    expect(wreckRange(pos.x, pos.z)).toBeLessThan(7);
    expect(pos.y).toBeLessThan(-9);
    expect(advance(18)).toBe('');
    expect(r.guide.phase).toBe('pod');
  });

  it('lets the hint fade while floating and resumes on a gentle stroke', () => {
    const { r, advance, pos } = swim();
    expect(advance(14)).toContain('Follow');
    expect(advance(13)).toBe('');
    expect(pos.distanceTo(r.playerPosition)).toBeLessThan(7);
    r.playerVelocity.set(1, 0, -1);
    expect(advance(0.5)).toContain('Follow');
    expect(advance(1, true)).toBe('');
    expect(advance(3, true)).toBe('');
    expect(r.guide.phase).toBe('pod');
  });

  it('waits for calm near the starting point before approaching', () => {
    const { r, advance } = swim();
    r.time = 9;
    r.playerVelocity.set(2.65, 0, 0);
    expect(advance(3)).toBe('');
    r.playerVelocity.setScalar(0);
    expect(advance(2)).toBe('');
    expect(advance(1)).toContain('curious');
  });

  it('backs off from sprinting and returns after a quiet pause', () => {
    const { r, advance, pos } = swim();
    advance(14);
    r.playerVelocity.set(3, 0, -3);
    expect(advance(1.3)).toContain('Slow down');
    expect(pos.y).toBeLessThan(-1);
    r.playerVelocity.setScalar(0);
    expect(advance(3)).toContain('Follow');
    r.playerVelocity.set(0, 0, -2.65);
    expect(advance(9)).toBe('');
  });

  it('preserves the other starts, camera orbits and surf rides', () => {
    const { r, advance } = swim();
    expect(advance(16, true)).toBe('');
    r.surf.active = true;
    expect(advance(6)).toBe('');
    r.surf.active = false;
    r.playerPosition.set(36, 0, -39);
    expect(advance(6)).toBe('');
    expect(r.guide.phase).toBe('pod');
  });

  it('leaves room to swim alongside the hull and blocks the mast', () => {
    expect(inWreck(wreck.x, -11, wreck.z, 0.95)).toBe(true);
    expect(canStep(16, -16, 16, -16.1, 15)).toBe(false);
    expect(canStep(12, -12, 12.1, -12, 15)).toBe(true);
    expect(inWreck(wreck.x, -5, wreck.z, 0.95)).toBe(false);
  });
});
