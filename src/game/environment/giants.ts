import { MathUtils, Vector3 } from 'three';
import { dampAngle } from '../math';
import type { GameRuntime } from '../runtime';
import { BREACH_TIME, WHALE_RATE } from './cetacean';

export type GiantCue =
  '' | 'listen' | 'catch' | 'glide' | 'rise' | 'breach' | 'calf';
export const giantCentre = new Vector3(15, 0, 50);
export const giantStart = new Vector3(2.4, -5.8, 66);
const approach = 12;
const { damp, smoothstep, clamp } = MathUtils;

export function createGiants(active = false) {
  return {
    cue: (active ? 'listen' : '') as GiantCue,
    age: -approach,
    offset: 0,
    lane: 0,
  };
}

// The pod and swimmer share a clock, independent of how long the player
// listens before setting off. Keep the offset on exit so the pod never skips.
export function advanceGiants(
  r: GameRuntime,
  forward: number,
  steer: number,
  exit: boolean,
  rise: boolean,
  frame: boolean,
  dt: number,
) {
  const g = r.giants;
  if (!g.cue) return;
  if (exit || forward < -0.5) {
    g.cue = '';
    return;
  }
  if (g.cue === 'listen' && forward > 0.2) g.cue = 'catch';
  if (g.cue === 'listen') {
    // Let the pair drift while the swimmer gets their bearings.
    g.age = -approach + 0.42 * Math.sin((r.time - r.encounterStart) * 0.58);
  } else g.age += dt;
  const t = g.age;
  g.offset = BREACH_TIME + t - (r.time - r.encounterStart);
  if (g.cue === 'listen') return;
  g.cue =
    t < -9
      ? 'catch'
      : t < -4
        ? 'glide'
        : t < -1
          ? 'rise'
          : t < 1.6
            ? 'breach'
            : t < 5
              ? 'calf'
              : '';
  if (!g.cue) return;
  // Ride the inside of the adult's turn, leaving clearance for her flipper.
  // The flow pulses with the tail stroke and releases before she lands.
  const a = Math.min(t, 0) * WHALE_RATE;
  const pulse = Math.sin((BREACH_TIME + t) * 1.78);
  g.lane = clamp(g.lane + steer * dt * 2.4, -1.4, 2.4);
  const radius = 11 - g.lane;
  const lag = 6 + 10 * Math.exp(-(t + approach) / 3) + 0.33 * pulse;
  const x = giantCentre.x - 1.6 + radius * Math.sin(a) - lag * Math.cos(a);
  const z = giantCentre.z - (radius - 1) * Math.cos(a) - lag * Math.sin(a);
  const v = r.playerVelocity,
    p = r.playerPosition;
  const release = 1 - smoothstep(t, -1.6, 0.15);
  const dx = x - p.x,
    dz = z - p.z;
  const pull =
    release * Math.min(2.7, 5.6 / Math.max(0.01, Math.hypot(dx, dz)));
  v.x = damp(v.x, dx * pull, 6, dt);
  v.z = damp(v.z, dz * pull, 6, dt);
  const depth = (5.8 + pulse * 0.23) * (1 - smoothstep(t, -4.1, -1.35));
  r.depth = damp(r.depth, rise ? 0 : depth, 3.8, dt);
  if (r.depth < 0.05) r.depth = 0;
  if (frame) {
    const whale = r.whaleProfile[3];
    const bearing = Math.atan2(whale.x - p.x, p.z - whale.z);
    r.cameraYaw = dampAngle(r.cameraYaw, bearing, 4, dt);
    r.cameraPitch = damp(
      r.cameraPitch,
      -0.19 + 0.27 * smoothstep(t, 0.4, 2),
      3,
      dt,
    );
  }
}
