import { describe, expect, it } from 'vitest';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { canopyMap } from './canopy';
import { plantsAndRocks } from './Islands';
import { shore } from './coast';
import { canStep } from '../player/landing';

describe('Pearl Lagoon planting', () => {
  it('keeps the edges of the worn track walkable and the new trees solid', () => {
    const { trees, detail, stone, obstacles } = plantsAndRocks();
    for (const x of [-0.57, 0.57]) {
      for (let z = -100; z > -123; z -= 0.12) {
        expect(canStep(x, z, x, z - 0.12, 0, obstacles)).toBe(true);
      }
    }
    const x = -3.48,
      z = -103.7;
    expect(obstacles.blocks(x + 0.64, z, x + 0.24, z, shore(x, z))).toBe(true);
    for (const geo of [trees, detail]) {
      const positions = geo.getAttribute('position');
      const blades = geo.getAttribute('blade');
      expect(blades.count).toBe(positions.count);
      expect(positions.array.every(Number.isFinite)).toBe(true);
      expect(geo.getAttribute('normal').array.every(Number.isFinite)).toBe(
        true,
      );
      geo.dispose();
    }
    stone.dispose();
  });
  it('casts longer palm shadows toward the lagoon at sunset', () => {
    // A small horizontal patch of canopy six metres over the trail.
    const tree = new BufferGeometry();
    tree.setAttribute(
      'position',
      new Float32BufferAttribute([-1, 6, -111, 1, 6, -111, 0, 6, -109], 3),
    );
    tree.setAttribute(
      'blade',
      new Float32BufferAttribute([0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0], 4),
    );
    tree.setIndex([0, 1, 2]);
    const map = canopyMap(tree);
    const { width, data } = map.image;
    const shade = (x: number, z: number, channel: number) => {
      const u = Math.floor(((x + 19) * width) / 48),
        v = Math.floor(((z + 129) * width) / 48);
      return data![(v * width + u) * 2 + channel];
    };
    expect(shade(2.36, -103.7, 0)).toBeGreaterThan(60);
    expect(shade(2.36, -103.7, 1)).toBe(0);
    expect(shade(4.94, -96.8, 1)).toBeGreaterThan(60);
    expect(shade(4.94, -96.8, 0)).toBe(0);
    map.dispose();
    tree.dispose();
  });
});
