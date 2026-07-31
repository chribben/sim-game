import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Group, MathUtils, Vector2, Vector3 } from 'three';

import { useGameStore } from '../../state/gameStore';
import {
  clampFrameDelta,
  dampAngle,
  movementYaw,
  normalizedMovement,
} from '../math';
import { createOceanSample, sampleOcean } from '../ocean/waves';
import type { GameRuntime } from '../runtime';
import { useKeyboard } from '../input/useKeyboard';
import { SwimmerAvatar } from './SwimmerAvatar';

interface SwimmerProps {
  runtime: GameRuntime;
}

const WORLD_UP = new Vector3(0, 1, 0);
const CRUISE_SPEED = 2.65;
const SPRINT_SPEED = 4.35;
const SIGHTLINE_SAMPLES = [0.25, 0.5, 0.75] as const;

export function Swimmer({ runtime }: SwimmerProps) {
  const rootRef = useRef<Group>(null);
  const tiltRef = useRef<Group>(null);
  const pressedKeys = useKeyboard();
  const lastResetVersion = useRef(useGameStore.getState().resetVersion);
  const initialized = useRef(false);

  const scratch = useMemo(
    () => ({
      input: new Vector2(),
      cameraForward: new Vector3(),
      cameraRight: new Vector3(),
      movement: new Vector3(),
      desiredVelocity: new Vector3(),
      desiredCamera: new Vector3(),
      desiredTarget: new Vector3(),
      cameraTarget: new Vector3(0, 0.25, -1.5),
      localNormal: new Vector3(),
      sightlinePoint: new Vector3(),
      playerSample: createOceanSample(),
      cameraSample: createOceanSample(),
      actualCameraSample: createOceanSample(),
      sightlineSample: createOceanSample(),
    }),
    [],
  );

  useFrame(({ camera }, rawDelta) => {
    const root = rootRef.current;
    const tilt = tiltRef.current;
    if (!root || !tilt) {
      return;
    }

    const delta = clampFrameDelta(rawDelta);
    const resetVersion = useGameStore.getState().resetVersion;
    const shouldReset =
      !initialized.current || resetVersion !== lastResetVersion.current;

    if (shouldReset) {
      lastResetVersion.current = resetVersion;
      initialized.current = true;
      runtime.playerPosition.set(0, 0, 0);
      runtime.playerVelocity.set(0, 0, 0);
      runtime.playerSpeed = 0;
      runtime.playerYaw = 0;
      runtime.cameraYaw = 0;
      runtime.cameraPitch = 0.18;
      const surface = sampleOcean(
        0,
        0,
        runtime.time,
        runtime.waveScale,
        scratch.playerSample,
      );
      runtime.playerPosition.y = surface.height - 0.08;
      camera.position.set(0, surface.height + 3.15, 6.65);
      scratch.cameraTarget.set(0, surface.height + 0.38, -1.15);
    }

    const keys = pressedKeys.current;
    const inputHorizontal =
      (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    const inputVertical =
      (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
    normalizedMovement(inputHorizontal, inputVertical, scratch.input);

    scratch.cameraForward.set(
      Math.sin(runtime.cameraYaw),
      0,
      -Math.cos(runtime.cameraYaw),
    );
    scratch.cameraRight.set(
      Math.cos(runtime.cameraYaw),
      0,
      Math.sin(runtime.cameraYaw),
    );
    scratch.movement
      .set(0, 0, 0)
      .addScaledVector(scratch.cameraRight, scratch.input.x)
      .addScaledVector(scratch.cameraForward, scratch.input.y);

    const sprinting = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const maxSpeed = sprinting ? SPRINT_SPEED : CRUISE_SPEED;
    scratch.desiredVelocity.copy(scratch.movement).multiplyScalar(maxSpeed);
    const moving = scratch.movement.lengthSq() > 0.0001;
    const velocityBlend = 1 - Math.exp(-(moving ? 5.8 : 3.7) * delta);
    runtime.playerVelocity.lerp(scratch.desiredVelocity, velocityBlend);

    runtime.playerPosition.x += runtime.playerVelocity.x * delta;
    runtime.playerPosition.z += runtime.playerVelocity.z * delta;
    runtime.playerSpeed = Math.hypot(
      runtime.playerVelocity.x,
      runtime.playerVelocity.z,
    );

    if (moving) {
      const desiredYaw = movementYaw(
        scratch.movement.x,
        scratch.movement.z,
      );
      runtime.playerYaw = dampAngle(
        runtime.playerYaw,
        desiredYaw,
        8.2,
        delta,
      );
    }

    const surface = sampleOcean(
      runtime.playerPosition.x,
      runtime.playerPosition.z,
      runtime.time,
      runtime.waveScale,
      scratch.playerSample,
    );
    runtime.playerPosition.y = MathUtils.damp(
      runtime.playerPosition.y,
      surface.height - 0.08,
      7.6,
      delta,
    );

    root.position.copy(runtime.playerPosition);
    root.rotation.y = runtime.playerYaw;

    scratch.localNormal
      .copy(surface.normal)
      .applyAxisAngle(WORLD_UP, -runtime.playerYaw);
    const targetPitch = MathUtils.clamp(
      Math.atan2(scratch.localNormal.z, scratch.localNormal.y) * 0.42,
      -0.23,
      0.23,
    );
    const targetRoll = MathUtils.clamp(
      -Math.atan2(scratch.localNormal.x, scratch.localNormal.y) * 0.42,
      -0.22,
      0.22,
    );
    tilt.rotation.x = MathUtils.damp(tilt.rotation.x, targetPitch, 5.2, delta);
    tilt.rotation.z = MathUtils.damp(tilt.rotation.z, targetRoll, 5.2, delta);

    scratch.desiredTarget
      .copy(runtime.playerPosition)
      .addScaledVector(scratch.cameraForward, 1.15);
    scratch.desiredTarget.y += 0.5;
    scratch.cameraTarget.lerp(
      scratch.desiredTarget,
      1 - Math.exp(-6.4 * delta),
    );

    const cameraDistance = 6.65;
    const horizontalDistance = cameraDistance * Math.cos(runtime.cameraPitch);
    scratch.desiredCamera
      .copy(runtime.playerPosition)
      .addScaledVector(scratch.cameraForward, -horizontalDistance);
    scratch.desiredCamera.y +=
      1.72 + Math.sin(runtime.cameraPitch) * cameraDistance;

    const cameraSurface = sampleOcean(
      scratch.desiredCamera.x,
      scratch.desiredCamera.z,
      runtime.time,
      runtime.waveScale,
      scratch.cameraSample,
    );
    scratch.desiredCamera.y = Math.max(
      scratch.desiredCamera.y,
      cameraSurface.height + 1.15,
    );

    // Keep the whole target-to-camera sightline above nearby crests. Checking
    // three interior points prevents the calm-water camera composition from
    // becoming a wall of water when the player selects a severe sea state.
    for (const amount of SIGHTLINE_SAMPLES) {
      scratch.sightlinePoint.lerpVectors(
        scratch.cameraTarget,
        scratch.desiredCamera,
        amount,
      );
      const lineSurface = sampleOcean(
        scratch.sightlinePoint.x,
        scratch.sightlinePoint.z,
        runtime.time,
        runtime.waveScale,
        scratch.sightlineSample,
      );
      const requiredCameraHeight =
        scratch.cameraTarget.y +
        (lineSurface.height + 0.18 - scratch.cameraTarget.y) / amount;
      scratch.desiredCamera.y = Math.max(
        scratch.desiredCamera.y,
        requiredCameraHeight,
      );
    }

    camera.position.lerp(
      scratch.desiredCamera,
      1 - Math.exp(-4.7 * delta),
    );

    // Clamp after damping as well: during rapid wave-height changes the
    // interpolated camera can otherwise lag below the newly raised surface.
    const actualCameraSurface = sampleOcean(
      camera.position.x,
      camera.position.z,
      runtime.time,
      runtime.waveScale,
      scratch.actualCameraSample,
    );
    camera.position.y = Math.max(
      camera.position.y,
      actualCameraSurface.height + 1.15,
    );
    camera.lookAt(scratch.cameraTarget);
  }, -60);

  return (
    <group ref={rootRef}>
      <group ref={tiltRef}>
        <SwimmerAvatar runtime={runtime} />
      </group>
    </group>
  );
}
