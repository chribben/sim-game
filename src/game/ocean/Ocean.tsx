import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  Color,
  FrontSide,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three';

import { SUN_DIRECTION } from '../environment/SkyDome';
import type { GameRuntime } from '../runtime';
import { oceanFragmentShader, oceanVertexShader } from './shaders';
import {
  shaderWaveAmplitudes,
  shaderWaveCrestSharpness,
  shaderWaveDirections,
  shaderWaveNumbers,
  shaderWavePhases,
  shaderWaveSpeeds,
} from './waves';

interface OceanProps {
  runtime: GameRuntime;
}

// The geometry carries broad swell only; fine ripples stay in the fragment
// shader. This density keeps even the maximum sea state smooth while leaving
// enough ocean beyond the haze to guarantee that the square edge stays hidden.
const OCEAN_SIZE = 1_350;
const OCEAN_SEGMENTS = 384;

export function Ocean({ runtime }: OceanProps) {
  const meshRef = useRef<Mesh>(null);

  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: oceanVertexShader,
        fragmentShader: oceanFragmentShader,
        side: FrontSide,
        toneMapped: true,
        // Rendering after opaque actors lets the subtle local transmission
        // window tint submerged limbs instead of erasing them. The ocean is a
        // single transparent surface and becomes fully opaque before the
        // horizon, so disabling depth writes is safe for this scene.
        transparent: true,
        depthWrite: false,
        fog: true,
        uniforms: {
          // ShaderMaterial does not merge UniformsLib.fog automatically. The
          // renderer overwrites these placeholders from the active scene fog.
          fogColor: { value: new Color() },
          fogNear: { value: 1 },
          fogFar: { value: 1_000 },
          fogDensity: { value: 0.00025 },
          uTime: { value: 0 },
          uWaveScale: { value: runtime.waveScale },
          uWaveDirections: { value: shaderWaveDirections },
          uWaveAmplitudes: { value: shaderWaveAmplitudes },
          uWaveNumbers: { value: shaderWaveNumbers },
          uWaveSpeeds: { value: shaderWaveSpeeds },
          uWavePhases: { value: shaderWavePhases },
          uWaveCrestSharpness: { value: shaderWaveCrestSharpness },
          uPlayerPosition: { value: new Vector3() },
          uSunDirection: {
            value: SUN_DIRECTION.clone(),
          },
          uSunColor: { value: new Color('#ffd7a0').multiplyScalar(1.8) },
          uDeepColor: { value: new Color('#021724') },
          uSurfaceColor: { value: new Color('#087f8f') },
          uHorizonColor: { value: new Color('#b7d9dd') },
          uZenithColor: { value: new Color('#276e9d') },
        },
      }),
    [runtime],
  );

  useEffect(() => () => material.dispose(), [material]);

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) {
      return;
    }

    // The geometry follows the swimmer, while the shader samples its final
    // world position. This creates an effectively endless, non-sliding ocean.
    mesh.position.x = runtime.playerPosition.x;
    mesh.position.z = runtime.playerPosition.z;
    material.uniforms.uTime.value = runtime.time;
    material.uniforms.uWaveScale.value = runtime.waveScale;
    material.uniforms.uPlayerPosition.value.copy(runtime.playerPosition);
  }, -40);

  return (
    <mesh
      ref={meshRef}
      rotation-x={-Math.PI / 2}
      frustumCulled={false}
      renderOrder={10}
    >
      <planeGeometry
        args={[OCEAN_SIZE, OCEAN_SIZE, OCEAN_SEGMENTS, OCEAN_SEGMENTS]}
      />
      <primitive object={material} attach="material" />
    </mesh>
  );
}
