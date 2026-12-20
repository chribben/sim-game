import { usePreset } from '../quality';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  DataTexture,
  DataUtils,
  FramebufferTexture,
  HalfFloatType,
  UnsignedByteType,
  Vector2,
  LinearFilter,
  RedFormat,
  Color,
  DoubleSide,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three';

import { coast, heights } from '../environment/coast';
import type { GameRuntime } from '../runtime';
import { SwimmerWake } from './swimmerWake';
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

export function Ocean({ runtime }: OceanProps) {
  const { segments, refraction } = usePreset();
  const meshRef = useRef<Mesh>(null);

  const wake = useMemo(() => new SwimmerWake(), []);
  const chart = useMemo(() => {
    // The swash height is only a few centimetres. A byte per sample
    // produces visible terraces in the sand and noisy slope estimates.
    const data = Uint16Array.from(heights, (h) =>
      DataUtils.toHalfFloat(Math.min(1, Math.max(0, (h + 16) / 42.5))),
    );
    const map = new DataTexture(
      data,
      coast.width,
      coast.rows,
      RedFormat,
      HalfFloatType,
    );
    map.magFilter = map.minFilter = LinearFilter;
    map.needsUpdate = true;
    return map;
  }, []);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: oceanVertexShader,
        fragmentShader: oceanFragmentShader,
        side: DoubleSide,
        forceSinglePass: true,
        toneMapped: true,
        // Rendering after opaque actors lets the subtle local transmission
        // window tint submerged limbs. Writing depth clips later spray and
        // bubbles where they meet the displaced water surface.
        transparent: true,
        depthWrite: true,
        fog: true,
        uniforms: {
          ...runtime.swells.uniforms,
          // ShaderMaterial does not merge UniformsLib.fog automatically. The
          // renderer overwrites these placeholders from the active scene fog.
          fogColor: { value: new Color() },
          fogNear: { value: 1 },
          fogFar: { value: 1_000 },
          fogDensity: { value: 0.00025 },
          uRefract: { value: 0 },
          uScene: { value: new FramebufferTexture(1, 1) },
          uSize: { value: new Vector2() },
          uCoast: { value: chart },
          uRain: { value: 0 },
          uCover: { value: 0 },
          uFlash: { value: 0 },
          uTime: { value: 0 },
          uHalfSize: { value: OCEAN_SIZE / 2 },
          uWaveScale: { value: runtime.waveScale },
          uWaveDirections: { value: shaderWaveDirections },
          uWaveAmplitudes: { value: shaderWaveAmplitudes },
          uWaveNumbers: { value: shaderWaveNumbers },
          uWaveSpeeds: { value: shaderWaveSpeeds },
          uWavePhases: { value: shaderWavePhases },
          uWaveCrestSharpness: { value: shaderWaveCrestSharpness },
          uWhale: { value: runtime.whaleProfile },
          uDolphin: { value: runtime.dolphins },
          uPulse: { value: runtime.pulse },
          uRide: { value: new Vector3() },
          uStrokes: { value: wake.samples },
          uStirred: { value: false },
          uPlayerPosition: { value: new Vector3() },
          uSunDirection: { value: runtime.light.direction },
          uEvents: { value: runtime.skyEvents.light },
          uDay: { value: 0 },
          uNight: { value: 0 },
          uDeepColor: { value: new Color('#021724') },
          uSurfaceColor: { value: new Color('#087f8f') },
        },
      }),
    [runtime, chart, wake],
  );

  useEffect(
    () => () => {
      material.dispose();
      material.uniforms.uScene.value.dispose();
      chart.dispose();
    },
    [material, chart],
  );

  useFrame(({ camera }) => {
    const mesh = meshRef.current;
    if (!mesh) {
      return;
    }

    // The geometry follows the swimmer, while the shader samples its final
    // world position. This creates an effectively endless, non-sliding ocean.
    const focus =
      camera.position.distanceToSquared(runtime.playerPosition) > 20 ** 2
        ? camera.position
        : runtime.playerPosition;
    mesh.position.x = focus.x;
    mesh.position.z = focus.z;
    material.uniforms.uRain.value = runtime.weather.rain;
    material.uniforms.uCover.value = runtime.weather.cover;
    material.uniforms.uFlash.value = runtime.weather.flash;
    material.uniforms.uTime.value = runtime.time;
    material.uniforms.uDay.value = runtime.light.day;
    material.uniforms.uNight.value = runtime.light.night;
    material.uniforms.uWaveScale.value = runtime.waveScale;
    material.uniforms.uStirred.value = wake.update(runtime);
    material.uniforms.uRide.value.set(
      -Math.sin(runtime.playerYaw),
      -Math.cos(runtime.playerYaw),
      runtime.surf.air
        ? 0
        : runtime.surf.blend * Math.max(0, 1 - runtime.depth * 3),
    );
    material.uniforms.uPlayerPosition.value.copy(runtime.playerPosition);
  }, -40);

  return (
    <mesh
      ref={meshRef}
      rotation-x={-Math.PI / 2}
      frustumCulled={false}
      renderOrder={10}
      onBeforeRender={(gl, _scene, camera) => {
        const u = material.uniforms;
        const active =
          refraction &&
          !runtime.underwater &&
          camera.position.z < -36 &&
          camera.position.z > -155 &&
          Math.abs(camera.position.x) < 105;
        u.uRefract.value = Number(active);
        if (!active) return;
        const size = gl.getDrawingBufferSize(u.uSize.value);
        const type = gl.getRenderTarget()?.texture.type ?? UnsignedByteType;
        if (
          u.uScene.value.type !== type ||
          u.uScene.value.image.width !== size.x ||
          u.uScene.value.image.height !== size.y
        ) {
          u.uScene.value.dispose();
          const texture = new FramebufferTexture(size.x, size.y);
          texture.type = type;
          texture.minFilter = texture.magFilter = LinearFilter;
          u.uScene.value = texture;
        }
        gl.copyFramebufferToTexture(u.uScene.value);
      }}
    >
      <planeGeometry args={[OCEAN_SIZE, OCEAN_SIZE, segments, segments]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}
