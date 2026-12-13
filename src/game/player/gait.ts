import {
  Bone,
  Group,
  MathUtils,
  MeshStandardMaterial,
  Quaternion,
  SkinnedMesh,
  Vector3,
} from 'three';
import type { GameRuntime } from '../runtime';
import { fitSuit } from './suit';
import { shore } from '../environment/coast';

const { cos, sin, PI } = Math;
const across = new Vector3(1, 0, 0);
const up = new Vector3(0, 1, 0);
const forwardAxis = new Vector3(0, 0, 1);
const key = (name: string) => name.replaceAll('.', '');

// The exported swimmer has an ankle joint but the pointed swimming foot
// follows the shin. Rebind just the foot so the sole can plant on a slope.
export function walkingRig(scene: Group) {
  const bones = new Map<string, Bone>();
  const surfaces = new Set<MeshStandardMaterial>();
  scene.traverse((obj) => {
    if (obj instanceof Bone) bones.set(key(obj.name), obj);
    if (!(obj instanceof SkinnedMesh)) return;
    fitSuit(obj);
    if (obj.material instanceof MeshStandardMaterial)
      surfaces.add(obj.material);
    if (!obj.name.startsWith('Foot')) return;
    const ankle = obj.skeleton.bones.findIndex(
      (b) => key(b.name) === key(obj.name).replace(/_\d+$/, ''),
    );
    const weights = obj.geometry.attributes.skinIndex;
    if (ankle < 0) return;
    for (let i = 0; i < weights.count; i++) weights.setX(i, ankle);
    weights.needsUpdate = true;
  });
  const joints = Array.from(bones, ([name, bone]) => ({
    name,
    bone,
    rest: bone.quaternion.clone(),
    swim: bone.quaternion.clone(),
  }));
  const byName = new Map(joints.map((j) => [j.name, j]));
  const pose = new Quaternion();
  const finish = Array.from(surfaces, (m) => ({ m, base: m.roughness }));
  function bend(name: string, angle: number, amount: number, axis = across) {
    const joint = byName.get(name);
    if (!joint) return;
    pose.setFromAxisAngle(axis, angle).multiply(joint.rest);
    joint.bone.quaternion.slerp(pose, amount);
  }
  return {
    // Restore the clip before the mixer advances, including bones whose
    // animation tracks have consecutive identical values.
    restore() {
      for (const j of joints) j.bone.quaternion.copy(j.swim);
    },
    update(r: GameRuntime) {
      for (const j of joints) j.swim.copy(j.bone.quaternion);
      const l = r.landing;
      for (const { m, base } of finish)
        m.roughness = MathUtils.lerp(
          Math.max(0.43, base),
          m.name === 'Skin' ? 0.21 : 0.255,
          l.wet,
        );
      const w = l.upright;
      if (l.flight > 0) {
        // Open the arms on takeoff, hold the legs straight over the arc,
        // then bring the hands together before meeting the water. Use the
        // swim clip only for the last part of the reach and the recovery.
        const t = l.flight;
        const lift = MathUtils.smoothstep(t, 0, 0.4);
        const reach = MathUtils.smoothstep(t, 0.66, 1.34);
        const glide = 1 - MathUtils.smoothstep(t, 1.36, 1.68);
        const armAngle = 1.48 * lift + 2.1 * reach;
        bend('Hips', 0, glide);
        bend('Spine', 0.08 * lift * (1 - reach), glide);
        bend('Chest', 0.09 * lift * (1 - reach), glide);
        bend('Neck', 0.15 * lift, glide);
        for (const sign of [-1, 1]) {
          const suffix = sign < 0 ? 'L' : 'R';
          bend('UpperArm' + suffix, sign * armAngle, glide, forwardAxis);
          bend('Forearm' + suffix, 0.22 * (1 - lift), glide);
          bend('Thigh' + suffix, -0.148 * sign * lift, glide, forwardAxis);
          bend('Shin' + suffix, -0.19 * (1 - lift), glide);
          bend('Foot' + suffix, 1.37 * (1 - lift), glide);
        }
        return;
      }
      if (w < 0.001) return;
      const step = l.stride;
      const swing = l.walk;
      const running = MathUtils.smoothstep(r.playerSpeed, 1.8, 3.55);
      bend('Spine', 0.085 * swing * cos(step), w, up);
      bend('Chest', -0.07 * swing - 0.018 * sin(r.time * 2), w);
      bend('Neck', 0.066 * swing, w);
      bend('Head', 0, w);
      const p = r.playerPosition;
      for (const sign of [-1, 1]) {
        const suffix = sign < 0 ? 'L' : 'R';
        const phase = step + (sign < 0 ? PI : 0);
        const reach = cos(phase) * swing;
        const lifting = Math.max(0, -sin(phase)) * swing;
        const lateral = sign * 0.12;
        const forward = reach * (0.275 + 0.085 * running);
        const x = p.x + cos(r.playerYaw) * lateral - sin(r.playerYaw) * forward;
        const z = p.z - sin(r.playerYaw) * lateral - cos(r.playerYaw) * forward;
        const slope = MathUtils.clamp(shore(x, z) - l.ground, -0.13, 0.19);
        const down = MathUtils.clamp(
          (p.y -
            l.ground -
            0.081 -
            slope -
            lifting * (0.135 + 0.09 * running)) /
            1.06,
          0.36,
          0.72,
        );
        const stride = forward / 0.79;
        const cosine =
          (stride * stride + down * down - 0.38 ** 2 - 0.34 ** 2) /
          (2 * 0.38 * 0.34);
        const knee = Math.acos(MathUtils.clamp(cosine, -1, 0.998));
        const thigh =
          Math.atan2(stride, down) +
          Math.atan2(0.34 * sin(knee), 0.38 + 0.34 * cos(knee));
        bend('Thigh' + suffix, thigh, w);
        bend('Shin' + suffix, -knee, w);
        bend('Foot' + suffix, 1.37 - thigh + knee - 0.23 * lifting, w);
        // Arm transitions are eased from the previous pose in armMotion.
        bend('UpperArm' + suffix, -0.13 - reach * (0.36 + 0.2 * running), 1);
        bend(
          'Forearm' + suffix,
          0.23 + running * 0.81 + 0.18 * swing * (1 - reach),
          1,
        );
      }
    },
  };
}
