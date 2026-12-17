import { inSpan } from '../ocean/current';
import { inWreck } from '../environment/wreck';
import { touch } from '../input/touch';
import { type Camera, MathUtils, Vector3 } from 'three';
import type { GameRuntime } from '../runtime';
import type { View } from '../../state/gameStore';
import { forwardInput, horizontalInput, type GameKey } from '../input/movement';
import { createOceanSample, sampleOcean } from '../ocean/waves';
import { shore, inArch } from '../environment/coast';
import { bottom } from '../environment/terrain';

export function createCameraRig() {
  return {
    mode: 'Follow' as View,
    subject: -1,
    velocity: new Vector3(),
    goal: new Vector3(),
    forward: new Vector3(),
    right: new Vector3(),
    aim: new Vector3(),
    surface: createOceanSample(),
  };
}

export function specialCamera(
  r: GameRuntime,
  camera: Camera,
  rig: ReturnType<typeof createCameraRig>,
  keys: Set<GameKey>,
  dt: number,
  mode: View,
  subject: number,
) {
  if (mode === 'Follow') return false;
  const { goal, forward, right, aim, velocity, surface } = rig;
  const change = rig.mode !== mode || rig.subject !== subject;
  if (change) velocity.setScalar(0);
  rig.mode = mode;
  rig.subject = subject;
  const yaw = r.cameraYaw,
    pitch = r.cameraPitch;
  const { sin, cos } = Math;
  forward.set(sin(yaw) * cos(pitch), -sin(pitch), -cos(yaw) * cos(pitch));
  right.set(cos(yaw), 0, sin(yaw));
  const wave = (p: Vector3) =>
    sampleOcean(p.x, p.z, r.time, r.waveScale, surface, r.swells).height;
  if (mode === 'First person') {
    const l = r.landing;
    const stroke = r.time * (1.9 + r.playerSpeed * 0.67);
    const roll =
      sin(stroke) * Math.min(0.046, r.playerSpeed * 0.014) * (1 - l.upright);
    const breath = sin(r.time * 1.63) * 0.024;
    goal
      .copy(r.playerPosition)
      .addScaledVector(
        right,
        roll + 0.025 * l.walk * l.upright * sin(l.stride),
      );
    goal.y += MathUtils.lerp(0.206, 0.805, l.upright) + breath + roll * 0.68;
    if (!r.depth && !l.flight) goal.y = Math.max(goal.y, wave(goal) + 0.107);
    camera.position.copy(goal);
    camera.lookAt(aim.copy(goal).add(forward));
    camera.rotateZ(-roll * 0.65);
  } else if (mode === 'Free') {
    goal.copy(forward).multiplyScalar(forwardInput(keys) + touch.forward);
    goal.addScaledVector(right, horizontalInput(keys) + touch.x);
    goal.y +=
      Number(keys.has('Space') || touch.rise) -
      Number(keys.has('KeyC') || touch.dive);
    goal
      .clampLength(0, 1)
      .multiplyScalar(
        keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.sprint
          ? 14
          : 4.7,
      );
    velocity.lerp(goal, 1 - Math.exp(-5 * dt));
    goal.copy(camera.position).addScaledVector(velocity, dt);
    goal.y = MathUtils.clamp(
      goal.y,
      Math.max(shore(goal.x, goal.z), bottom(goal.x, goal.z)) + 0.39,
      85,
    );
    if (
      !inArch(goal.x, goal.y, goal.z, 0.25) &&
      !inSpan(goal.x,goal.y,goal.z,.25) &&
      !inWreck(goal.x, goal.y, goal.z, 0.25)
    )
      camera.position.copy(goal);
    camera.lookAt(aim.copy(camera.position).add(forward));
  } else {
    const focus = [r.whaleProfile[3], r.dolphins[1], r.turtles[0], r.manta][
      subject
    ];
    if (focus.y < -50) {
      rig.subject = -1;
      return true;
    }
    const dist = [13, 5.2, 3.8, 7.1][subject];
    goal.set(focus.x, focus.y, focus.z);
    // Animals publish their pose after the swimmer update. Never pan across
    // the whole island when the first offshore pose arrives on the next frame.
    const cut = change || aim.distanceToSquared(goal) > 5 ** 2;
    if (cut) aim.copy(goal);
    else aim.lerp(goal, 1 - Math.exp(-13 * dt));
    goal
      .copy(aim)
      .addScaledVector(forward, -dist)
      .addScaledVector(right, dist * 0.19);
    goal.y = Math.max(
      goal.y + 0.48,
      shore(goal.x, goal.z) + 0.6,
      bottom(goal.x, goal.z) + 1.4,
    );
    if (aim.y > -0.44) goal.y = Math.max(goal.y, wave(goal) + 0.85);
    camera.position.lerp(goal, cut ? 1 : 1 - Math.exp(-5.4 * dt));
    camera.lookAt(aim);
  }
  r.underwater = camera.position.y < wave(camera.position);
  return true;
}
