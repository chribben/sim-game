import { Vector2 } from 'three';
import { describe, expect, it } from 'vitest';

import {
  clampFrameDelta,
  dampAngle,
  movementYaw,
  normalizedMovement,
} from './math';

describe('game math helpers', () => {
  it('caps a stalled frame delta', () => {
    expect(clampFrameDelta(2)).toBe(1 / 20);
    expect(clampFrameDelta(-1)).toBe(0);
  });

  it('normalizes diagonal movement', () => {
    const result = normalizedMovement(1, 1, new Vector2());
    expect(result.length()).toBeCloseTo(1, 12);
  });

  it('damps across the shortest angular path', () => {
    const result = dampAngle(Math.PI - 0.1, -Math.PI + 0.1, 8, 1 / 60);
    expect(result).toBeGreaterThan(Math.PI - 0.1);
  });

  it('faces local -Z toward cardinal movement directions', () => {
    expect(movementYaw(0, -1)).toBeCloseTo(0);
    expect(movementYaw(1, 0)).toBeCloseTo(-Math.PI / 2);
    expect(Math.abs(movementYaw(0, 1))).toBeCloseTo(Math.PI);
    expect(movementYaw(-1, 0)).toBeCloseTo(Math.PI / 2);
  });
});
