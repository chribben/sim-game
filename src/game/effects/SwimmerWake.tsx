import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  Color,
  FrontSide,
  Group,
  MathUtils,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';

import { createOceanSample, sampleOcean } from '../ocean/waves';
import type { GameRuntime } from '../runtime';

interface SwimmerWakeProps {
  runtime: GameRuntime;
}

const WORLD_UP = new Vector3(0, 1, 0);

const wakeVertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const wakeFragmentShader = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uIntensity;
  uniform float uNight;
  uniform vec3 uFoamColor;

  varying vec2 vUv;

  float hash21(vec2 value) {
    value = fract(value * vec2(123.34, 456.21));
    value += dot(value, value + 45.32);
    return fract(value.x * value.y);
  }

  float valueNoise(vec2 value) {
    vec2 cell = floor(value);
    vec2 local = fract(value);
    local = local * local * (3.0 - 2.0 * local);
    float a = hash21(cell);
    float b = hash21(cell + vec2(1.0, 0.0));
    float c = hash21(cell + vec2(0.0, 1.0));
    float d = hash21(cell + vec2(1.0, 1.0));
    return mix(mix(a, b, local.x), mix(c, d, local.x), local.y);
  }

  void main() {
    // vUv.y = 1 is at the swimmer; zero is the oldest part of the wake.
    float along = 1.0 - vUv.y;
    float across = abs(vUv.x - 0.5);
    float spread = 0.07 + along * 0.34;
    float armDistance = abs(across - spread);
    float brokenEdge = valueNoise(vec2(vUv.x * 13.0, along * 17.0 - uTime * 1.1));
    float wakeArms = 1.0 - smoothstep(0.008, 0.038 + along * 0.018, armDistance);
    wakeArms *= 1.0 - smoothstep(0.12, 0.98, along);
    wakeArms *= smoothstep(0.20, 0.68, brokenEdge + uIntensity * 0.25);

    vec2 bodyUv = vec2((vUv.x - 0.5) * 5.0, (vUv.y - 0.91) * 11.5);
    float bodyDistance = length(bodyUv);
    float contactRing = 1.0 - smoothstep(0.07, 0.24, abs(bodyDistance - 0.76));
    float contactBreak = valueNoise(bodyUv * 3.8 + vec2(uTime * 0.55, -uTime * 0.3));
    contactRing *= smoothstep(0.30, 0.72, contactBreak + uIntensity * 0.08);
    float churnNoise = valueNoise(bodyUv * 3.2 + vec2(uTime * 0.7, -uTime * 0.45));
    float churn =
      smoothstep(0.34, 0.78, churnNoise) *
      (1.0 - smoothstep(0.1, 1.1, bodyDistance));

    float tailFade = 1.0 - smoothstep(0.08, 1.0, along);
    float foam = contactRing * (0.17 + uIntensity * 0.26);
    foam += churn * uIntensity * 0.24;
    foam += wakeArms * tailFade * uIntensity * 0.52;

    float plankton = smoothstep(.7,.93,valueNoise(vUv*96. - uTime)) * tailFade * uIntensity;
    float alpha = clamp(foam*(1.+uNight) + uNight*plankton*.72, 0.0, .88);
    if (alpha < 0.012) discard;

    gl_FragColor = vec4(mix(uFoamColor,vec3(.003,1.85,3.8),uNight), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function SwimmerWake({ runtime }: SwimmerWakeProps) {
  const groupRef = useRef<Group>(null);
  const intensity = useRef(0);
  const scratch = useMemo(
    () => ({
      sample: createOceanSample(),
      surfaceAlignment: new Quaternion(),
      yaw: new Quaternion(),
    }),
    [],
  );
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: wakeVertexShader,
        fragmentShader: wakeFragmentShader,
        side: FrontSide,
        transparent: true,
        depthWrite: false,
        toneMapped: true,
        uniforms: {
          uTime: { value: 0 },
          uIntensity: { value: 0 },
          uNight: { value: 0 },
          uFoamColor: { value: new Color('#c5dcdd') },
        },
      }),
    [],
  );

  useEffect(() => () => material.dispose(), [material]);

  useFrame((_, rawDelta) => {
    const group = groupRef.current;
    if (!group) return;
    group.visible =
      runtime.depth < 0.32 &&
      runtime.landing.upright < 0.5 &&
      !runtime.landing.flight;
    if (!group.visible) return;

    const delta = Math.min(rawDelta, 1 / 20);
    const surface = sampleOcean(
      runtime.playerPosition.x,
      runtime.playerPosition.z,
      runtime.time,
      runtime.waveScale,
      scratch.sample,
      runtime.swells,
    );

    const surf = runtime.surf;
    if (surf.active && runtime.time >= surf.sprayAt) {
      surf.sprayAt = runtime.time + 0.095;
      const forwardX = -Math.sin(runtime.playerYaw);
      const forwardZ = -Math.cos(runtime.playerYaw);
      for (const side of [-1, 1]) {
        const i = runtime.impactIndex;
        const power = 0.39 + 0.18 * Math.max(0, -side * surf.turn);
        runtime.impacts[i].set(
          runtime.playerPosition.x - forwardZ * side * 0.34,
          runtime.playerPosition.z + forwardX * side * 0.34,
          runtime.time,
          power,
        );
        runtime.impactMotion[i].set(
          runtime.playerVelocity.x,
          runtime.playerVelocity.z,
          surface.height + 0.08,
          side * 0.56,
        );
        runtime.impactIndex = (i + 1) % runtime.impacts.length;
      }
    }
    // The high-speed wake is drawn directly on the wave face.
    if (surf.blend > 0.5) {
      group.visible = false;
      return;
    }
    group.position.set(
      runtime.playerPosition.x,
      surface.height + 0.11,
      runtime.playerPosition.z,
    );
    scratch.surfaceAlignment.setFromUnitVectors(WORLD_UP, surface.normal);
    const wakeYaw =
      runtime.playerSpeed > 0.08
        ? Math.atan2(-runtime.playerVelocity.x, -runtime.playerVelocity.z)
        : -runtime.playerYaw;
    scratch.yaw.setFromAxisAngle(WORLD_UP, wakeYaw);
    group.quaternion.copy(scratch.surfaceAlignment).multiply(scratch.yaw);

    intensity.current = MathUtils.damp(
      intensity.current,
      MathUtils.clamp(runtime.playerSpeed / 3.2, 0, 1),
      4.2,
      delta,
    );
    material.uniforms.uTime.value = runtime.time;
    material.uniforms.uNight.value = Math.max(
      runtime.light.night,
      runtime.cave,
    );
    material.uniforms.uIntensity.value = intensity.current;
  }, -44);

  return (
    <group ref={groupRef}>
      <mesh
        position-z={1.55}
        rotation-x={-Math.PI / 2}
        // Draw after the transparent ocean so foam remains visible on top of
        // the locally transmissive water instead of being blended away.
        renderOrder={12}
        frustumCulled={false}
      >
        <planeGeometry args={[3.2, 4, 1, 1]} />
        <primitive object={material} attach="material" />
      </mesh>
    </group>
  );
}
