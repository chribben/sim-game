import { describe, expect, it } from 'vitest';
import { Vector2 } from 'three';
import { normalizedMovement } from '../math';
import { forwardInput, horizontalInput, type GameKey } from './movement';

function direction(...codes: GameKey[]) {
  const keys = new Set(codes);
  return normalizedMovement(
    horizontalInput(keys),
    forwardInput(keys),
    new Vector2(),
  );
}

describe('movement keys', () => {
  it('accepts both layouts, including diagonals', () => {
    expect(direction('ArrowUp', 'ArrowLeft')).toEqual(
      direction('KeyW', 'KeyA'),
    );
    expect(direction('ArrowDown', 'ArrowRight')).toEqual(
      direction('KeyS', 'KeyD'),
    );
    expect(direction('ArrowUp', 'KeyD').length()).toBeCloseTo(1);
  });
  it('counts each direction once even with both keys held', () => {
    expect(direction('ArrowUp', 'KeyW', 'ArrowRight')).toEqual(
      direction('KeyW', 'KeyD'),
    );
    expect(direction('ArrowDown', 'KeyW', 'ArrowRight', 'KeyA').length()).toBe(
      0,
    );
  });
});
