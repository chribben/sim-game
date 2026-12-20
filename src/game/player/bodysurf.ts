import { MathUtils, Vector3 } from 'three';
import {
  outerReef,
  outerSpeed,
  swellAmplitude,
  breakWeight,
  BREAK_SPEED,
  crestDistance,
} from '../ocean/surfBreak';
import { createOceanSample, sampleOcean } from '../ocean/waves';
import type { GameRuntime } from '../runtime';

export type SurfCue =
  'wash' | 'wait' | 'lineup' | 'catch' | 'ride' | 'calm' | 'finish' | '';

export function createSurf() {
  return {
    active: false,
    outer: false,
    carves: 0,
    bank: 0,
    lastSide: 0,
    airs: 0,
    air: 0,
    liftSpeed: 0,
    spin: 0,
    ready: false,
    wash: 0,
    lastRise: false,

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
  rise = false,
) {
  const s = r.surf;
  const { x, z } = r.playerPosition;
  const kick = rise && !s.lastRise;
  s.lastRise = rise;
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
  const outer = outerReef(x);
  const size = weight * swellAmplitude(x, z, r.time - dt, r.waveScale);
  if (!s.active && !s.cooldown) s.outer = outer && local;
  s.wash = Math.max(0, s.wash - dt);
  // A missed outer lip pushes the swimmer under. Diving ahead of it,
  // or getting out on the shoulder, avoids the impact.
  if (
    outer &&
    water &&
    !s.active &&
    !s.cooldown &&
    size > 4 &&
    d < 0 &&
    crestDistance(x, z, r.time) >= 0
  ) {
    r.landing.plunge = 0.84;
    s.wash = 1.65;
    s.cooldown = 2.2;
    s.distance = 0;
    r.swells.emit('dive', x, z, r.playerYaw, r.time);
  }
  s.cooldown = Math.max(0, s.cooldown - dt);
  s.approach =
    water && local
      ? smoothstep(d, -14, -2) * (1 - smoothstep(d, 0, 5)) * size
      : 0;
  s.cue = s.wash > 0 ? 'wash' : '';
  let speed = 0;
  let turn = 0;
  if (s.air > 0) {
    // Carry takeoff momentum until contact with the moving face.
    desired.set(r.playerVelocity.x, 0, r.playerVelocity.z);
    s.cue = 'ride';
    return;
  }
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
        const trim = outer ? 2.25 : 2.45;
        speed =
          (outer ? outerSpeed : BREAK_SPEED) +
          clamp((d + trim) * (outer ? 2.4 : 1.45), -2, 2);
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
      s.outer = local && outer;
      s.carves = s.bank = s.lastSide = s.airs = 0;
      s.ready = false;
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
        const across = turn * (s.outer ? 7.2 : 4.7);
        desired.x -= s.direction.z * across;
        desired.z += s.direction.x * across;
        if (s.onBreak) {
          // Count sustained alternating banks, never key repeats.
          const side = Math.sign(turn);
          if (Math.abs(turn) > 0.54 && side !== s.lastSide) {
            if (Math.sign(s.bank) !== side) s.bank = 0;
            s.bank += turn * dt;
            if (Math.abs(s.bank) >= 0.44) {
              s.carves++;
              s.lastSide = side;
              s.bank = 0;
              s.ready = s.carves >= 2 * (s.airs + 1);
            }
          } else s.bank = 0;
          if (kick && s.ready) {
            s.air = 0.001;
            s.liftSpeed = s.outer ? 8.2 : 5.5;
            s.spin = Math.abs(turn) > 0.54 ? Math.sign(turn) : 0;
            s.ready = false;
          }
        }
        s.cue = 'ride';
      }
    }
  }

  if (s.active && s.cue !== 'ride') {
    s.active = false;
    s.cooldown = s.outer ? 3 : 1.25;
    s.ready = false;
  }
  if (water && !s.wash && s.cooldown && s.distance > 2) s.cue = 'finish';
  s.turn = damp(s.turn, turn, 6, dt);
  s.blend = damp(s.blend, s.active ? 1 : 0, s.active ? 6 : 4, dt);
}

// Integrate world-space altitude, keeping the landing tied to the actual
// animated water rather than a timer or a predetermined jump height.
export function advanceAir(r: GameRuntime, water: number, dt: number) {
  const s = r.surf,
    p = r.playerPosition;
  s.air += dt;
  p.y += s.liftSpeed * dt - 4.905 * dt * dt;
  s.liftSpeed -= 9.81 * dt;
  r.playerVelocity.y = s.liftSpeed;
  if (s.liftSpeed <= 0 && p.y <= water + 0.06) {
    p.y = water + 0.06;
    r.playerVelocity.y = s.air = 0;
    s.spin = 0;
    s.airs++;

    r.swells.emit('leap', p.x, p.z, r.playerYaw, r.time);
    for (const side of [-1, 1]) {
      const i = r.impactIndex;
      r.impacts[i].set(p.x, p.z, r.time, 0.88);
      r.impactMotion[i].set(
        r.playerVelocity.x,
        r.playerVelocity.z,
        water,
        side,
      );
      r.impactIndex = (i + 1) % r.impacts.length;
    }
  }
}
