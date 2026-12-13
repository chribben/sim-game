import { MathUtils } from 'three';
import { shore } from './coast';

export const TILE = 48;
const tau = (2 * Math.PI) / TILE;
// x, z, radius, height. Leave a sandy channel through the starting point.
const ridges = [
  [-7, -9, 7.5, 8],
  [2.4, -9, 6.6, 6.8],
  [-15, -16, 8, 5],
  [13, -4, 9, 7],
  [-8, 4, 8, 4],
  [4, 9, 8, 6],
  [18, 13, 9, 8],
  [-17, 17, 8, 7],
  [5, -21, 8, 5],
  [21, -18, 8, 5],
  [-22, 1, 7, 6],
];

function nearest(d: number) {
  return d - Math.round(d / TILE) * TILE;
}

// A meandering slot through the reef. Use periodic coordinates for both
// the walls and the ledges so the terrain joins across neighbouring tiles.
export function canyon(x: number, z: number) {
  const a = z * tau;
  const axis = -0.7 + 1.14 * Math.sin(a * 2) + 0.43 * Math.sin(a * 5);
  const across = Math.abs(nearest(x - axis));
  const width =
    4.65 +
    0.65 * Math.sin(a * 3) +
    0.26 * Math.sin(a * 12) +
    0.14 * Math.sin(a * 23);
  const wall = 1 - MathUtils.smoothstep(across, width - 2.2, width + 1.15);
  const mouth = MathUtils.smoothstep(Math.cos(a + 1.98), -0.05, 0.59);
  return wall * mouth;
}

export function bottom(x: number, z: number) {
  let y = 0;
  for (const [cx, cz, r, h] of ridges) {
    const dx = nearest(x - cx),
      dz = nearest(z - cz);
    const d2 = (dx * dx + dz * dz) / (r * r);
    if (d2 < 1) y += h * (1 - d2) * (1 - d2);
  }
  const swell =
    Math.sin(tau * (3 * x + z)) * 0.33 + Math.cos(tau * (x - 4 * z)) * 0.42;
  const rock =
    Math.sin(tau * (11 * x - 6 * z)) * 0.4 +
    Math.cos(tau * (5 * x + 13 * z)) * 0.31;
  const shelf = -19.3 + y + swell + rock * MathUtils.smoothstep(y, 0, 3);
  const cut = canyon(x, z);
  const ledges =
    (Math.sin(31 * cut + rock) + 0.4 * Math.sin(91 * cut + 2 * swell)) *
    cut *
    (1 - cut);
  return MathUtils.lerp(shelf, -39 + rock + 2 * swell, cut) + ledges * 2.7;
}

export function depthLimit(x: number, z: number) {
  // Reserve space for the reef crown, the swimmer and a flutter kick.
  const floor = Math.max(bottom(x, z), shore(x, z));
  return Math.min(
    16 + 12 * MathUtils.smoothstep(-floor, 20.2, 33),
    Math.max(0, -floor - 2.5),
  );
}
