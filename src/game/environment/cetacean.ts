import { MathUtils, Vector3 } from 'three';
import { approach, shore } from './coast';
import { type OceanSample, sampleOcean } from '../ocean/waves';
import type { GameRuntime } from '../runtime';

const { sin, cos, PI } = Math;
const { smoothstep, lerp } = MathUtils;
export const BREACH_TIME = 6.7;
export const WHALE_RATE = 0.129;

export function breachClock(time: number) {
  const period = (2 * PI) / WHALE_RATE;
  const offset = time - BREACH_TIME;
  return offset - period * Math.round(offset / period);
}

// Cubic Hermite join with velocities in metres/second. This keeps both the
// swimming approach and the submerged deceleration tangent to the free flight.
function join(
  t: number,
  span: number,
  y0: number,
  v0: number,
  y1: number,
  v1: number,
) {
  const u = t / span;
  return (
    lerp(y0, y1, u * u * (3 - 2 * u)) +
    span * u * (1 - u) * ((1 - u) * v0 - u * v1)
  );
}

export function breachHeight(t: number, level: number) {
  const peak = level + 1.32;
  const gravity = 9.81;
  if (t < -1.86) return -7;
  if (t < -0.94)
    return join(
      t + 1.86,
      0.92,
      -7,
      0,
      peak - 0.5 * gravity * 0.94 ** 2,
      gravity * 0.94,
    );
  if (t <= 0.65) return peak - 0.5 * gravity * t * t;
  if (t < 2.12)
    return join(
      t - 0.65,
      1.47,
      peak - 0.5 * gravity * 0.65 ** 2,
      -gravity * 0.65,
      -5.8,
      0,
    );
  return -5.8;
}

// A humpback keeps angular momentum as its vertical speed reaches zero.
// The head stays up while the belly rolls towards the viewer. The flank
// hits first and the spine follows through under water.
export function breachPose(t: number) {
  const pitch =
    1.13 * smoothstep(t, -2.16, -0.82) -
    1.37 * smoothstep(t, -0.46, 0.86) +
    0.24 * smoothstep(t, 0.86, 2.38);
  const roll =
    -1.98 * smoothstep(t, -1.05, 0.82) * (1 - smoothstep(t, 0.94, 3.54));
  const effort =
    smoothstep(t, -2.38, -1.32) * (1 - smoothstep(t, -1.32, -0.57));
  const airborne =
    smoothstep(t, -0.92, -0.27) * (1 - smoothstep(t, 0.57, 1.62));
  return { pitch, roll, effort, airborne };
}

export type Species =
  'humpback-whale' | 'bottlenose-dolphin' | 'green-sea-turtle';

// Fade the companion back into the pod before its side path can reach
// the lagoon approach, even when swimming directly toward the islands.
export function dolphinEscortWeight(playerZ: number) {
  return smoothstep(playerZ, approach + 5, approach + 17);
}

export function track(
  species: Species,
  id: number,
  t: number,
  centre: Vector3,
  runtime: GameRuntime,
  sample: OceanSample,
  out: Vector3,
) {
  const clock = breachClock(t);
  let x = 0,
    z = 0,
    y = 0;
  if (species === 'humpback-whale') {
    // The calf falls in behind the adult during the crossing and veers
    // out beyond her flipper as she rolls and comes up for air.
    const lag =
      0.235 +
      0.17 * Math.exp(-((clock - 0.8) ** 2) / 7) +
      0.035 * sin(0.49 * t);
    const a = clock * WHALE_RATE - id * lag;
    const surge = 1.62 * sin(a) * Math.exp(-a * a * 4);
    x = centre.x - 1.6 + (17 + id * 3) * sin(a) + surge * 4;
    z = centre.z - (15.3 + id * 3) * cos(a);
    if (id === 0) {
      // Evaluate a fixed water level at the crest of the jump, rather than
      // adding the instantaneous wave displacement to an airborne body.
      const level = sampleOcean(
        centre.x - 1.6,
        centre.z - 15.3,
        runtime.encounterStart + t - runtime.giants.offset - clock,
        runtime.waveScale,
        sample,
      ).height;
      const cruise = -5.4 - 1.05 * sin(t * 0.4);
      const blend =
        smoothstep(clock, -3.95, -1.86) * (1 - smoothstep(clock, 2.12, 4.7));
      y = lerp(cruise, breachHeight(clock, level), blend);
    } else {
      // The calf swims alongside, coming up to breathe after the adult lands.
      const water = sampleOcean(
        x,
        z,
        runtime.encounterStart + t - runtime.giants.offset,
        runtime.waveScale,
        sample,
      ).height;
      y = lerp(
        -3.52 - 0.82 * sin(t * 0.63),
        water - 0.5,
        Math.exp(-((clock - 3.54) ** 2) / 2.3),
      );
    }
  } else if (species === 'bottlenose-dolphin') {
    const a = t * 0.55 - 0.59 - id * 0.36;
    const radius = 8.6 + id * 1.35;
    x = centre.x + radius * sin(a);
    // Leave room for the northern arc of the entire three-dolphin pod.
    z = Math.max(centre.z, approach + 10) - radius * cos(a) * 0.77;
    const interval = (2 * PI) / 0.55;
    const offset = t - 0.77 - id * 0.48;
    const dt = offset - interval * Math.round(offset / interval);
    const water = sampleOcean(
      x,
      z,
      runtime.encounterStart + t,
      runtime.waveScale,
      sample,
    ).height;
    const cruise =
      -2.9 - 0.81 * sin(t * 1.27 + id) - 0.52 * Math.min(6, runtime.depth);
    y = lerp(
      cruise,
      water + 1.14 - 4.905 * dt * dt,
      1 - smoothstep(Math.abs(dt), 0.52, 1.15),
    );
  } else {
    const a = t * 0.108 - 0.79 + id * 2.35;
    x = centre.x + 6.6 * sin(a);
    z = centre.z - 5.8 * cos(a);
    const water = sampleOcean(
      x,
      z,
      runtime.encounterStart + t,
      runtime.waveScale,
      sample,
    ).height;
    const breath = ((t + id * 13.9) % 31) - 10.5;
    const floor = shore(x, z);
    const cruise = Math.max(
      floor + 0.95,
      -6.93 - 0.76 * sin(a * 3 + id) - id * 1.35,
    );
    const rise = 1 - smoothstep(Math.abs(breath), 0.64, 6.6);
    y = lerp(cruise, water - 0.074, rise);
  }
  out.set(x, y, z);
}

export function faceTravel(velocity: Vector3) {
  return {
    yaw: Math.atan2(-velocity.z, velocity.x),
    pitch: Math.atan2(velocity.y, Math.hypot(velocity.x, velocity.z)),
  };
}
