import { caveEdge, caveFloor, ceiling, cliff } from './grotto';
import { MathUtils } from 'three';

const { sin, cos, max, min, abs, hypot } = Math;
const { smoothstep } = MathUtils;
export const coast = {
  left: -112,
  north: -148,
  step: 0.4,
  width: 491,
  rows: 321,
};
export const approach = -32;

// Low sand shelves, then fluted volcanic outcrops. The western gap opens
// toward the setting sun. The central strait leads into the lagoon.
const shelves = [
  [-71, -71, 25, 17, 5],
  [-50, -83, 19, 10, 3.8],
  [-15, -68, 9, 13, 3.4],
  [-22, -90, 12, 16, 4.2],
  [-16, -107, 17, 14, 4.1],
  [4, -115, 25, 16, 4.9],
  [27, -107, 24, 17, 6],
  [26, -89, 13, 23, 5.5],
  [21, -67, 16, 14, 3.7],
  [39, -60, 18, 14, 4.3],
  [58, -75, 10, 9, 3.4],
];
const peaks = [
  [-73, -74, 19, 13, 21],
  [-58, -76, 12, 10, 12],
  [-82, -68, 10, 10, 11],
  [-43, -83, 5, 6, 6],
  [-54, -55, 4, 4, 5],
  [-14, -68, 9, 14, 14],
  [-18, -71, 6, 9, 11],
  [-16, -60, 6, 6, 7],
  [-25, -94, 8, 12, 13],
  [-12, -112, 11, 10, 9],
  [3, -119, 12, 9, 10],
  [20, -113, 16, 12, 16],
  [32, -101, 14, 20, 20],
  [22, -76, 13, 18, 18],
  [15, -66, 10, 13, 13],
  [31, -69, 14, 19, 23],
  [37, -72, 9, 13, 20],
  [44, -61, 10, 9, 10],
  [59, -76, 8, 9, 10],
  [67, -84, 4, 4, 6],
  [51, -51, 4, 4, 6],
];

function elevation(x: number, z: number) {
  const u = x + 0.74 * sin(z * 0.58) + 0.49 * cos(x * 0.61 + z * 0.32);
  const v = z + 0.74 * cos(x * 0.54) + 0.35 * sin(z * 1.16);
  const ripple =
    0.19 * sin(z * 1.83 - x * 1.12) + 0.12 * cos(x * 2.7 + z * 2.01);
  const cove = hypot((u - 1) / 27, (v + 88) / 26);
  let y =
    -5.6 -
    0.49 * cos(v * 0.59) -
    0.26 * sin(u * 0.93 + v) -
    max(0, cove - 0.78) * 21;
  for (const [cx, cz, w, d, h] of shelves) {
    const dx = abs(u - cx) / w,
      dz = abs(v - cz) / d;
    if (max(dx, dz) > 2.35) continue;
    const r = hypot(dx, dz);
    y = max(y, h * (1 - r) - max(0, r - 1.08) ** 2 * 13 + ripple * 0.35);
  }
  const crag =
    0.084 * cos(v * 1.3 + u * 0.36) +
    0.047 * cos(u * 1.94 - v) +
    0.036 * sin(x * 3.1 + v);
  for (const [cx, cz, w, d, h] of peaks) {
    const dx = abs(u - cx) / w,
      dz = abs(v - cz) / d;
    if (max(dx, dz) > 1.65) continue;
    const r = hypot(dx, dz);
    const cone = h * (1.02 - r * 0.57 - r ** 5 * 0.75 + crag) + ripple;
    y = max(y, cone);
  }
  // A low saddle between the palms connects Pearl Lagoon with the northern
  // headland. On its seaward side the basalt drops directly into deep water.
  const along = -z - 100;
  const path = (1 - smoothstep(abs(x), 2.65, 7.8)) * smoothstep(along, -8, -3);
  const incline = 0.245 * along + 3.65 * smoothstep(along, 6, 20);
  const bluff =
    min(9.03, incline) +
    0.043 * sin(1.7 * x + z) +
    0.034 * cos(x * 3 - z * 0.66);
  const trail = bluff - 25 * smoothstep(along, 24, 27.8);
  y = MathUtils.lerp(y, trail, path);
  // A spring feeds the basin on the west side of the beach.
  const pool = hypot((x + 7.7) / 3.3, (z + 105) / 4.3);
  const stream = hypot((x + 7.7) / 1.87, (z + 99) / 5.65);
  const lip = -z - 109.15 + 0.17 * sin(2 * x);
  const gully = 1 - smoothstep(min(pool, stream), 0.86, 1.35);
  y = MathUtils.lerp(y, -1.62 + 0.26 * sin(x * 0.93 + z * 0.84), gully);
  const waterfall =
    (1 - smoothstep(abs(x + 7.7), 1.54, 4.2)) *
    smoothstep(lip, -1.03, 0) *
    (1 - smoothstep(lip, 1, 6));
  y = MathUtils.lerp(y, 7.36 + 0.08 * cos(x * 4), waterfall);
  return max(-44, y);
}

// The mesh, water shader, swimmer and wildlife use this one grid.
function landscape() {
  const { left, north, step, width, rows } = coast;
  const map = new Float32Array(width * rows);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < width; i++) {
      const x = left + i * step,
        z = north + j * step;
      map[i + j * width] = cliff(x, z, elevation(x, z));
    }
  return map;
}
export const exterior = landscape();
export const heights = exterior.map((h, i) =>
  caveFloor(
    coast.left + (i % coast.width) * coast.step,
    coast.north + Math.floor(i / coast.width) * coast.step,
    h,
  ),
);

export function shore(x: number, z: number, map = heights) {
  const { left, north, step, width, rows } = coast;
  const u = (x - left) / step,
    v = (z - north) / step;
  if (u < 0 || v < 0 || u >= width - 1 || v >= rows - 1) return -44;
  const i = Math.floor(u),
    j = Math.floor(v),
    a = i + j * width;
  return MathUtils.lerp(
    MathUtils.lerp(map[a], map[a + 1], u - i),
    MathUtils.lerp(map[a + width], map[a + width + 1], u - i),
    v - j,
  );
}

// Two overlapping rock spans leave a skylight in the roof. A smaller
// submerged arch crosses the entrance at a depth of roughly four metres.
export const arches = [
  { z: -63, width: 10.4, base: -2, rise: 11.5, thick: 2.55, length: 3.85 },
  { z: -73, width: 10.8, base: -2, rise: 12.9, thick: 3.2, length: 4.15 },
  { z: -47, width: 7, base: -13.5, rise: 10.15, thick: 1.55, length: 2.3 },
];
export type Arch = (typeof arches)[number];
export function span(a: Arch, u: number) {
  const angle = (u * 1.24 - 0.12) * Math.PI;
  const x = cos(angle) * a.width;
  const y = a.base + sin(angle) * a.rise + 0.48 * cos(angle * 4 + a.z);
  const z = a.z + 0.6 * cos(3 * angle);
  const width = a.thick * (1 + 0.11 * cos(angle * 8) + 0.22 * abs(cos(angle)));
  return { x, y, z, width, angle };
}

const rocks = arches.flatMap((a) =>
  Array.from({ length: 49 }, (_, i) => ({
    ...span(a, i / 48),
    length: a.length,
  })),
);
export function inArch(x: number, y: number, z: number, margin: number) {
  if (caveEdge(x, z) < 1.6 + margin && z < -45 + margin) {
    const roof = ceiling(x, z);
    const top = shore(x, z, exterior);
    if (top > roof && y > roof - margin && y < top + margin) return true;
  }
  if (abs(x) > 17 || z > -42 || z < -82) return false;
  for (const s of rocks) {
    if (abs(z - s.z) > s.length + margin + 0.45) continue;
    const radial = s.width + margin + 0.26;
    if (
      ((s.x - x) ** 2 + (s.y - y) ** 2) / (radial * radial) +
        ((s.z - z) / (s.length + margin + 0.45)) ** 2 <
      1
    )
      return true;
  }
  return false;
}

export function passable(x: number, y: number, z: number, margin = 0.95) {
  return shore(x, z) < min(-margin, y - margin) && !inArch(x, y, z, margin);
}

export function shelter(x: number, z: number) {
  return (
    smoothstep(-z, 44, 78) *
    (1 - smoothstep(-z, 103, 133)) *
    (1 - smoothstep(abs(x), 14, 34))
  );
}
