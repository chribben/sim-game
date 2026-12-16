import { MathUtils, Vector3 } from 'three';
import { dampAngle } from '../math';
import { createOceanSample, sampleOcean } from '../ocean/waves';
import type { GameRuntime } from '../runtime';
import { bottom } from './terrain';
import { wreck, wreckRange } from './wreck';

const { sin, cos, hypot, atan2, PI } = Math;
const { damp, lerp, smoothstep } = MathUtils;

type Phase = 'pod' | 'approach' | 'lead' | 'dive' | 'found' | 'leave';
const directions = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];

export function createGuide() {
  return {
    phase: 'pod' as Phase,
    calm: 0,
    idle: 0,
    frameWreck: false,
    shy: 0,
    age: 0,
    call: -100,
    position: new Vector3(),
    target: new Vector3(),
    motion: new Vector3(),
    sample: createOceanSample(),
    yaw: 0,
    pitch: 0,
  };
}

// One member of the pod can break formation. Start from the actual animated
// pose and steer in world space, independently of camera and swimmer turns.
export function guideDolphin(
  r: GameRuntime,
  dt: number,
  observing: boolean,
  position: Vector3,
  yaw: number,
  pitch: number,
) {
  const g = r.guide;
  const p = r.playerPosition;
  const t = r.time - r.encounterStart;
  const range = wreckRange(p.x, p.z);
  const speed = Math.max(r.playerSpeed, Math.abs(r.playerVelocity.y));
  const offshore = p.z > -22 && range < 34 && !r.surf.active && !r.surf.cue;
  const enter = (phase: Phase) => {
    g.phase = phase;
    g.age = 0;
  };
  g.age += dt;
  if (g.phase === 'pod') {
    const nearby = hypot(p.x, p.z) < 10 && r.depth < 7;
    g.calm =
      !observing && nearby && offshore && speed < 1 && t > 7.5
        ? g.calm + dt
        : 0;
    g.position.copy(position);
    g.yaw = yaw;
    g.pitch = pitch;
    if (g.calm < 2.5) return '';
    g.idle = 0;
    enter('approach');
  }

  if (
    g.phase !== 'leave' &&
    (!offshore || observing || (g.phase === 'found' && g.age > 12))
  )
    enter('leave');

  const { target, motion } = g;
  let cue = '';
  if (g.phase === 'leave') {
    // Rejoin a moving pod, then hand the rig back to its normal track.
    target.copy(position);
    if (g.position.distanceTo(position) < 0.32) {
      enter('pod');
      g.calm = g.shy = 0;
      return '';
    }
  } else {
    const dx = (wreck.x - p.x) / Math.max(0.01, range);
    const dz = (wreck.z - p.z) / Math.max(0.01, range);
    const bearing = atan2(dx, -dz) - r.cameraYaw;
    const arrow =
      directions[MathUtils.euclideanModulo(Math.round((bearing * 4) / PI), 8)];
    if (g.phase !== 'found') {
      g.shy = speed > 3.2 ? 2 : Math.max(0, g.shy - dt);
      if (g.shy > 0) {
        cue = 'Slow down · Let it come closer';
      } else if (range < 8.5 || (g.phase === 'dive' && range < 10)) {
        if (g.phase !== 'dive') {
          enter('dive');
          g.frameWreck = true;
          g.call = r.time;
        }
        cue = 'Dive with the dolphin · 10 m';
        if (r.depth >= 9) {
          enter('found');
          g.call = r.time;
        }
      } else if (
        g.phase === 'approach' &&
        (g.age < 3.6 || g.position.distanceTo(p) > 6)
      ) {
        cue = 'A curious dolphin · Swim gently';
      } else {
        if (g.phase !== 'lead') {
          enter('lead');
          g.call = r.time;
        }
        g.idle = speed < 0.1 ? g.idle + dt : 0;
        if (g.idle < 12) cue = 'Follow the dolphin ' + arrow;
      }
    }

    // Cross the swimmer's bow, then swim a looping lead. The loop stays
    // within sight even when the swimmer stops halfway to the wreck.
    const a = g.age * 1.13;
    let ahead = 4.7 + 1.45 * sin(a);
    let across = -1.65 * cos(a);
    if (g.phase === 'approach') {
      const turn = smoothstep(g.age, 0.9, 3.6);
      ahead = lerp(0.4, 3.8, turn);
      across = lerp(-4.3, -1.65, turn);
    }
    const retreat = smoothstep(g.shy, 0, 1.8);
    ahead += 3 * retreat;
    target.set(
      p.x + dx * ahead - dz * across,
      0,
      p.z + dz * ahead + dx * across,
    );
    const diving = g.phase === 'dive' || g.phase === 'found';
    if (diving) {
      const arc = 3.7 * sin(a * 0.73);
      const near = 3.65 + 1.15 * cos(a * 0.73);
      target.x = wreck.x + (arc - near) * Math.SQRT1_2;
      target.z = wreck.z + (arc + near) * Math.SQRT1_2;
    }
    target.z = Math.max(-25, target.z);
    const water = sampleOcean(
      g.position.x,
      g.position.z,
      r.time,
      r.waveScale,
      g.sample,
    ).height;
    // Show a fin between breaths at the surface. Dip out of sight when
    // startled and spiral down over the hull once the swimmer catches up.
    const signal =
      g.phase === 'approach' ? g.age - 3.6 : g.phase === 'lead' ? g.age : 10;
    const leap = 1 - smoothstep(Math.abs(signal), 0.15, 0.87);
    const surface = water + lerp(-0.15 + 0.48 * sin(2.42 * t), 0.74, leap);
    const below = -r.depth + 0.56 * sin(1.7 * t);
    target.y =
      lerp(surface, below, smoothstep(r.depth, 0.25, 1.6)) - 2.3 * retreat;
    if (diving) {
      // Keep circling the timbers even if the swimmer heads back up.
      const depth = g.phase === 'found' ? 11.8 : Math.min(11.8, r.depth + 2.1);
      target.y = -depth + 0.8 * cos(a);
    }
    target.y = Math.max(bottom(target.x, target.z) + 1.6, target.y);
    if (g.phase === 'found')
      cue = g.age < 5 ? 'The Marigold · Shipwreck discovered' : '';
  }

  motion.subVectors(target, g.position);
  const returning = g.phase === 'leave';
  const speedLimit = returning ? 11 : g.shy ? 7 : 5.2;
  motion
    .multiplyScalar(returning ? 1 : 1 - Math.exp(-4.8 * dt))
    .clampLength(0, dt * speedLimit);
  g.position.add(motion);
  if (motion.lengthSq() > 0.000001) {
    g.yaw = dampAngle(g.yaw, atan2(-motion.z, motion.x), 6, dt);
    g.pitch = damp(
      g.pitch,
      atan2(motion.y, Math.max(hypot(motion.x, motion.z), dt * 1.5)),
      5,
      dt,
    );
  }
  position.copy(g.position);
  return cue;
}
