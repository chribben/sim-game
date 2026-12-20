import { useFrame, useLoader } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import {
  Bone,
  Frustum,
  Group,
  Matrix4,
  Sphere,
  MathUtils,
  MeshStandardMaterial,
  Quaternion,
  SkinnedMesh,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createOceanSample, sampleOcean } from '../ocean/waves';
import type { GameRuntime } from '../runtime';
import { updatePip, befriend, saveMemory } from './pip';
import { guideDolphin } from './guide';
import { channelX, mouthZ, runLength } from '../ocean/current';
import { BREAK_X } from '../ocean/surfBreak';
import { inArch, shore } from './coast';
import { animalMaterial } from './animalMaterial';
import {
  breachClock,
  breachPose,
  dolphinEscortWeight,
  faceTravel,
  track,
  type Species,
} from './cetacean';
import { giantCentre } from './giants';
import { PipBubbles } from './PipBubbles';
import { Spray } from '../effects/Spray';
import { useGameStore } from '../../state/gameStore';

const { sin, cos } = Math;
const { smoothstep, lerp } = MathUtils;

function rig(source: Group, runtime: GameRuntime) {
  const scene = clone(source);
  const rest = new Map<string, { bone: Bone; rotation: Quaternion }>();
  let skin: ReturnType<typeof animalMaterial> | undefined;
  scene.traverse((obj) => {
    if (obj instanceof SkinnedMesh) {
      skin = animalMaterial(obj.material as MeshStandardMaterial, runtime);
      obj.material = skin.material;
      obj.frustumCulled = false;
    }
    if (obj instanceof Bone)
      rest.set(obj.name, { bone: obj, rotation: obj.quaternion.clone() });
  });
  function bend(name: string, pitch: number, twist = 0, sweep = 0) {
    const joint = rest.get(name)!;
    joint.bone.quaternion.copy(joint.rotation);
    joint.bone.rotateX(pitch);
    joint.bone.rotateY(twist);
    joint.bone.rotateZ(sweep);
  }
  return { scene, bend, skin };
}

const bodyStations = [0.44, 0.32, 0.19, 0.04, -0.11, -0.25, -0.36, -0.45];
const dolphinStations = [0.26, 0, -0.26];
// Dolphins slip through the surface nose first. The shoulder pushes up a
// narrow fan while the beak and tail leave only a few trailing droplets.
const dolphinFanWidths = [0.34, 0.6, 0.42];

function Animal({
  frustum,
  runtime,
  species,
  id,
}: {
  frustum: Frustum;
  runtime: GameRuntime;
  species: Species;
  id: number;
}) {
  const { scene: source } = useLoader(
    GLTFLoader,
    import.meta.env.BASE_URL + 'models/' + species + '.glb',
  );
  const { scene, bend, skin } = useMemo(
    () => rig(source, runtime),
    [source, runtime],
  );
  const root = useRef<Group>(null);
  const whale = species === 'humpback-whale';
  const turtle = species === 'green-sea-turtle';
  const adult = whale && id === 0;
  const length = whale
    ? adult
      ? 11.6
      : 6.25
    : turtle
      ? 1.26 - id * 0.21
      : 2.7 - id * 0.23;
  const scratch = useMemo(
    () => ({
      bounds: new Sphere(),
      centre: new Vector3(),
      next: new Vector3(),
      previous: new Vector3(),
      contact: new Vector3(),
      sample: createOceanSample(),
      heights: bodyStations.map(() => NaN),
      previousTime: 0,
      escort: 0,
      heading: 0,
      aim: new Vector3(),
      breathing: false,
      start: -1,
    }),
    [],
  );
  useEffect(
    () => () => {
      skin?.material.dispose();
    },
    [skin],
  );

  useFrame((_, dt) => {
    const giants = runtime.giants;
    const t =
      runtime.time - runtime.encounterStart + (whale ? giants.offset : 0);
    const age = breachClock(t);
    const group = root.current!;
    const { centre, next, previous, contact, sample, heights } = scratch;
    if (scratch.start !== runtime.encounterStart) {
      scratch.start = runtime.encounterStart;
      centre.copy(runtime.playerPosition);
      heights.fill(NaN);
      scratch.escort = 0;
      scratch.heading = 0;
      scratch.breathing = false;
    }
    // A breaching animal must not slide sideways as the player swims.
    const follow = adult ? smoothstep(Math.abs(age), 1.85, 3.8) : 1;
    centre.lerp(
      runtime.playerPosition,
      1 -
        Math.exp(
          -Math.min(0.05, dt) * (whale && giants.offset ? 0.36 : 1.8) * follow,
        ),
    );
    // A wildlife shot needs an unobstructed circuit, even if the player
    // stopped on the headland. Use the offshore pod when watching from land.
    const watching = useGameStore.getState().camera === 'Wildlife';
    if (whale || watching || (turtle && runtime.cave > 0.1))
      centre.z = Math.max(centre.z, -10);
    // Hold the pod offshore of the arches. Keep the companion in the
    // channel alongside the swimmer through the slalom.
    const channel =
      smoothstep(centre.z, mouthZ - runLength - 12, mouthZ - runLength + 8) *
      (1 - smoothstep(centre.z, mouthZ + 8, mouthZ + 30)) *
      (1 - smoothstep(Math.abs(runtime.playerPosition.x - BREAK_X), 10, 34));
    if (whale && giants.cue) centre.copy(giantCentre);
    const trackX = centre.x;
    if (channel > 0) {
      const offset = whale ? 36 : turtle ? 21 : 25;
      centre.x = lerp(centre.x, BREAK_X - offset, channel);
    }
    track(species, id, t, centre, runtime, sample, group.position);
    track(species, id, t - 0.045, centre, runtime, sample, previous);
    track(species, id, t + 0.045, centre, runtime, sample, next);
    centre.x = trackX;
    // One dolphin peels off to pace a moving swimmer. Filter the heading
    // independently of the camera so the player can look back at the pod.
    if (!whale && !turtle && id === 0) {
      const step = Math.min(dt, 0.05);
      const moving = smoothstep(runtime.playerSpeed, 0.42, 1.7);
      const visit =
        smoothstep(t, 3.8, 6.3) *
        (1 - smoothstep(t % 30, 21, 27)) *
        smoothstep(t % 30, 0, 3.8);
      scratch.escort = watching
        ? 0
        : MathUtils.damp(
            scratch.escort,
            giants.cue ? 1 : moving * Math.max(visit, runtime.surf.blend),
            1.25,
            step,
          );
      if (moving > 0) {
        // Turn along an arc. Blending opposite velocity vectors would
        // pull the dolphin straight through the swimmer on a U-turn.
        const turn = runtime.playerYaw - scratch.heading;
        scratch.heading +=
          Math.atan2(sin(turn), cos(turn)) * (1 - Math.exp(-3.1 * step));
      }
      const dx = -sin(scratch.heading),
        dz = -cos(scratch.heading);
      const player = runtime.playerPosition;
      const escort = scratch.escort * dolphinEscortWeight(player.z);
      const path = (p: Vector3, offset: number) => {
        const sec = t + offset;
        const lead =
          1.81 + 0.84 * sin(sec * 0.83) + offset * runtime.playerSpeed;
        const beside = 2.58 + 0.49 * cos(sec * 1.52);
        const x = player.x + dx * lead - dz * beside;
        const z = player.z + dz * lead + dx * beside;
        const water = sampleOcean(
          x,
          z,
          runtime.time + offset,
          runtime.waveScale,
          sample,
        ).height;
        const y = lerp(
          water - 0.44 + (0.56 + 0.37 * runtime.surf.blend) * cos(sec * 2.31),
          player.y + 0.42 * sin(sec * 1.44),
          smoothstep(runtime.depth, 0.4, 2),
        );
        const leap = giants.cue
          ? Math.max(0, 2.6 - 4.9 * (giants.age + offset - 0.42) ** 2)
          : 0;
        p.lerp(scratch.aim.set(x, y + leap, z), escort);
      };
      path(group.position, 0);
      path(previous, -0.045);
      path(next, 0.045);
      if (channel > 0 && !watching) {
        const s = mouthZ - player.z;
        const lane = player.x - channelX(s);
        const pace = (p: Vector3, offset: number) => {
          const ahead =
            s +
            2.7 +
            Math.sin(t * 1.6) +
            offset * Math.max(2, runtime.playerSpeed);
          const side = 3.45 - 0.14 * lane;
          const depth = player.y - 1.6 + 0.49 * sin(t * 2.7 + offset * 2.7);
          p.lerp(
            scratch.aim.set(channelX(ahead) + side, depth, mouthZ - ahead),
            channel * smoothstep(runtime.depth, 3, 6),
          );
        };
        pace(group.position, 0);
        pace(previous, -0.045);
        pace(next, 0.045);
      }
    }
    let { yaw, pitch } = faceTravel(next.sub(previous));
    if (species === 'bottlenose-dolphin' && id === 0) {
      const state = useGameStore.getState();
      const f = runtime.pip;
      const previous = f.memory;
      const playing = updatePip(
        runtime,
        Math.min(0.05, dt),
        group.position,
        yaw,
        pitch,
        state.pipAction,
        !!giants.cue || watching || state.camera === 'Free',
      );
      const guideCue = playing
        ? ''
        : guideDolphin(
            runtime,
            Math.min(0.05, dt),
            !!giants.cue || watching || state.camera === 'Free',
            group.position,
            yaw,
            pitch,
          );
      if (runtime.guide.phase === 'found') befriend(runtime);
      if (previous !== f.memory) saveMemory(f.memory);
      const trust = f.memory.friend ? 3 : Math.floor(f.trust);
      if (
        state.pipAction ||
        state.pipMode !== f.mode ||
        state.pipAvailable !== f.available ||
        state.pipMemory !== f.memory ||
        state.pipCue !== f.cue ||
        state.pipRace !== f.racing ||
        state.pipTrust !== trust
      ) {
        useGameStore.setState({
          pipAction: null,
          pipMode: f.mode,
          pipAvailable: f.available,
          pipMemory: f.memory,
          pipCue: f.cue,
          pipRace: f.racing,
          pipTrust: trust,
        });
      }
      if (playing || runtime.guide.phase !== 'pod') {
        yaw = runtime.guide.yaw;
        pitch = runtime.guide.pitch;
      }
      if (state.guideCue !== guideCue) useGameStore.setState({ guideCue });
    }
    const pose = breachPose(age);
    const jump = adult
      ? smoothstep(age, -3.3, -2.16) * (1 - smoothstep(age, 2.38, 4.52))
      : 0;
    const roll =
      (turtle ? 0.064 : 0.14) * sin(t * 0.72 + id) +
      (!whale && !turtle && id === 0 ? runtime.pip.roll : 0);
    group.rotation.set(
      lerp(roll, pose.roll, jump),
      yaw,
      lerp(pitch, pose.pitch, jump),
      'YZX',
    );

    const { x, y, z } = group.position;
    const seabed = shore(x, z);
    const clear = seabed < Math.min(-0.6, y - 0.26) && !inArch(x, y, z, 0.42);
    // A full body length leaves room for fins, rolls and tail movement.
    // Only skip rendering and posing. Surface contacts and AI must continue.
    scratch.bounds.set(group.position, length);
    group.visible =
      clear &&
      (runtime.underwater || y > -length * 0.58 - 2.6) &&
      frustum.intersectsSphere(scratch.bounds);
    if (group.visible) {
      const strokeTime =
        whale && giants.cue === 'listen'
          ? t + 0.32 * sin(runtime.time * 1.4)
          : t;
      const stroke =
        strokeTime * (whale ? 1.78 : turtle ? 2.16 : 6.71) + id * 2.15;
      const glide = 0.74 + 0.26 * sin(t * 0.71 + id);
      const flight = adult
        ? pose.airborne
        : smoothstep(group.position.y, -1.7, 0.1);
      const effort = adult ? pose.effort : 0;
      if (!turtle) {
        // A propulsive wave travels down the caudal spine. The tail remains
        // below the head on launch, then unfurls and trails the landing.
        for (let i = 0; i < 5; i++) {
          const sweep =
            (0.065 + i * 0.023) * sin(stroke - i * 0.62) * glide * (1 - flight);
          const drive =
            effort * (0.112 + i * 0.012) * sin(age * 4.6 - i * 0.61);
          const arch =
            flight * (whale ? 0.098 : 0.074) * cos(age * 2.25 - i * 0.34);
          bend('Spine' + i, sweep + drive + arch, 0, -0.015 * (1 - flight));
        }
      } else {
        bend('Neck', 0.09 + 0.056 * sin(stroke * 0.6), 0.04 * cos(stroke));
      }
      for (const [sign, side] of [
        [-1, 'Left'],
        [1, 'Right'],
      ] as const) {
        const phase = stroke + sign * 0.17;
        if (turtle) {
          bend(
            side,
            0.76 * sin(phase) * glide,
            0.33 * cos(phase) * sign,
            0.3 * sin(phase - 0.9) * sign,
          );
          bend(side + 'Tip', 0.38 * sin(phase - 0.9), 0, 0.19 * sign);
          bend(side + 'Rear', 0.12 * sin(phase + 0.6));
        } else {
          bend(
            side,
            (whale ? 0.17 : 0.11) * sin(phase * 0.53) +
              flight * (0.32 + 0.22 * sign),
            sign * 0.1 * cos(phase * 0.48),
            sign * 0.14 * effort,
          );
          bend(side + 'Tip', 0.11 * sin(phase * 0.53 - 0.72) - flight * 0.12);
        }
      }
      skin?.update();
    }
    if (turtle) {
      runtime.turtles[id].copy(group.position);
      const breathing =
        clear &&
        y >
          sampleOcean(x, z, runtime.time, runtime.waveScale, sample).height -
            0.13;
      if (breathing && !scratch.breathing)
        runtime.swells.emit('sip', x, z, yaw, runtime.time);
      scratch.breathing = breathing;
      return;
    }
    if (!clear) {
      heights.fill(NaN);
      if (!whale)
        for (let i = 0; i < 3; i++)
          runtime.dolphins[id * 3 + i].set(x, -100, z, 0);
      return;
    }

    // Sample successive cross sections, not the centre alone. Entry spray
    // spreads along the flank and stays behind in world space.
    const stations = whale ? bodyStations : dolphinStations;
    const elapsed = runtime.time - scratch.previousTime;
    scratch.previousTime = runtime.time;
    for (let i = 0; i < stations.length; i++) {
      const station = stations[i];
      contact
        .set(station * length, 0, 0)
        .applyQuaternion(group.quaternion)
        .add(group.position);
      // Measure contact against the background sea. A wave generated by
      // this same animal must not retrigger its own splash as it rolls by.
      const surface = sampleOcean(
        contact.x,
        contact.z,
        runtime.time,
        runtime.waveScale,
        sample,
      ).height;
      const radius =
        length *
        (station > 0 ? 0.116 - 0.14 * station : 0.111 + 0.195 * station);
      if (adult) {
        // A chain of overlapping volumes gives the ocean a cheap reflected
        // silhouette, broken up by the same normals as the sun glitter.
        runtime.whaleProfile[i].set(
          contact.x,
          contact.y,
          contact.z,
          runtime.underwater
            ? radius
            : radius * smoothstep(contact.y - surface, -radius, 0.12),
        );
      } else if (!whale) {
        runtime.dolphins[id * 3 + i].set(
          contact.x,
          contact.y,
          contact.z,
          radius * smoothstep(contact.y - surface, -radius, 0.1),
        );
      }
      const h = contact.y - surface;
      const last = heights[i];
      heights[i] = h;
      if (!Number.isFinite(last)) continue;
      const exiting = h > last;
      const threshold = exiting ? -0.48 * radius : 0.76 * radius;
      if (last > threshold === h > threshold) continue;
      const start = runtime.time - (elapsed * (h - threshold)) / (h - last);
      if (adult && i === 3) {
        runtime.swells.emit(
          exiting ? 'launch' : 'breach',
          contact.x,
          contact.z,
          yaw,
          start,
        );
      } else if (!whale && i === 1) {
        runtime.swells.emit(
          exiting ? 'leap' : 'dive',
          contact.x,
          contact.z,
          yaw,
          start,
        );
      }

      const speed = Math.abs(h - last) / Math.max(0.001, elapsed);
      const energy = smoothstep(speed, 1.3, 7.5);
      const strength = adult
        ? exiting
          ? 0.77 + 0.32 * energy
          : 1.34 + 0.42 * energy
        : whale
          ? 0.44
          : (exiting ? 0.23 : 0.32) + 0.07 * energy;
      const fanWidth = whale ? 1 : dolphinFanWidths[i];
      for (const side of whale && !adult ? [0] : [-1, 1]) {
        const spread = side * radius * 0.91;
        runtime.impactMotion[runtime.impactIndex].set(
          cos(yaw),
          -sin(yaw),
          surface,
          side * fanWidth,
        );
        runtime.impacts[runtime.impactIndex].set(
          contact.x + sin(yaw) * spread,
          contact.z + cos(yaw) * spread,
          start,
          strength,
        );
        runtime.impactIndex =
          (runtime.impactIndex + 1) % runtime.impacts.length;
      }
    }
  }, -35);

  return (
    <group ref={root} scale={length}>
      <primitive object={scene} />
    </group>
  );
}

export function Encounters({ runtime }: { runtime: GameRuntime }) {
  const frustum = useMemo(() => new Frustum(), []);
  const projection = useMemo(() => new Matrix4(), []);
  // After the swimmer positions the camera and before any animal updates.
  useFrame(({ camera }) => {
    camera.updateMatrixWorld();
    projection.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    frustum.setFromProjectionMatrix(projection);
  }, -36);

  return (
    <>
      <Suspense fallback={null}>
        {[0, 1, 2].map((id) => (
          <Animal
            frustum={frustum}
            key={id}
            id={id}
            species="bottlenose-dolphin"
            runtime={runtime}
          />
        ))}
      </Suspense>
      <Suspense fallback={null}>
        {[0, 1].map((id) => (
          <Animal
            frustum={frustum}
            key={id}
            id={id}
            species="humpback-whale"
            runtime={runtime}
          />
        ))}
      </Suspense>
      <Suspense fallback={null}>
        {[0, 1].map((id) => (
          <Animal
            frustum={frustum}
            key={id}
            id={id}
            species="green-sea-turtle"
            runtime={runtime}
          />
        ))}
      </Suspense>
      <PipBubbles runtime={runtime} />
      <Spray runtime={runtime} />
    </>
  );
}
