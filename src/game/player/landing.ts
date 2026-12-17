import { inSpan } from '../ocean/current';
import { inWreck } from '../environment/wreck';
import { caveEdge, caveLight } from '../environment/grotto';
import { MathUtils, Vector3 } from 'three';
import { inArch, shore } from '../environment/coast';
import type { LandObstacles } from '../environment/obstacles';
import { bottom } from '../environment/terrain';

export const beachStart = -92;
export type Activity = 'Swimming' | 'Wading' | 'Walking' | 'Diving';
export function createLanding() {
  return {
    upright: 0,
    stride: 0,
    walk: 0,
    wet: 1,
    ground: -44,
    flight: 0,
    launch: new Vector3(),
    plunge: 0,
    splash: -100,
    ready: false,
    activity: 'Swimming' as Activity,
    lastSpace: false,
  };
}
export type Landing = ReturnType<typeof createLanding>;

export function canStep(
  x: number,
  z: number,
  nx: number,
  nz: number,
  depth: number,
  obstacles?: LandObstacles,
) {
  const floor = shore(nx, nz);
  const ground = shore(x, z);
  if (inArch(nx, Math.max(floor + 0.76, -depth), nz, 0.95)) return false;
  if (inSpan(nx,-depth,nz,.85)) return false;
  if (inWreck(nx, -depth, nz, 0.95)) return false;
  if (depth > 0 && floor > -depth - 0.9) return false;
  if (Math.max(ground, floor) < -1.35) return true;
  if (floor >= 0 && obstacles?.blocks(x, z, nx, nz, floor)) return false;
  // Check the terrain gradient over a footstep, even on a very short frame.
  const d = Math.hypot(nx - x, nz - z);
  if (d < 1e-6) return true;
  const u = Math.max(0.31, d) / d;
  const step = shore(x + (nx - x) * u, z + (nz - z) * u) - ground;
  return Math.abs(step) < 1.28 * u * d + 0.028;
}

export function canLaunch(x: number, z: number) {
  if (Math.abs(x) > 2.35 || z > -121.2 || z < -124.42 || shore(x, z) < 8)
    return false;
  return Math.max(shore(x, z - 9), bottom(x, z - 9)) < -6;
}

export function divePoint(start: Vector3, t: number, out: Vector3) {
  return out.set(
    start.x,
    start.y + 2.42 * t - 4.905 * t * t,
    start.z - 6.24 * t,
  );
}
export function activityAt(
  x: number,
  z: number,
  ground: number,
  air: boolean,
): Activity {
  if (air) return 'Diving';
  if (ground < -1.16 || inArch(x, ground + 0.86, z, 0.42)) return 'Swimming';
  return ground < 0.12 ? 'Wading' : 'Walking';
}
export function placeName(x: number, z: number, ground: number) {
  if (caveLight(x, z) > 0.5) {
    if (z > -64) return 'Blue passage';
    return ground > -0.75 ? 'Moonlit strand' : 'Glow cavern';
  }
  if (Math.abs(x - 36) < 10 && z < -32 && z > -51 && caveEdge(x, z) < 6)
    return 'East reef';
  if (Math.abs(x) < 4 && z < -119 && ground > 6) return 'North lookout';
  if (Math.abs(x + 7.7) < 4 && Math.abs(z + 105) < 7) return 'Spring falls';
  if (Math.abs(x) < 4 && z < -105 && ground > 1) return 'Palm trail';
  if (ground > -0.89) return ground < 1.6 ? 'White sand' : 'Island';
  if (Math.abs(x) < 12 && z < -56 && z > -80) return 'Sun cave';
  if (Math.abs(x) < 24 && z <= -80 && z > -115) return 'Pearl lagoon';
  if (Math.abs(x) < 12 && z < -30 && z >= -56) return 'Coral gate';
  return ground > -10 ? 'Island shore' : 'Open water';
}

export function advanceGait(
  l: Landing,
  speed: number,
  delta: number,
  depth: number,
) {
  const stance =
    l.flight > 0
      ? 1 - MathUtils.smoothstep(l.flight, 0, 0.62)
      : MathUtils.smoothstep(l.ground, -1.5, -0.74) *
        (1 - MathUtils.smoothstep(depth, 0, 0.4));
  l.upright = MathUtils.damp(l.upright, stance, 12, delta);
  l.walk = MathUtils.damp(
    l.walk,
    MathUtils.smoothstep(speed, 0.03, 0.77),
    10,
    delta,
  );
  l.stride +=
    (delta * speed * Math.PI) /
    MathUtils.lerp(0.66, 0.93, MathUtils.smoothstep(speed, 1.7, 3.8));
  l.wet = l.ground < 0 ? 1 : Math.max(0, l.wet - delta * 0.032);
}
