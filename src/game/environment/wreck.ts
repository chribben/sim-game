// The Marigold lies broadside to the channel from Open water.
export const wreck = { x: 16, y: -18.9, z: -16, yaw: -Math.PI / 4 };

export function wreckRange(x: number, z: number) {
  return Math.hypot(wreck.x - x, wreck.z - z);
}

// In the boat's frame the keel runs along X. Leave the water on either
// side of the hull open to divers, including below the broken spar.
export function inWreck(x: number, y: number, z: number, radius: number) {
  if (y > -8 + radius || Math.abs(x - wreck.x) > 9 || Math.abs(z - wreck.z) > 9)
    return false;
  const u = (x - wreck.x + z - wreck.z) * Math.SQRT1_2;
  const v = (z - wreck.z - x + wreck.x) * Math.SQRT1_2;
  const h = y - wreck.y;
  if (
    h < 4.65 + radius &&
    Math.abs(u) < 6.4 + radius &&
    Math.abs(v) < 2.15 * (1 - 0.02 * u * u) + radius
  )
    return true;
  const mast = u - (0.7 - 0.25 * (h - 3));
  return (
    Math.abs(v) < radius + 0.5 &&
    (Math.abs(mast) < radius + 0.24 ||
      (Math.abs(mast) < 3.2 + radius && h > 5.3 - radius && h < 9.6 + radius))
  );
}
