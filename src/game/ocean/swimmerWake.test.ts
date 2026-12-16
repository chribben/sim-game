import { describe, expect, it } from 'vitest';
import { createGameRuntime } from '../runtime';
import { SwimmerWake } from './swimmerWake';

describe('wake on the water surface', () => {
  it('leaves foam in the water through a turn, then fades it at rest', () => {
    const r = createGameRuntime(),
      wake = new SwimmerWake();
    expect(wake.update(r)).toBe(false);
    r.playerSpeed = 2.65;
    r.playerPosition.set(3, 0, -1);
    expect(wake.update(r)).toBe(true);
    r.time = 0.2;
    r.playerYaw = -Math.PI / 2;
    r.playerPosition.x = 3.5;
    wake.update(r);
    expect(wake.samples[0].x).toBe(3);
    expect(wake.samples[1].x).toBe(3.5);
    expect(wake.samples[0].z).toBeGreaterThan(wake.samples[1].z);
    r.playerSpeed = 0;
    r.time = 1.5;
    expect(wake.update(r)).toBe(false);
    expect(wake.samples.every((p) => p.w === 0)).toBe(true);
  });

  it('clears on reset and skips diving, walking and riding', () => {
    const r = createGameRuntime(),
      wake = new SwimmerWake();
    r.playerSpeed = 4;
    expect(wake.update(r)).toBe(true);
    r.encounterStart = r.time = 0.5;
    r.depth = 2;
    expect(wake.update(r)).toBe(false);
    r.depth = 0;
    r.landing.upright = 1;
    expect(wake.update(r)).toBe(false);
    r.landing.upright = 0;
    r.surf.active = true;
    expect(wake.update(r)).toBe(false);
  });
});
