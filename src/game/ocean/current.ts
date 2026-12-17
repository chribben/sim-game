import { MathUtils } from 'three';
import type { GameRuntime } from '../runtime';
import { BREAK_X } from './surfBreak';
import { createOceanSample, sampleOcean } from './waves';

const { smoothstep, damp, clamp } = MathUtils;
// Distance downstream is measured along -Z. The channel, rock profiles,
// eddies and swimmer all sample the same bend and vertical undulation.
export const mouthZ = 184;
export const runLength = 110;
export function channelX(s: number) {
  return (
    BREAK_X +
    4.2 *
      Math.sin(s * 0.111) *
      smoothstep(s, 0, 18) *
      (1 - smoothstep(s, 84, 108))
  );
}
export function channelDepth(s: number) {
  return 7.1 + 1.05 * Math.sin(s * 0.135) - 1.4 * smoothstep(s, 99, 110);
}
export const rings = [
  { s: 10, side: 0 },
  { s: 29, side: -2.35 },
  { s: 50, side: 2.35 },
  { s: 71, side: -2.35 },
  { s: 92, side: 2.35 },
];
export const ringRadius = 1.53;
export const spans = [12, 41, 66, 94];
// Elliptical spans with feet that continue straight down into the reef.
export function spanPoint(s: number, angle: number) {
  return {
    x: channelX(s) + 6.85 * Math.cos(angle),
    y: -channelDepth(s) - 2 + 6.45 * Math.sin(angle),
  };
}
const stones = spans.flatMap((s) =>
  Array.from({ length: 41 }, (_, i) => ({
    ...spanPoint(s, (Math.PI * i) / 40),
    z: mouthZ - s,
    foot: i === 0 || i === 40,
  })),
);
export function inSpan(x: number, y: number, z: number, margin: number) {
  if (z < 85 || z > 177 || Math.abs(x - BREAK_X) > 15) return false;
  for (const rock of stones) {
    const dz = Math.abs(z - rock.z);
    if (dz > 1.85 + margin) continue;
    const dy = rock.foot ? Math.max(y - rock.y, 0) : y - rock.y;
    if (
      ((rock.x - x) ** 2 + dy * dy) / (1.31 + margin) ** 2 +
        (dz / (1.85 + margin)) ** 2 <
      1
    )
      return true;
  }
  return false;
}

export type CurrentCue = '' | 'ready' | 'ride' | 'lift' | 'air' | 'land';
export function createCurrent() {
  return {
    cue: '' as CurrentCue,
    hits: 0,
    nextRing: 0,
    speed: 0,
    sideSpeed: 0,
    turn: 0,
    blend: 0,
    lastHit: -100,
    lastRing: -1,
    boost: 0,
    kicked: false,
    exitAt: -100,
    sample: createOceanSample(),
  };
}

export function riding(cue: CurrentCue) {
  return cue === 'ride' || cue === 'lift' || cue === 'air';
}

// The flow carries the swimmer downstream. Steering moves across streamlines,
// with stronger drag in the outer shear layer. Dive breaks the current.
export function advanceCurrent(
  r: GameRuntime,
  forward: number,
  steer: number,
  dive: boolean,
  rise: boolean,
  dt: number,
) {
  const c = r.current,
    p = r.playerPosition,
    v = r.playerVelocity;
  const s = mouthZ - p.z;
  const dx = p.x - channelX(s);
  c.boost = Math.max(0, c.boost - dt);
  c.turn = damp(c.turn, c.cue === 'ride' ? steer : 0, 6, dt);
  c.blend = damp(c.blend, riding(c.cue) ? 1 : 0, 6, dt);
  if (!riding(c.cue)) {
    // A landing carries enough momentum for a forward stroke to catch
    // the next crest. A full wave can take nine seconds to overtake us.
    if (
      c.cue === 'land' &&
      r.time - c.exitAt < (forward > 0.3 ? 10 : 3) &&
      !r.surf.active &&
      !dive
    )
      return false;
    c.cue = '';
    if (
      s < -3 ||
      s > runLength - 5 ||
      Math.abs(dx) > 3.25 ||
      Math.abs(r.depth - channelDepth(s)) > 1.65 ||
      r.time - c.exitAt < 1.6 ||
      dive
    )
      return false;
    c.cue = 'ready';
    if (forward < 0.3) return false;
    c.cue = 'ride';
    c.speed = Math.max(2, -v.z);
    c.sideSpeed = c.hits = c.boost = 0;
    c.kicked = false;
    c.lastRing = -1;
    c.nextRing = rings.filter((ring) => ring.s <= s).length;
  }
  if (c.cue === 'air') {
    // Free flight ends on the actual moving wave, even during a storm.
    p.y += v.y * dt - 4.905 * dt * dt;
    v.y -= 9.81 * dt;
    p.z += v.z * dt;
    const water = sampleOcean(
      p.x,
      p.z,
      r.time,
      r.waveScale,
      c.sample,
      r.swells,
    ).height;
    r.depth = Math.max(0, water - p.y);
    if (v.y < 0 && p.y <= water) {
      p.y = water;
      v.y = 0;
      r.depth = 0;
      c.cue = 'land';
      c.exitAt = r.time;
      r.swells.emit('dive', p.x, p.z, 0, r.time);
      for (const side of [-1, 1]) {
        const i = r.impactIndex;
        r.impacts[i].set(p.x + side * 0.22, p.z, r.time, 0.78);
        r.impactMotion[i].set(0, -3, water, 0.85 * side);
        r.impactIndex = (i + 1) % r.impacts.length;
      }
    }
    return true;
  }
  if (dive) {
    c.cue = '';
    c.exitAt = r.time;
    v.multiplyScalar(0.35);
    return false;
  }
  const ramp = smoothstep(s, 96, 109);
  if (s >= 96) {
    c.cue = 'lift';
    if (rise) c.kicked = true;
  }
  const speed = 9.6 + 3.7 * c.boost + 0.35 * c.hits + 3 * ramp - 0.18 * dx * dx;
  c.speed = damp(c.speed, speed, 3, dt);
  const next = s + c.speed * dt;
  c.sideSpeed = damp(c.sideSpeed, steer * 6.8 * (1 - ramp), 9, dt);
  const lane =
    clamp(dx + c.sideSpeed * dt, -3.15, 3.15) *
    Math.exp(-(0.09 + 3 * ramp) * dt);
  const x = channelX(next) + lane;
  const y = damp(p.y, -channelDepth(next), 10, dt);
  v.set(dt ? (x - p.x) / dt : 0, dt ? (y - p.y) / dt : 0, -c.speed);
  p.set(x, y, mouthZ - next);
  r.depth = -y;
  // Sweep the gate plane so even a long frame at top speed counts once.
  for (const [i, ring] of rings.entries()) {
    if (s >= ring.s || next < ring.s) continue;
    c.nextRing = i + 1;
    const u = (ring.s - s) / (next - s);
    if (
      Math.hypot(
        MathUtils.lerp(dx, lane, u) - ring.side,
        y + channelDepth(ring.s),
      ) <= ringRadius
    ) {
      c.hits++;
      c.lastHit = r.time;
      c.lastRing = i;
      c.boost = 1.1;
    }
  }
  if (next >= runLength) {
    c.cue = 'air';
    const apex = 2.7 + 0.58 * c.hits + (c.kicked ? 2.6 : 0);
    v.set(0, Math.sqrt(19.62 * (apex - p.y)), -8.7 - 0.35 * c.hits);
  }
  return true;
}
