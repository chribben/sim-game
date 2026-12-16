import { MathUtils, Vector3 } from 'three';
import {
  breakAmplitude,
  breakWeight,
  BREAK_SPEED,
  crestDistance,
} from '../ocean/surfBreak';
import { createOceanSample, sampleOcean } from '../ocean/waves';
import type { GameRuntime } from '../runtime';

export type SurfCue =
  'wait' | 'lineup' | 'catch' | 'ride' | 'calm' | 'finish' | '';

export function createSurf() {
  return {
    active: false,
    onBreak: false,
    direction: new Vector3(),
    sample: createOceanSample(),
    blend: 0,
    turn: 0,
    distance: 0,
    faded: 0,
    cooldown: 0,
    sprayAt: 0,
    approach: 0,
    cue: '' as SurfCue,
  };
}

const { clamp, damp, smoothstep } = MathUtils;

// Modify the requested horizontal velocity before drag and collision checks.
// A stroke catches the rising face. After takeoff the wave supplies the speed.
export function bodysurf(
  r: GameRuntime,
  movement: Vector3,
  desired: Vector3,
  sprint: boolean,
  allowed: boolean,
  dt: number,
) {
  const s = r.surf;
  const { x, z } = r.playerPosition;
  const water =
    allowed &&
    r.cave < 0.1 &&
    !r.depth &&
    !r.landing.flight &&
    !r.landing.plunge &&
    r.landing.ground < -2 &&
    r.landing.upright < 0.05;
  const weight = breakWeight(x, z);
  const local = weight > 0.32;
  // Position still belongs to the previous tick, before velocity integration.
  const d = crestDistance(x, z, r.time - dt);
  const size = weight * breakAmplitude(r.waveScale);
  s.cooldown = Math.max(0, s.cooldown - dt);
  s.approach =
    water && local
      ? smoothstep(d, -14, -2) * (1 - smoothstep(d, 0, 5)) * size
      : 0;
  s.cue = '';
  let speed = 0;
  let turn = 0;
  if (water && !s.cooldown) {
    if (s.active ? s.onBreak : local) {
      // Hold the steep part of the face as it advances. A carve across
      // the curved wave changes the forward speed needed to stay on it.
      s.direction.set(0, 0, -1);
      const ready = size > 0.52 && d > -4.6 && d < -0.25;
      s.cue =
        size <= 0.52
          ? 'calm'
          : ready
            ? 'catch'
            : d < -18 || d >= -0.25
              ? 'wait'
              : 'lineup';
      if (s.active ? size > 0.42 && d > -6 && d < 0.9 : ready) {
        speed = BREAK_SPEED + clamp((d + 2.45) * 1.45, -1.6, 1.6);
      }
    } else if (s.active || (sprint && movement.lengthSq() > 0.33)) {
      // For wind swell and radiating impact waves, estimate the speed of
      // the face from dh/dt divided by the downhill slope.
      const surface = sampleOcean(
        x,
        z,
        r.time,
        r.waveScale,
        s.sample,
        r.swells,
      );
      const n = surface.normal;
      const slope = Math.hypot(n.x, n.z) / n.y;
      const rising = surface.verticalVelocity;
      if (slope > 0.001) {
        if (!s.active) s.direction.set(n.x, 0, n.z).normalize();
        const along = s.direction.dot(n) / n.y;
        if (
          along > (s.active ? 0.035 : 0.057) &&
          rising > (s.active ? 0.17 : 0.49)
        ) {
          speed = clamp(rising / along, 5.2, 10.5);
        }
      }
    }

    const forward = movement.dot(s.direction);
    if (
      !s.active &&
      speed &&
      sprint &&
      forward > 0.58 &&
      r.playerVelocity.dot(s.direction) > 1.5
    ) {
      s.active = true;
      s.onBreak = local;
      s.distance = 0;
      s.faded = 0;
    }
    if (s.active) {
      // Short ripples can temporarily flatten the underlying swell.
      s.faded = speed ? 0 : s.faded + dt;
      if (forward > 0.1 && (speed || (!s.onBreak && s.faded < 0.28))) {
        turn = clamp(
          (movement.z * s.direction.x - movement.x * s.direction.z) * 1.4,
          -1,
          1,
        );
        const drive = speed || Math.max(4, r.playerSpeed * 0.92);
        desired.copy(s.direction).multiplyScalar(drive);
        desired.x -= s.direction.z * turn * 4.7;
        desired.z += s.direction.x * turn * 4.7;
        s.cue = 'ride';
      }
    }
  }

  if (s.active && s.cue !== 'ride') {
    s.active = false;
    s.cooldown = 1.25;
  }
  if (water && s.cooldown && s.distance > 2) s.cue = 'finish';
  s.turn = damp(s.turn, turn, 6, dt);
  s.blend = damp(s.blend, s.active ? 1 : 0, s.active ? 6 : 4, dt);
}
