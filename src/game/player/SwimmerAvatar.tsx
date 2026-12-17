import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimationMixer,
  Group,
  Color,
  LoopRepeat,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';

import { createArmMotion } from './armMotion';
import { walkingRig } from './gait';
import type { GameRuntime } from '../runtime';

interface SwimmerAvatarProps {
  runtime: GameRuntime;
}

interface MixerState {
  mixer: AnimationMixer;
  gait: ReturnType<typeof walkingRig>;
  arms: ReturnType<typeof createArmMotion>;
  dive: ReturnType<AnimationMixer['clipAction']> | null;
  crawlWeight: number;
  crawl: ReturnType<AnimationMixer['clipAction']> | null;
  float: ReturnType<AnimationMixer['clipAction']> | null;
}

const MODEL_URL = `${import.meta.env.BASE_URL}models/swimmer.glb`;
const CRUISE_SPEED = 2.65;

/**
 * Loads the reproducible Blender asset without suspending the whole scene.
 * The procedural swimmer remains visible if loading is slow or unavailable.
 */
export function SwimmerAvatar({ runtime }: SwimmerAvatarProps) {
  const axis = useRef<Group>(null);
  const [asset, setAsset] = useState<GLTF | null>(null);
  const mixerState = useRef<MixerState | null>(null);

  useEffect(() => {
    let active = true;
    const loader = new GLTFLoader();
    loader.load(
      MODEL_URL,
      (gltf) => {
        if (!active) {
          return;
        }
        gltf.scene.traverse((object) => {
          if (object instanceof Mesh) {
            object.castShadow = true;
            object.receiveShadow = true;
            object.frustumCulled = false;
          }
        });
        setAsset(gltf);
      },
      undefined,
      () => {
        // The procedural model below is an intentional offline/error fallback.
      },
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!asset) {
      mixerState.current = null;
      return;
    }

    const gait = walkingRig(asset.scene);
    const mixer = new AnimationMixer(asset.scene);
    const diveClip = asset.animations.find((clip) => clip.name === 'Dive');
    const dive = diveClip ? mixer.clipAction(diveClip).play() : null;
    const crawlClip = asset.animations.find((clip) =>
      clip.name.toLowerCase().includes('crawl'),
    );
    const floatClip = asset.animations.find((clip) =>
      clip.name.toLowerCase().includes('float'),
    );
    const crawl = crawlClip ? mixer.clipAction(crawlClip) : null;
    const float = floatClip ? mixer.clipAction(floatClip) : null;

    if (crawl) {
      crawl.setLoop(LoopRepeat, Infinity);
      crawl.enabled = true;
      crawl.setEffectiveWeight(0);
      crawl.play();
    }
    if (float) {
      float.setLoop(LoopRepeat, Infinity);
      float.enabled = true;
      float.setEffectiveWeight(1);
      float.play();
    }

    const arms = createArmMotion(asset.scene, [float, crawl, dive]);
    mixerState.current = {
      mixer,
      gait,
      arms,
      dive,
      crawlWeight: 0,
      crawl,
      float,
    };
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(asset.scene);
      mixerState.current = null;
    };
  }, [asset]);

  useFrame((_, rawDelta) => {
    const land = runtime.landing;
    const rise = land.flight
      ? 1 - MathUtils.smoothstep(land.flight, 0, 0.54)
      : land.upright;
    axis.current!.rotation.x = -Math.PI * 0.5 * (1 - rise);
    axis.current!.scale.z = 0.79 + 0.11 * rise;
    const animation = mixerState.current;
    if (!animation) {
      return;
    }

    const delta = Math.min(rawDelta, 1 / 20);
    const normalizedSpeed = MathUtils.clamp(
      Math.hypot(runtime.playerSpeed, runtime.playerVelocity.y) / CRUISE_SPEED,
      0,
      1.65,
    );
    const targetWeight = MathUtils.smoothstep(normalizedSpeed, 0.04, 0.34);
    animation.crawlWeight = MathUtils.damp(
      animation.crawlWeight,
      targetWeight,
      7.5,
      delta,
    );

    const dive =
      land.flight || land.plunge || runtime.current.cue === 'air'
        ? 1
        : animation.dive
          ? Math.max(
              runtime.surf.blend,
              MathUtils.smoothstep(runtime.depth, 0, 1.25),
            )
          : 0;
    animation.dive?.setEffectiveWeight(dive);
    animation.dive?.setEffectiveTimeScale(
      MathUtils.lerp(
        0.36 + normalizedSpeed * 1.27,
        0.42,
        Math.max(runtime.surf.blend, runtime.current.blend * 0.68),
      ),
    );
    animation.crawl?.setEffectiveWeight(animation.crawlWeight * (1 - dive));
    animation.crawl?.setEffectiveTimeScale(0.67 + normalizedSpeed * 0.88);
    animation.float?.setEffectiveWeight(
      (1 - animation.crawlWeight) * (1 - dive),
    );
    animation.float?.setEffectiveTimeScale(0.72);
    animation.gait.restore();
    animation.mixer.update(delta);
    animation.gait.update(runtime);
    animation.arms(delta, land.flight > 0 || land.upright >= 0.5);
  });

  return (
    <group ref={axis} rotation-x={-Math.PI / 2} scale={[0.68, 1.06, 0.79]}>
      {asset ? <primitive object={asset.scene} /> : <ProceduralFallback />}
    </group>
  );
}

function ProceduralFallback() {
  const materials = useMemo(
    () => ({
      suit: new MeshStandardMaterial({
        color: new Color('#073044'),
        roughness: 0.4,
        metalness: 0.03,
      }),
      panel: new MeshStandardMaterial({
        color: new Color('#15566a'),
        roughness: 0.44,
      }),
      accent: new MeshStandardMaterial({
        color: new Color('#e34a28'),
        roughness: 0.4,
      }),
      skin: new MeshStandardMaterial({
        color: new Color('#965039'),
        roughness: 0.6,
      }),
      cap: new MeshStandardMaterial({
        color: new Color('#d5e3df'),
        roughness: 0.3,
      }),
      goggles: new MeshStandardMaterial({
        color: new Color('#041018'),
        roughness: 0.22,
        metalness: 0.12,
      }),
    }),
    [],
  );

  useEffect(
    () => () => {
      Object.values(materials).forEach((material) => material.dispose());
    },
    [materials],
  );

  return (
    <group>
      <mesh
        position={[0, 0.28, 0]}
        scale={[0.78, 1, 0.54]}
        material={materials.suit}
      >
        <capsuleGeometry args={[0.36, 0.38, 8, 18]} />
      </mesh>
      <mesh
        position={[0, -0.02, 0]}
        scale={[1, 0.8, 0.72]}
        material={materials.suit}
      >
        <sphereGeometry args={[0.29, 18, 12]} />
      </mesh>
      <mesh
        position={[0, 0.34, -0.205]}
        scale={[1, 1.5, 0.22]}
        material={materials.panel}
      >
        <sphereGeometry args={[0.2, 16, 10]} />
      </mesh>
      <mesh
        position={[0, 0.41, -0.235]}
        scale={[1, 0.42, 0.18]}
        material={materials.accent}
      >
        <sphereGeometry args={[0.15, 16, 8]} />
      </mesh>

      <mesh position={[0, 0.61, 0]} material={materials.skin}>
        <capsuleGeometry args={[0.095, 0.05, 6, 12]} />
      </mesh>
      <mesh
        position={[0, 0.75, 0.02]}
        scale={[0.84, 1.04, 0.88]}
        material={materials.skin}
      >
        <sphereGeometry args={[0.18, 18, 12]} />
      </mesh>
      <mesh
        position={[0, 0.79, -0.045]}
        scale={[1, 1.03, 0.78]}
        material={materials.cap}
      >
        <sphereGeometry args={[0.17, 18, 12]} />
      </mesh>
      <mesh position={[0, 0.78, 0.15]} material={materials.goggles}>
        <boxGeometry args={[0.23, 0.055, 0.035]} />
      </mesh>

      {([-1, 1] as const).map((side) => (
        <group
          key={`arm-${side}`}
          position={[side * 0.39, 0.48, 0]}
          rotation-x={Math.PI * 0.96}
          rotation-z={side * 0.08}
        >
          <mesh position={[0, -0.17, 0]} material={materials.suit}>
            <capsuleGeometry args={[0.105, 0.18, 6, 12]} />
          </mesh>
          <mesh position={[0, -0.42, 0]} material={materials.suit}>
            <capsuleGeometry args={[0.085, 0.2, 6, 12]} />
          </mesh>
          <mesh
            position={[0, -0.61, 0]}
            scale={[0.72, 1, 0.52]}
            material={materials.skin}
          >
            <capsuleGeometry args={[0.075, 0.06, 6, 10]} />
          </mesh>
        </group>
      ))}

      {([-1, 1] as const).map((side) => (
        <group key={`leg-${side}`} position={[side * 0.17, 0, 0]}>
          <mesh position={[0, -0.2, 0]} material={materials.suit}>
            <capsuleGeometry args={[0.135, 0.17, 6, 12]} />
          </mesh>
          <mesh position={[0, -0.56, 0]} material={materials.suit}>
            <capsuleGeometry args={[0.105, 0.17, 6, 12]} />
          </mesh>
          <mesh
            position={[0, -0.84, 0.02]}
            scale={[0.72, 1, 0.52]}
            material={materials.skin}
          >
            <capsuleGeometry args={[0.08, 0.13, 6, 10]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
