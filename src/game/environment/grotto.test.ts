import { describe, it, expect } from 'vitest';
import { shore, inArch, passable } from './coast';
import { depthLimit } from './terrain';
import { canStep, placeName } from '../player/landing';
import { reefStart } from './grotto';

describe('Glow cavern', () => {
  it('requires a dive and keeps a two-way passage open at six metres', () => {
    for (const x of [34.5, 36, 37.5]) {
      for (let z = reefStart.z; z >= -70; z -= 0.1) {
        expect(depthLimit(x, z), String([x, z])).toBeGreaterThan(6);
        expect(passable(x, -6, z)).toBe(true);
        for (const step of [-0.1, 0.1])
          expect(canStep(x, z, x, z + step, 6)).toBe(true);
      }
    }
    expect(passable(36, 0, -55)).toBe(false);
    expect(inArch(36, -3, -55, 0.95)).toBe(true);
    expect(inArch(36, 0, -70, 0.95)).toBe(false);
  });
  it('has a walkable beach enclosed by high walls', () => {
    const names = new Set<string>();
    for (let z = -68; z >= -86; z -= 0.1) {
      expect(canStep(36, z, 36, z - 0.1, 0), String([z, shore(36, z)])).toBe(
        true,
      );
      names.add(placeName(36, z, shore(36, z)));
    }
    expect([...names]).toEqual(['Glow cavern', 'Moonlit strand']);
    expect(shore(36, -86)).toBeGreaterThan(0.7);
    for (let i = 0; i < 64; i++) {
      const a = (i * Math.PI) / 32;
      expect(passable(36 + 14 * Math.cos(a), 0, -75 + 16.4 * Math.sin(a))).toBe(
        false,
      );
    }
  });
});
