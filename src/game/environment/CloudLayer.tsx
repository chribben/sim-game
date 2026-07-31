import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  Color,
  BackSide,
  Mesh,
  ShaderMaterial,
} from 'three';

import type { GameRuntime } from '../runtime';

interface CloudLayerProps {
  runtime: GameRuntime;
}

const cloudVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPosition;

  void main() {
    vUv = uv;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const cloudFragmentShader = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec3 uLightColor;
  uniform vec3 uShadeColor;

  varying vec2 vUv;
  varying vec3 vWorldPosition;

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

  float fbm(vec2 value) {
    float result = 0.0;
    float amplitude = 0.55;
    mat2 rotation = mat2(0.82, -0.57, 0.57, 0.82);

    for (int octave = 0; octave < 3; octave++) {
      result += valueNoise(value) * amplitude;
      value = rotation * value * 2.03 + 7.4;
      amplitude *= 0.48;
    }

    return result;
  }

  void main() {
    vec2 drift = vec2(uTime * 0.0018, -uTime * 0.0007);
    vec2 samplePosition = vWorldPosition.xz * 0.0065 + drift;
    float broadShape = fbm(samplePosition);
    float erodedDetail = valueNoise(samplePosition * 5.1 - drift * 4.0);
    float density = smoothstep(0.54, 0.72, broadShape - erodedDetail * 0.085);

    vec2 centredUv = vUv * 2.0 - 1.0;
    float edgeFade = 1.0 - smoothstep(0.74, 0.99, max(abs(centredUv.x), abs(centredUv.y)));
    float alpha = density * edgeFade * 0.48;
    if (alpha < 0.008) discard;

    float lightMix = smoothstep(0.5, 0.82, broadShape + erodedDetail * 0.08);
    vec3 color = mix(uShadeColor, uLightColor, lightMix);
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function CloudLayer({ runtime }: CloudLayerProps) {
  const meshRef = useRef<Mesh>(null);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: cloudVertexShader,
        fragmentShader: cloudFragmentShader,
        side: BackSide,
        transparent: true,
        depthWrite: false,
        toneMapped: true,
        uniforms: {
          uTime: { value: 0 },
          uLightColor: { value: new Color('#f4eee1') },
          uShadeColor: { value: new Color('#778f99') },
        },
      }),
    [],
  );

  useEffect(() => () => material.dispose(), [material]);

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    mesh.position.x = runtime.playerPosition.x;
    mesh.position.z = runtime.playerPosition.z;
    material.uniforms.uTime.value = runtime.time;
  }, -42);

  return (
    <mesh
      ref={meshRef}
      position-y={155}
      rotation-x={-Math.PI / 2}
      renderOrder={-20}
      frustumCulled={false}
    >
      <planeGeometry args={[4_000, 4_000, 1, 1]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}
