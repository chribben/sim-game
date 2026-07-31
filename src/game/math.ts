import { MathUtils, Vector2 } from 'three';

const TWO_PI = Math.PI * 2;

export function clampFrameDelta(delta: number): number {
  return Math.min(Math.max(delta, 0), 1 / 20);
}

export function dampAngle(
  current: number,
  target: number,
  smoothing: number,
  delta: number,
): number {
  const wrappedDifference =
    MathUtils.euclideanModulo(target - current + Math.PI, TWO_PI) - Math.PI;
  return current + wrappedDifference * (1 - Math.exp(-smoothing * delta));
}

export function normalizedMovement(
  horizontal: number,
  vertical: number,
  target: Vector2,
): Vector2 {
  target.set(horizontal, vertical);
  if (target.lengthSq() > 1) {
    target.normalize();
  }
  return target;
}

// Three.js positive Y rotation turns local forward (-Z) toward -X, so the
// horizontal component is intentionally negated.
export function movementYaw(x: number, z: number): number {
  return Math.atan2(-x, -z);
}
