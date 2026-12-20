import {
  advanceCurrent,
  createCurrent,
  mouthZ,
  channelDepth,
  channelX,
  inSpan,
  riding,
} from '../ocean/current';
import { advanceGiants, createGiants, giantStart } from '../environment/giants';
import { createPip } from '../environment/pip';
import { createGuide } from '../environment/guide';
import { inWreck, wreck, wreckRange } from '../environment/wreck';
import { reefStart, ceiling, caveLight } from '../environment/grotto';
import {
  OUTER_X,
  outerStartZ,
  BREAK_X,
  breakWeight,
  surfStartZ,
} from '../ocean/surfBreak';
import { advanceAir, bodysurf, createSurf } from './bodysurf';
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
  const spinRef = useRef<Group>(null);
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
      const giants = state.start === 'giants';
      runtime.giants = createGiants(giants);
      const rush = state.start === 'current' || state.start === 'race';
      const monster = state.start === 'monster';
      const startX = monster
        ? OUTER_X
        : giants
          ? giantStart.x
          : rush
            ? BREAK_X
            : state.start === 'reef'
              ? reefStart.x
              : state.start === 'surf'
                ? BREAK_X
                : 0;
      const startZ = monster
        ? outerStartZ(runtime.time)
        : giants
          ? giantStart.z
          : rush
            ? mouthZ
            : state.start === 'reef'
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
      runtime.current = createCurrent();
      runtime.guide = createGuide();
      runtime.pip = createPip(runtime.pip.memory, state.start === 'race');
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
      if (monster) {
        camera.position.set(startX + 7, surface.height + 2.2, startZ - 9);
        scratch.cameraTarget.set(startX, surface.height + 1.5, startZ + 1);
      }
      if (giants) {
        runtime.depth = -giantStart.y;
        runtime.playerPosition.copy(giantStart);
        runtime.cameraYaw = -0.28;
        runtime.cameraPitch = -0.19;
        camera.position.set(startX + 2.7, giantStart.y + 0.65, startZ + 3.6);
        scratch.cameraTarget.copy(giantStart);
      }
      if (rush) {
        runtime.depth = channelDepth(0);
        runtime.playerPosition.y = -runtime.depth;
        runtime.cameraPitch = -0.055;
        runtime.cameraYaw = 0.235;
        camera.position.set(startX + 0.7, 1.3 - runtime.depth, startZ + 4.1);
        scratch.cameraTarget.set(
          startX + 0.48,
          0.45 - runtime.depth,
          startZ - 2,
        );
      }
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
    const diving = keys.has('KeyC') || touch.dive;
    advanceGiants(
      runtime,
      scratch.input.y,
      scratch.input.x,
      !control || diving,
      space,
      state.camera === 'Follow' && !state.photo,
      delta,
    );
    const giant = runtime.giants.cue;
    if (giant !== state.giantCue) useGameStore.setState({ giantCue: giant });
    if (giant) scratch.input.set(0, 0);
    // Look into the next bend rather than at the swimmer's lateral kick.
    if (riding(runtime.current.cue) && control && !state.photo) {
      const s = mouthZ - pos.z;
      const yaw = Math.atan2(channelX(s + 12) - channelX(s), 12);
      runtime.cameraYaw = dampAngle(runtime.cameraYaw, yaw, 4.6, delta);
      runtime.cameraPitch = MathUtils.damp(runtime.cameraPitch, 0, 4, delta);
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
    const current = runtime.current;
    const carried = advanceCurrent(
      runtime,
      scratch.input.y,
      scratch.input.x,
      control && diving,
      space,
      delta,
    );
    const moving = scratch.movement.lengthSq() > 0.0001;
    let hit = false;
    if (!carried) {
      bodysurf(
        runtime,
        scratch.movement,
        scratch.desiredVelocity,
        (sprinting &&
          runtime.pip.mode !== 'chase' &&
          runtime.pip.mode !== 'escape') ||
          current.cue === 'land',
        control && !diving,
        delta,
        space,
      );
      const velocityBlend = 1 - Math.exp(-(moving ? 5.8 : 3.7) * delta);
      if (!giant)
        runtime.playerVelocity.lerp(scratch.desiredVelocity, velocityBlend);

      // Slide along the coast when one component of the stroke meets rock.

      const nx = pos.x + vel.x * delta,
        nz = pos.z + vel.z * delta;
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
    }
    if (surf.active) surf.distance += Math.hypot(vel.x, vel.z) * delta;
    const rideMeters = Math.floor(surf.distance);
    land.ground = shore(pos.x, pos.z);
    land.ready = !land.flight && canLaunch(pos.x, pos.z);
    land.activity = activityAt(pos.x, pos.z, land.ground, land.flight > 0);
    const location =
      current.cue && current.cue !== 'land'
        ? 'Blue Rush'
        : runtime.depth >= 9 && wreckRange(pos.x, pos.z) < 10
          ? 'The Marigold'
          : breakWeight(pos.x, pos.z) > 0.32
            ? surf.outer
              ? 'Outer Reef'
              : 'Sunset break'
            : placeName(pos.x, pos.z, land.ground);
    const trick = !surf.onBreak
      ? 'glide'
      : surf.air > 0
        ? surf.spin
          ? 'roll'
          : 'air'
        : surf.ready
          ? 'ready'
          : surf.carves > 0 && surf.carves % 2
            ? 'reverse'
            : '';
    if (
      surf.outer !== state.outerRide ||
      surf.carves !== state.carves ||
      surf.airs !== state.airs ||
      trick !== state.trick ||
      current.nextRing !== state.nextRing ||
      current.cue !== state.currentCue ||
      current.hits !== state.rings ||
      surf.cue !== state.surfCue ||
      rideMeters !== state.rideMeters ||
      location !== state.location ||
      land.activity !== state.activity ||
      land.ready !== state.ledge
    )
      useGameStore.setState({
        outerRide: surf.outer,
        carves: surf.carves,
        airs: surf.airs,
        trick,
        currentCue: current.cue,
        nextRing: current.nextRing,
        rings: current.hits,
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

    if (carried || moving || (giant && runtime.playerSpeed > 0.2)) {
      const heading = giant || carried || surf.active ? vel : scratch.movement;
      const desiredYaw = movementYaw(heading.x, heading.z);
      runtime.playerYaw = dampAngle(runtime.playerYaw, desiredYaw, 8.2, delta);
    }

    if (!carried) {
      const vertical =
        control && !giant && !surf.air && !land.flight
          ? Number(space) - Number(diving)
          : 0;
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
        inSpan(pos.x, -runtime.depth, pos.z, 0.85) ||
        inArch(pos.x, -runtime.depth, pos.z, 0.95) ||
        inWreck(pos.x, -runtime.depth, pos.z, 0.95)
      )
        runtime.depth = previousDepth;
      runtime.playerVelocity.y = delta
        ? (previousDepth - runtime.depth) / delta
        : 0;
    }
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
    if (surf.air) {
      advanceAir(runtime, surface.height, delta);
    } else if (!land.flight && !carried) {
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
    // Keep the axial roll independent of the bank and pitch damping.
    spinRef.current!.rotation.z =
      -surf.spin *
      2 *
      Math.PI *
      MathUtils.smoothstep(surf.air, 0, surf.outer ? 1.12 : 0.76);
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
            ((surf.air ? 0 : targetPitch * (1 - dive)) +
              Math.atan2(runtime.playerVelocity.y, 1 + runtime.playerSpeed)),
      5.2,
      delta,
    );
    tilt.rotation.z = MathUtils.damp(
      tilt.rotation.z,
      targetRoll * (1 - dive) * (1 - land.upright) -
        surf.turn * (surf.outer ? 0.72 : 0.46) -
        current.turn * 0.49,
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
    // Swing out alongside the wall so the lip stays visible behind the rider.
    const reveal =
      surf.outer && state.start === 'monster' && !state.photo
        ? (1 -
            MathUtils.smoothstep(
              runtime.time - runtime.encounterStart,
              3.8,
              5.6,
            )) *
          (1 - dive)
        : 0;
    const wall = surf.outer ? Math.max(surf.blend, reveal) : 0;
    scratch.desiredTarget
      .copy(runtime.playerPosition)
      .addScaledVector(scratch.cameraForward, 1.15);
    const rushBlend = current.blend;
    const airborne = current.cue === 'air';
    const clearance = surf.air ? Math.max(0, pos.y - surface.height) : 0;
    scratch.desiredTarget.y += wall * 0.86 - clearance * 0.45;
    scratch.desiredTarget.y += rushBlend * (airborne ? 0.2 : 0.49);
    scratch.desiredTarget.y += 0.78 - dive * 0.68 - land.upright * 0.45;
    // Give sky previews room above the islands without changing player input.
    const skyView =
      state.skyMode !== 'Natural' && state.camera === 'Follow' && !state.photo
        ? (1 - dive) *
          (1 - runtime.cave) *
          (1 - land.upright) *
          (1 - surf.blend) *
          (1 - rushBlend) *
          (1 - wall)
        : 0;
    scratch.desiredTarget.y += 1.65 * skyView;
    // Look up as the passage opens so the vault is visible from the pool.
    scratch.desiredTarget.y +=
      0.57 * runtime.cave * (1 - dive) * (1 - land.upright);
    scratch.cameraTarget.lerp(
      scratch.desiredTarget,
      1 - Math.exp(-(6.4 + 5 * surf.blend + 11 * rushBlend) * delta),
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
    const cameraDistance =
      4.65 + 2.2 * skyView - dive * 0.55 - arc * 0.87 - surf.blend * 0.96;
    if (hit) scratch.cameraTarget.copy(pos);
    const horizontalDistance = cameraDistance * Math.cos(runtime.cameraPitch);
    scratch.desiredCamera
      .copy(runtime.playerPosition)
      .addScaledVector(
        scratch.cameraForward,
        -horizontalDistance + wall * 10 + reveal * 3.6,
      )
      .addScaledVector(
        scratch.cameraRight,
        dive * 1.65 * (1 - rushBlend) +
          arc * 4.32 +
          surf.blend * 3.95 +
          wall * (7 - 3 * surf.blend) +
          (airborne ? 4.2 * MathUtils.smoothstep(pos.y, -4, 2) : 0),
      );
    scratch.desiredCamera.y +=
      0.91 +
      Math.sin(runtime.cameraPitch) * cameraDistance +
      dive * 0.56 +
      surf.blend * 2.18 +
      wall * 1.1 -
      clearance * 1.45;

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
      1 - Math.exp(-(4.7 + 7 * surf.blend + 5 * rushBlend) * delta),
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
          inSpan(x, y, z, 0.42) ||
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
        <group ref={spinRef}>
          <SwimmerAvatar runtime={runtime} />
        </group>
      </group>
    </group>
  );
}
