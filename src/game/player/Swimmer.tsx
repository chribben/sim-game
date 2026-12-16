import { createGuide } from '../environment/guide';
import { inWreck, wreck, wreckRange } from '../environment/wreck';
import { reefStart, ceiling, caveLight } from '../environment/grotto';
import { BREAK_X, breakWeight, surfStartZ } from '../ocean/surfBreak';
import { bodysurf, createSurf } from './bodysurf';
import { touch } from '../input/touch';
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
import { approach, shore, inArch } from '../environment/coast';
import { bottom, depthLimit } from '../environment/terrain';
import {
  canLaunch,
  canStep,
  activityAt,
  placeName,
  beachStart,
  divePoint,
  createLanding,
  advanceGait,
} from './landing';
import { createCameraRig, specialCamera } from './camera';
import { forwardInput, horizontalInput } from '../input/movement';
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
      rig: createCameraRig(),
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
    const state = useGameStore.getState();
    const land = runtime.landing;
    const resetVersion = state.resetVersion;
    const shouldReset =
      !initialized.current || resetVersion !== lastResetVersion.current;

    if (shouldReset) {
      lastResetVersion.current = resetVersion;
      initialized.current = true;
      const startX =
        state.start === 'reef'
          ? reefStart.x
          : state.start === 'surf'
            ? BREAK_X
            : 0;
      const startZ =
        state.start === 'reef'
          ? reefStart.z
          : state.start === 'surf'
            ? surfStartZ(runtime.time)
            : state.start === 'beach'
              ? beachStart
              : state.start === 'island'
                ? approach
                : 0;
      runtime.cave = 0;
      runtime.pulse.w = -10;
      runtime.surf = createSurf();
      runtime.guide = createGuide();
      Object.assign(land, createLanding());
      scratch.rig.mode = 'Follow';
      runtime.playerPosition.set(startX, 0, startZ);
      runtime.playerVelocity.set(0, 0, 0);
      runtime.playerSpeed = 0;
      runtime.depth = 0;
      runtime.encounterStart = runtime.time;
      runtime.impacts.forEach((impact) => impact.set(0, 0, -10, 0));
      runtime.impactIndex = 0;
      runtime.swells.clear();
      runtime.playerYaw = 0;
      runtime.cameraYaw = 0;
      runtime.cameraPitch = 0.18;
      const surface = sampleOcean(
        startX,
        startZ,
        runtime.time,
        runtime.waveScale,
        scratch.playerSample,
        runtime.swells,
      );
      runtime.playerPosition.y = surface.height - 0.08;
      camera.position.set(startX, surface.height + 1.75, startZ + 4.65);
      scratch.cameraTarget.set(startX, surface.height + 0.78, startZ - 1.15);
    }

    const keys = pressedKeys.current;
    const guided = state.camera === 'Free' || state.camera === 'Wildlife';
    const control = !guided;
    const pos = runtime.playerPosition,
      vel = runtime.playerVelocity;
    const space = (keys.has('Space') || touch.rise) && control;
    if (land.ready && space && !land.lastSpace && land.flight === 0) {
      land.launch.copy(pos);
      land.flight = 0.001;
      runtime.cameraYaw = 0;
      runtime.cameraPitch = 0.29;
    }
    land.lastSpace = space;
    normalizedMovement(
      horizontalInput(keys) + touch.x,
      forwardInput(keys) + touch.forward,
      scratch.input,
    );
    if (!control || land.flight > 0) scratch.input.set(0, 0);

    // Frame the wreck during a stationary descent. Never turn movement
    // input, interrupt a photo, or pull against a mouse or touch gesture.
    const guide = runtime.guide;
    if (
      guide.frameWreck &&
      (guide.phase === 'dive' ||
        (guide.phase === 'found' && guide.age < 1.5)) &&
      state.camera === 'Follow' &&
      !state.photo &&
      !scratch.input.lengthSq() &&
      runtime.depth > 1 &&
      wreckRange(pos.x, pos.z) > 4
    ) {
      const bearing = Math.atan2(wreck.x - pos.x, pos.z - wreck.z);
      runtime.cameraYaw = dampAngle(
        runtime.cameraYaw,
        bearing + 0.31,
        2.5,
        delta,
      );
      runtime.cameraPitch = MathUtils.damp(
        runtime.cameraPitch,
        0.22,
        2.5,
        delta,
      );
    }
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

    const sprinting =
      keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.sprint;
    const walkSpeed =
      land.ground < 0 ? (sprinting ? 2.45 : 1.45) : sprinting ? 3.6 : 1.72;
    const maxSpeed = MathUtils.lerp(
      sprinting ? SPRINT_SPEED : CRUISE_SPEED,
      walkSpeed,
      land.upright,
    );
    scratch.desiredVelocity.copy(scratch.movement).multiplyScalar(maxSpeed);
    const surf = runtime.surf;
    const diving = keys.has('KeyC') || touch.dive;
    bodysurf(
      runtime,
      scratch.movement,
      scratch.desiredVelocity,
      sprinting,
      control && !diving,
      delta,
    );
    const moving = scratch.movement.lengthSq() > 0.0001;
    const velocityBlend = 1 - Math.exp(-(moving ? 5.8 : 3.7) * delta);
    runtime.playerVelocity.lerp(scratch.desiredVelocity, velocityBlend);

    // Slide along the coast when one component of the stroke meets rock.

    const nx = pos.x + vel.x * delta,
      nz = pos.z + vel.z * delta;
    let hit = false;
    if (land.flight > 0) {
      land.flight += delta;
      divePoint(land.launch, land.flight, pos);
      const impact = sampleOcean(
        pos.x,
        pos.z,
        runtime.time,
        runtime.waveScale,
        scratch.playerSample,
      );
      if (pos.y <= impact.height) {
        hit = true;
        land.flight = 0;
        land.plunge = 0.84;
        land.splash = runtime.time;
        runtime.depth = 0.34;
        runtime.swells.emit('dive', pos.x, pos.z, 0, runtime.time);
        for (const side of [-1, 1]) {
          const i = runtime.impactIndex;
          runtime.impactMotion[i].set(0, -1, impact.height, 0.65 * side);
          runtime.impacts[i].set(
            pos.x + 0.15 * side,
            pos.z,
            runtime.time,
            0.58,
          );
          runtime.impactIndex = (i + 1) % runtime.impacts.length;
        }
      }
      vel.x = 0;
      vel.z = -4;
      runtime.playerYaw = 0;
    } else {
      const { depth, obstacles } = runtime;
      if (canStep(pos.x, pos.z, nx, pos.z, depth, obstacles)) pos.x = nx;
      else vel.x = 0;
      if (canStep(pos.x, pos.z, pos.x, nz, depth, obstacles)) pos.z = nz;
      else vel.z = 0;
    }
    if (surf.active) surf.distance += Math.hypot(vel.x, vel.z) * delta;
    const rideMeters = Math.floor(surf.distance);
    land.ground = shore(pos.x, pos.z);
    land.ready = !land.flight && canLaunch(pos.x, pos.z);
    land.activity = activityAt(pos.x, pos.z, land.ground, land.flight > 0);
    const location =
      runtime.depth >= 9 && wreckRange(pos.x, pos.z) < 10
        ? 'The Marigold'
        : breakWeight(pos.x, pos.z) > 0.32
          ? 'Sunset break'
          : placeName(pos.x, pos.z, land.ground);
    if (
      surf.cue !== state.surfCue ||
      rideMeters !== state.rideMeters ||
      location !== state.location ||
      land.activity !== state.activity ||
      land.ready !== state.ledge
    )
      useGameStore.setState({
        surfCue: surf.cue,
        rideMeters,
        location,
        activity: land.activity,
        ledge: land.ready,
      });
    runtime.playerSpeed = Math.hypot(
      runtime.playerVelocity.x,
      runtime.playerVelocity.z,
    );

    if (moving) {
      const heading = surf.active ? vel : scratch.movement;
      const desiredYaw = movementYaw(heading.x, heading.z);
      runtime.playerYaw = dampAngle(runtime.playerYaw, desiredYaw, 8.2, delta);
    }

    const vertical =
      control && !land.flight ? Number(space) - Number(diving) : 0;
    const sink = land.plunge * 6;
    land.plunge = Math.max(0, land.plunge - delta);
    const previousDepth = runtime.depth;
    runtime.depth = MathUtils.clamp(
      previousDepth +
        (sink - (land.plunge > 0 ? 0 : vertical * maxSpeed)) * delta,
      0,
      depthLimit(runtime.playerPosition.x, runtime.playerPosition.z),
    );
    if (
      inArch(pos.x, -runtime.depth, pos.z, 0.95) ||
      inWreck(pos.x, -runtime.depth, pos.z, 0.95)
    )
      runtime.depth = previousDepth;
    runtime.playerVelocity.y = delta
      ? (previousDepth - runtime.depth) / delta
      : 0;
    const dive = MathUtils.smoothstep(runtime.depth, 0, 1.65);
    const depth = Math.round(runtime.depth * 10) / 10;
    if (depth !== useGameStore.getState().depth)
      useGameStore.setState({ depth });

    const surface = sampleOcean(
      runtime.playerPosition.x,
      runtime.playerPosition.z,
      runtime.time,
      runtime.waveScale,
      scratch.playerSample,
      runtime.swells,
    );
    advanceGait(land, runtime.playerSpeed, delta, runtime.depth);
    const bob = land.walk * (0.02 - 0.026 * Math.cos(land.stride * 2));
    const stood = land.ground + 0.816 + bob;
    if (!land.flight) {
      runtime.playerPosition.y = MathUtils.damp(
        runtime.playerPosition.y,
        MathUtils.lerp(
          surface.height * (1 - MathUtils.smoothstep(runtime.depth, 1, 5)) -
            0.045 +
            0.105 * surf.blend -
            runtime.depth,
          stood,
          land.upright,
        ),
        7.6 + land.upright * 24 + 15 * surf.blend,
        delta,
      );

      if (runtime.depth > 6) {
        runtime.playerPosition.y = Math.max(
          runtime.playerPosition.y,
          bottom(runtime.playerPosition.x, runtime.playerPosition.z) + 2.25,
        );
      }
      if (caveLight(pos.x, pos.z) > 0.35 && inArch(pos.x, pos.y, pos.z, 0.46))
        pos.y = Math.min(pos.y, ceiling(pos.x, pos.z) - 0.46);
      if (land.upright > 0.94) pos.y = Math.max(pos.y, stood - 0.025);
    }
    root.visible = state.camera !== 'First person';
    root.position.copy(runtime.playerPosition);
    root.rotation.y = runtime.playerYaw;

    scratch.localNormal
      .copy(surface.normal)
      .applyAxisAngle(WORLD_UP, -runtime.playerYaw);
    const targetPitch = MathUtils.clamp(
      Math.atan2(scratch.localNormal.z, scratch.localNormal.y) *
        (0.42 + 0.52 * surf.blend),
      -0.48,
      0.48,
    );
    const targetRoll = MathUtils.clamp(
      -Math.atan2(scratch.localNormal.x, scratch.localNormal.y) * 0.42,
      -0.22,
      0.22,
    );
    tilt.rotation.x = MathUtils.damp(
      tilt.rotation.x,
      land.flight
        ? -0.99 * MathUtils.smoothstep(land.flight, 0.35, 1.35)
        : (1 - land.upright) *
            (targetPitch * (1 - dive) +
              Math.atan2(runtime.playerVelocity.y, 1 + runtime.playerSpeed)),
      5.2,
      delta,
    );
    tilt.rotation.z = MathUtils.damp(
      tilt.rotation.z,
      targetRoll * (1 - dive) * (1 - land.upright) - surf.turn * 0.46,
      5.2,
      delta,
    );

    if (
      specialCamera(
        runtime,
        camera,
        scratch.rig,
        keys,
        delta,
        state.camera,
        state.subject,
      )
    ) {
      scratch.cameraTarget.copy(pos);
      return;
    }
    scratch.desiredTarget
      .copy(runtime.playerPosition)
      .addScaledVector(scratch.cameraForward, 1.15);
    scratch.desiredTarget.y += 0.78 - dive * 0.68 - land.upright * 0.45;
    // Look up as the passage opens so the vault is visible from the pool.
    scratch.desiredTarget.y +=
      0.57 * runtime.cave * (1 - dive) * (1 - land.upright);
    scratch.cameraTarget.lerp(
      scratch.desiredTarget,
      1 - Math.exp(-(6.4 + 5 * surf.blend) * delta),
    );

    runtime.cameraPitch = MathUtils.clamp(
      runtime.cameraPitch,
      runtime.depth > 1 ? -0.85 : -0.08,
      land.upright > 0.2 ? 0.91 : 0.58,
    );
    // Ease to the side for the launch so the torso and outstretched arms
    // are legible, then follow the swimmer through the entry.
    const arc = land.flight
      ? MathUtils.smoothstep(land.flight, 0, 0.72)
      : 1 - MathUtils.smoothstep(runtime.time - land.splash, 0, 1.12);
    const cameraDistance = 4.65 - dive * 0.55 - arc * 0.87 - surf.blend * 0.96;
    if (hit) scratch.cameraTarget.copy(pos);
    const horizontalDistance = cameraDistance * Math.cos(runtime.cameraPitch);
    scratch.desiredCamera
      .copy(runtime.playerPosition)
      .addScaledVector(scratch.cameraForward, -horizontalDistance)
      .addScaledVector(
        scratch.cameraRight,
        dive * 1.65 + arc * 4.32 + surf.blend * 3.95,
      );
    scratch.desiredCamera.y +=
      0.91 +
      Math.sin(runtime.cameraPitch) * cameraDistance +
      dive * 0.56 +
      surf.blend * 2.18;

    const cameraSurface = sampleOcean(
      scratch.desiredCamera.x,
      scratch.desiredCamera.z,
      runtime.time,
      runtime.waveScale,
      scratch.cameraSample,
      runtime.swells,
    );
    const freeHeight = scratch.desiredCamera.y;
    scratch.desiredCamera.y = Math.max(freeHeight, cameraSurface.height + 1.15);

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
        runtime.swells,
      );
      const requiredCameraHeight =
        scratch.cameraTarget.y +
        (lineSurface.height + 0.18 - scratch.cameraTarget.y) / amount;
      scratch.desiredCamera.y = Math.max(
        scratch.desiredCamera.y,
        requiredCameraHeight,
      );
    }

    scratch.desiredCamera.y = MathUtils.lerp(
      scratch.desiredCamera.y,
      Math.min(freeHeight, cameraSurface.height - 0.65),
      dive,
    );
    camera.position.lerp(
      scratch.desiredCamera,
      1 - Math.exp(-(4.7 + 7 * surf.blend) * delta),
    );

    // Clamp after damping as well: during rapid wave-height changes the
    // interpolated camera can otherwise lag below the newly raised surface.
    if (scratch.rig.mode !== 'Follow') {
      camera.position.copy(scratch.desiredCamera);
      scratch.cameraTarget.copy(scratch.desiredTarget);
      scratch.rig.mode = 'Follow';
    }
    const actualCameraSurface = sampleOcean(
      camera.position.x,
      camera.position.z,
      runtime.time,
      runtime.waveScale,
      scratch.actualCameraSample,
      runtime.swells,
    );
    if (runtime.depth === 0) {
      camera.position.y = Math.max(
        camera.position.y,
        actualCameraSurface.height + 1.15,
      );
    }
    if (runtime.depth > 5 || pos.z < -26) {
      // Raise the chase camera above rising ground while climbing.
      const crest = shore(camera.position.x, camera.position.z);
      if (land.upright > 0.1)
        camera.position.y = Math.max(camera.position.y, crest + 1.43);
      camera.position.y = Math.max(
        camera.position.y,
        bottom(camera.position.x, camera.position.z) + 2.5,
      );
      // Start at the swimmer. The look-ahead target can be inside the wall
      // while climbing the lip of a canyon.
      const p = runtime.playerPosition;
      const step = scratch.sightlinePoint.subVectors(camera.position, p);
      for (let i = 1; i <= 12; i++) {
        const u = i / 12;
        const x = p.x + step.x * u,
          y = p.y + step.y * u,
          z = p.z + step.z * u;
        if (
          y < Math.max(bottom(x, z) + 1.4, shore(x, z) + 0.48) ||
          inArch(x, y, z, 0.42) ||
          inWreck(x, y, z, 0.42)
        ) {
          camera.position
            .copy(p)
            .addScaledVector(step, Math.max(0.06, u - 0.084));
          break;
        }
      }
    }
    runtime.underwater = camera.position.y < actualCameraSurface.height;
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
